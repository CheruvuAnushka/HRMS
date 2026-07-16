import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import api from '../services/api';
import { CalendarDays, TrendingUp, Download, Wallet, CreditCard, UserCheck } from 'lucide-react';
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
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [attendanceModal, setAttendanceModal] = useState<{ title: string; status: string } | null>(null);
  const [leaveModal, setLeaveModal] = useState<{ title: string; type: string } | null>(null);
  const [expenseModal, setExpenseModal] = useState<{ title: string; type: string } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    api.get(`/dashboard/stats?timeFilter=${timeFilter}&attendanceDate=${attendanceDate}`)
      .then((res) => setStats(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [timeFilter, attendanceDate]);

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
  const isAdminLevel = user?.roles?.some((r: any) => r.isSuperHR || r.name === 'HR Manager' || r.name === 'Admin' || r.name === 'CEO' || r.scope === 'TENANT' || r.scope === 'COMPANY');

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
                  onClick={() => navigate('/employees')}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
                  <p className="text-primary-100 text-sm">Total Employees</p>
                  <p className="text-2xl font-bold">{stats?.employees?.total || 0}</p>
                </div>
                <div 
                  onClick={() => navigate('/travel-expense')}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
                  <p className="text-primary-100 text-sm">Total Payouts (Expenses)</p>
                  <p className="text-2xl font-bold">{formatINR(stats?.expenses?.totalPayout)}</p>
                </div>
                <div 
                  onClick={() => navigate('/salary')}
                  className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20 cursor-pointer hover:bg-white/20 transition-all duration-200"
                >
                  <p className="text-primary-100 text-sm">Total Payroll Run</p>
                  <p className="text-2xl font-bold">{formatINR(stats?.payroll?.totalGross)}</p>
                </div>
                <div 
                  onClick={() => navigate('/attendance')}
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
          {isHR && stats && (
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
                  onClick={() => navigate('/attendance')}
                  subLinks={[
                    { label: "Present", count: stats.attendance.today.present, color: "green", onClick: () => setAttendanceModal({ title: `Present on ${attendanceDate}`, status: 'PRESENT' }) },
                    { label: "Late", count: stats.attendance.today.late, color: "yellow", onClick: () => setAttendanceModal({ title: `Late on ${attendanceDate}`, status: 'PRESENT' }) },
                    { label: attendanceDate === new Date().toISOString().split('T')[0] ? "Not Checked In" : "Absent", count: stats.attendance.today.absent, color: "red", onClick: () => setAttendanceModal({ title: `${attendanceDate === new Date().toISOString().split('T')[0] ? 'Not Checked In' : 'Absent'} on ${attendanceDate}`, status: attendanceDate === new Date().toISOString().split('T')[0] ? 'NOT_CHECKED_IN' : 'ABSENT' }) },
                    { label: "On Leave", count: stats.attendance.today.onLeave || 0, color: "indigo", onClick: () => setAttendanceModal({ title: `On Leave on ${attendanceDate}`, status: 'ON_LEAVE' }) }
                  ]}
                />
              
              <StatusCard
                title="Leave Requests"
                count={stats.leaves.total}
                total={stats.leaves.total}
                color="yellow"
                icon={CalendarDays}
                onClick={() => navigate('/leave')}
                subLinks={[
                  { label: "Pending", count: stats.leaves.pending, color: "yellow", onClick: () => setLeaveModal({ title: "Pending Leave Requests", type: "PENDING" }) },
                  { label: "Approved", count: stats.leaves.approved, color: "green", onClick: () => setLeaveModal({ title: "Approved Leave Requests", type: "APPROVED" }) },
                  { label: "Rejected", count: stats.leaves.rejected, color: "red", onClick: () => setLeaveModal({ title: "Rejected Leave Requests", type: "REJECTED" }) }
                ]}
              />

              <StatusCard
                title="Expenses & Claims"
                count={stats.expenses.total}
                total={stats.expenses.total}
                color="purple"
                icon={CreditCard}
                onClick={() => navigate('/travel-expense')}
                subLinks={[
                  { label: "Pending", count: stats.expenses.pending, color: "yellow", onClick: () => setExpenseModal({ title: "Pending Expenses", type: "PENDING" }) },
                  { label: "Approved", count: stats.expenses.approved, color: "green", onClick: () => setExpenseModal({ title: "Approved Expenses", type: "APPROVED" }) }
                ]}
              />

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
