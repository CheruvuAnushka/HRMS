import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import api from '../services/api';
import { Users, Building2, AlertTriangle, UserPlus, Clock, CalendarDays } from 'lucide-react';
import CheckInWidget from '../components/attendance/CheckInWidget';

interface DashboardStats {
  totalEmployees: number;
  activeEmployees: number;
  onNotice: number;
  departments: number;
  recentJoiners: Array<{ id: string; firstName: string; lastName: string; joiningDate: string; employeeCode: string }>;
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showComingSoon, setShowComingSoon] = useState(false);

  useEffect(() => {
    api.get('/employees/dashboard')
      .then((res) => setStats(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  // --- Scoped Dashboard Title Logic ---
  let dashboardTitle = 'Dashboard';
  let subtitle = 'Overview of your organization';

  if (user) {
    const isSuper = user.roles?.some((r: any) => r.isSuperHR || r.scope === 'TENANT');
    const isCompany = user.roles?.some((r: any) => r.scope === 'COMPANY');
    const isOffice = user.roles?.some((r: any) => r.scope === 'OFFICE');

    if (!isSuper) {
      if (isCompany) {
        dashboardTitle = user.employee?.office?.company?.name
          ? `${user.employee.office.company.name} Dashboard`
          : 'Company Dashboard';
        subtitle = 'Overview of your company metrics';
      } else if (isOffice) {
        dashboardTitle = user.employee?.office?.name
          ? `${user.employee.office.name} Dashboard`
          : 'Office Dashboard';
        subtitle = 'Overview of your office metrics';
      }
    } else {
      dashboardTitle = user.tenantName ? `${user.tenantName} Global Dashboard` : 'Global Dashboard';
      subtitle = 'Overview of your entire tenant organization';
    }
  }

  const statCards = stats ? [
    { label: 'Total Employees', value: stats.totalEmployees, icon: Users, color: 'from-primary-500 to-primary-600', bg: 'bg-primary-500/10' },
    { label: 'Active', value: stats.activeEmployees, icon: UserPlus, color: 'from-accent-500 to-accent-600', bg: 'bg-accent-500/10' },
    { label: 'On Notice', value: stats.onNotice, icon: AlertTriangle, color: 'from-warning-500 to-warning-600', bg: 'bg-warning-500/10' },
    { label: 'Departments', value: stats.departments, icon: Building2, color: 'from-primary-400 to-primary-500', bg: 'bg-primary-400/10' },
  ] : [];

  if (loading) {
    return <div className="flex items-center justify-center h-full text-text-secondary">Loading dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Dynamic Scoped Header */}
      <div>
        <h1 className="text-2xl font-bold text-text-primary">{dashboardTitle}</h1>
        <p className="text-sm text-text-muted">{subtitle}</p>
      </div>
      {/* Stat cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-surface-card border border-border rounded-xl p-5 animate-pulse">
              <div className="h-4 bg-surface-lighter rounded w-20 mb-3" />
              <div className="h-8 bg-surface-lighter rounded w-16" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => (
            <div key={card.label} className="bg-surface-card border border-border rounded-xl p-5 hover:border-border-light transition-colors group">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-text-muted">{card.label}</span>
                <div className={`p-2 rounded-lg ${card.bg}`}>
                  <card.icon size={18} className="text-text-primary" />
                </div>
              </div>
              <p className="text-3xl font-bold text-text-primary">{card.value}</p>
            </div>
          ))}
        </div>
      )}
      {/* Check In Widget (Only for employees) */}
      {user?.roles?.some((r: any) => r.name === 'Employee' || r.name === 'HR Manager') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
          <CheckInWidget />
        </div>
      )}


      {/* Recent joiners & quick actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent joiners */}
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold text-text-primary mb-4 flex items-center gap-2">
            <UserPlus size={18} className="text-primary-400" />
            Recent Joiners
          </h3>
          {stats?.recentJoiners.length === 0 ? (
            <p className="text-sm text-text-muted">No recent joiners</p>
          ) : (
            <div className="space-y-3">
              {stats?.recentJoiners.map((emp) => (
                <div key={emp.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xs font-bold">
                      {emp.firstName[0]}{emp.lastName[0]}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-text-primary">{emp.firstName} {emp.lastName}</p>
                      <p className="text-xs text-text-muted">{emp.employeeCode}</p>
                    </div>
                  </div>
                  <span className="text-xs text-text-muted">
                    {emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '-'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick actions */}
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-lg font-semibold text-text-primary mb-4">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Add Employee', href: '/employees', icon: UserPlus, color: 'text-primary-400' },
              { label: 'Mark Attendance', href: '/attendance', icon: Clock, color: 'text-accent-500' },
              { label: 'Apply Leave', href: '/leave', icon: CalendarDays, color: 'text-warning-500' },
              { label: 'View Reports', onClick: () => setShowComingSoon(true), icon: Building2, color: 'text-primary-300' },
            ].map((action) => {
              if (action.href) {
                return (
                  <a
                    key={action.label}
                    href={action.href}
                    className="flex flex-col items-center gap-2 p-4 rounded-xl border border-border hover:border-primary-500/50 hover:bg-surface-hover transition-all group"
                  >
                    <action.icon size={24} className={`${action.color} group-hover:scale-110 transition-transform`} />
                    <span className="text-xs text-text-secondary group-hover:text-text-primary">{action.label}</span>
                  </a>
                );
              }
              return (
                <button
                  key={action.label}
                  onClick={action.onClick}
                  className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-border hover:border-primary-500/50 hover:bg-surface-hover transition-all group"
                >
                  <action.icon size={24} className={`${action.color} group-hover:scale-110 transition-transform`} />
                  <span className="text-xs text-text-secondary group-hover:text-text-primary">{action.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>


      {showComingSoon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-surface border border-border rounded-xl p-6 w-full max-w-sm relative">
            <h2 className="text-lg font-bold text-text-primary mb-2">Coming Soon</h2>
            <p className="text-sm text-text-secondary mb-6">
              The reporting module is currently under development. Stay tuned for advanced analytics and insights!
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => setShowComingSoon(false)}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white font-medium rounded-lg transition-colors text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
