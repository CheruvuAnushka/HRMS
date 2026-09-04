import * as XLSX from 'xlsx';
import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import api from '../services/api';
import { CalendarDays, TrendingUp, Download, Wallet, CreditCard, UserCheck, MapPin, Briefcase } from 'lucide-react';
import CheckInWidget from '../components/attendance/CheckInWidget';
import PersonalStatsWidget from '../components/dashboard/PersonalStatsWidget';
import StatusCard from '../components/dashboard/StatusCard';
import { useNavigate } from 'react-router-dom';

// Format a number as Indian currency (e.g. 3564903.75 → ₹35,64,904)
const formatINR = (value?: number) => {
  if (value === undefined || value === null) return '₹0';
  return '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 });
};

interface DashboardStats {
  employees: { total: number };
  attendance: { 
    total: number; present: number; absent: number; late: number; avgDailyAttendance: number;
    today: { total: number; present: number; absent: number; late: number; onLeave?: number; isHoliday?: boolean; holidayName?: string };
  };
  leaves: { total: number; pending: number; approved: number; rejected: number };
  expenses: { total: number; pending: number; approved: number; totalPayout: number };
  travelRequests: { total: number; pending: number; approved: number; rejected: number };
  travelLogs: { 
    total: number; 
    pending: number; pendingKm?: number; pendingCost?: number; 
    approved: number; approvedKm?: number; approvedCost?: number; 
    rejected: number; rejectedKm?: number; rejectedCost?: number; 
    totalKm: number; totalCost: number; 
  };
  payroll: { runs: number; totalGross: number; totalNet: number; totalDeductions: number };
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
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeFilter, setTimeFilter] = useState('all');
  const [customMonth, setCustomMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [companyId, setCompanyId] = useState('');
  const [officeId, setOfficeId] = useState('');
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  
  const isAdminLevel = user?.roles?.some((r: any) => r.isSuperHR || r.name === 'HR Manager' || r.name === 'Admin' || r.name === 'CEO' || r.scope === 'TENANT' || r.scope === 'COMPANY');

  const handleExport = async () => {
    try {
      setLoading(true);
      // Determine date ranges based on filters
      const [year, m] = customMonth.split('-').map(Number);
      const monthStartDate = new Date(year, m - 1, 1).toISOString().split('T')[0];
      const monthEndDate = new Date(year, m, 0).toISOString().split('T')[0];
      
      const p1 = api.get('/employees?pageSize=1000').then(res => res.data.data);
      const p2 = api.get('/attendance', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 2000 } }).then(res => res.data.data);
      const p3 = api.get('/leaves/requests/all', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000 } }).then(res => res.data.data).catch(() => []);
      const p4 = api.get('/travel/requests', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000 } }).then(res => res.data.data).catch(() => []);
      const p5 = api.get('/expenses/claims', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000 } }).then(res => res.data.data).catch(() => []);
      const p6 = api.get('/travel/logs', { params: { startDate: monthStartDate, endDate: monthEndDate, pageSize: 1000 } }).then(res => res.data.data).catch(() => []);
      const p7 = api.get('/payroll/slips', { params: { month: customMonth, pageSize: 1000 } }).then(res => res.data.data).catch(() => []);

      const [employees, attendance, leaves, travelReqs, expenses, travelLogs, payroll] = await Promise.all([p1, p2, p3, p4, p5, p6, p7]);

      const wb = XLSX.utils.book_new();

      // Employees Sheet
      const empData = (Array.isArray(employees) ? employees : (employees?.items || [])).map((e: any) => ({
        'Employee ID': e.employeeCode,
        'Name': `${e.firstName} ${e.lastName}`,
        'Email': e.user?.email || '',
        'Department': e.department?.name || '',
        'Designation': e.designation || '',
        'Office': e.office?.name || '',
        'Company': e.office?.company?.name || ''
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(empData), 'Employees');

      // Attendance Sheet
      const attData = (attendance || []).map((a: any) => ({
        'Date': new Date(a.date).toLocaleDateString(),
        'Employee': `${a.employee?.firstName} ${a.employee?.lastName}`,
        'Status': a.status,
        'Check In': a.checkInTime ? new Date(a.checkInTime).toLocaleTimeString() : '',
        'Check Out': a.checkOutTime ? new Date(a.checkOutTime).toLocaleTimeString() : '',
        'Hours': a.workingHours || '',
        'Remarks': a.remarks || ''
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attData), 'Attendance');

      // Leaves Sheet
      const leaveData = (leaves || []).map((l: any) => ({
        'Employee': `${l.employee?.firstName} ${l.employee?.lastName}`,
        'Type': l.leaveType?.name || '',
        'Start Date': new Date(l.startDate).toLocaleDateString(),
        'End Date': new Date(l.endDate).toLocaleDateString(),
        'Days': l.daysCount,
        'Status': l.status,
        'Reason': l.reason
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(leaveData), 'Leaves');

      // Travel Requests
      const trData = (travelReqs || []).map((t: any) => ({
        'Employee': `${t.employee?.firstName} ${t.employee?.lastName}`,
        'Purpose': t.purpose,
        'Destination': t.destination,
        'Start Date': new Date(t.startDate).toLocaleDateString(),
        'End Date': new Date(t.endDate).toLocaleDateString(),
        'Estimated Cost': t.estimatedCost,
        'Status': t.status
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trData), 'Travel Requests');

      // Expense Claims
      const expData = (expenses || []).map((e: any) => ({
        'Employee': `${e.employee?.firstName} ${e.employee?.lastName}`,
        'Date': new Date(e.date).toLocaleDateString(),
        'Category': e.category?.name || '',
        'Amount': e.amount,
        'Status': e.status,
        'Description': e.description
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expData), 'Expense Claims');

      // Travel Logs
      const tlData = (travelLogs || []).map((l: any) => ({
        'Employee': `${l.employee?.firstName} ${l.employee?.lastName}`,
        'Date': new Date(l.date).toLocaleDateString(),
        'Start Location': l.startLocation,
        'End Location': l.endLocation,
        'Distance (km)': l.distanceKm,
        'Status': l.status
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tlData), 'Travel Logs');

      // Payroll
      const prData = (payroll || []).map((p: any) => {
        let meta = { travelKm: 0, travelCost: 0 };
        try {
          if (p.metadata) meta = JSON.parse(p.metadata);
        } catch (e) {}
        
        return {
          'Employee': `${p.employee?.firstName} ${p.employee?.lastName}`,
          'Month': p.month,
          'Basic Salary': p.basicSalary,
          'Gross Salary': p.grossSalary,
          'Net Salary': p.netSalary,
          'Travel Km': meta.travelKm || 0,
          'Travel Cost': meta.travelCost || 0,
          'Status': p.status
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prData), 'Payroll');

      XLSX.writeFile(wb, `Dashboard_Export_${customMonth}.xlsx`);

    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdminLevel) {
      api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
      api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
    }
  }, [isAdminLevel]);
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
    setLoading(true);
    api.get(`/dashboard/stats?timeFilter=${timeFilter}&attendanceDate=${attendanceDate}&customMonth=${customMonth}&companyId=${companyId}&officeId=${officeId}`)
      .then((res) => setStats(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [timeFilter, customMonth, companyId, officeId, attendanceDate]);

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
      dashboardTitle = user.tenantName ? `${user.tenantName} Global Dashboard` : 'Global Dashboard';
    }
  }

  // Check user permissions
  
  const qString = `?companyId=${companyId}&officeId=${officeId}&timeFilter=${timeFilter}&customMonth=${customMonth}`;
  return (
    <div className="space-y-6">
      {/* Dynamic Scoped Header with Gradient */}
      <div className="relative overflow-hidden bg-gradient-to-r from-primary-600 via-primary-700 to-indigo-700 rounded-2xl p-8 text-white shadow-2xl">
        {/* Background Pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-40 h-40 bg-white rounded-full -translate-x-20 -translate-y-20"></div>
          <div className="absolute bottom-0 right-0 w-60 h-60 bg-white rounded-full translate-x-30 translate-y-30"></div>
        </div>

        <div className="relative">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between mb-6">
            <div className="flex items-center space-x-4 mb-4 lg:mb-0">
              <div className="w-12 h-12 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-xl flex items-center justify-center shadow-lg">
                <TrendingUp className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold mb-1">{dashboardTitle}</h1>
                <p className="text-primary-100 text-lg">
                  Welcome back, {user?.firstName}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
               <div className="flex items-center space-x-2">
                {isAdminLevel && (
                  <>
                    <select
                      value={companyId}
                      onChange={(e) => { setCompanyId(e.target.value); setOfficeId(''); }}
                      className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                    >
                      <option value="" className="text-gray-900">All Companies</option>
                      {companies.map(c => <option key={c.id} value={c.id} className="text-gray-900">{c.name}</option>)}
                    </select>

                    <select
                      value={officeId}
                      onChange={(e) => setOfficeId(e.target.value)}
                      className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                    >
                      <option value="" className="text-gray-900">All Offices</option>
                      {offices.filter(o => !companyId || o.companyId === companyId).map(o => <option key={o.id} value={o.id} className="text-gray-900">{o.name}</option>)}
                    </select>
                  </>
                )}

                <select
                  value={timeFilter}
                  onChange={(e) => setTimeFilter(e.target.value)}
                  className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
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
                    className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                  />
                )}
              </div>
              <button
                className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm hover:bg-white/20 transition-all duration-200 flex items-center space-x-2"
                onClick={handleExport}
              >
                <Download className="w-4 h-4" />
                <span>Export</span>
              </button>
            </div>
          </div>

          {/* Quick Insights */}
          {isAdminLevel && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
               <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20">
                  <p className="text-primary-100 text-sm">Total Employees</p>
                  <p className="text-2xl font-bold">{stats?.employees?.total || 0}</p>
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20">
                  <p className="text-primary-100 text-sm">Total Payouts (Expenses)</p>
                  <p className="text-2xl font-bold">{formatINR(stats?.expenses?.totalPayout)}</p>
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20">
                  <p className="text-primary-100 text-sm">Total Payroll Run</p>
                  <p className="text-2xl font-bold">{formatINR(stats?.payroll?.totalGross)}</p>
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20">
                  <p className="text-primary-100 text-sm">Avg Daily Attendance</p>
                  <p className="text-2xl font-bold">{stats?.attendance?.avgDailyAttendance || 0}</p>
                </div>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
           {[1, 2, 3, 4].map((i) => (
             <div key={i} className="h-40 bg-surface-card rounded-xl"></div>
           ))}
        </div>
      ) : (
        <>
          {/* Employee-Specific Widgets */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
             {user?.employee?.id && (
               <>
                 <div className="lg:col-span-1">
                   <CheckInWidget />
                 </div>
                 <div className="lg:col-span-1">
                   <PersonalStatsWidget />
                 </div>
               </>
             )}
             <div className="lg:col-span-1">
               {stats?.upcomingHolidays && stats.upcomingHolidays.length > 0 && (
                 <div className="bg-surface-card border border-border rounded-xl p-6 h-full shadow-sm hover:shadow-md transition-all">
                   <h3 className="font-bold text-text-primary mb-4 flex items-center gap-2">
                     <CalendarDays size={18} className="text-primary-500" /> Upcoming Holidays
                   </h3>
                   <div className="space-y-4">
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
             </div>
          </div>

          {/* Main Stats Grid */}
          {stats && (
            <div className="flex flex-col gap-6">
              {stats.attendance?.today?.isHoliday && attendanceDate === new Date().toISOString().split('T')[0] && (
                <div className="bg-gradient-to-r from-emerald-400 to-teal-500 rounded-xl p-6 text-white shadow-lg flex items-center justify-between animate-fade-in">
                  <div>
                    <h2 className="text-2xl font-bold mb-1 flex items-center gap-2">🎉 Today is a Holiday!</h2>
                    <p className="opacity-90">{stats.attendance.today.holidayName} is being observed today. Enjoy the break!</p>
                  </div>
                  <CalendarDays size={48} className="opacity-80" />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {timeFilter === 'all' ? (
                  stats.employees.total === 1 ? (() => {
                    let selfStatus = attendanceDate === new Date().toISOString().split('T')[0] ? 'Not Checked In' : 'Absent';
                    let selfColor = 'red';
                    if (stats.attendance.today.present > 0) { selfStatus = 'Present'; selfColor = 'green'; }
                    else if (stats.attendance.today.late > 0) { selfStatus = 'Late'; selfColor = 'yellow'; }
                    else if ((stats.attendance.today.onLeave || 0) > 0) { selfStatus = 'On Leave'; selfColor = 'indigo'; }
                    
                    return (
                      <StatusCard
                        title={attendanceDate === new Date().toISOString().split('T')[0] ? "Today's Status" : "Daily Status"}
                        headerRight={
                          <input
                            type="date"
                            value={attendanceDate}
                            onChange={(e) => setAttendanceDate(e.target.value)}
                            className="text-xs bg-surface border border-border rounded px-2 py-1 text-text-secondary focus:outline-none focus:ring-1 focus:ring-primary-500 w-[120px]"
                            onClick={(e) => e.stopPropagation()}
                          />
                        }
                        count={selfStatus}
                        color={selfColor as any}
                        icon={UserCheck}
                        onClick={() => navigate(`/attendance?tab=my-attendance&startDate=${attendanceDate}&endDate=${attendanceDate}`)}
                      />
                    );
                  })() : (
                  <StatusCard
                    title={attendanceDate === new Date().toISOString().split('T')[0] ? "Today's Attendance" : "Daily Attendance"}
                    headerRight={
                      <input
                        type="date"
                        value={attendanceDate}
                        onChange={(e) => setAttendanceDate(e.target.value)}
                        className="text-xs bg-surface border border-border rounded px-2 py-1 text-text-secondary focus:outline-none focus:ring-1 focus:ring-primary-500 w-[120px]"
                        onClick={(e) => e.stopPropagation()}
                      />
                    }
                    count={stats.attendance.today.present}
                    total={stats.employees.total}
                    color="blue"
                    icon={UserCheck}
                    onClick={() => navigate('/attendance' + qString)}
                    subLinks={[
                      { label: "Present", count: stats.attendance.today.present, color: "green", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=PRESENT&startDate=${attendanceDate}&endDate=${attendanceDate}`) },
                      { label: "Late", count: stats.attendance.today.late, color: "yellow", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=LATE&startDate=${attendanceDate}&endDate=${attendanceDate}`) },
                      { label: attendanceDate === new Date().toISOString().split('T')[0] ? "Not Checked In" : "Absent", count: stats.attendance.today.absent, color: "red", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=${attendanceDate === new Date().toISOString().split('T')[0] ? 'NOT_CHECKED_IN' : 'ABSENT'}&startDate=${attendanceDate}&endDate=${attendanceDate}`) },
                      { label: "On Leave", count: stats.attendance.today.onLeave || 0, color: "indigo", onClick: () => navigate(`/attendance${qString}&tab=all-records&status=ON_LEAVE&startDate=${attendanceDate}&endDate=${attendanceDate}`) }
                    ]}
                  />
                  )
                ) : (
                  stats.employees.total === 1 ? (
                    <StatusCard
                      title="Period Attendance"
                      headerRight={<span className="text-xs font-medium text-text-muted">Total Punches</span>}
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
                  ) : (
                  <StatusCard
                    title="Period Attendance"
                    headerRight={<span className="text-xs font-medium text-text-muted">Avg Daily</span>}
                    count={stats.attendance.avgDailyAttendance || 0}
                    total={stats.employees.total}
                    color="blue"
                    icon={UserCheck}
                    onClick={() => navigate('/attendance' + qString + '&tab=all-records')}
                    subLinks={[
                      { label: "Avg Present", count: stats.attendance.avgDailyAttendance || 0, color: "green", onClick: () => navigate('/attendance' + qString + '&tab=all-records') },
                      { label: "Total Late", count: stats.attendance.late || 0, color: "yellow", onClick: () => navigate('/attendance' + qString + '&tab=all-records') },
                      { label: "Total Absent", count: stats.attendance.absent || 0, color: "red", onClick: () => navigate('/attendance' + qString + '&tab=all-records') },
                      { label: "Punches", count: stats.attendance.total || 0, color: "blue", onClick: () => navigate('/attendance' + qString + '&tab=all-records') }
                    ]}
                  />
                  )
                )}
              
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
                count={stats.expenses.total}
                total={stats.expenses.total}
                color="purple"
                icon={CreditCard}
                onClick={() => navigate('/expenses' + qString + `&tab=${stats.employees.total === 1 ? 'my-claims' : 'team-claims'}`)}
                subLinks={[
                  { label: "Pending", count: stats.expenses.pending, color: "yellow", onClick: () => navigate('/expenses' + qString + `&tab=${stats.employees.total === 1 ? 'my-claims' : 'team-claims'}&status=PENDING`) },
                  { label: "Approved", count: stats.expenses.approved, color: "green", onClick: () => navigate('/expenses' + qString + `&tab=${stats.employees.total === 1 ? 'my-claims' : 'team-claims'}&status=${stats.employees.total === 1 ? 'APPROVED' : 'HR_APPROVED'}`) }
                ]}
              />

              <StatusCard
                title="Travel Requests"
                count={stats.travelRequests.total}
                total={stats.travelRequests.total}
                color="yellow"
                icon={Briefcase}
                onClick={() => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}`)}
                subLinks={[
                  { label: "Pending", count: stats.travelRequests.pending, color: "yellow", onClick: () => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}&status=PENDING`) },
                  { label: "Approved", count: stats.travelRequests.approved, color: "green", onClick: () => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}&status=COMPLETED`) },
                  { label: "Rejected", count: stats.travelRequests.rejected, color: "red", onClick: () => navigate('/travel-expense' + qString + `&tab=${stats.employees?.total === 1 ? 'my-applications' : 'team-applications'}&status=REJECTED`) }
                ]}
              />

              <StatusCard
                title="Travel Logs"
                count={stats.travelLogs.total}
                total={stats.travelLogs.total}
                color="blue"
                icon={MapPin}
                onClick={() => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}`)}
                subLinks={[
                  { label: "Pending Km/Cost", count: `${stats.travelLogs.pendingKm || 0} / ${formatINR(stats.travelLogs.pendingCost || 0)}`, color: "yellow", onClick: () => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}&status=SUBMITTED`) },
                  { label: "Approved Km/Cost", count: `${stats.travelLogs.approvedKm || 0} / ${formatINR(stats.travelLogs.approvedCost || 0)}`, color: "green", onClick: () => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}&status=COMPLETED`) },
                  { label: "Rejected Km/Cost", count: `${stats.travelLogs.rejectedKm || 0} / ${formatINR(stats.travelLogs.rejectedCost || 0)}`, color: "red", onClick: () => navigate('/travel-logs' + qString + `&tab=${stats.employees?.total === 1 ? 'my-logs' : 'team-logs'}&status=REJECTED`) }
                ]}
              />

              {user?.roles?.some((r: any) => r.name === 'Super Admin' || r.name === 'SuperAdmin' || (r.scope === 'TENANT' && !r.isSuperHR)) && (
              <StatusCard
                title="Payroll Highlights"
                count={`${stats.payroll.runs} Run${stats.payroll.runs !== 1 ? 's' : ''}`}
                total={undefined}
                color="indigo"
                icon={Wallet}
                subLinks={[
                  { label: "Net Pay", count: formatINR(stats.payroll.totalNet), color: "green" },
                  { label: "Deductions", count: formatINR(stats.payroll.totalDeductions), color: "red" },
                  { label: "Gross Pay", count: formatINR(stats.payroll.totalGross), color: "blue" }
                ]}
              />
              )}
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
    api.get('/attendance', { params: { date, status, pageSize: 2000 } })
      .then(res => {
         let data = res.data.data || [];
         if (title.startsWith('Late')) {
           data = data.filter((r: any) => r.lateMinutes && r.lateMinutes > 0);
         }
         setRecords(data);
      })
      .catch(() => {})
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
    api.get('/leave/applications', { params: { pageSize: 2000 } })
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
      .catch(() => {})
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
    api.get('/travel-expense/expense-claims', { params: { pageSize: 2000 } })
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
      .catch(() => {})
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
