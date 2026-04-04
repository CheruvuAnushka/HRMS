import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuthStore } from './stores/authStore';

import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/DashboardPage';
import EmployeeListPage from './pages/employees/EmployeeListPage';
import EmployeeDetailPage from './pages/employees/EmployeeDetailPage';
import OrganizationPage from './pages/organization/OrganizationPage';
import AttendancePage from './pages/attendance/AttendancePage';
import AttendanceDetailPage from './pages/attendance/AttendanceDetailPage';
import AttendanceRequestDetailPage from './pages/attendance/AttendanceRequestDetailPage';
import LeavePage from './pages/leave/LeavePage';
import LeaveDetailPage from './pages/leave/LeaveDetailPage';
import HolidaysPage from './pages/holidays/HolidaysPage';
import SettingsPage from './pages/settings/SettingsPage';
import TravelPage from './pages/travel/TravelPage';
import TravelRequestDetailPage from './pages/travel/TravelRequestDetailPage';
import NotificationsPage from './pages/notifications/NotificationsPage';
import OrgChartPage from './pages/organization/OrgChartPage';
import ReportsPage from './pages/reports/ReportsPage';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function AuthLoader({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loadProfile, isLoading } = useAuthStore();

  useEffect(() => {
    if (isAuthenticated) loadProfile();
  }, []);

  if (isAuthenticated && isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-muted">Loading...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthLoader>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/employees" element={<EmployeeListPage />} />
                <Route path="/employees/:id" element={<EmployeeDetailPage />} />
                <Route path="/organization" element={<OrganizationPage />} />
                <Route path="/attendance" element={<AttendancePage />} />
                <Route path="/attendance/requests/:id" element={<AttendanceRequestDetailPage />} />
                <Route path="/attendance/:id" element={<AttendanceDetailPage />} />
                <Route path="/leave" element={<LeavePage />} />
                <Route path="/leave/:id" element={<LeaveDetailPage />} />
                <Route path="/holidays" element={<HolidaysPage />} />
                <Route path="/travel-expense" element={<TravelPage />} />
                <Route path="/travel-requests/:id" element={<TravelRequestDetailPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/organization-chart" element={<OrgChartPage />} />
                <Route path="/reports" element={<ReportsPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthLoader>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
