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
  Truck,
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
  { path: '/dispatch', label: 'Dispatch', icon: Truck },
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
  const { hasPermission, canAccessSalesCrm, isCrmOnly, canAccessDispatch, isDispatchOnlyUser } = useAuthStore();
  const crmOnly = typeof isCrmOnly === 'function' ? isCrmOnly() : false;
  const dispatchOnly = typeof isDispatchOnlyUser === 'function' ? isDispatchOnlyUser() : false;
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-56
          bg-[#0B1120] border-r border-slate-700
          transform transition-transform duration-200 ease-in-out
          lg:translate-x-0 lg:static lg:z-auto
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Logo Section */}
        <div className="h-16 flex items-center px-4 border-b border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shadow-lg shrink-0 ${
              dispatchOnly
                ? 'bg-gradient-to-br from-amber-500 to-amber-700'
                : crmOnly
                ? 'bg-gradient-to-br from-indigo-500 to-indigo-700'
                : 'bg-gradient-to-br from-blue-500 to-blue-700'
            }`}>
              <span className="text-white font-bold text-xs">
                {dispatchOnly ? 'DSP' : crmOnly ? 'CRM' : 'HR'}
              </span>
            </div>

            <div className="min-w-0">
              <h1 className="text-xs font-bold text-white truncate">
                {dispatchOnly ? 'Cityscene Dispatch' : crmOnly ? 'Cityscene Sales' : 'Cityscene HRMS'}
              </h1>

              <p className="text-[9px] text-blue-400 truncate">
                {dispatchOnly ? 'Logistics & Stock' : crmOnly ? 'Field CRM' : 'Platform'}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-2 overflow-y-auto h-[calc(100%-4rem)]">
          <ul className="space-y-0.5">
            {navItems.filter(item => {
              // Dispatch Only users only see Dispatch
              if (dispatchOnly) {
                return item.label === 'Dispatch';
              }
              // CRM Only users only see Sales CRM
              if (crmOnly) {
                return item.label === 'Sales CRM';
              }
              if (item.label === 'Dispatch') return typeof canAccessDispatch === 'function' ? canAccessDispatch() : true;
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
                    `flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs lg:text-[13px] transition-all duration-200
                    ${
                      isActive
                        ? 'bg-blue-600 text-white font-semibold shadow-md'
                        : 'text-gray-300 hover:bg-slate-800 hover:text-blue-300'
                    }`
                  }
                >
                  <item.icon size={17} className="shrink-0" />

                  <span className="truncate">{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}