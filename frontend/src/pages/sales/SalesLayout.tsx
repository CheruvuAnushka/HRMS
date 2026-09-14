import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  Target, 
  FileText, 
  Settings,
  Activity,
  Package
} from 'lucide-react';

const salesNavItems = [
  { path: '/sales/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/sales/leads', label: 'Leads', icon: Target },
  { path: '/sales/contacts', label: 'Contacts', icon: Users },
  { path: '/sales/activities', label: 'Activities', icon: Activity },
  { path: '/sales/quotations', label: 'Quotations', icon: FileText },
  { path: '/sales/items', label: 'Items Catalog', icon: Package },
  { path: '/sales/settings', label: 'Settings', icon: Settings },
];

export default function SalesLayout() {
  const location = useLocation();

  return (
    <div className="flex h-[calc(100vh-4rem)]">
      {/* Sales Sub-Sidebar */}
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-800">Sales CRM</h2>
          <p className="text-sm text-gray-500">Manage leads & quotes</p>
        </div>
        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {salesNavItems.map((item) => {
            const isActive = location.pathname.startsWith(item.path);
            const Icon = item.icon;
            
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`
                  flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors
                  ${isActive 
                    ? 'bg-blue-50 text-blue-700' 
                    : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                  }
                `}
              >
                <Icon 
                  className={`mr-3 h-5 w-5 ${isActive ? 'text-blue-700' : 'text-gray-400'}`} 
                />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto bg-gray-50 p-8">
        <Outlet />
      </div>
    </div>
  );
}
