import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuthStore } from './stores/authStore';
import { ToastProvider } from './contexts/ToastContext';

import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import { ChunkErrorBoundary } from './components/layout/ChunkErrorBoundary';

import { lazy, Suspense } from 'react';

const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));

const EmployeeListPage = lazy(() => import('./pages/employees/EmployeeListPage'));
const EmployeeDetailPage = lazy(() => import('./pages/employees/EmployeeDetailPage'));
const ExitedEmployeesPage = lazy(() => import('./pages/employees/ExitedEmployeesPage'));
const SalaryAdvancePage = lazy(() => import('./pages/salary-advance/SalaryAdvancePage'));

const OrganizationPage = lazy(() => import('./pages/organization/OrganizationPage'));
const OrgChartPage = lazy(() => import('./pages/organization/OrgChartPage'));

const AttendancePage = lazy(() => import('./pages/attendance/AttendancePage'));
const AttendanceDetailPage = lazy(() => import('./pages/attendance/AttendanceDetailPage'));
const AttendanceRequestDetailPage = lazy(() => import('./pages/attendance/AttendanceRequestDetailPage'));

const LeavePage = lazy(() => import('./pages/leave/LeavePage'));
const LeaveDetailPage = lazy(() => import('./pages/leave/LeaveDetailPage'));

const HolidaysPage = lazy(() => import('./pages/holidays/HolidaysPage'));

const TravelPage = lazy(() => import('./pages/travel/TravelPage'));
const TravelRequestDetailPage = lazy(() => import('./pages/travel/TravelRequestDetailPage'));
const TravelLogsPage = lazy(() => import('./pages/travel/TravelLogsPage'));

const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage'));

const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));

const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const RatingEnginePage = lazy(() => import('./pages/ratings/RatingEnginePage'));
const RatingDetailPage = lazy(() => import('./pages/ratings/RatingDetailPage'));

const ExpensePage = lazy(() => import('./pages/expenses/ExpensePage'));
const ExpenseDetailPage = lazy(() => import('./pages/expenses/ExpenseDetailPage'));
// const PerformancePage = lazy(() => import('./pages/performance/PerformancePage'));
const SalaryPage = lazy(() => import('./pages/payroll/SalaryPage'));

// Sales Module
const SalesLayout = lazy(() => import('./pages/sales/SalesLayout'));
const SalesDashboardPage = lazy(() => import('./pages/sales/SalesDashboardPage'));
const DealersPage = lazy(() => import('./pages/sales/DealersPage'));
const DealerDetailPage = lazy(() => import('./pages/sales/DealerDetailPage'));
const MeetingsPage = lazy(() => import('./pages/sales/MeetingsPage'));
const ScheduleMeetingsPage = lazy(() => import('./pages/sales/ScheduleMeetingsPage'));
const QuotationsPage = lazy(() => import('./pages/sales/QuotationsPage'));
const CreateQuotationPage = lazy(() => import('./pages/sales/CreateQuotationPage'));
const QuotationDetailPage = lazy(() => import('./pages/sales/QuotationDetailPage'));
const CatalogsPage = lazy(() => import('./pages/sales/CatalogsPage'));
const SalesItemsPage = lazy(() => import('./pages/sales/SalesItemsPage'));
const SalesTeamPage = lazy(() => import('./pages/sales/SalesTeamPage'));
const SalesReportsPage = lazy(() => import('./pages/sales/SalesReportsPage'));
const SalesSettingsPage = lazy(() => import('./pages/sales/SalesSettingsPage'));
const AllPaymentsPage = lazy(() => import('./pages/common/AllPaymentsPage'));

