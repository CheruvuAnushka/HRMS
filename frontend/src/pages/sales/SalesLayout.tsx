import { useState, useEffect } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  Target, 
  FileText, 
  Settings,
  Activity,
  Package,
  Menu,
  X,
  PanelLeftClose,
  PanelLeft,
  ChevronRight
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

const salesNavItems = [
  { path: '/sales/dashboard', label: 'Dashboard', shortLabel: 'Dashboard', desc: 'KPIs & Funnel Breakdown', icon: LayoutDashboard },
  { path: '/sales/leads', label: 'Leads & Deals', shortLabel: 'Leads', desc: 'Manage opportunities & stages', icon: Target },
  { path: '/sales/contacts', label: 'Contacts', shortLabel: 'Contacts', desc: 'Clients & prospects directory', icon: Users },
  { path: '/sales/activities', label: 'Activities', shortLabel: 'Activities', desc: 'Meetings & follow-ups', icon: Activity },
  { path: '/sales/quotations', label: 'Quotations', shortLabel: 'Quotations', desc: 'Proposals, solar estimates & GST', icon: FileText },
  { path: '/sales/items', label: 'Items Catalog', shortLabel: 'Items', desc: 'Products, solar specs & prices', icon: Package },
  { path: '/sales/settings', label: 'Settings', shortLabel: 'Settings', desc: 'Stages, categories & permissions', icon: Settings },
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

  // Load pinned state from localStorage (default to false for max workspace space)
  const [isPinned, setIsPinned] = useState<boolean>(() => {
    return localStorage.getItem('sk_sales_sidebar_pinned') === 'true';
  });

  // Drawer open state (on-call modal/drawer)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Toggle pin
  const togglePin = () => {
    setIsPinned(prev => {
      const next = !prev;
      localStorage.setItem('sk_sales_sidebar_pinned', String(next));
      return next;
    });
  };

  // Close drawer on navigation
  const handleNavClick = (path: string) => {
    setIsDrawerOpen(false);
    navigate(path);
  };

  // Current active item
  const currentItem = visibleNavItems.find(item => 
    location.pathname === item.path || (item.path !== '/sales/dashboard' && location.pathname.startsWith(item.path))
  ) || visibleNavItems[0] || salesNavItems[0];

  return (
    <div className="-m-4 lg:-m-6 flex flex-col min-h-[calc(100vh-4rem)] bg-slate-50/60">
      {/* Top Sales Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-2 sm:px-6 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* On-call Menu Trigger Button */}
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900/10 cursor-pointer"
            title="Open Sales Navigation Menu"
          >
            <Menu className="w-4 h-4 text-slate-600" />
            <span className="hidden sm:inline">Sales Menu</span>
            <span className="text-slate-400 font-normal hidden sm:inline">|</span>
            <span className="truncate text-slate-900 font-bold">{currentItem.shortLabel}</span>
          </button>

          {/* Quick Tabs Bar (Horizontal Pills) */}
          <nav className="hidden md:flex items-center gap-1 overflow-x-auto py-0.5 max-w-2xl">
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

        {/* Right Action: Pin / Unpin Side Panel Toggle */}
        <div className="flex items-center gap-2">
          <button
            onClick={togglePin}
            className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
              isPinned
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
            }`}
            title={isPinned ? 'Collapse Side Panel for full width' : 'Pin slim side panel'}
          >
            {isPinned ? (
              <>
                <PanelLeftClose className="w-3.5 h-3.5" />
                <span>Pinned</span>
              </>
            ) : (
              <>
                <PanelLeft className="w-3.5 h-3.5" />
                <span>Dock Panel</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Body Area */}
      <div className="flex-1 flex min-w-0">
        {/* Pinned Slim Side Panel (When user desires persistent slim sidebar) */}
        {isPinned && (
          <aside className="hidden lg:flex flex-col w-48 bg-white border-r border-slate-200 shrink-0">
            <div className="p-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">CRM Modules</span>
              <button 
                onClick={togglePin} 
                title="Collapse Side Panel"
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded transition-colors cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>
            <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const isActive = location.pathname === item.path || 
                  (item.path !== '/sales/dashboard' && location.pathname.startsWith(item.path));
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={`
                      flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg font-medium transition-colors group
                      ${isActive 
                        ? 'bg-slate-900 text-white shadow-xs font-semibold' 
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }
                    `}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'}`} />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        )}

        {/* Content Area with Maximum Horizontal Space */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      {/* On-Call Slide-Over Drawer (Visible only when called via button, disappears after selecting) */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />

          {/* Drawer Panel */}
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-white shadow-2xl border-r border-slate-200 flex flex-col z-50">
            {/* Drawer Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Sales CRM Navigation</h2>
                <p className="text-[11px] text-slate-500">Select a section to switch immediately</p>
              </div>
              <button
                onClick={() => setIsDrawerOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nav Items List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const isActive = location.pathname === item.path || 
                  (item.path !== '/sales/dashboard' && location.pathname.startsWith(item.path));
                const Icon = item.icon;

                return (
                  <button
                    key={item.path}
                    onClick={() => handleNavClick(item.path)}
                    className={`w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition-all group cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <div className={`p-2 rounded-lg mt-0.5 ${
                      isActive ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 group-hover:bg-white'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${isActive ? 'text-white' : 'text-slate-900'}`}>
                          {item.label}
                        </span>
                        <ChevronRight className={`w-3.5 h-3.5 ${isActive ? 'text-slate-300' : 'text-slate-400 group-hover:translate-x-0.5 transition-transform'}`} />
                      </div>
                      <p className={`text-[11px] truncate mt-0.5 ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Want persistent sidebar?</span>
              <button
                onClick={() => {
                  togglePin();
                  setIsDrawerOpen(false);
                }}
                className="text-xs font-semibold text-slate-900 hover:underline flex items-center gap-1 cursor-pointer"
              >
                {isPinned ? 'Unpin Panel' : 'Pin to Left'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
