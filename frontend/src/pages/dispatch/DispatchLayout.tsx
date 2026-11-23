import { useEffect } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Truck, 
  Boxes, 
  Users, 
  Settings,
  ShieldAlert,
  IndianRupee
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import DispatchLowStockAlert from '../../components/dispatch/DispatchLowStockAlert';

const dispatchNavItems = [
  { path: '/dispatch/dashboard', label: 'Overview', shortLabel: 'Overview', desc: 'Dispatch volume, timelines & stock health', icon: LayoutDashboard },
  { path: '/dispatch/orders', label: 'Dispatch Orders & Fulfillment', shortLabel: 'Orders', desc: 'Accepted quotations, logistics & fulfillment', icon: Truck },
  { path: '/dispatch/payments', label: 'All Payments', shortLabel: 'Payments', desc: 'Complete payments ledger across quotes & orders', icon: IndianRupee },
  { path: '/dispatch/inventory', label: 'Stock & Inventory', shortLabel: 'Inventory', desc: 'Real-time item stocks, low alerts & stock adjustments', icon: Boxes },
  { path: '/dispatch/team', label: 'Dispatch Team', shortLabel: 'Team', desc: 'Logistics personnel & dispatch executives', icon: Users },
  { path: '/dispatch/settings', label: 'Settings & Roles', shortLabel: 'Settings', desc: 'Dispatch hierarchy ladder & user assignments', icon: Settings },
];

export default function DispatchLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isSuperAdmin, canAccessDispatch, user } = useAuthStore();

  const hasSuperAdmin = isSuperAdmin();
  const hasAccess = typeof canAccessDispatch === 'function' ? canAccessDispatch() : true;

  // Determine if manager / admin
  const roleCode = user?.dispatchRole?.toUpperCase();
  const canAccessSettings = hasSuperAdmin || roleCode === 'DISPATCH_HEAD' || roleCode === 'DISPATCH_RM';

  // Navigation guard
  useEffect(() => {
    if (!hasAccess) {
      navigate('/');
    } else if (location.pathname.startsWith('/dispatch/settings') && !canAccessSettings) {
      navigate('/dispatch/dashboard');
    }
  }, [location.pathname, hasAccess, canAccessSettings, navigate]);

  const visibleNavItems = dispatchNavItems.filter(item => 
    item.path !== '/dispatch/settings' || canAccessSettings
  );

  return (
    <div className="-m-3.5 sm:-m-4 lg:-m-5 flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50/70">
      {/* Top Dispatch Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-2.5 sm:px-6 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
            <span className="truncate text-slate-900 font-bold text-sm sm:text-base">
              Dispatch & Logistics
            </span>
          </div>
          <span className="text-slate-300 font-normal hidden sm:inline">|</span>

          {/* Quick Navigation Pills */}
          <nav className="flex items-center gap-1 overflow-x-auto py-0.5 max-w-full">
            {visibleNavItems.map((item) => {
              const isActive = location.pathname === item.path || 
                (item.path !== '/dispatch/dashboard' && location.pathname.startsWith(item.path));
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`
                    flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg font-medium whitespace-nowrap transition-all
                    ${isActive 
                      ? 'bg-amber-600 text-white shadow-xs font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }
                  `}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  {item.shortLabel}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <DispatchLowStockAlert />
          {user?.dispatchRole && (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-lg text-[11px] font-bold text-amber-900">
              <ShieldAlert size={12} className="text-amber-600" />
              <span>Role: {user.dispatchRole}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Body Area */}
      <div className="flex-1 flex min-w-0">
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
