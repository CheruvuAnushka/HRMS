process.env.TZ = 'Asia/Kolkata';

import 'express-async-errors';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { startAttendanceCron } from './services/attendanceCron';
// Route imports
import authRoutes from './modules/auth/auth.routes';
import orgRoutes from './modules/organization/org.routes';
import employeeRoutes from './modules/employee/employee.routes';
import leaveRoutes from './modules/leave/leave.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import holidayRoutes from './modules/holidays/holiday.routes';
import notificationRoutes from './modules/notifications/notification.routes';
import auditRoutes from './modules/audit/audit.routes';
import recruitmentRoutes from './modules/recruitment/recruitment.routes';
import payrollRoutes from './modules/payroll/payroll.routes';
import documentRoutes from './modules/documents/document.routes';
import assetRoutes from './modules/assets/asset.routes';
import travelExpenseRoutes from './modules/travel-expense/travel-expense.routes';
import travelLogRoutes from './modules/travel-expense/travel-log.routes';
import performanceRoutes from './modules/performance/performance.routes';
import ratingRoutes from './modules/ratings/rating.routes';
import userRoutes from './modules/users/user.routes';
import roleRoutes from './modules/roles/role.routes';
import onboardingRoutes from './modules/onboarding/onboarding.routes';
import reportsRoutes from './modules/reports/reports.routes';
import advanceRoutes from './modules/advance/advance.routes';
import salesRoutes from './modules/sales/sales.routes';
import catalogRoutes from './modules/sales/catalog.routes';
import dispatchRoutes from './modules/dispatch/dispatch.routes';
import { cleanupAllTenantsDispatchRoles } from './modules/dispatch/dispatch-hierarchy.helper';

const app = express();

// Global middleware
app.use(compression());
app.use(helmet());
app.use(cors({ 
  origin: env.CORS_ORIGIN.split(',').map(o => o.trim()), 
  credentials: true 
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files (protected in production)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

import dashboardRoutes from './modules/dashboard/dashboard.routes';

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/org', orgRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/holidays', holidayRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/recruitment', recruitmentRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/travel-expense', travelExpenseRoutes);
app.use('/api/expenses', travelExpenseRoutes);
app.use('/api/travel-logs', travelLogRoutes);
app.use('/api/travel', travelLogRoutes);
app.use('/api/performance', performanceRoutes);
app.use('/api/ratings', ratingRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/advances', advanceRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/sales/catalogs', catalogRoutes);
app.use('/api/dispatch', dispatchRoutes);

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(env.PORT, () => {
  console.log(`🚀 HRMS API server running on http://localhost:${env.PORT}`);
  console.log(`📋 Environment: ${env.NODE_ENV}`);
  
  // Start Cron Jobs
  startAttendanceCron();

  // Self-heal and sync canonical dispatch roles
  cleanupAllTenantsDispatchRoles().catch((e) => console.warn('Dispatch roles startup sync notice:', e.message));
});

export default app;
