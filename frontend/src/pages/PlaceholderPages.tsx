// Placeholder pages for modules that will be built out later.
// Each follows the same pattern with proper layout integration.

import { Construction } from 'lucide-react';

function ComingSoonPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
      <div className="p-4 rounded-2xl bg-primary-500/10 mb-4">
        <Construction size={40} className="text-primary-400" />
      </div>
      <h1 className="text-2xl font-bold text-text-primary mb-2">{title}</h1>
      <p className="text-sm text-text-muted max-w-md">{description}</p>
    </div>
  );
}

export function RecruitmentPage() {
  return <ComingSoonPage title="Recruitment" description="Job openings, applicants, interviews, and offer letters. Full pipeline management." />;
}
export function PayrollPage() {
  return <ComingSoonPage title="Payroll" description="Salary structures, payroll runs, salary slips, and revisions with full encryption." />;
}
export function TravelExpensePage() {
  return <ComingSoonPage title="Travel & Expense" description="Travel requests, expense claims, advance salary management." />;
}
export function DocumentsPage() {
  return <ComingSoonPage title="Documents" description="Employee document management with secure uploads and access control." />;
}
export function PerformancePage() {
  return <ComingSoonPage title="Performance" description="Performance reviews, goals/KPIs, and appraisals." />;
}
export function AssetsPage() {
  return <ComingSoonPage title="Assets" description="Asset inventory, assignment tracking, and returns." />;
}
export function NotificationsPage() {
  return <ComingSoonPage title="Notifications" description="In-app notifications for HR events and workflow updates." />;
}
export function ReportsPage() {
  return <ComingSoonPage title="Reports" description="Attendance, leave, salary, and expense reports with Excel export." />;
}
export function AuditPage() {
  return <ComingSoonPage title="Audit Log" description="Track all sensitive data access and changes across the system." />;
}
