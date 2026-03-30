import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Users, Building2, CalendarDays, ClipboardList,
  Clock, Plane, DollarSign, FileText, Target, Package, Bell,
  Calendar, BarChart3, Shield, UserPlus, Settings,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Employees', path: '/employees', icon: Users },
  { label: 'Organization', path: '/organization', icon: Building2 },
  { label: 'Attendance', path: '/attendance', icon: Clock },
  { label: 'Leave', path: '/leave', icon: CalendarDays },
  { label: 'Holidays', path: '/holidays', icon: Calendar },
  { label: 'Recruitment', path: '/recruitment', icon: UserPlus },
  { label: 'Payroll', path: '/payroll', icon: DollarSign },
  { label: 'Travel & Expense', path: '/travel-expense', icon: Plane },
  { label: 'Documents', path: '/documents', icon: FileText },
  { label: 'Performance', path: '/performance', icon: Target },
  { label: 'Assets', path: '/assets', icon: Package },
  { label: 'Reports', path: '/reports', icon: BarChart3 },
  { label: 'Notifications', path: '/notifications', icon: Bell },
  { label: 'Audit Log', path: '/audit', icon: Shield },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={onClose} />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-surface-light border-r border-border
          transform transition-transform duration-200 ease-in-out
          lg:translate-x-0 lg:static lg:z-auto
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center px-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
              <span className="text-white font-bold text-sm">HR</span>
            </div>
            <div>
              <h1 className="text-sm font-bold text-text-primary">MK Solar</h1>
              <p className="text-[10px] text-text-muted">HRMS Platform</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 overflow-y-auto h-[calc(100%-4rem)]">
          <ul className="space-y-0.5">
            {navItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150
                    ${isActive
                      ? 'bg-primary-600/20 text-primary-400 font-medium'
                      : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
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
