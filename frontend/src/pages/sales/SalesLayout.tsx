import { useEffect } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Building2, 
  CalendarCheck, 
  FileText, 
  Settings,
  Package,
  Users,
  BarChart3,
  IndianRupee
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

const salesNavItems = [
  { path: '/sales/dashboard', label: 'Overview', shortLabel: 'Overview', desc: 'Field stats & executive analytics', icon: LayoutDashboard },
  { path: '/sales/dealers', label: 'Dealers Directory', shortLabel: 'Dealers', desc: 'State, district & area registry', icon: Building2 },
  { path: '/sales/meetings', label: 'Field Visits & Meetings', shortLabel: 'Visits', desc: 'Daily routes, check-ins & follow-ups', icon: CalendarCheck },
  { path: '/sales/team', label: 'Sales Team', shortLabel: 'Team', desc: '5-tier hierarchy & members', icon: Users },
  { path: '/sales/reports', label: 'Reports & Analytics', shortLabel: 'Reports', desc: 'Person, State, District & Pincode analytics', icon: BarChart3 },
  { path: '/sales/quotations', label: 'Quotations & Invoicing', shortLabel: 'Quotations', desc: 'Proposals, estimates & payment ledger', icon: FileText },
  { path: '/sales/payments', label: 'All Payments', shortLabel: 'Payments', desc: 'Central payments ledger linked to quotes & orders', icon: IndianRupee },
  { path: '/sales/items', label: 'Items Catalog', shortLabel: 'Items', desc: 'Solar modules, inverters & prices', icon: Package },
  { path: '/sales/catalogs', label: 'Supplier Catalogs', shortLabel: 'Catalogs', desc: 'Supplier PDFs and brochures', icon: FileText },
  { path: '/sales/settings', label: 'Settings', shortLabel: 'Settings', desc: 'Quotation defaults & team access', icon: Settings },
];

export default function SalesLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isSuperAdmin, canAccessSalesCrm } = useAuthStore();

  const hasSuperAdmin = isSuperAdmin();
  const hasAccess = canAccessSalesCrm();

  // Navigation guard
  useEffect(() => {
    if (!hasAccess) {
      navigate('/');
    } else if (location.pathname.startsWith('/sales/settings') && !hasSuperAdmin) {
      navigate('/sales/dashboard');
    }
  }, [location.pathname, hasAccess, hasSuperAdmin, navigate]);

  // Filter out Settings for non-super admins
  const visibleNavItems = salesNavItems.filter(item => 
    item.path !== '/sales/settings' || hasSuperAdmin
  );

  // Current active item
  const currentItem = visibleNavItems.find(item => 
    location.pathname === item.path || (item.path !== '/sales/dashboard' && location.pathname.startsWith(item.path))
  ) || visibleNavItems[0] || salesNavItems[0];

  return (
    <div className="-m-3.5 sm:-m-4 lg:-m-5 flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50/60">
      {/* Top Sales Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-2 sm:px-6 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="truncate text-slate-900 font-bold hidden sm:inline">{currentItem.shortLabel}</span>
          <span className="text-slate-400 font-normal hidden sm:inline">|</span>

          {/* Quick Tabs Bar (Horizontal Pills) */}
          <nav className="flex items-center gap-1 overflow-x-auto py-0.5 max-w-full">
            {visibleNavItems.map((item) => {
              const isActive = location.pathname === item.path || 
                (item.path !== '/sales/dashboard' && location.pathname.startsWith(item.path));
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`
                    flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md font-medium whitespace-nowrap transition-all
                    ${isActive 
                      ? 'bg-slate-900 text-white shadow-xs font-semibold' 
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

      </header>

      {/* Main Body Area */}
      <div className="flex-1 flex min-w-0">
        {/* Content Area with Maximum Horizontal Space */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-y-auto overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
