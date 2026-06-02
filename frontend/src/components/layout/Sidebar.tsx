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
  Target,
  BarChart3,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Attendance', path: '/attendance', icon: Clock },
  { label: 'Employees', path: '/employees', icon: Users },
  { label: 'Organization', path: '/organization', icon: Building2 },
  { label: 'Leave', path: '/leave', icon: CalendarDays },
  { label: 'Holidays', path: '/holidays', icon: Calendar },
  { label: 'Reports', path: '/reports', icon: BarChart3 },
  { label: 'Travel Req', path: '/travel-expense', icon: Plane },
  { label: 'Org Chart', path: '/organization-chart', icon: Target },
  { label: 'Settings', path: '/settings', icon: Settings },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-[#1E2A44] border-r border-[#2D3B58]
          transform transition-transform duration-200 ease-in-out
          lg:translate-x-0 lg:static lg:z-auto
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="h-16 flex items-center px-6 border-b border-[#2D3B58]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
              <span className="text-white font-bold text-sm">HR</span>
            </div>

            <div>
              <h1 className="text-sm font-bold text-white">
                Cityscene HRMS
              </h1>
              <p className="text-[10px] text-gray-300">
                Platform
              </p>
            </div>
          </div>
        </div>

        <nav className="p-3 overflow-y-auto h-[calc(100%-4rem)]">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150
                    ${
                      isActive
                        ? 'bg-white text-[#1E2A44] font-semibold shadow-sm'
                        : 'text-gray-300 hover:bg-[#24324F] hover:text-white'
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
