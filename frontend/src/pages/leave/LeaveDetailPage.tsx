import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { ArrowLeft, CalendarDays, User, Clock, CheckCircle, XCircle } from 'lucide-react';

export default function LeaveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [app, setApp] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');

  const fetchApp = () => {
    if (!id) return;
    api.get(`/leave/applications/${id}`)
      .then(res => setApp(res.data.data))
      .catch(() => navigate('/leave'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchApp(); }, [id]);

  const handleAction = async (status: string) => {
    try {
      await api.put(`/leave/applications/${id}/status`, { status });
      fetchApp();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  if (loading) return <div className="flex items-center justify-center py-32"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500" /></div>;
  if (!app) return <div className="text-center py-20 text-text-muted">Application not found.</div>;

  const workflowColors: Record<string, string> = {
    SUBMITTED: 'bg-blue-500/20 text-blue-400',
    MANAGER_APPROVED: 'bg-yellow-500/20 text-yellow-400',
    HR_APPROVED: 'bg-green-500/20 text-green-400',
    REJECTED: 'bg-red-500/20 text-red-400',
  };

  // Manager (non-HR) can approve SUBMITTED → MANAGER_APPROVED
  // HR can approve SUBMITTED or MANAGER_APPROVED → HR_APPROVED
  const isManager = !isHR; // simplified: any logged-in user who isn't HR is treated as a manager for their team
  const canManagerApprove = isManager && app.workflowStatus === 'SUBMITTED';
  const canHRApprove = isHR && (app.workflowStatus === 'SUBMITTED' || app.workflowStatus === 'MANAGER_APPROVED');
  const canApprove = canManagerApprove || canHRApprove;
  const approveStatus = isHR ? 'HR_APPROVED' : 'MANAGER_APPROVED';
  const approveLabel = isHR ? (app.workflowStatus === 'SUBMITTED' ? 'Approve (Skip to HR)' : 'Final Approve (HR)') : 'Approve (Manager)';

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <button onClick={() => navigate('/leave')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Leave
      </button>

      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Leave Application</h1>
            <p className="text-sm text-text-muted mt-1">{app.leaveType?.name} ({app.leaveType?.code})</p>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-sm font-semibold ${workflowColors[app.workflowStatus] || 'bg-gray-500/20 text-gray-400'}`}>
            {app.workflowStatus?.replace('_', ' ')}
          </span>
        </div>

        {app.employee && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 p-3 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary-500/10"><User size={18} className="text-primary-400" /></div>
              <div>
                <p className="text-sm font-medium text-text-primary">{app.employee.firstName} {app.employee.lastName}</p>
                <p className="text-xs text-text-muted">{app.employee.department?.name || ''} · {app.employee.office?.name || ''} · EMP-{app.employee.employeeCode}</p>
              </div>
            </div>
            
            {app.approvedByName && (
              <div className="text-right">
                <p className="text-xs text-text-muted">Approved By</p>
                <p className="text-sm font-medium text-green-400">{app.approvedByName}</p>
              </div>
            )}
            
            {app.rejectedByName && (
              <div className="text-right">
                <p className="text-xs text-text-muted">Rejected By</p>
                <p className="text-sm font-medium text-red-400">{app.rejectedByName}</p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <InfoBox icon={CalendarDays} label="Start Date"
            value={new Date(app.startDate).toLocaleDateString('en', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' })} />
          <InfoBox icon={CalendarDays} label="End Date"
            value={new Date(app.endDate).toLocaleDateString('en', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' })} />
          <InfoBox icon={Clock} label="Total Days" value={`${app.totalDays} day(s)`} />
          <InfoBox icon={Clock} label="Leave Unit" value={app.leaveUnit?.replace('_', ' ')} />
        </div>

        {app.reason && (
          <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
            <p className="text-xs font-medium text-text-secondary mb-2">Reason</p>
            <p className="text-sm text-text-primary">{app.reason}</p>
          </div>
        )}

        {app.rejectionReason && (
          <div className="mt-4 p-4 bg-red-500/5 border border-red-500/20 rounded-xl">
            <p className="text-xs font-medium text-red-400 mb-1">Rejection Reason</p>
            <p className="text-sm text-text-primary">{app.rejectionReason}</p>
          </div>
        )}

        {/* Approval stage info */}
        {(app.workflowStatus === 'SUBMITTED' || app.workflowStatus === 'MANAGER_APPROVED') && (
          <div className="mt-4 p-3 bg-yellow-500/5 border border-yellow-500/20 rounded-xl flex items-center gap-3">
            <div className="flex-1">
              {app.workflowStatus === 'SUBMITTED' ? (
                <>
                  <p className="text-xs font-semibold text-yellow-400">Step 1 of 2 — Pending Manager Approval</p>
                  <p className="text-xs text-text-muted mt-0.5">Manager must approve before it goes to HR for final approval.</p>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold text-yellow-400">Step 2 of 2 — Pending HR Final Approval</p>
                  <p className="text-xs text-text-muted mt-0.5">Manager has approved. Awaiting HR final approval.</p>
                </>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
          <p className="text-xs font-medium text-text-secondary mb-3">Timeline</p>
          <div className="space-y-2 text-xs text-text-muted">
            <p>📋 Submitted: {new Date(app.createdAt).toLocaleString()}</p>
            {app.approvedAt && <p>✅ Approved: {new Date(app.approvedAt).toLocaleString()}</p>}
            {app.rejectedAt && <p>❌ Rejected: {new Date(app.rejectedAt).toLocaleString()}</p>}
          </div>
        </div>

        {canApprove && (
          <div className="flex gap-3 mt-6 pt-4 border-t border-border">
            <button onClick={() => handleAction(approveStatus)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-500 text-sm font-medium transition-colors">
              <CheckCircle size={16} /> {approveLabel}
            </button>
            <button onClick={() => handleAction('REJECTED')}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-500 text-sm font-medium transition-colors">
              <XCircle size={16} /> Reject
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoBox({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="p-4 bg-surface border border-border rounded-xl">
      <div className="flex items-center gap-2 mb-2">
        <Icon size={14} className="text-text-muted" />
        <span className="text-xs text-text-muted">{label}</span>
      </div>
      <p className="text-sm font-medium text-text-primary">{value}</p>
    </div>
  );
}
