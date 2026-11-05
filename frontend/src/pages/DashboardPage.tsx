import * as XLSX from 'xlsx';
import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useFilterStore } from '../stores/filterStore';
import api from '../services/api';
import { CalendarDays, TrendingUp, Download, Wallet, CreditCard, UserCheck, MapPin, Briefcase } from 'lucide-react';
import CheckInWidget from '../components/attendance/CheckInWidget';
import PersonalStatsWidget from '../components/dashboard/PersonalStatsWidget';
import StatusCard from '../components/dashboard/StatusCard';
import RatingWindowBanner from '../components/ratings/RatingWindowBanner';
import { useNavigate } from 'react-router-dom';
import { getMonthDateRange, getLocalDateStr, formatDisplayTime } from '../utils/date';

// Format a number as Indian currency (e.g. 3564903.75 → ₹35,64,904)
const formatINR = (value?: number) => {
  if (value === undefined || value === null) return '₹0';
  return '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 });
};

const formatExcelDate = (dateStr: string | Date | null) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

interface DashboardStats {
  employees: { total: number };
  attendance: {
    total: number; present: number; absent: number; late: number; avgDailyAttendance: number;
    today: { total: number; present: number; absent: number; late: number; onLeave?: number; isHoliday?: boolean; holidayName?: string };
  };
  leaves: { total: number; pending: number; approved: number; rejected: number };
  expenses: { total: number; pending: number; approved: number; totalPayout: number; pendingPayout?: number };
  travelRequests: { total: number; pending: number; approved: number; rejected: number; totalPayout?: number; pendingPayout?: number; approvedPayout?: number };
  travelLogs: {
    total: number;
    pending: number; pendingKm?: number; pendingCost?: number;
    approved: number; approvedKm?: number; approvedCost?: number;
    rejected: number; rejectedKm?: number; rejectedCost?: number;
    totalKm: number; totalCost: number;
  };
  payroll: {
    runs: number;
    totalGross: number;
    totalNet: number;
    totalDeductions: number;
    isMtdAccrual?: boolean;
    isDailySalary?: boolean;
    calculatedDays?: number;
    totalMonthDays?: number;
  };
  upcomingHolidays: { name: string; date: string }[];
  userLeaveBalances?: {
    id: string;
    allocated: number;
    used: number;
    balance: number;
    leaveType: { name: string; code: string; isCompOff: boolean };
  }[];
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { companyId: globalCompanyId, officeId: globalOfficeId, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeFilter, setTimeFilter] = useState('custom_month');
  const [customMonth, setCustomMonth] = useState(globalMonth);
  const [companyId, setCompanyId] = useState(globalCompanyId);
  const [officeId, setOfficeId] = useState(globalOfficeId);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [attendanceViewMode, setAttendanceViewMode] = useState<'daily' | 'monthly'>('monthly');

  // Sync local filter changes back to global store
  useEffect(() => { setGlobalFilters({ companyId, officeId, customMonth }); }, [companyId, officeId, customMonth]);

  useEffect(() => {
    const currentMonthStr = getLocalDateStr().slice(0, 7);
    if (customMonth && customMonth !== currentMonthStr) {
      setAttendanceDate(`${customMonth}-01`);
    } else {
      setAttendanceDate(getLocalDateStr());
    }
  }, [customMonth]);

  const isAdminLevel = user?.roles?.some((r: any) => r.isSuperHR || r.name === 'HR Manager' || r.name === 'Admin' || r.name === 'CEO' || r.scope === 'TENANT' || r.scope === 'COMPANY');