// Dispatch Module
const DispatchLayout = lazy(() => import('./pages/dispatch/DispatchLayout'));
const DispatchDashboardPage = lazy(() => import('./pages/dispatch/DispatchDashboardPage'));
const DispatchOrdersPage = lazy(() => import('./pages/dispatch/DispatchOrdersPage'));
const DispatchOrderDetailPage = lazy(() => import('./pages/dispatch/DispatchOrderDetailPage'));
const DispatchInventoryPage = lazy(() => import('./pages/dispatch/DispatchInventoryPage'));
const DispatchTeamPage = lazy(() => import('./pages/dispatch/DispatchTeamPage'));
const DispatchSettingsPage = lazy(() => import('./pages/dispatch/DispatchSettingsPage'));


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthLoader({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, loadProfile, isLoading } =
    useAuthStore();

  useEffect(() => {
    if (isAuthenticated) {
      loadProfile();
    }
  }, [isAuthenticated, loadProfile]);

  if (isAuthenticated && isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-muted">
            Loading...
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
        <AuthLoader>
          <ChunkErrorBoundary>
            <Suspense fallback={
              <div className="min-h-screen flex items-center justify-center bg-surface">
                <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
              </div>
            }>
              <Routes>

            {/* Login */}
            <Route
              path="/login"
              element={<LoginPage />}
            />

            {/* Public Pages */}
            <Route
              path="/privacy"
              element={<PrivacyPolicyPage />}
            />

            {/* Protected Routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>

                {/* Dashboard */}
                <Route
                  path="/"
                  element={<DashboardPage />}
                />

                {/* Employees */}
                <Route
                  path="/employees"
                  element={<EmployeeListPage />}
                />

                <Route
                  path="/employees/:id"
                  element={<EmployeeDetailPage />}
                />

                <Route
                  path="/exit-requests"
                  element={<ExitedEmployeesPage />}
                />

                <Route
                  path="/salary-advances"
                  element={<SalaryAdvancePage />}
                />

                {/* Organization */}
                <Route
                  path="/organization"
                  element={<OrganizationPage />}
                />

                <Route
                  path="/organization-chart"
                  element={<OrgChartPage />}
                />

                {/* Attendance */}
                <Route
                  path="/attendance"
                  element={<AttendancePage />}
                />

                <Route
                  path="/attendance/:id"
                  element={<AttendanceDetailPage />}
                />

                <Route
                  path="/attendance/requests/:id"
                  element={<AttendanceRequestDetailPage />}
                />

                {/* Leave */}
                <Route
                  path="/leave"
                  element={<LeavePage />}
                />

                <Route
                  path="/leave/:id"
                  element={<LeaveDetailPage />}
                />

                {/* Holidays */}
                <Route
                  path="/holidays"
                  element={<HolidaysPage />}
                />

                {/* Travel */}
                <Route
                  path="/travel-expense"
                  element={<TravelPage />}
                />

                <Route
                  path="/travel-requests/:id"
                  element={<TravelRequestDetailPage />}
                />

                <Route
                  path="/travel-logs"
                  element={<TravelLogsPage />}
                />

                {/* Salary */}
                <Route
                  path="/salary-management"
                  element={<SalaryPage />}
                />

                {/* Expenses */}
                <Route
                  path="/expenses"
                  element={<ExpensePage />}
                />
                <Route
                  path="/expenses/:id"
                  element={<ExpenseDetailPage />}
                />

                {/* Reports */}
                <Route
                  path="/reports"
                  element={<ReportsPage />}
                />

                {/* Performance Ratings */}
                <Route
                  path="/ratings"
                  element={<RatingEnginePage />}
                />
                <Route
                  path="/ratings/details"
                  element={<RatingDetailPage />}
                />
                <Route
                  path="/ratings/details/:id"
                  element={<RatingDetailPage />}
                />

                {/* Sales CRM Module */}
                <Route path="sales" element={<SalesLayout />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<SalesDashboardPage />} />
                  <Route path="dealers" element={<DealersPage />} />
                  <Route path="dealers/:id" element={<DealerDetailPage />} />
                  <Route path="meetings" element={<MeetingsPage />} />
                  <Route path="meetings/schedule" element={<ScheduleMeetingsPage />} />
                  <Route path="quotations" element={<QuotationsPage />} />
                  <Route path="quotations/new" element={<CreateQuotationPage />} />
                  <Route path="quotations/:id/edit" element={<CreateQuotationPage />} />
                  <Route path="quotations/:id" element={<QuotationDetailPage />} />
                  <Route path="catalogs" element={<CatalogsPage />} />
                  <Route path="items" element={<SalesItemsPage />} />
                  <Route path="team" element={<SalesTeamPage />} />
                  <Route path="reports" element={<SalesReportsPage />} />
                  <Route path="payments" element={<AllPaymentsPage module="sales" />} />
                  <Route path="settings" element={<SalesSettingsPage />} />
                  <Route path="leads" element={<Navigate to="/sales/dealers" replace />} />
                  <Route path="contacts" element={<Navigate to="/sales/dealers" replace />} />
                  <Route path="activities" element={<Navigate to="/sales/meetings" replace />} />
                </Route>

                {/* Dispatch Module */}
                <Route path="dispatch" element={<DispatchLayout />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<DispatchDashboardPage />} />
                  <Route path="orders" element={<DispatchOrdersPage />} />
                  <Route path="orders/:id" element={<DispatchOrderDetailPage />} />
                  <Route path="payments" element={<AllPaymentsPage module="dispatch" />} />
                  <Route path="inventory" element={<DispatchInventoryPage />} />
                  <Route path="team" element={<DispatchTeamPage />} />
                  <Route path="settings" element={<DispatchSettingsPage />} />
                </Route>

                {/* Notifications */}
                <Route
                  path="/notifications"
                  element={<NotificationsPage />}
                />

                {/* Settings */}
                <Route
                  path="/settings"
                  element={<SettingsPage />}
                />

              </Route>
            </Route>

            </Routes>
            </Suspense>
          </ChunkErrorBoundary>
        </AuthLoader>
      </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}