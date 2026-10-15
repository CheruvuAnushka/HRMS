import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';

interface ProtectedRouteProps {
  requireSuperHR?: boolean;
}

export default function ProtectedRoute({ requireSuperHR = false }: ProtectedRouteProps) {
  const { isAuthenticated, isSuperHR, isCrmOnly } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // If user is CRM only and attempts to access non-sales HRMS routes, redirect to sales dashboard
  if (typeof isCrmOnly === 'function' && isCrmOnly() && !location.pathname.startsWith('/sales')) {
    return <Navigate to="/sales/dashboard" replace />;
  }

  if (requireSuperHR && !isSuperHR()) {
    // If they don't have permission, send them to the default dashboard
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
