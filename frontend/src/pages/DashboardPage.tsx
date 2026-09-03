import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import api from '../services/api';
import { CalendarDays, TrendingUp, Download, Wallet, CreditCard, UserCheck, Plane } from 'lucide-react';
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
  travelRequests: { total: number; pending: number; approved: number; rejected: number };
  expenses: { total: number; pending: number; approved: number; totalPayout: number };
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
  const [month, setMonth] = useState('');
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [selectedOfficeId, setSelectedOfficeId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().split('T')[0]);
  useEffect(() => {
    if (month) {
      setAttendanceDate(`${month}-01`);
    } else {
      setAttendanceDate(new Date().toISOString().split('T')[0]);
    }
  }, [month]);
        const navigate = useNavigate();
  const buildQuery = (baseParams = '') => {
    const params = new URLSearchParams(baseParams);
    if (selectedCompanyId) params.append('companyId', selectedCompanyId);
    if (selectedOfficeId) params.append('officeId', selectedOfficeId);
    if (month) params.append('month', month);
    return params.toString() ? `?${params.toString()}` : '';
  };

  useEffect(() => {
    // Fetch companies if Admin/SuperHR
    if (user?.roles?.some((r: any) => r.isSuperHR || r.scope === 'TENANT')) {
      api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(console.error);
    }
  }, [user]);

  useEffect(() => {
    if (selectedCompanyId) {
      api.get('/org/offices').then(res => {
        const allOffices = res.data.data || [];
        setOffices(allOffices.filter((o: any) => o.companyId === selectedCompanyId));
      }).catch(console.error);
    } else {
      setOffices([]);
      setSelectedOfficeId('');
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    setLoading(true);
    let url = `/dashboard/stats?attendanceDate=${attendanceDate}`;
    if (month) {
      url += `&month=${month}`;
    } else {
      url += `&timeFilter=${timeFilter}`;
    }
    if (selectedCompanyId) url += `&companyId=${selectedCompanyId}`;
    if (selectedOfficeId) url += `&officeId=${selectedOfficeId}`;
    
    api.get(url)
      .then((res) => setStats(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [timeFilter, month, attendanceDate, selectedCompanyId, selectedOfficeId]);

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

  const isHR = user?.roles?.some((r: any) => r.isSuperHR || r.name === 'HR Manager');
  const isSuperAdmin = user?.roles?.some((r: any) => r.scope === 'TENANT' || r.name === 'Admin' || r.name === 'CEO');
  const isAdminLevel = user?.roles?.some((r: any) => r.isSuperHR || r.name === 'HR Manager' || r.name === 'Manager' || r.name === 'Admin' || r.name === 'CEO' || r.scope === 'TENANT' || r.scope === 'COMPANY');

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
             {user?.roles?.some((r: any) => r.isSuperHR || r.scope === 'TENANT') && (
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                >
                  <option value="" className="text-gray-900">All Companies</option>
                  {companies.map(c => <option key={c.id} value={c.id} className="text-gray-900">{c.name}</option>)}
                </select>
              )}
              {selectedCompanyId && offices.length > 0 && (
                <select
                  value={selectedOfficeId}
                  onChange={(e) => setSelectedOfficeId(e.target.value)}
                  className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                >
                  <option value="" className="text-gray-900">All Offices</option>
                  {offices.map(o => <option key={o.id} value={o.id} className="text-gray-900">{o.name}</option>)}
                </select>
              )}
              
              {!month && (
                <select
                  value={timeFilter}
                  onChange={(e) => setTimeFilter(e.target.value)}
                  className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                >
                  <option value="all" className="text-gray-900">All Time</option>
                  <option value="week" className="text-gray-900">Last 7 Days</option>
                  <option value="month" className="text-gray-900">Last 30 Days</option>
                  <option value="quarter" className="text-gray-900">Last 3 Months</option>
                </select>
              )}
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30 hover:bg-white/20 transition-all duration-200"
                title="Select a specific month to override the time filter"
              />
              <button
                className="bg-white/10 backdrop-blur-sm text-white border border-white/20 rounded-xl px-4 py-3 text-sm hover:bg-white/20 transition-all duration-200 flex items-center space-x-2"
                onClick={() => {}}
              >
                <Download className="w-4 h-4" />
                <span>Export</span>
              </button>
            </div>
          </div>

          {/* Quick Insights */}
          {isAdminLevel && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
               <div 
                  onClick={() => navigate(`/employees${buildQuery()}`)}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
                  <p className="text-primary-100 text-sm">Total Employees</p>
                  <p className="text-2xl font-bold">{stats?.employees?.total || 0}</p>
                </div>
                <div 
                  onClick={() => navigate(`/travel-expense${buildQuery()}`)}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
                  <p className="text-primary-100 text-sm">Total Payouts (Expenses)</p>
                  <p className="text-2xl font-bold">{formatINR(stats?.expenses?.totalPayout)}</p>
                </div>
                <div 
                  onClick={() => navigate(`/salary${buildQuery()}`)}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
                  <p className="text-primary-100 text-sm">Total Payroll Run</p>
                  <p className="text-2xl font-bold">{formatINR(stats?.payroll?.totalGross)}</p>
                </div>
                <div 
                  onClick={() => navigate(`/attendance${buildQuery('tab=all-records')}`)}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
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
          {/* Main Stats Grid */}
          {stats && (
            <div className="flex flex-col gap-6">
              {stats.attendance.today.isHoliday && attendanceDate === new Date().toISOString().split('T')[0] && (
                <div className="bg-gradient-to-r from-emerald-400 to-teal-500 rounded-xl p-6 text-white shadow-lg flex items-center justify-between animate-fade-in">
                  <div>
                    <h2 className="text-2xl font-bold mb-1 flex items-center gap-2">🎉 Today is a Holiday!</h2>
                    <p className="opacity-90">{stats.attendance.today.holidayName} is being observed today. Enjoy the break!</p>
                  </div>
                  <CalendarDays size={48} className="opacity-80" />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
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
                  onClick={() => navigate(`/attendance${buildQuery('tab=all-records')}`)}
                  subLinks={[
                    { label: "Present", count: stats.attendance.today.present, color: "green", onClick: () => navigate(`/attendance${buildQuery(`tab=all-records&status=PRESENT&date=${attendanceDate}`)}`) },
                    { label: "Late", count: stats.attendance.today.late, color: "yellow", onClick: () => navigate(`/attendance${buildQuery(`tab=all-records&status=LATE&date=${attendanceDate}`)}`) },
                    { label: attendanceDate === new Date().toISOString().split('T')[0] ? "Not Checked In" : "Absent", count: stats.attendance.today.absent, color: "red", onClick: () => navigate(`/attendance${buildQuery(`tab=all-records&status=${attendanceDate === new Date().toISOString().split('T')[0] ? 'NOT_CHECKED_IN' : 'ABSENT'}&date=${attendanceDate}`)}`) },
                    { label: "On Leave", count: stats.attendance.today.onLeave || 0, color: "indigo", onClick: () => navigate(`/attendance${buildQuery(`tab=all-records&status=ON_LEAVE&date=${attendanceDate}`)}`) }
                  ]}
                />
              
              <StatusCard
                title="Leave Requests"
                count={stats.leaves.total}
                total={stats.leaves.total}
                color="yellow"
                icon={CalendarDays}
                onClick={() => navigate(`/leave${buildQuery('tab=all-records')}`)}
                subLinks={[
                  { label: "Pending", count: stats.leaves.pending, color: "yellow", onClick: () => navigate(`/leave${buildQuery(`tab=team-applications&status=PENDING`)}`) },
                  { label: "Approved", count: stats.leaves.approved, color: "green", onClick: () => navigate(`/leave${buildQuery(`tab=team-applications&status=APPROVED`)}`) },
                  { label: "Rejected", count: stats.leaves.rejected, color: "red", onClick: () => navigate(`/leave${buildQuery(`tab=team-applications&status=REJECTED`)}`) }
                ]}
              />

              <StatusCard
                title="Travel Requests"
                count={stats.travelRequests.total}
                total={stats.travelRequests.total}
                color="blue"
                icon={Plane}
                onClick={() => navigate(`/travel-expense${buildQuery()}`)}
                subLinks={[
                  { label: "Pending", count: stats.travelRequests.pending, color: "yellow", onClick: () => navigate(`/travel-expense${buildQuery(`tab=team-applications&status=PENDING`)}`) },
                  { label: "Approved", count: stats.travelRequests.approved, color: "green", onClick: () => navigate(`/travel-expense${buildQuery(`tab=team-applications&status=APPROVED`)}`) },
                  { label: "Rejected", count: stats.travelRequests.rejected, color: "red", onClick: () => navigate(`/travel-expense${buildQuery(`tab=team-applications&status=REJECTED`)}`) }
                ]}
              />

              <StatusCard
                title="Expenses & Claims"
                count={stats.expenses.total}
                total={stats.expenses.total}
                color="purple"
                icon={CreditCard}
                onClick={() => navigate(`/expenses${buildQuery()}`)}
                subLinks={[
                  { label: "Pending", count: stats.expenses.pending, color: "yellow", onClick: () => navigate(`/expenses${buildQuery(`tab=team-claims&status=PENDING`)}`) },
                  { label: "Approved", count: stats.expenses.approved, color: "green", onClick: () => navigate(`/expenses${buildQuery(`tab=team-claims&status=APPROVED`)}`) }
                ]}
              />

              {isSuperAdmin && (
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

          {/* Employee-Specific Widgets */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
             {user?.employee && (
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
        </>
      )}
      
      
      
      
    </div>
  );
}
