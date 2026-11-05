import { useEffect, useRef, useState } from 'react';
import { Printer, X, Building2, Scissors, Download, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { getImageUrl } from '../../utils/getImageUrl';

interface SalarySlipModalProps {
  slip: any;
  onClose: () => void;
}

// Convert Indian currency number to words (Crores, Lakhs, Thousands, Hundreds, Tens, Units, Paise)
function numberToWords(amount: number): string {
  if (!amount || amount === 0) return 'Rupees Zero Only';
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const inWords = (num: number): string => {
    if (num < 20) return a[num];
    if (num < 100) return b[Math.floor(num / 10)] + (num % 10 !== 0 ? ' ' + a[num % 10] : ' ');
    if (num < 1000) return inWords(Math.floor(num / 100)) + 'Hundred ' + (num % 100 !== 0 ? inWords(num % 100) : '');
    if (num < 100000) return inWords(Math.floor(num / 1000)) + 'Thousand ' + (num % 1000 !== 0 ? inWords(num % 1000) : '');
    if (num < 10000000) return inWords(Math.floor(num / 100000)) + 'Lakh ' + (num % 100000 !== 0 ? inWords(num % 100000) : '');
    return inWords(Math.floor(num / 10000000)) + 'Crore ' + (num % 10000000 !== 0 ? inWords(num % 10000000) : '');
  };

  const whole = Math.floor(Math.abs(amount));
  const fraction = Math.round((Math.abs(amount) - whole) * 100);
  let res = 'Rupees ' + inWords(whole).trim();
  if (fraction > 0) {
    res += ' and ' + inWords(fraction).trim() + ' Paise';
  }
  return res + ' Only';
}

export default function SalarySlipModal({ slip, onClose }: SalarySlipModalProps) {
  // Parse metadata, earnings, deductions
  let metadata: any = slip.metadata;
  if (typeof metadata === 'string') {
    try { metadata = JSON.parse(metadata); } catch { metadata = {}; }
  } else if (!metadata) {
    metadata = {};
  }

  let earnings: Record<string, any> = slip.earnings || {};
  if (typeof earnings === 'string') {
    try { earnings = JSON.parse(earnings); } catch { earnings = {}; }
  }

  let deductions: Record<string, any> = slip.deductions || {};
  if (typeof deductions === 'string') {
    try { deductions = JSON.parse(deductions); } catch { deductions = {}; }
  }

  const employee = slip.employee || {};
  const office = employee.resolvedOffice || employee.office || {};
  const company =
    employee.resolvedCompany ||
    employee.primaryCompany ||
    office.company ||
    (employee.employeeCompanies && employee.employeeCompanies.find((ec: any) => ec.isPrimary)?.company) ||
    (employee.employeeCompanies && employee.employeeCompanies[0]?.company) ||
    {};

  // 1. Company Name & Office Address:
  // "now office addres hsould come frommthe organisation -> offices -> Quotation Tab -> 'Registered / Branch Billing Address'"
  const companyName = company.name || office.name || 'Shree Kalyan Solar Pvt. Ltd.';
  const officeAddress =
    office.address ||
    company.address ||
    office.godownAddress ||
    'Registered Office / Branch Address';

  // 2. Company Brand Logo (fallback to /favicon.png)
  const rawLogo = company.logoUrl || office.logoUrl;
  const companyLogo = rawLogo ? getImageUrl(rawLogo) : '/favicon.png';

  // Format month to "DEC 2024" or "OCTOBER 2026"
  let monthUpper = slip.month || '';
  if (slip.month) {
    try {
      const dateObj = new Date(slip.month + '-01');
      monthUpper = dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase();
    } catch {
      monthUpper = slip.month.toUpperCase();
    }
  }

  const grossSalary = Math.round(Number(slip.grossSalary) || 0);
  const totalDeductions = Math.round(Number(slip.totalDeductions) || 0);
  const netSalary = Math.round(Number(slip.netSalary) || 0);
  const netSalaryWords = numberToWords(netSalary);

  // Attendance metrics
  const totalDaysInMonth = Number(metadata.totalDays || metadata.monthsDays || 30);
  const lopDays = Number(slip.lopDays ?? metadata.absentDays ?? metadata.lopDays ?? 0);
  const paidWorkingDays = Number(slip.paidDays ?? metadata.workingDays ?? (totalDaysInMonth - lopDays));
  const netDaysWorked = Number(metadata.netDaysWorked ?? paidWorkingDays);

  const overtimeDays = Number(metadata.overtimeDays || 0);
  const overtimeSalary = Number(metadata.overtimeSalary || 0);

  // If overtimeSalary exists and not in earnings breakdown, include it
  if (overtimeSalary > 0 && !earnings['Overtime Salary'] && !earnings['Overtime']) {
    earnings['Overtime Salary'] = overtimeSalary;
  }

  // Advance / Loan deduction
  const advanceDeduction = Math.round(
    Number(deductions['Salary Advance'] || deductions['Advance'] || deductions['Loan Recovery'] || deductions['Loan'] || 0)
  );

  // Pro-rata un-prorated gross calculation estimation
  const unproratedGross =
    lopDays > 0 && paidWorkingDays > 0
      ? Math.round((grossSalary / paidWorkingDays) * totalDaysInMonth)
      : grossSalary;
  const lopDeductionAmount = Math.max(0, unproratedGross - grossSalary);

  // Suggested PDF filename formatted with employee name and month
  const employeeFullName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim() || 'Employee';
  const cleanEmpName = employeeFullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const empCode = employee.employeeCode ? `${employee.employeeCode}_` : '';
  const monthClean = (slip.month || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const pdfFileName = `${cleanEmpName}_${empCode}Salary_Slip_${monthClean}`.replace(/_+/g, '_');

  const printContainerRef = useRef<HTMLDivElement>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Set document.title while modal is open so browser's native print dialog automatically suggests employee name
  useEffect(() => {
    const originalTitle = document.title;
    document.title = pdfFileName;
    return () => {
      document.title = originalTitle;
    };
  }, [pdfFileName]);

  const handlePrint = () => {
    const originalTitle = document.title;
    document.title = pdfFileName;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1500);
  };

  const handleDownloadPdf = async () => {
    if (!printContainerRef.current) return;
    setDownloadingPdf(true);
    try {
      const element = printContainerRef.current;
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, Math.min(pdfHeight, pdf.internal.pageSize.getHeight()));
      pdf.save(`${pdfFileName}.pdf`);
    } catch (err) {
      console.error('Direct PDF export error, falling back to print dialog:', err);
      handlePrint();
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:static print:block overflow-y-auto"
      onClick={onClose}
    >
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm 8mm;
          }
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
          .print-a4-page {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          .page-break-avoid {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Main Dialog Container */}
      <div
        className="bg-white text-black w-full max-w-[210mm] p-4 sm:p-6 shadow-2xl print:shadow-none print-a4-page print:p-0 mx-auto my-auto print:my-0 rounded-xl print:rounded-none relative font-sans leading-tight text-[10.5px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden in print) */}
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 no-print">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-primary-600" />
            <span className="font-bold text-sm text-slate-800">
              Salary Slip — {monthUpper} ({employee.firstName} {employee.lastName})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg font-semibold text-xs shadow-sm transition-colors cursor-pointer"
              title="Download PDF directly with employee name"
            >
              {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {downloadingPdf ? 'Exporting...' : 'Download PDF'}
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════════════════════
            PRINTABLE 2-HALF A4 DOCUMENT (BORDER ENCLOSING BOTH HALVES)
           ════════════════════════════════════════════════════════════════════════ */}
        <div ref={printContainerRef} className="border-[1.5px] border-black bg-white text-black page-break-avoid">
          
          {/* ════════════════════════════════════════════════════════════════════
              PART 1: FORMAL SALARY SLIP (TOP HALF OF A4)
             ════════════════════════════════════════════════════════════════════ */}
          <div className="border-b-[1.5px] border-black">
            
            {/* Header: Company Brand Logo (Left) + Company Name & Registered Billing Address (Right) */}
            <div className="flex items-center justify-between p-3 gap-4 border-b border-black">
              <div className="flex items-center gap-3">
                <div className="w-24 h-14 flex items-center justify-center p-1 bg-white">
                  <img
                    src={companyLogo}
                    alt={companyName}
                    onError={(e: any) => {
                      e.target.onerror = null;
                      e.target.src = '/favicon.png';
                    }}
                    className="max-h-14 max-w-[130px] object-contain"
                  />
                </div>
              </div>
              <div className="text-right flex-1 max-w-[75%]">
                <h1 className="text-sm sm:text-base font-black uppercase tracking-wide text-black leading-tight">
                  {companyName}
                </h1>
                <p className="text-[10px] font-medium text-slate-800 whitespace-pre-line mt-0.5 leading-snug">
                  {officeAddress}
                </p>
                {(office.gstin || company.gstin || office.panNumber || company.panNumber) && (
                  <p className="text-[9.5px] font-bold text-slate-900 mt-0.5">
                    {(office.gstin || company.gstin) ? `GSTIN: ${office.gstin || company.gstin}` : ''}
                    {(office.gstin || company.gstin) && (office.panNumber || company.panNumber) ? ' | ' : ''}
                    {(office.panNumber || company.panNumber) ? `PAN: ${office.panNumber || company.panNumber}` : ''}
                  </p>
                )}
              </div>
            </div>

            {/* Title Bar: Centered Payslip Month */}
            <div className="text-center py-1.5 border-b border-black font-extrabold text-[11px] uppercase tracking-wider text-black bg-slate-50">
              PAYSLIP FOR THE MONTH OF {monthUpper}
            </div>

            {/* Employee Information Table (3-column label/value pairs with solid black borders) */}
            <table className="w-full border-collapse text-[10px] border-b border-black">
              <tbody>
                <tr className="border-b border-black">
                  <td className="w-[14%] p-1.5 font-bold bg-slate-100 border-r border-black">Emp Code</td>
                  <td className="w-[19%] p-1.5 font-semibold border-r border-black">{employee.employeeCode || '—'}</td>
                  <td className="w-[14%] p-1.5 font-bold bg-slate-100 border-r border-black">Emp Name</td>
                  <td className="w-[20%] p-1.5 font-bold border-r border-black uppercase">{employee.firstName} {employee.lastName}</td>
                  <td className="w-[14%] p-1.5 font-bold bg-slate-100 border-r border-black">PF No.</td>
                  <td className="w-[19%] p-1.5 font-mono">{employee.pfNumber || '—'}</td>
                </tr>
                <tr className="border-b border-black">
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Department</td>
                  <td className="p-1.5 border-r border-black">{employee.department?.name || '—'}</td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Cost Center</td>
                  <td className="p-1.5 border-r border-black font-mono">{office.code || employee.department?.name?.substring(0, 4).toUpperCase() || '505055'}</td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">ESI No.</td>
                  <td className="p-1.5 font-mono">{employee.esiNumber || '—'}</td>
                </tr>
                <tr className="border-b border-black">
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Location</td>
                  <td className="p-1.5 border-r border-black">{office.name || office.city || 'Head Office'}</td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Designation</td>
                  <td className="p-1.5 border-r border-black font-semibold uppercase">{employee.designation?.name || '—'}</td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Pan No.</td>
                  <td className="p-1.5 font-mono font-bold uppercase">{employee.panNumber || '—'}</td>
                </tr>
                <tr className="border-b border-black">
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Date of Birth</td>
                  <td className="p-1.5 border-r border-black">
                    {employee.dateOfBirth ? new Date(employee.dateOfBirth).toLocaleDateString('en-GB') : '—'}
                  </td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Bank A/c No</td>
                  <td className="p-1.5 border-r border-black font-mono font-semibold">{employee.bankAccountNumber || '—'}</td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">EPS / UAN No.</td>
                  <td className="p-1.5 font-mono">{employee.pfNumber || employee.aadharNumber || '—'}</td>
                </tr>
                <tr className="border-b border-black">
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Date of Joining</td>
                  <td className="p-1.5 border-r border-black">
                    {employee.joiningDate ? new Date(employee.joiningDate).toLocaleDateString('en-GB') : '—'}
                  </td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Bank / IFSC</td>
                  <td className="p-1.5 border-r border-black">
                    {employee.bankName || 'Bank'} {employee.bankIfsc ? `(${employee.bankIfsc})` : ''}
                  </td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Aadhar No.</td>
                  <td className="p-1.5 font-mono">{employee.aadharNumber || '—'}</td>
                </tr>
                <tr>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Tax Regime</td>
                  <td className="p-1.5 border-r border-black font-medium">New Tax Regime</td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Gender</td>
                  <td className="p-1.5 border-r border-black capitalize">
                    {employee.gender ? (String(employee.gender).toUpperCase() === 'MALE' ? 'M' : String(employee.gender).toUpperCase() === 'FEMALE' ? 'F' : String(employee.gender)) : '—'}
                  </td>
                  <td className="p-1.5 font-bold bg-slate-100 border-r border-black">Payment Mode</td>
                  <td className="p-1.5 font-medium">Bank Transfer (NEFT/RTGS)</td>
                </tr>
              </tbody>
            </table>

            {/* Earnings & Deductions Ledger Table */}
            <table className="w-full border-collapse text-[10px] border-b border-black">
              <thead>
                <tr className="bg-slate-100 font-extrabold border-b border-black text-black">
                  <th className="w-[32%] p-1.5 text-left border-r border-black">Earnings</th>
                  <th className="w-[18%] p-1.5 text-right border-r border-black">Amount (₹)</th>
                  <th className="w-[32%] p-1.5 text-left border-r border-black">Deductions</th>
                  <th className="w-[18%] p-1.5 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const earnEntries = Object.entries(earnings);
                  const dedEntries = Object.entries(deductions);
                  const maxRows = Math.max(earnEntries.length, dedEntries.length, 3);
                  const rows = [];

                  for (let i = 0; i < maxRows; i++) {
                    const [earnKey, earnVal] = earnEntries[i] || ['', ''];
                    const [dedKey, dedVal] = dedEntries[i] || ['', ''];

                    rows.push(
                      <tr key={i} className="border-b border-slate-200 last:border-b-0">
                        {/* Earning Particulars */}
                        <td className="p-1.5 border-r border-black font-medium">
                          {earnKey || ''}
                        </td>
                        <td className="p-1.5 border-r border-black text-right font-mono font-semibold">
                          {earnVal !== '' ? Math.round(Number(earnVal) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                        </td>

                        {/* Deduction Particulars */}
                        <td className="p-1.5 border-r border-black font-medium">
                          {dedKey || ''}
                        </td>
                        <td className="p-1.5 text-right font-mono font-semibold">
                          {dedVal !== '' ? Math.round(Number(dedVal) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
                        </td>
                      </tr>
                    );
                  }
                  return rows;
                })()}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-extrabold border-t border-black text-black">
                  <td className="p-1.5 text-left border-r border-black uppercase font-black">Total Earnings</td>
                  <td className="p-1.5 text-right border-r border-black font-mono font-black">
                    {grossSalary.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="p-1.5 text-left border-r border-black uppercase font-black">Total Deductions</td>
                  <td className="p-1.5 text-right font-mono font-black">
                    {totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Net Pay Bar */}
            <div className="border-b border-black p-2 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[10.5px]">
              <div className="font-bold">
                <span>Net Pay : </span>
                <span className="font-mono font-extrabold text-sm ml-1">
                  Rs. {netSalary.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="text-[10px] font-medium text-slate-800">
                <span className="font-bold">In Words : </span>
                <span>{netSalaryWords}</span>
              </div>
            </div>

            {/* Loan / Advance Table (Reference image layout) */}
            <table className="w-full border-collapse text-[9.5px] border-b border-black text-center">
              <thead>
                <tr className="bg-slate-100 font-bold border-b border-black">
                  <th className="p-1 border-r border-black w-[16%]">Loan Type</th>
                  <th className="p-1 border-r border-black w-[12%]">EMI</th>
                  <th className="p-1 border-r border-black w-[16%]">Loan Amount</th>
                  <th className="p-1 border-r border-black w-[16%]">Recovered Amount</th>
                  <th className="p-1 border-r border-black w-[16%]">Balance</th>
                  <th className="p-1 w-[24%]">For the Month (Principal | Interest)</th>
                </tr>
              </thead>
              <tbody>
                {advanceDeduction > 0 ? (
                  <tr>
                    <td className="p-1 border-r border-black font-medium">Salary Advance</td>
                    <td className="p-1 border-r border-black font-mono">₹{advanceDeduction.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    <td className="p-1 border-r border-black font-mono">₹{advanceDeduction.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    <td className="p-1 border-r border-black font-mono">₹{advanceDeduction.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    <td className="p-1 border-r border-black font-mono">₹0.00</td>
                    <td className="p-1 font-mono">Principal: ₹{advanceDeduction.toLocaleString('en-IN', { minimumFractionDigits: 2 })} | Interest: ₹0.00</td>
                  </tr>
                ) : (
                  <tr className="text-slate-600">
                    <td className="p-1 border-r border-black">NIL</td>
                    <td className="p-1 border-r border-black">—</td>
                    <td className="p-1 border-r border-black">—</td>
                    <td className="p-1 border-r border-black">—</td>
                    <td className="p-1 border-r border-black">—</td>
                    <td className="p-1 font-mono">Principal: — | Interest: —</td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Attendance & Days Summary Bar (Exact replica of reference image + Overtime Days) */}
            <table className="w-full border-collapse text-[10px] text-center">
              <thead>
                <tr className="bg-slate-100 font-bold border-b border-black">
                  <th className="p-1 border-r border-black w-[18%]">Days In Month</th>
                  <th className="p-1 border-r border-black w-[16%]">Arrear Days</th>
                  <th className="p-1 border-r border-black w-[16%]">LOP Days</th>
                  <th className="p-1 border-r border-black w-[16%]">Overtime Days</th>
                  <th className="p-1 border-r border-black w-[16%]">Overtime Pay</th>
                  <th className="p-1 w-[18%]">Net Days Worked</th>
                </tr>
              </thead>
              <tbody>
                <tr className="font-semibold">
                  <td className="p-1 border-r border-black">{totalDaysInMonth.toFixed(1)}</td>
                  <td className="p-1 border-r border-black">0.0</td>
                  <td className="p-1 border-r border-black text-rose-800">{lopDays.toFixed(1)}</td>
                  <td className="p-1 border-r border-black font-bold text-amber-800">{overtimeDays.toFixed(1)}</td>
                  <td className="p-1 border-r border-black font-mono font-bold">{overtimeSalary > 0 ? `₹${overtimeSalary.toLocaleString('en-IN')}` : '—'}</td>
                  <td className="p-1 font-black">{netDaysWorked.toFixed(1)}</td>
                </tr>
              </tbody>
            </table>

          </div>

          {/* ════════════════════════════════════════════════════════════════════
              PART 2: DETAILS CLARIFICATION AND BREAKDOWN OF ALL EARNINGS AND DEDUCTIONS
              (BOTTOM HALF OF A4 PAGE)
             ════════════════════════════════════════════════════════════════════ */}
          <div className="bg-white">
            
            {/* Cut / Perforation Divider Line */}
            <div className="flex items-center justify-center gap-2 py-1 px-4 bg-slate-50 border-b border-dashed border-black text-[9px] font-bold text-slate-600 uppercase tracking-widest">
              <Scissors className="w-3.5 h-3.5 text-slate-500" />
              <span>Part 2: Details Clarification & Breakdown of All Earnings & Deductions</span>
              <Scissors className="w-3.5 h-3.5 text-slate-500 transform rotate-180" />
            </div>

            {/* Sub-Header Title */}
            <div className="text-center py-1.5 border-b border-black font-extrabold text-[10.5px] uppercase tracking-wider text-black bg-slate-100">
              Salary Computation, Statutory Compliance & Attendance Reconciliation
            </div>

            {/* 2-Column Calculation & Statutory Clarification Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-black border-b border-black text-[9.5px]">
              
              {/* Left Column: Earnings Breakdown & Pro-Rata Math */}
              <div className="p-2.5 flex flex-col justify-between">
                <div>
                  <h3 className="font-black uppercase text-[10px] text-black pb-1 mb-2 border-b border-slate-300 flex items-center justify-between">
                    <span>1. Earnings Computation & Pro-Rata Math</span>
                    <span className="text-[9px] font-semibold text-slate-600">Attendance Based</span>
                  </h3>

                  <div className="space-y-1.5">
                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <span className="font-medium text-slate-700">Total Calendar Month Days:</span>
                      <span className="font-mono font-bold">{totalDaysInMonth} Days</span>
                    </div>
                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <span className="font-medium text-slate-700">Attended / Net Paid Days:</span>
                      <span className="font-mono font-bold text-emerald-800">{paidWorkingDays} Days</span>
                    </div>
                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <span className="font-medium text-slate-700">Loss of Pay (LOP) / Absent Days:</span>
                      <span className="font-mono font-bold text-rose-800">{lopDays} Days</span>
                    </div>
                    {overtimeDays > 0 && (
                      <div className="flex justify-between py-0.5 border-b border-slate-200">
                        <span className="font-medium text-slate-700">Overtime / Off-Day Work ({overtimeDays} Day{overtimeDays > 1 ? 's' : ''}):</span>
                        <span className="font-mono font-bold text-amber-700">+₹{overtimeSalary.toLocaleString('en-IN')}</span>
                      </div>
                    )}

                    {/* Pro-Rata Formula Box */}
                    <div className="p-1.5 bg-slate-50 border border-slate-300 rounded text-[9px] leading-relaxed mt-2">
                      <div className="font-bold text-black mb-0.5">Computation Formula:</div>
                      <div>
                        <code>Standard Earning = (Base Rate ÷ {totalDaysInMonth} Days) × {paidWorkingDays} Days</code>
                        {overtimeSalary > 0 && <div><code>+ Overtime Salary ({overtimeDays} Off-Days Worked) = ₹{overtimeSalary.toLocaleString('en-IN')}</code></div>}
                      </div>
                      {lopDays > 0 ? (
                        <div className="mt-1 text-amber-900 font-medium">
                          • <strong>Notice:</strong> Loss of Pay deduction of {lopDays} day(s) was applied based on attendance logs. Pro-rata deduction of approx ₹{lopDeductionAmount.toLocaleString('en-IN')} was adjusted.
                        </div>
                      ) : (
                        <div className="mt-1 text-emerald-900 font-medium">
                          • <strong>Full Attendance:</strong> Complete monthly structured components disbursed without attendance deductions ({totalDaysInMonth}/{totalDaysInMonth} days).
                        </div>
                      )}
                      {overtimeDays > 0 && (
                        <div className="mt-1 text-amber-900 font-medium">
                          • <strong>Overtime Credited:</strong> Employee attended {overtimeDays} day(s) on scheduled Sunday/Holidays. Overtime pay of ₹{overtimeSalary.toLocaleString('en-IN')} credited in full.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-2 pt-1.5 border-t border-slate-300 flex justify-between font-bold text-[10px]">
                  <span>Gross Earnings Payable:</span>
                  <span className="font-mono text-emerald-800">₹{grossSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              {/* Right Column: Deductions & Statutory Compliance Breakdown */}
              <div className="p-2.5 flex flex-col justify-between">
                <div>
                  <h3 className="font-black uppercase text-[10px] text-black pb-1 mb-2 border-b border-slate-300 flex items-center justify-between">
                    <span>2. Deductions & Statutory Compliance</span>
                    <span className="text-[9px] font-semibold text-slate-600">Statutory / Loan</span>
                  </h3>

                  <div className="space-y-1.5">
                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <div>
                        <span className="font-medium text-slate-800">Provident Fund (EPF & EPS):</span>
                        <div className="text-[8.5px] text-slate-500">12% Employee + 12% Employer Match</div>
                      </div>
                      <span className="font-mono font-bold">
                        {deductions['Provident Fund'] || deductions['PF']
                          ? `₹${Number(deductions['Provident Fund'] || deductions['PF']).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : 'Not applicable / 0.00'}
                      </span>
                    </div>

                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <div>
                        <span className="font-medium text-slate-800">ESIC Contribution:</span>
                        <div className="text-[8.5px] text-slate-500">0.75% Employee + 3.25% Employer</div>
                      </div>
                      <span className="font-mono font-bold">
                        {deductions['ESIC'] || deductions['ESI']
                          ? `₹${Number(deductions['ESIC'] || deductions['ESI']).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : 'Not applicable / 0.00'}
                      </span>
                    </div>

                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <div>
                        <span className="font-medium text-slate-800">Professional Tax (PT) & TDS:</span>
                        <div className="text-[8.5px] text-slate-500">State PT schedule & Sec 192 withholding</div>
                      </div>
                      <span className="font-mono font-bold">
                        {deductions['Professional Tax'] || deductions['PT'] || deductions['TDS'] || deductions['Income Tax']
                          ? `₹${(Number(deductions['Professional Tax'] || deductions['PT'] || 0) + Number(deductions['TDS'] || deductions['Income Tax'] || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : '0.00'}
                      </span>
                    </div>

                    <div className="flex justify-between py-0.5 border-b border-slate-200">
                      <div>
                        <span className="font-medium text-slate-800">Salary Advance / Recovery:</span>
                        <div className="text-[8.5px] text-slate-500">Disbursed advance recovery this cycle</div>
                      </div>
                      <span className="font-mono font-bold text-rose-800">
                        {advanceDeduction > 0
                          ? `₹${advanceDeduction.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : 'None / 0.00'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-2 pt-1.5 border-t border-slate-300 flex justify-between font-bold text-[10px]">
                  <span>Total Deductions Applied:</span>
                  <span className="font-mono text-rose-800">₹{totalDeductions.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

            </div>

            {/* Bank Disbursal Settlement Details Box */}
            <div className="p-2 border-b border-black bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[9.5px]">
              <div>
                <span className="font-bold text-black">Disbursement Method: </span>
                <span className="text-slate-800">
                  Electronic Bank Transfer (NEFT/RTGS) to {employee.bankName || 'Bank'} A/c {employee.bankAccountNumber || 'on file'}
                  {employee.bankIfsc ? ` (IFSC: ${employee.bankIfsc})` : ''}
                </span>
              </div>
              <div className="font-mono font-bold text-black">
                Net Disbursed: ₹{netSalary.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>

            {/* Signatures & Authorization Block */}
            <div className="p-3 grid grid-cols-2 gap-8 text-center text-[10px] border-b border-black">
              <div>
                <div className="h-9 flex items-end justify-center text-slate-400 font-cursive text-[10px]">
                  {/* Space for physical signature / acknowledgement */}
                </div>
                <div className="border-t border-black pt-1 font-bold text-black">
                  Employee Signature
                </div>
                <div className="text-[8.5px] text-slate-600 mt-0.5">
                  ({employee.firstName} {employee.lastName} — {employee.employeeCode || 'Emp'})
                </div>
              </div>

              <div>
                <div className="h-9 flex items-end justify-center font-bold text-[10px] text-black">
                  For {companyName}
                </div>
                <div className="border-t border-black pt-1 font-bold text-black">
                  Authorised Signatory
                </div>
                <div className="text-[8.5px] text-slate-600 mt-0.5">
                  Human Resources & Payroll Administration
                </div>
              </div>
            </div>

            {/* Footer Disclaimer (Exact quote from reference image) */}
            <div className="py-1.5 text-center text-[9px] text-slate-700 font-medium">
              This is an auto-generated data and does not require any authentication.
            </div>

          </div>

        </div>

        {/* Modal Bottom Actions (hidden in print) */}
        <div className="mt-3 flex items-center justify-end gap-3 no-print">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {downloadingPdf ? 'Exporting PDF...' : 'Download PDF'}
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print / Save as PDF
          </button>
        </div>

      </div>
    </div>
  );
}
