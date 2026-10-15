import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarDays,
  Clock,
  Plane,
  Calendar,
  Settings,
  BarChart3,
  Wallet,
  Target,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Attendance', path: '/attendance', icon: Clock },
  { label: 'Employees', path: '/employees', icon: Users },
  { label: 'Organization', path: '/organization', icon: Building2 },
  { label: 'Leave', path: '/leave', icon: CalendarDays },
  { label: 'Holidays', path: '/holidays', icon: Calendar },
  { label: 'Exited Employees', path: '/exit-requests', icon: Users },
  { label: 'Salary Advances', path: '/salary-advances', icon: Wallet },
  { label: 'Reports', path: '/reports', icon: BarChart3 },

  /* NEW */
  {
    label: 'Salary',
    path: '/salary-management',
    icon: Wallet,
  },

  { label: 'Travel KM', path: '/travel-logs', icon: Plane },
  { label: 'Travel & Exp', path: '/travel-expense', icon: Wallet },
  { label: 'Expenses', path: '/expenses', icon: Wallet },
  { path: '/sales', label: 'Sales CRM', icon: Target },
  // { label: 'Performance', path: '/performance', icon: Target },
  { label: 'Org Chart', path: '/organization-chart', icon: Users },
  { label: 'Settings', path: '/settings', icon: Settings },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

import { useAuthStore } from '../../stores/authStore';

export default function Sidebar({
  isOpen,
  onClose,
}: SidebarProps) {
  const { hasPermission, canAccessSalesCrm, isCrmOnly } = useAuthStore();
  const crmOnly = typeof isCrmOnly === 'function' ? isCrmOnly() : false;
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-40 xl:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64
          bg-[#0B1120] border-r border-slate-700
          transform transition-transform duration-200 ease-in-out
          xl:translate-x-0 xl:static xl:z-auto
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Logo Section */}
        <div className="h-16 flex items-center px-6 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shadow-lg ${
              crmOnly
                ? 'bg-gradient-to-br from-indigo-500 to-indigo-700'
                : 'bg-gradient-to-br from-blue-500 to-blue-700'
            }`}>
              <span className="text-white font-bold text-sm">
                {crmOnly ? 'CRM' : 'HR'}
              </span>
            </div>

            <div>
              <h1 className="text-sm font-bold text-white">
                {crmOnly ? 'Cityscene Sales' : 'Cityscene HRMS'}
              </h1>

              <p className="text-[10px] text-blue-400">
                {crmOnly ? 'Field CRM' : 'Platform'}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 overflow-y-auto h-[calc(100%-4rem)]">
          <ul className="space-y-1">
            {navItems.filter(item => {
              // CRM Only users only see Sales CRM
              if (crmOnly) {
                return item.label === 'Sales CRM';
              }
              if (item.label === 'Sales CRM') return canAccessSalesCrm();
              if (item.label === 'Organization') return hasPermission('company:edit');
              if (item.label === 'Settings') return hasPermission('tenant:manage') || hasPermission('company:edit');
              if (item.label === 'Employees') return true;
              if (item.label === 'Exit Requests') return hasPermission('employee:view'); // HR/Manager level
              if (item.label === 'Reports') return hasPermission('report:view') || hasPermission('company:edit');
              return true;
            }).map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200
                    ${
                      isActive
                        ? 'bg-blue-600 text-white font-semibold shadow-md'
                        : 'text-gray-300 hover:bg-slate-800 hover:text-blue-300'
                    }`
                  }
                >
                  <item.icon size={18} />

                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}