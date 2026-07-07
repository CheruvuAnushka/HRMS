import axios from 'axios';

const API_URL = 'http://localhost:4000/api';
const EMAIL = 'admin@shreekalyansolar.com';
const PASSWORD = 'password123';

let token = '';

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function isWeekend(date: Date) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

async function login() {
  const res = await axios.post(`${API_URL}/auth/login`, { email: EMAIL, password: PASSWORD });
  token = res.data.data.accessToken;
  console.log('✅ Logged in successfully.');
}

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import 'dotenv/config';

const prisma = new PrismaClient();

// Token generator for any user
function generateToken(userId: string, tenantId: string, email: string) {
  return jwt.sign(
    { userId, tenantId, email },
    process.env.JWT_ACCESS_SECRET || 'generate_a_very_long_secure_random_string_here_access',
    { expiresIn: '1d' }
  );
}

function getEmployeeApi(token: string) {
  const instance = axios.create({ baseURL: API_URL });
  instance.interceptors.request.use(config => {
    config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
  return instance;
}

async function run() {
  try {
    await login();

    // 1. Fetch Employees
    const empRes = await api.get('/employees');
    const employees = empRes.data.data;
    console.log(`✅ Fetched ${employees.length} employees.`);
    if (employees.length === 0) return;

    // 2. Structures
    let structure = (await api.get('/payroll/structures')).data.data.find((s: any) => s.name === 'Standard FY 2026');
    if (!structure) {
      structure = (await api.post('/payroll/structures', {
        name: 'Standard FY 2026', description: 'Test', components: [
          { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50, baseComponent: 'Gross', isStatutory: true },
          { name: 'PF', type: 'deduction', calcType: 'percentage', value: 12, baseComponent: 'Basic', isStatutory: true }
        ]
      })).data.data;
      console.log('✅ Created Salary Structure via POST');
      
      // Test PUT (edit structure)
      await api.put(`/payroll/structures/${structure.id}`, {
        name: 'Standard FY 2026', description: 'Updated Test', components: structure.components, isActive: true
      });
      console.log('✅ Tested PUT Salary Structure');
    }

    // 3. Assignments
    const assignments = (await api.get('/payroll/assignments')).data.data;
    for (const emp of employees) {
      if (!assignments.some((a: any) => a.employeeId === emp.id)) {
         await api.post('/payroll/assignments', {
           employeeId: emp.id, salaryStructureId: structure.id, baseSalary: 60000, effectiveFrom: '2026-01-01'
         });
      }
    }
    console.log('✅ Tested Salary Assignments');

    // 4. Shift Setup
    const shifts = (await api.get('/attendance/shifts')).data.data;
    let shift = shifts.find((s: any) => s.name === 'General Shift');
    if (!shift) {
      shift = (await api.post('/attendance/shifts', {
        name: 'General Shift', startTime: '09:00', endTime: '18:00', graceTimeMinutes: 15, halfDayThresholdHours: 4
      })).data.data;
      console.log('✅ Created Shift via POST');
      await api.put(`/attendance/shifts/${shift.id}`, { graceTimeMinutes: 20 });
      console.log('✅ Tested PUT Shift');
    }

    // 5. Leave Types
    const leaveTypes = (await api.get('/leave/types')).data.data;
    let sickLeave = leaveTypes.find((l: any) => l.name === 'Sick Leave');
    if (!sickLeave) {
      sickLeave = (await api.post('/leave/types', {
        name: 'Sick Leave', description: 'Sick Leave', isPaid: true, defaultDays: 12
      })).data.data;
      console.log('✅ Created Leave Type via POST');
      await api.put(`/leave/types/${sickLeave.id}`, { description: 'Updated Sick Leave' });
      console.log('✅ Tested PUT Leave Type');
    }

    // Allocate Leaves
    for (const emp of employees) {
       try {
         await api.post('/leave/allocations', {
           employeeId: emp.id, leaveTypeId: sickLeave.id, allocatedDays: 12, validFrom: '2026-01-01', validTo: '2026-12-31'
         });
       } catch (e) {} // ignore if already allocated
    }

    // 6. Injection for June & July
    for (let m = 6; m <= 7; m++) {
      const year = 2026;
      const days = getDaysInMonth(year, m);
      console.log(`\nInjecting data for ${year}-${String(m).padStart(2, '0')}...`);

      for (let i = 0; i < employees.length; i++) {
        const emp = employees[i];
        const scenario = i % 4; // 0: Perfect, 1: LOP, 2: Leave, 3: Missing Punch

        const empUser = await prisma.user.findFirst({ where: { id: emp.userId } });
        if (!empUser) continue;
        const empToken = generateToken(empUser.id, empUser.tenantId, empUser.email);
        const empApi = getEmployeeApi(empToken);

        if (scenario === 2 && m === 6) {
          // POST Leave Application (Employee)
          const leaveRes = await empApi.post('/leave/applications', {
            leaveTypeId: sickLeave.id, startDate: '2026-06-15', endDate: '2026-06-16', reason: 'Fever', leaveUnit: 'FULL_DAY', totalDays: 2
          });
          console.log('✅ Tested POST Leave Application as Employee');
          // PUT Leave Status (Admin)
          await api.put(`/leave/applications/${leaveRes.data.data.id}/status`, {
            status: 'HR_APPROVED', remarks: 'Approved by Admin'
          });
          console.log('✅ Tested PUT Leave Status as Admin');
        }

        if (scenario === 3 && m === 6) {
           // POST Attendance Request (Employee)
           const reqRes = await empApi.post('/attendance/requests', {
             date: '2026-06-20', requestType: 'MISSED_PUNCH', requestedStatus: 'PRESENT', reason: 'Forgot to punch in', checkInTime: '2026-06-20T09:00:00Z', checkOutTime: '2026-06-20T18:00:00Z'
           });
           console.log('✅ Tested POST Attendance Request as Employee');
           
           // GET My Requests (Employee)
           await empApi.get('/attendance/requests/my');
           console.log('✅ Tested GET My Attendance Requests');

           // PUT Request Status (Admin)
           await api.put(`/attendance/requests/${reqRes.data.data.id}/status`, {
             status: 'APPROVED', remarks: 'Okay'
           });
           console.log('✅ Tested PUT Attendance Request Status as Admin');
        }

        // Daily Check-ins
        for (let d = 1; d <= days; d++) {
          const dateObj = new Date(year, m - 1, d);
          if (isWeekend(dateObj)) continue;
          
          if (scenario === 1 && (d === 10 || d === 11)) continue; // LOP
          if (scenario === 2 && m === 6 && (d === 15 || d === 16)) continue; // On Leave
          if (scenario === 3 && m === 6 && d === 20) continue; // Missed punch unapproved

          const dateStr = dateObj.toISOString().split('T')[0];
          const checkInTime = `${dateStr}T09:00:00Z`;
          const checkOutTime = `${dateStr}T18:00:00Z`;

          // POST Attendance Request to inject past attendance (Employee)
          const reqRes = await empApi.post('/attendance/requests', {
            date: dateStr, requestType: 'MISSED_PUNCH', requestedStatus: 'PRESENT', reason: 'Daily Injection', checkInTime, checkOutTime
          });
          
          // PUT Request Status (Admin)
          await api.put(`/attendance/requests/${reqRes.data.data.id}/status`, {
            status: 'HR_APPROVED', remarks: 'Approved'
          });
        }
      }
    }
    console.log('✅ Injected all Attendance, Leaves, and Requests.');

    // Process Payroll for June
    try {
      await api.post('/payroll/runs/process', { month: '2026-06' });
      console.log('✅ Processed Payroll for 2026-06.');
    } catch (e: any) {
      console.log('ℹ️ Payroll 2026-06:', e.response?.data?.message || e.message);
    }
    
    // Process Payroll for July
    try {
      await api.post('/payroll/runs/process', { month: '2026-07' });
      console.log('✅ Processed Payroll for 2026-07.');
    } catch (e: any) {
      console.log('ℹ️ Payroll 2026-07:', e.response?.data?.message || e.message);
    }

  } catch (err: any) {
    console.error('❌ Error:', err.response?.data || err.message);
  }
}

run();
