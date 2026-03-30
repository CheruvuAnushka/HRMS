import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuthStore } from './stores/authStore';

import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/DashboardPage';
import EmployeeListPage from './pages/employees/EmployeeListPage';
import OrganizationPage from './pages/organization/OrganizationPage';
import AttendancePage from './pages/attendance/AttendancePage';
import LeavePage from './pages/leave/LeavePage';
import HolidaysPage from './pages/holidays/HolidaysPage';
import {
  RecruitmentPage, PayrollPage, TravelExpensePage, DocumentsPage,
  PerformancePage, AssetsPage, NotificationsPage, ReportsPage, AuditPage,
} from './pages/PlaceholderPages';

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
                <Route path="/organization" element={<OrganizationPage />} />
                <Route path="/attendance" element={<AttendancePage />} />
                <Route path="/leave" element={<LeavePage />} />
                <Route path="/holidays" element={<HolidaysPage />} />
                <Route path="/recruitment" element={<RecruitmentPage />} />
                <Route path="/payroll" element={<PayrollPage />} />
                <Route path="/travel-expense" element={<TravelExpensePage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="/performance" element={<PerformancePage />} />
                <Route path="/assets" element={<AssetsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/audit" element={<AuditPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthLoader>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
