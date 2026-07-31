import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as xlsx from 'xlsx';
import path from 'path';
import { encrypt } from '../utils/encryption';

const prisma = new PrismaClient();

const FILES = [
  '../../../SALARY SHEET- 2026-27-NEW- Shree Kalyan Solar Energy Pvt. Ltd..xlsx',
  '../../../SALARY SHEET- June - 2026 - NEW- Shree Kalyan Solar Energy Pvt. Ltd. 2.xlsx',
  '../../../SALARY SHEET- June - 2026 - NEW- Shree Kalyan Solar Energy Pvt. Ltd..xlsx'
];

async function main() {
  const args = process.argv.slice(2);
  const isLocal = args.includes('--mode=local');
  const isServer = args.includes('--mode=server');

  if (!isLocal && !isServer) {
    console.error('Please specify --mode=local or --mode=server');
    process.exit(1);
  }

  const tenant = await prisma.tenant.findFirst();
  if (!tenant) {
    console.error('No Tenant found in the database. Please create a tenant first.');
    process.exit(1);
  }
  const tenantId = tenant.id;
  console.log(`Using Tenant ID: ${tenantId} (${tenant.name})`);

  let defaultStructure = await prisma.salaryStructure.findFirst({
    where: { tenantId: tenant.id, name: 'Standard Salary Structure' }
  });
  if (!defaultStructure) {
    defaultStructure = await prisma.salaryStructure.create({
      data: {
        tenantId: tenant.id,
        name: 'Standard Salary Structure',
        description: 'Basic 50%, HRA 35%, Conveyance 15%',
        components: [
          { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50 },
          { name: 'HRA', type: 'earning', calcType: 'percentage', value: 35 },
          { name: 'Conveyance', type: 'earning', calcType: 'percentage', value: 15 },
          { name: 'PF', type: 'deduction', calcType: 'fixed', value: 0 },
          { name: 'ESI', type: 'deduction', calcType: 'fixed', value: 0 }
        ]
      }
    });
  }

  for (const filePath of FILES) {
    const fullPath = path.resolve(__dirname, filePath);
    console.log(`\nProcessing file: ${fullPath}`);
    
    let wb;
    try {
      wb = xlsx.readFile(fullPath);
    } catch (e: any) {
      console.error(`Failed to read file ${filePath}: ${e.message}`);
      continue;
    }

    // Try to guess the month from the sheet name. Usually it's APRIL-2026, JUNE-2026 etc.
    const validSheets = wb.SheetNames.filter(name => name.toUpperCase().includes('2026'));
    if (validSheets.length === 0) {
      console.warn(`No valid data sheet found in ${filePath}`);
      continue;
    }

    const sheetName = validSheets[0]; // Take the first one that has 2026
    const sheet = wb.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json<any[]>(sheet, { header: 1 });

    // Determine Month String like "2026-04"
    let monthStr = "2026-01";
    const sheetUpper = sheetName.toUpperCase();
    if (sheetUpper.includes('APR')) monthStr = "2026-04";
    else if (sheetUpper.includes('MAY')) monthStr = "2026-05";
    else if (sheetUpper.includes('JUN')) monthStr = "2026-06";
    else if (sheetUpper.includes('JUL')) monthStr = "2026-07";

    console.log(`Inferred Month: ${monthStr} from Sheet: ${sheetName}`);

    let payrollRun = await prisma.payrollRun.findFirst({
        where: { month: monthStr, tenantId: tenantId }
    });

    if (!payrollRun) {
        // Create PayrollRun
        payrollRun = await prisma.payrollRun.create({
          data: {
            tenantId,
            month: monthStr,
            status: 'COMPLETED',
            remarks: 'Imported via script',
          }
        });
    }

    // Find Headers
    let headerRowIdx = -1;
    let subHeaderRowIdx = -1;

    for (let i = 0; i < Math.min(10, rows.length); i++) {
      const row = rows[i] || [];
      const isHeader = row.some(cell => typeof cell === 'string' && cell.toLowerCase().includes('emp. id'));
      if (isHeader) {
        headerRowIdx = i;
        subHeaderRowIdx = i + 1;
        break;
      }
    }

    if (headerRowIdx === -1) {
      console.error('Could not find header row');
      continue;
    }

    const headers = rows[headerRowIdx];
    
    // Create an index map
    const getIdx = (name: string, last = false) => {
      let idx = -1;
      for (let i = 0; i < headers.length; i++) {
        const cell = headers[i];
        if (typeof cell === 'string' && cell.toLowerCase().includes(name.toLowerCase())) {
          idx = i;
          if (!last) break;
        }
      }
      return idx;
    };

    const empIdIdx = getIdx('Emp. ID');
    const nameIdx = getIdx('NAME');
    const designationIdx = getIdx('Designation');
    const monthDaysIdx = getIdx('Month Days');
    const workingDaysIdx = getIdx('Working Days');
    
    const basicIdx = getIdx('Basic Salary', true); // get the second one
    const hraIdx = getIdx('HRA', true);
    const convIdx = getIdx('Conveyance', true);
    let grossIdx = getIdx('BASIC / GROSS SALARY Amount');
    if (grossIdx === -1) grossIdx = getIdx('Total Salary'); // fallback
    const overtimeIdx = getIdx('Overtime');
    const totalSalaryIdx = getIdx('Total Salary');
    
    const employerShareIdx = getIdx('EMPLOYEE / EMPLOYER');
    const pfIdx = employerShareIdx !== -1 ? employerShareIdx : 22;
    const esiIdx = pfIdx + 1;
    
    const advanceIdx = getIdx('Advance Payment');
    const totalDedIdx = getIdx('Total Deduction This Month');
    let netSalaryIdx = getIdx('Final Transfer');
    if (netSalaryIdx === -1) netSalaryIdx = getIdx('Gross Total For Payment');

    let count = 0;
    let runTotalEarnings = 0;
    let runTotalDeductions = 0;
    let runTotalNetPay = 0;

    for (let i = subHeaderRowIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const empCodeStr = row[empIdIdx];
      if (!empCodeStr || String(empCodeStr).trim() === '') continue; // skip empty rows

      const empCode = String(empCodeStr).trim();
      if (empCode.toLowerCase().includes('emp')) continue; // skip repeated header rows
      const empName = String(row[nameIdx] || 'Unknown').trim();
      const designationName = String(row[designationIdx] || 'Employee').trim();

      // Find Employee
      let employee = await prisma.employee.findFirst({
        where: { tenantId, employeeCode: empCode }
      });

      if (!employee) {
        if (isLocal) {
          console.log(`[LOCAL] Creating employee ${empCode} - ${empName}`);
          
          // Try to find designation
          let designation = await prisma.designation.findFirst({
            where: { tenantId, name: designationName }
          });
          if (!designation) {
            designation = await prisma.designation.create({
              data: { tenantId, name: designationName }
            });
          }

          const names = empName.split(' ');
          const firstName = names[0];
          const lastName = names.slice(1).join(' ') || '.';

          employee = await prisma.employee.create({
            data: {
              tenantId,
              employeeCode: empCode,
              firstName,
              lastName,
              designationId: designation.id,
              isActive: true,
              joiningDate: new Date('2025-01-01'), // Dummy date
              status: 'ACTIVE',
              employmentType: 'FULL_TIME'
            }
          });
        } else {
          console.log(`[SERVER] Skipping unknown employee ${empCode} - ${empName}`);
          continue;
        }
      }

      const grossAmtRaw = parseFloat(row[grossIdx]) || 0;
      
      if (employee) {
        const assignmentExists = await prisma.salaryStructureAssignment.findFirst({
          where: { employeeId: employee.id, isActive: true }
        });
        if (!assignmentExists) {
          await prisma.salaryStructureAssignment.create({
            data: {
              employeeId: employee.id,
              salaryStructureId: defaultStructure.id,
              baseSalary: encrypt(String(grossAmtRaw || 0)),
              effectiveFrom: new Date(`${monthStr}-01`),
              isActive: true
            }
          });
        }
      }

      // Read financial data
      const monthDays = parseFloat(row[monthDaysIdx]) || 30;
      const workingDays = parseFloat(row[workingDaysIdx]) || 0;
      
      const basicAmt = parseFloat(row[basicIdx]) || 0;
      const hraAmt = parseFloat(row[hraIdx]) || 0;
      const convAmt = parseFloat(row[convIdx]) || 0;
      const grossAmt = parseFloat(row[grossIdx]) || 0;
      const otAmt = parseFloat(row[overtimeIdx]) || 0;
      const totalEarn = parseFloat(row[totalSalaryIdx]) || 0;
      
      const pfAmt = parseFloat(row[pfIdx]) || 0;
      const esiAmt = parseFloat(row[esiIdx]) || 0;
      const advanceAmt = parseFloat(row[advanceIdx]) || 0;
      
      let totDed = parseFloat(row[totalDedIdx]) || 0;
      if (totDed === 0) totDed = pfAmt + esiAmt + advanceAmt;

      let netAmt = parseFloat(row[netSalaryIdx]) || 0;
      if (netAmt === 0) netAmt = totalEarn - totDed;

      const earnings = {
        Basic: basicAmt,
        HRA: hraAmt,
        Conveyance: convAmt,
        Overtime: otAmt
      };

      const deductions = {
        PF: pfAmt,
        ESI: esiAmt,
        Advance: advanceAmt
      };

      const metadata = {
        monthDays,
        workingDays,
        lopDays: Math.max(0, monthDays - workingDays)
      };

      // Create Salary Slip
      const existingSlip = await prisma.salarySlip.findFirst({
        where: {
          payrollRunId: payrollRun.id,
          employeeId: employee.id
        }
      });

      const slipData = {
        tenantId,
        month: monthStr,
        earnings: encrypt(JSON.stringify(earnings)),
        deductions: encrypt(JSON.stringify(deductions)),
        grossSalary: encrypt(String(grossAmt)),
        totalDeductions: encrypt(String(totDed)),
        netSalary: encrypt(String(netAmt)),
        metadata: encrypt(JSON.stringify(metadata)),
        workingDays,
        lopDays: metadata.lopDays,
        paidDays: workingDays,
      };

      if (existingSlip) {
        await prisma.salarySlip.update({
          where: { id: existingSlip.id },
          data: slipData
        });
      } else {
        await prisma.salarySlip.create({
          data: {
            payrollRunId: payrollRun.id,
            employeeId: employee.id,
            ...slipData
          }
        });
      }
      count++;
      runTotalEarnings += grossAmt;
      runTotalDeductions += totDed;
      runTotalNetPay += netAmt;
    }
    
    // Update PayrollRun totals
    await prisma.payrollRun.update({
      where: { id: payrollRun.id },
      data: {
        employeeCount: count,
        totalEarnings: encrypt(String(runTotalEarnings)),
        totalDeductions: encrypt(String(runTotalDeductions)),
        totalNetPay: encrypt(String(runTotalNetPay))
      }
    });

    console.log(`Processed ${count} salary slips for ${sheetName}`);
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