  const handleExport = async () => {
    try {
      setLoading(true);
      const filterParams: any = {};
      if (companyId) filterParams.companyId = companyId;
      if (officeId) filterParams.officeId = officeId;

      // 1. Try server-side Excel export with complete formulas, styling, and 4 tabs
      try {
        const response = await api.get('/dashboard/export-monthly-summary-excel', {
          params: { month: customMonth, ...filterParams },
          responseType: 'blob'
        });

        const blob = new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `Monthly_Employee_Summary_${customMonth}.xlsx`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        return;
      } catch (serverErr) {
        console.warn('Server excel export failed, falling back to client-side build', serverErr);
      }

      // 2. Client-side fallback if server endpoint is unreachable
      const { startDate: monthStartDate, endDate: monthEndDate } = getMonthDateRange(customMonth);

      const summaryPromise = api.get('/dashboard/export-monthly-summary', {
        params: { month: customMonth, ...filterParams }
      }).then(res => res.data.data);

      const attPromise = api.get('/attendance', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 2000, ...filterParams } }).then(res => res.data.data).catch(() => []);
      const leavesPromise = api.get('/leave/applications', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000, ...filterParams } }).then(res => res.data.data).catch(() => []);
      const expensesPromise = api.get('/travel-expense/expense-claims', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000, ...filterParams } }).then(res => res.data.data).catch(() => []);
      const travelLogsPromise = api.get('/travel-logs/all', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000, ...filterParams } }).then(res => res.data.data).catch(() => []);

      const [summaryData, attendance, leaves, expenses, travelLogs] = await Promise.all([
        summaryPromise,
        attPromise,
        leavesPromise,
        expensesPromise,
        travelLogsPromise
      ]);

      const records = summaryData?.records || [];
      const wb = XLSX.utils.book_new();
      const daysInMonth = summaryData?.daysInMonth || 30;

      // Sheet 1: Master Monthly Employee Summary (Exact 39 Columns matching client sheet)
      const headers = [
        'Sr. No.', 'Emp. ID.', 'Employee Name', 'Department', 'Designation', 'Working Office',
        'DOB', 'DOJ', 'Address', 'PF Number', 'ESI Number', 'Account No', 'IFSC Code', 'KM Rate (₹)',
        'Gross Salary (₹)', 'Basic (₹)', 'HRA (₹)', 'Conveyance (₹)',
        'Total Month Days', 'Sunday & Holidays', 'Working Day', 'Actual Present Days',
        'Salary Calculation Days', 'Earned Gross Salary (₹)', 'Basic (₹)', 'HRA (₹)', 'Conveyance (₹)',
        'Deductions PF (₹)', 'Deduction ESI (₹)', 'Total Earned Salary (₹)',
        'Approved (KM)', 'KM Amount (₹)', 'Travel Amount Approved (₹)', 'Expense Claims Amount Approved (₹)',
        'Total Payment (₹)', 'Advance Deduction (₹)', 'Final Bank Transfer (₹)', 'Advance Received (₹)', 'Balance Advance Next Month'
      ];

      const dataRows = records.map((r: any, index: number) => {
        return [
          index + 1,
          r.employeeCode || 'N/A',
          r.employeeName,
          r.department || 'N/A',
          r.designation || 'N/A',
          r.office || 'N/A',
          r.dob || 'N/A',
          r.doj || 'N/A',
          r.address || 'N/A',
          r.pfNumber || 'N/A',
          r.esiNumber || 'N/A',
          r.accountNo || 'N/A',
          r.ifscCode || 'N/A',
          r.perKmRate || 0,
          Math.round(Number(r.baseSalary) || 0),
          r.contractualBasic != null ? r.contractualBasic : Math.round((Number(r.baseSalary) || 0) * 0.50),
          r.contractualHra != null ? r.contractualHra : Math.round((Number(r.baseSalary) || 0) * 0.35),
          r.contractualConveyance != null ? r.contractualConveyance : Math.round((Number(r.baseSalary) || 0) * 0.15),
          daysInMonth,
          r.sundayAndHolidays || 0,
          r.workingDaysInMonth || Math.max(0, daysInMonth - (r.sundayAndHolidays || 0)),
          r.actualPresentDays != null ? r.actualPresentDays : r.presentDays || 0,
          r.salaryCalculationDays || ((r.sundayAndHolidays || 0) + (r.actualPresentDays != null ? r.actualPresentDays : r.presentDays || 0)),
          r.earnedGrossSalary != null ? r.earnedGrossSalary : Math.round(Number(r.grossSalary) || 0),
          r.earnedBasic != null ? r.earnedBasic : Math.round((r.earnedGrossSalary || 0) * 0.5),
          r.earnedHra != null ? r.earnedHra : Math.round((r.earnedGrossSalary || 0) * 0.35),
          r.earnedConveyance != null ? r.earnedConveyance : Math.round((r.earnedGrossSalary || 0) * 0.15),
          r.pfDeduction != null ? r.pfDeduction : (r.deductionsBreakdown?.['PF'] || 0),
          r.esiDeduction != null ? r.esiDeduction : (r.deductionsBreakdown?.['ESI'] || 0),
          r.totalEarnedSalary != null ? r.totalEarnedSalary : Math.round(Number(r.netSalary) || 0),
          Math.round((Number(r.travelKmApproved) || 0) * 100) / 100,
          Math.round(Number(r.kmAmount || r.travelAmountApproved) || 0),
          Math.round(Number(r.travelAmountApproved) || 0),
          Math.round(Number(r.expenseClaimsApproved) || 0),
          r.totalPayment != null ? r.totalPayment : 0,
          Math.round(Number(r.advanceDeduction || r.advanceReverted) || 0),
          r.finalBankTransfer != null ? r.finalBankTransfer : 0,
          Math.round(Number(r.advanceReceived || r.advanceTaken) || 0),
          r.balanceAdvanceNextMonth != null ? r.balanceAdvanceNextMonth : 0
        ];
      });

      const summarySheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Monthly Summary');

      // Sheet 2: Attendance Details
      if (Array.isArray(attendance) && attendance.length > 0) {
        const attData = attendance.map((a: any) => ({
          'Date': formatExcelDate(a.date),
          'Employee': `${a.employee?.firstName || ''} ${a.employee?.lastName || ''}`.trim(),
          'Status': a.status,
          'Check In': a.checkInTime ? formatDisplayTime(a.checkInTime) : '',
          'Check Out': a.checkOutTime ? formatDisplayTime(a.checkOutTime) : '',
          'Hours': a.workingHours || '',
          'Remarks': a.remarks || ''
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attData), 'Attendance Details');
      }

      // Sheet 3: Leaves Details
      if (Array.isArray(leaves) && leaves.length > 0) {
        const leaveData = leaves.map((l: any) => ({
          'Employee': `${l.employee?.firstName || ''} ${l.employee?.lastName || ''}`.trim(),
          'Type': l.leaveType?.name || '',
          'Start Date': formatExcelDate(l.startDate),
          'End Date': formatExcelDate(l.endDate),
          'Days': l.totalDays || l.daysCount || 0,
          'Status': l.workflowStatus || l.status,
          'Reason': l.reason || ''
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(leaveData), 'Leaves Details');
      }

      // Sheet 4: Travel KM
      if (Array.isArray(travelLogs) && travelLogs.length > 0) {
        const tlData = travelLogs.map((l: any) => ({
          'Employee': `${l.employee?.firstName || ''} ${l.employee?.lastName || ''}`.trim(),
          'Date': formatExcelDate(l.date),
          'From': l.fromLocation || '',
          'To': l.toLocation || '',
          'Distance (km)': l.totalKm || l.distanceKm || 0,
          'Status': l.workflowStatus || l.status
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tlData), 'Travel KM');
      }

      // Sheet 5: Expense Claims
      if (Array.isArray(expenses) && expenses.length > 0) {
        const expData = expenses.map((e: any) => ({
          'Employee': `${e.employee?.firstName || ''} ${e.employee?.lastName || ''}`.trim(),
          'Title': e.title || '',
          'Total Amount (₹)': e.totalAmount || 0,
          'Approved Amount (₹)': e.approvedAmount || 0,
          'Status': e.workflowStatus || e.status
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expData), 'Expense Claims');
      }

      XLSX.writeFile(wb, `Monthly_Employee_Summary_${customMonth}.xlsx`);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export monthly summary data');
    } finally {
      setLoading(false);
    }
  };

  const [orgReady, setOrgReady] = useState(!isAdminLevel || !!globalCompanyId);

  useEffect(() => {
    if (isAdminLevel) {
      Promise.all([
        api.get('/org/companies').then(res => res.data.data || []).catch(() => []),
        api.get('/org/offices').then(res => res.data.data || []).catch(() => [])
      ]).then(([comps, offs]) => {
        setCompanies(comps);
        setOffices(offs);
        if (comps.length === 1 && !globalCompanyId) {
          setCompanyId(comps[0].id);
          const avail = offs.filter((o: any) => o.companyId === comps[0].id);
          if (avail.length === 1 && !globalOfficeId) {
            setOfficeId(avail[0].id);
          }
        }
        setOrgReady(true);
      });
    }
  }, [isAdminLevel, globalCompanyId, globalOfficeId]);

  // Auto-select office if only 1 office is available for the selected company
  useEffect(() => {
    if (!offices || offices.length === 0) return;
    const availableOffices = offices.filter(o => !companyId || o.companyId === companyId);
    if (availableOffices.length === 1) {
      setOfficeId(availableOffices[0].id);
    } else if (officeId && !availableOffices.some(o => o.id === officeId)) {
      setOfficeId('');
    }
  }, [companyId, offices]);
  const [attendanceDate, setAttendanceDate] = useState(() => {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  });
  const [attendanceModal, setAttendanceModal] = useState<{ title: string; status: string } | null>(null);
  const [leaveModal, setLeaveModal] = useState<{ title: string; type: string } | null>(null);
  const [expenseModal, setExpenseModal] = useState<{ title: string; type: string } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (user?.isDispatchOnly) {
      navigate('/dispatch/dashboard', { replace: true });
    }
  }, [user?.isDispatchOnly, navigate]);

  const effectiveTimeFilter = attendanceViewMode === 'daily' ? 'custom_date' : timeFilter;

  useEffect(() => {
    if (!orgReady) return;
    setLoading(true);
    api.get(`/dashboard/stats?timeFilter=${effectiveTimeFilter}&attendanceDate=${attendanceDate}&customMonth=${customMonth}&companyId=${companyId}&officeId=${officeId}`)
      .then((res) => setStats(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [orgReady, effectiveTimeFilter, customMonth, companyId, officeId, attendanceDate]);

  // Scoped Dashboard Title Logic
  let dashboardTitle = 'Dashboard';

  if (user) {
    const isSuper = user.roles?.some((r: any) => r.isSuperHR || r.scope === 'TENANT');
    const isCompany = user.roles?.some((r: any) => r.scope === 'COMPANY');
    const isOffice = user.roles?.some((r: any) => r.scope === 'OFFICE');

    if (!isSuper) {
      if (isCompany) {
        dashboardTitle = user.employee?.office?.company?.name
          ? `${user.employee.office.company.name} Dashboard`
          : 'Company Dashboard';
      } else if (isOffice) {
        dashboardTitle = user.employee?.office?.name
          ? `${user.employee.office.name} Dashboard`
          : 'Office Dashboard';
      }
    } else {
      dashboardTitle = user.tenantName ? `${user.tenantName}` : 'Global Dashboard';
    }
  }

  // Check user permissions

  const qString = `?companyId=${companyId}&officeId=${officeId}&timeFilter=${effectiveTimeFilter}&customMonth=${customMonth}${attendanceViewMode === 'daily' ? `&attendanceDate=${attendanceDate}` : ''}`;
  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Monthly Performance Rating Window Banner with Live Countdown */}
      <RatingWindowBanner />

      {/* Dynamic Scoped Header with Gradient */}
      <div className="relative overflow-hidden bg-gradient-to-r from-primary-600 via-primary-700 to-indigo-700 rounded-2xl p-5 sm:p-6 lg:p-7 text-white shadow-xl">
        {/* Background Pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-40 h-40 bg-white rounded-full -translate-x-20 -translate-y-20"></div>
          <div className="absolute bottom-0 right-0 w-60 h-60 bg-white rounded-full translate-x-30 translate-y-30"></div>
        </div>

        <div className="relative">
          {/* Top: Full-width Tenant Name & Welcome Greeting */}
          <div className="flex items-center space-x-3 sm:space-x-4 mb-4 sm:mb-5">
            {user?.profileImageUrl || user?.employee?.profileImageUrl ? (
              <img
                src={user.profileImageUrl || user.employee?.profileImageUrl}
                alt={`${user?.firstName} ${user?.lastName}`}
                className="w-10 h-10 sm:w-12 sm:h-12 flex-shrink-0 rounded-xl object-cover shadow-lg border-2 border-white/20"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                  (e.target as HTMLElement).nextElementSibling?.classList.remove('hidden');
                }}
              />
            ) : null}
            <div className={`w-10 h-10 sm:w-12 sm:h-12 flex-shrink-0 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-xl flex items-center justify-center shadow-lg ${user?.profileImageUrl || user?.employee?.profileImageUrl ? 'hidden' : ''}`}>
              <TrendingUp className="w-5 h-5 sm:w-7 sm:h-7 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-white break-words">
                {dashboardTitle}
              </h1>
              <p className="text-primary-100 text-xs sm:text-sm">
                Welcome back, {user?.firstName}
              </p>
            </div>
          </div>

          {/* Dedicated Filter & Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 sm:pb-5 border-b border-white/15">
            <div className="flex flex-wrap items-center gap-2">
              {isAdminLevel && (
                <>
                  <select
                    value={companyId}
                    onChange={(e) => { setCompanyId(e.target.value); setOfficeId(''); }}
                    className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                  >
                    <option value="" className="text-gray-900">All Companies</option>
                    {companies.map(c => <option key={c.id} value={c.id} className="text-gray-900">{c.name}</option>)}
                  </select>

                  <select
                    value={officeId}
                    onChange={(e) => setOfficeId(e.target.value)}
                    className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                  >
                    <option value="" className="text-gray-900">All Offices</option>
                    {offices.filter(o => !companyId || o.companyId === companyId).map(o => <option key={o.id} value={o.id} className="text-gray-900">{o.name}</option>)}
                  </select>
                </>
              )}

              <select
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value)}
                className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
              >
                <option value="all" className="text-gray-900">All Time</option>
                <option value="7days" className="text-gray-900">Last 7 Days</option>
                <option value="30days" className="text-gray-900">Last 30 Days</option>
                <option value="3months" className="text-gray-900">Last 3 Months</option>
                <option value="custom_month" className="text-gray-900">Select Month</option>
              </select>

              {timeFilter === 'custom_month' && (
                <input
                  type="month"
                  value={customMonth}
                  onChange={(e) => setCustomMonth(e.target.value)}
                  className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200 [color-scheme:dark]"
                />
              )}

              <div className="w-px h-8 bg-white/20 mx-1 hidden sm:block"></div>

              <div className="flex items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 text-sm font-medium shrink-0">
                  <button
                    type="button"
                    onClick={() => setAttendanceViewMode('daily')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${attendanceViewMode === 'daily'
                      ? 'bg-white text-primary-700 shadow-sm'
                      : 'text-white hover:bg-white/10'
                      }`}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttendanceViewMode('monthly')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${attendanceViewMode === 'monthly'
                      ? 'bg-white text-primary-700 shadow-sm'
                      : 'text-white hover:bg-white/10'
                      }`}
                  >
                    Monthly
                  </button>
                </div>
                {attendanceViewMode === 'daily' && (
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200 [color-scheme:dark]"
                  />
                )}
              </div>
            </div>

            <button
              className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm hover:bg-white/20 transition-all duration-200 flex items-center space-x-1.5"
              onClick={handleExport}
            >
              <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Export</span>
            </button>
          </div>

          {/* Quick Insights - 4 Transparent Cards with Breakdown */}
          {isAdminLevel && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 mt-5">
              {/* Card 1: Total Employees */}
              <div className="bg-white/10 hover:bg-white/[0.14] backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 shadow-lg transition-all duration-200 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-primary-100">Total Employees</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/15 flex items-center justify-center text-white">
                      <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {stats?.employees?.total || 0}
                  </p>
                </div>
                <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs text-primary-100">
                  <span>Active Workforce</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 font-medium text-[11px]">Active</span>
                </div>
              </div>

              {/* Card 2: Total Payouts (Expenses & Travel Requests breakdown) */}
              <div className="bg-white/10 hover:bg-white/[0.14] backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 shadow-lg transition-all duration-200 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-primary-100">Total Expense</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/15 flex items-center justify-center text-white">
                      <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {formatINR((stats?.expenses?.totalPayout || 0) + (stats?.travelRequests?.totalPayout || 0))}
                  </p>
                </div>
                <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] sm:text-xs text-primary-100">
                  <div className="flex items-center gap-1" title="Regular Expenses">
                    <span className="text-white/70">Exp:</span>
                    <span className="font-semibold text-white">{formatINR(stats?.expenses?.totalPayout)}</span>
                  </div>
                  <div className="h-3 w-px bg-white/20"></div>
                  <div className="flex items-center gap-1" title="Travel Requests/Advances">
                    <span className="text-white/70">Adv/Req:</span>
                    <span className="font-semibold text-white">{formatINR(stats?.travelRequests?.totalPayout)}</span>
                  </div>
                </div>
              </div>

              {/* Card 3: Total Travel Log (Approved KM & Amount) */}
              <div className="bg-white/10 hover:bg-white/[0.14] backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 shadow-lg transition-all duration-200 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-primary-100">Total Travel KM</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/15 flex items-center justify-center text-white">
                      <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {formatINR(stats?.travelLogs?.approvedCost || 0)}
                  </p>
                </div>
                <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] sm:text-xs text-primary-100">
                  <div className="flex items-center gap-1" title="Approved Travel KM">
                    <span className="text-white/70">Travelled:</span>
                    <span className="font-semibold text-white">{(stats?.travelLogs?.approvedKm || 0).toLocaleString()} km</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full bg-blue-400/20 text-blue-200 font-medium text-[11px]">
                    {stats?.travelLogs?.approved || 0} approved
                  </span>
                </div>
              </div>

              {/* Card 4: Total Gross Salary */}
              <div className="bg-white/10 hover:bg-white/[0.14] backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 shadow-lg transition-all duration-200 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-primary-100">
                      {attendanceViewMode === 'daily' || stats?.payroll?.isDailySalary
                        ? `Daily Gross (${formatExcelDate(attendanceDate)})`
                        : (stats?.payroll?.runs ? 'Total Gross (Payroll Run)' : 'Total Gross Salary')}
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/15 flex items-center justify-center text-white">
                      <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {formatINR(stats?.payroll?.totalGross)}
                  </p>
                </div>
                <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] sm:text-xs text-primary-100">
                  <div className="flex items-center gap-1" title="Net Salary">
                    <span className="text-white/70">Net:</span>
                    <span className="font-semibold text-emerald-300">{formatINR(stats?.payroll?.totalNet)}</span>
                  </div>
                  <div className="h-3 w-px bg-white/20"></div>
                  <div className="flex items-center gap-1" title="Total Deductions">
                    <span className="text-white/70">Ded:</span>
                    <span className="font-semibold text-rose-200">-{formatINR(stats?.payroll?.totalDeductions)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-40 bg-surface-card rounded-xl"></div>
          ))}
        </div>
      ) : (
        <>
          {/* Employee-Specific Widgets */}
          {user?.employee?.id && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-5 sm:mb-6">
              <div>
                <CheckInWidget />
              </div>
              <div>
                <PersonalStatsWidget />
              </div>
            </div>
          )}

          {/* Main Stats Grid */}
          {stats && (
            <div className="flex flex-col gap-5 sm:gap-6">
              {stats.attendance?.today?.isHoliday && attendanceDate === getLocalDateStr() && (
                <div className="bg-gradient-to-r from-emerald-400 to-teal-500 rounded-xl p-5 sm:p-6 text-white shadow-lg flex items-center justify-between animate-fade-in">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold mb-1 flex items-center gap-2">🎉 Today is a Holiday!</h2>
                    <p className="opacity-90 text-sm sm:text-base">{stats.attendance.today.holidayName} is being observed today. Enjoy the break!</p>
                  </div>
                  <CalendarDays size={42} className="opacity-80" />
                </div>
              )}
              {(() => {
                return null;
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {/* Attendance Card */}
                {(() => {
                  const isSingleEmployee = stats.employees.total === 1;
                  const isDailyView = attendanceViewMode === 'daily';
                  const isCurrentDay = attendanceDate === getLocalDateStr();

                  if (isSingleEmployee) {
                    if (isDailyView) {
                      let selfStatus = isCurrentDay ? 'Not Checked In' : 'Absent';
                      let selfColor = 'red';
                      if (stats.attendance.today.present > 0) { selfStatus = 'Present'; selfColor = 'green'; }
                      else if (stats.attendance.today.late > 0) { selfStatus = 'Late'; selfColor = 'yellow'; }
                      else if ((stats.attendance.today.onLeave || 0) > 0) { selfStatus = 'On Leave'; selfColor = 'indigo'; }

                      return (
                        <StatusCard
                          title="Attendance"
                          count={selfStatus}
                          color={selfColor as any}
                          icon={UserCheck}
                          onClick={() => navigate(`/attendance?tab=my-attendance&startDate=${attendanceDate}&endDate=${attendanceDate}`)}
                        />
                      );
                    } else {
                      return (
                        <StatusCard
                          title="Attendance"
                          count={stats.attendance.total || 0}
                          color="blue"
                          icon={UserCheck}
                          onClick={() => navigate(`/attendance${qString}&tab=my-records`)}
                          subLinks={[
                            { label: "Days Present", count: stats.attendance.present || 0, color: "green", onClick: () => navigate(`/attendance${qString}&tab=my-records&status=PRESENT`) },
                            { label: "Days Late", count: stats.attendance.late || 0, color: "yellow", onClick: () => navigate(`/attendance${qString}&tab=my-records&status=PRESENT`) },
                            { label: "Days Absent", count: stats.attendance.absent || 0, color: "red", onClick: () => navigate(`/attendance${qString}&tab=my-records&status=ABSENT`) },
                          ]}
                        />
                      );
                    }
                  }

                  // Multi-employee mode
                  if (isDailyView) {
                    return (
                      <StatusCard
                        title="Attendance"
                        count={stats.attendance.today.present}
                        total={isDailyView ? stats.employees.total : undefined}
                        color="blue"
                        icon={UserCheck}
                        onClick={() => navigate('/attendance' + qString)}
                        subLinks={[
                          { label: "Present", count: stats.attendance.today.present, color: "green", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=PRESENT&startDate=${attendanceDate}&endDate=${attendanceDate}`) },
                          { label: "Late", count: stats.attendance.today.late, color: "yellow", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=LATE&startDate=${attendanceDate}&endDate=${attendanceDate}`) },
                          { label: isCurrentDay ? "Not Checked In" : "Absent", count: stats.attendance.today.absent, color: "red", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=${isCurrentDay ? 'NOT_CHECKED_IN' : 'ABSENT'}&startDate=${attendanceDate}&endDate=${attendanceDate}`) },
                          { label: "On Leave", count: stats.attendance.today.onLeave || 0, color: "indigo", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=ON_LEAVE&startDate=${attendanceDate}&endDate=${attendanceDate}`) }
                        ]}
                      />
                    );
                  } else {
                    return (
                      <StatusCard
                        title="Attendance"
                        count={stats.attendance.present || 0}
                        total={isDailyView ? stats.employees.total : undefined}
                        color="blue"
                        icon={UserCheck}
                        onClick={() => navigate('/attendance' + qString + '&tab=all-records')}
                        subLinks={[
                          { label: "Total Presents", count: stats.attendance.present || 0, color: "green", onClick: () => navigate('/attendance' + qString + '&tab=all-records') },
                          { label: "Total Lates", count: stats.attendance.late || 0, color: "yellow", onClick: () => navigate('/attendance' + qString + '&tab=all-records') },
                          { label: "Total Absentees", count: stats.attendance.absent || 0, color: "red", onClick: () => navigate('/attendance' + qString + '&tab=all-records') },
                          { label: "Punches", count: stats.attendance.total || 0, color: "blue", onClick: () => navigate('/attendance' + qString + '&tab=all-records') }
                        ]}
                      />
                    );
                  }
                })()}

                <StatusCard
                  title="Leave Requests"
                  count={stats.leaves.total}
                  total={stats.leaves.total}
                  color="yellow"
                  icon={CalendarDays}
                  onClick={() => navigate('/leave' + qString + `&tab=${stats.employees.total === 1 ? 'my-applications' : 'all-applications'}`)}
                  subLinks={[
                    { label: "Pending", count: stats.leaves.pending, color: "yellow", onClick: () => navigate('/leave' + qString + `&tab=${stats.employees.total === 1 ? 'my-applications' : 'all-applications'}&status=PENDING`) },
                    { label: "Approved", count: stats.leaves.approved, color: "green", onClick: () => navigate('/leave' + qString + `&tab=${stats.employees.total === 1 ? 'my-applications' : 'all-applications'}&status=APPROVED`) },
                    { label: "Rejected", count: stats.leaves.rejected, color: "red", onClick: () => navigate('/leave' + qString + `&tab=${stats.employees.total === 1 ? 'my-applications' : 'all-applications'}&status=REJECTED`) }
                  ]}
                />

                <StatusCard
                  title="Expenses & Claims"
                  count={formatINR(stats.expenses.totalPayout || 0)}
                  total={`${stats.expenses.total} Requests`}
                  color="purple"
                  icon={CreditCard}
                  onClick={() => navigate('/expenses' + qString + `&tab=${stats.employees.total === 1 ? 'my-claims' : 'team-claims'}`)}
                  subLinks={[
                    { label: "Pending", count: `${formatINR(stats.expenses.pendingPayout || 0)} (${stats.expenses.pending})`, color: "yellow", onClick: () => navigate('/expenses' + qString + `&tab=${stats.employees.total === 1 ? 'my-claims' : 'team-claims'}&status=PENDING`) },
                    { label: "Approved", count: `${formatINR(stats.expenses.totalPayout || 0)} (${stats.expenses.approved})`, color: "green", onClick: () => navigate('/expenses' + qString + `&tab=${stats.employees.total === 1 ? 'my-claims' : 'team-claims'}&status=${stats.employees.total === 1 ? 'APPROVED' : 'HR_APPROVED'}`) }
                  ]}
                />

                <StatusCard
                  title="Travel Requests"
                  count={formatINR(stats.travelRequests.totalPayout || 0)}
                  total={`${stats.travelRequests.total} Requests`}
                  color="yellow"
                  icon={Briefcase}
                  onClick={() => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}`)}
                  subLinks={[
                    { label: "Pending", count: `${formatINR(stats.travelRequests.pendingPayout || 0)} (${stats.travelRequests.pending})`, color: "yellow", onClick: () => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}&status=PENDING`) },
                    { label: "Approved", count: `${formatINR(stats.travelRequests.approvedPayout || 0)} (${stats.travelRequests.approved})`, color: "green", onClick: () => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}&status=COMPLETED`) },
                  ]}
                />

                <StatusCard
                  title="Travel KM"
                  count={formatINR(stats.travelLogs.totalCost || 0)}
                  total={`${stats.travelLogs.totalKm || 0} km`}
                  color="blue"
                  icon={MapPin}
                  onClick={() => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}`)}
                  subLinks={[
                    { label: "Pending", count: `${formatINR(stats.travelLogs.pendingCost || 0)} (${stats.travelLogs.pending})`, color: "yellow", onClick: () => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}&status=SUBMITTED`) },
                    { label: "Approved", count: `${formatINR(stats.travelLogs.approvedCost || 0)} (${stats.travelLogs.approved})`, color: "green", onClick: () => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}&status=COMPLETED`) },
                  ]}
                />

                {user?.roles?.some((r: any) => r.name === 'Super Admin' || r.name === 'SuperAdmin' || (r.scope === 'TENANT' && !r.isSuperHR)) && stats?.payroll && (
                  <StatusCard
                    title={attendanceViewMode === 'daily' || stats.payroll.isDailySalary ? "Daily Payroll" : "Total Payroll"}
                    count={formatINR(stats.payroll.totalGross)}
                    total={
                      attendanceViewMode === 'daily' || stats.payroll.isDailySalary
                        ? `Day: ${formatExcelDate(attendanceDate)}`
                        : (stats.payroll.runs ?? 0) > 0
                          ? `${stats.payroll.runs} Run${stats.payroll.runs !== 1 ? 's' : ''} Processed`
                          : `Day ${stats.payroll.calculatedDays || 1} of ${stats.payroll.totalMonthDays || 30}`
                    }
                    color="indigo"
                    icon={Wallet}
                    subLinks={[
                      { label: "Net Earned", count: formatINR(stats.payroll.totalNet), color: "green" },
                      { label: "Deductions", count: formatINR(stats.payroll.totalDeductions), color: "red" },
                      { label: "Gross Pay", count: formatINR(stats.payroll.totalGross), color: "blue" }
                    ]}
                  />
                )}
              </div>
            </div>
          )}

          {/* Upcoming Holidays Section at the bottom */}
          {stats?.upcomingHolidays && stats.upcomingHolidays.length > 0 && (
            <div className="bg-surface-card border border-border rounded-xl p-6 shadow-sm hover:shadow-md transition-all">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-text-primary flex items-center gap-2">
                  <CalendarDays size={18} className="text-primary-500" /> Upcoming Holidays
                </h3>
                <span className="text-xs text-text-muted">Next upcoming holidays</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {stats.upcomingHolidays.map((holiday, idx) => (
                  <div key={idx} className="flex justify-between items-center bg-surface border border-border rounded-lg p-3">
                    <div>
                      <p className="text-sm font-semibold text-text-primary">{holiday.name}</p>
                      <p className="text-xs text-text-secondary">{new Date(holiday.date).toLocaleDateString('en', { weekday: 'long' })}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-primary-500">{new Date(holiday.date).toLocaleDateString('en', { day: 'numeric', month: 'short' })}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </>
      )}

      {leaveModal && (
        <DashboardLeaveModal
          title={leaveModal.title}
          type={leaveModal.type}
          onClose={() => setLeaveModal(null)}
          navigate={navigate}
        />
      )}
      {expenseModal && (
        <DashboardExpenseModal
          title={expenseModal.title}
          type={expenseModal.type}
          onClose={() => setExpenseModal(null)}
          navigate={navigate}
        />
      )}
      {attendanceModal && (
        <DashboardAttendanceModal
          title={attendanceModal.title}
          date={attendanceDate}
          status={attendanceModal.status}
          onClose={() => setAttendanceModal(null)}
          navigate={navigate}
        />
      )}
    </div>
  );
}

function DashboardAttendanceModal({ title, date, status, onClose, navigate }: { title: string, date: string, status: string, onClose: () => void, navigate: any }) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const queryStatus = title.startsWith('Late') ? 'LATE' : status;
    api.get('/attendance', { params: { date, status: queryStatus, pageSize: 100 } })
      .then(res => {
        let data = res.data.data || [];
        if (title.startsWith('Late')) {
          data = data.filter((r: any) => r.lateMinutes && r.lateMinutes > 0);
        }
        setRecords(data);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [date, status, title]);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-text-primary">{title}</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors">
            <span className="text-gray-500 font-bold px-1">✕</span>
          </button>
        </div>
        <div className="overflow-y-auto flex-1 border border-border rounded-xl">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-surface-card shadow-sm z-10">
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Employee</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Code</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm">No employees found</td></tr>
              ) : records.map(r => (
                <tr key={r.id} className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => navigate(`/attendance/${r.id}`)}>
                  <td className="px-4 py-3 text-sm font-medium text-text-primary">{r.employee?.firstName} {r.employee?.lastName}</td>
                  <td className="px-4 py-3 text-xs text-text-secondary">{r.employee?.employeeCode}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${r.status === 'PRESENT' ? 'bg-green-500/20 text-green-700 dark:text-green-400' : 'bg-red-500/20 text-red-700 dark:text-red-400'}`}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function DashboardLeaveModal({ title, type, onClose, navigate }: { title: string, type: string, onClose: () => void, navigate: any }) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get('/leave/applications', { params: { pageSize: 100 } })
      .then(res => {
        let data = res.data.data || [];
        if (type === 'PENDING') {
          data = data.filter((r: any) => r.workflowStatus === 'SUBMITTED' || r.workflowStatus === 'RM_APPROVED');
        } else if (type === 'APPROVED') {
          data = data.filter((r: any) => r.workflowStatus === 'HR_APPROVED' || r.workflowStatus === 'COMPLETED');
        } else if (type === 'REJECTED') {
          data = data.filter((r: any) => r.workflowStatus === 'REJECTED');
        }
        setRecords(data);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [type]);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-text-primary">{title}</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors">
            <span className="text-gray-500 font-bold px-1">✕</span>
          </button>
        </div>
        <div className="overflow-y-auto flex-1 border border-border rounded-xl">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-surface-card shadow-sm z-10">
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Employee</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Dates</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm">No leaves found</td></tr>
              ) : records.map(r => (
                <tr key={r.id} className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => navigate(`/leave`)}>
                  <td className="px-4 py-3 text-sm font-medium text-text-primary">{r.employee?.firstName} {r.employee?.lastName}</td>
                  <td className="px-4 py-3 text-xs text-text-secondary">
                    {new Date(r.startDate).toLocaleDateString()} - {new Date(r.endDate).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${r.workflowStatus === 'COMPLETED' || r.workflowStatus === 'HR_APPROVED' ? 'bg-green-500/20 text-green-700 dark:text-green-400' : r.workflowStatus === 'REJECTED' ? 'bg-red-500/20 text-red-700 dark:text-red-400' : 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-400'}`}>
                      {r.workflowStatus.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function DashboardExpenseModal({ title, type, onClose, navigate }: { title: string, type: string, onClose: () => void, navigate: any }) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get('/travel-expense/expense-claims', { params: { pageSize: 100 } })
      .then(res => {
        let data = res.data.data || [];
        if (type === 'PENDING') {
          data = data.filter((r: any) => r.workflowStatus !== 'COMPLETED' && r.workflowStatus !== 'REJECTED');
        } else if (type === 'APPROVED') {
          data = data.filter((r: any) => r.workflowStatus === 'COMPLETED');
        } else if (type === 'REJECTED') {
          data = data.filter((r: any) => r.workflowStatus === 'REJECTED');
        }
        setRecords(data);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [type]);



  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-text-primary">{title}</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors">
            <span className="text-gray-500 font-bold px-1">✕</span>
          </button>
        </div>
        <div className="overflow-y-auto flex-1 border border-border rounded-xl">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-surface-card shadow-sm z-10">
              <tr className="border-b border-border">
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Employee</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Amount</th>
                <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm">No expenses found</td></tr>
              ) : records.map(r => (
                <tr key={r.id} className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => navigate(`/travel-expense`)}>
                  <td className="px-4 py-3 text-sm font-medium text-text-primary">{r.employee?.firstName} {r.employee?.lastName}</td>
                  <td className="px-4 py-3 text-xs text-text-secondary">
                    ₹{r.approvedAmount || r.totalAmount || 0}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${r.workflowStatus === 'COMPLETED' ? 'bg-green-500/20 text-green-700 dark:text-green-400' : r.workflowStatus === 'REJECTED' ? 'bg-red-500/20 text-red-700 dark:text-red-400' : 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-400'}`}>
                      {r.workflowStatus.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
