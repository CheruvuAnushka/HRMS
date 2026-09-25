import { Menu, Bell, LogOut, Moon, Sun } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useThemeStore } from '../../stores/themeStore';
import { useNavigate } from 'react-router-dom';

interface HeaderProps {
  onMenuClick: () => void;
}

export default function Header({ onMenuClick }: HeaderProps) {
  const { user, logout } = useAuthStore();
  const { darkMode, toggleTheme } = useThemeStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="h-16 bg-surface-light border-b border-border flex items-center justify-between px-4 lg:px-6">
      {/* Left */}
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-lg hover:bg-surface-hover text-text-secondary"
        >
          <Menu size={20} />
        </button>

        <div className="hidden sm:block">
          <p className="text-xs text-text-muted">Welcome back,</p>
          <p className="text-sm font-medium text-text-primary">
            {user?.firstName} {user?.lastName}
          </p>
        </div>
      </div>

      {/* Right */}
      <div className="flex items-center gap-2">
        {/* Tenant badge */}
        <span className="hidden md:inline-flex items-center px-3 py-1 rounded-full bg-primary-600/20 text-primary-400 text-xs font-medium">
          {user?.tenantName}
        </span>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg hover:bg-surface-hover text-text-secondary transition-colors"
          title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {darkMode ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* Notifications */}
        <button
          onClick={() => navigate('/notifications')}
          className="relative p-2 rounded-lg hover:bg-surface-hover text-text-secondary transition-colors"
        >
          <Bell size={18} />
          <span className="absolute top-1 right-1 w-2 h-2 bg-danger-500 rounded-full"></span>
        </button>

        {/* Profile + Logout */}
        <div className="flex items-center gap-2 ml-2">
          {user?.profileImageUrl || user?.employee?.profileImageUrl ? (
            <img
              src={user.profileImageUrl || user.employee?.profileImageUrl}
              alt={`${user?.firstName} ${user?.lastName}`}
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-border"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
                (e.target as HTMLElement).nextElementSibling?.classList.remove('hidden');
              }}
            />
          ) : null}
          <div className={`w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xs font-bold shrink-0 ${user?.profileImageUrl || user?.employee?.profileImageUrl ? 'hidden' : ''}`}>
            {user?.firstName?.[0] || ''}
            {user?.lastName?.[0] || ''}
          </div>

          <button
            onClick={handleLogout}
            className="p-2 rounded-lg hover:bg-surface-hover text-text-secondary transition-colors"
            title="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}