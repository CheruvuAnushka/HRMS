import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { getImageUrl } from '../../utils/image';
import { ArrowLeft, Clock, User, FileText, CheckCircle, XCircle } from 'lucide-react';
import { formatDisplayDate, formatDisplayTime } from '../../utils/date';

export default function AttendanceRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [request, setRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const [existingRecord, setExistingRecord] = useState<any>(null);

  const fetchRequest = () => {
    if (!id) return;
    api.get(`/attendance/requests/${id}`)
      .then(res => {
         setRequest(res.data.data);
         // Fetch existing attendance record for comparison
         return api.get('/attendance', {
           params: { employeeId: res.data.data.employeeId, startDate: res.data.data.date, endDate: res.data.data.date }
         });
      })
      .then(res => {
         if (res && res.data.data && res.data.data.length > 0) {
            setExistingRecord(res.data.data[0]);
         } else {
            setExistingRecord(null);
         }
      })
      .catch((err) => {
         console.error(err);
         if (!request) navigate('/attendance');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRequest(); }, [id]);

  const handleAction = async (status: string) => {
    try {
      await api.put(`/attendance/requests/${id}/status`, { status });
      fetchRequest();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-32"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500" /></div>;
  }
  if (!request) return <div className="text-center py-20 text-text-muted">Request not found.</div>;

  const workflowColors: Record<string, string> = {
    SUBMITTED: 'bg-blue-500/20 text-blue-400',
    RM_APPROVED: 'bg-yellow-500/20 text-yellow-400',
    HR_APPROVED: 'bg-green-500/20 text-green-400',
    REJECTED: 'bg-red-500/20 text-red-400',
  };

  const statusColors: Record<string, string> = {
    PRESENT: 'bg-green-500/20 text-green-400',
    HALF_DAY: 'bg-yellow-500/20 text-yellow-400',
  };

  // Manager (non-HR): approve SUBMITTED → RM_APPROVED
  // HR: approve SUBMITTED or RM_APPROVED → HR_APPROVED
  const isManager = !isHR;
  const canManagerApprove = isManager && request.workflowStatus === 'SUBMITTED';
  const canHRApprove = isHR && (request.workflowStatus === 'SUBMITTED' || request.workflowStatus === 'RM_APPROVED');
  const canApprove = canManagerApprove || canHRApprove;
  const approveStatus = isHR ? 'HR_APPROVED' : 'RM_APPROVED';
  const approveLabel = isHR ? (request.workflowStatus === 'SUBMITTED' ? 'Approve (Skip to HR)' : 'Final Approve (HR)') : 'Approve (Manager)';

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <button onClick={() => navigate('/attendance')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Attendance
      </button>

      {/* Header */}
      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Attendance Request</h1>
            <p className="text-sm text-text-muted mt-1">
              {request.requestType?.replace('_', ' ')} — {(() => {
                const parts = typeof request.date === 'string' && request.date.includes('-') ? request.date.split('T')[0].split('-').map(Number) : null;
                return parts ? new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : formatDisplayDate(request.date);
              })()}
            </p>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-sm font-semibold ${workflowColors[request.workflowStatus] || ''}`}>
            {request.workflowStatus?.replace('_', ' ')}
          </span>
        </div>

        {/* Employee Info */}
        {request.employee && (
          <div className="flex items-center gap-3 mb-6 p-3 bg-surface border border-border rounded-xl">
            <div className="p-2 rounded-lg bg-primary-500/10"><User size={18} className="text-primary-400" /></div>
            <div>
              <p className="text-sm font-medium text-text-primary">{request.employee.firstName} {request.employee.lastName}</p>
              <p className="text-xs text-text-muted">{request.employee.department?.name || ''} · {request.employee.office?.name || ''} · EMP-{request.employee.employeeCode}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="p-4 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <FileText size={14} className="text-text-muted" />
              <span className="text-xs text-text-muted">Request Type</span>
            </div>
            <p className="text-sm font-medium text-text-primary">{request.requestType?.replace('_', ' ')}</p>
          </div>
          <div className="p-4 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle size={14} className="text-text-muted" />
              <span className="text-xs text-text-muted">Requested Status</span>
            </div>
            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[request.requestedStatus] || 'bg-gray-500/15 text-gray-400'}`}>
              {request.requestedStatus?.replace('_', ' ')}
            </span>
          </div>
          <div className="p-4 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <Clock size={14} className="text-text-muted" />
              <span className="text-xs text-text-muted">Check In Time</span>
            </div>
            <p className="text-sm font-medium text-text-primary">{formatDisplayTime(request.checkInTime)}</p>
          </div>
          <div className="p-4 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-2">
              <Clock size={14} className="text-text-muted" />
              <span className="text-xs text-text-muted">Check Out Time</span>
            </div>
            <p className="text-sm font-medium text-text-primary">{formatDisplayTime(request.checkOutTime)}</p>
          </div>
        </div>

        {/* Existing Record Comparison */}
        <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
           <p className="text-xs font-medium text-text-secondary mb-3">Current System Record</p>
           {!existingRecord ? (
              <p className="text-sm text-text-muted">No attendance punches exist for this date yet.</p>
           ) : (
              <div className="flex flex-col gap-2">
                 <div className="flex justify-between items-center bg-background border border-border py-2 px-3 rounded text-sm">
                    <span className="text-text-muted">Status:</span>
                    <span className={`font-semibold ${statusColors[existingRecord.status] || ''}`}>{existingRecord.status}</span>
                 </div>
                 <div className="flex justify-between items-center bg-background border border-border py-2 px-3 rounded text-sm">
                    <span className="text-text-muted">Check In:</span>
                    <span className="font-medium text-text-primary">{formatDisplayTime(existingRecord.checkInTime)}</span>
                 </div>
                 <div className="flex justify-between items-center bg-background border border-border py-2 px-3 rounded text-sm">
                    <span className="text-text-muted">Check Out:</span>
                    <span className="font-medium text-text-primary">{formatDisplayTime(existingRecord.checkOutTime)}</span>
                 </div>
              </div>
           )}
        </div>

        {/* Reason */}
        <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
          <p className="text-xs font-medium text-text-secondary mb-2">Reason</p>
          <p className="text-sm text-text-primary">{request.reason}</p>
        </div>

        {/* Attachment */}
        {request.attachmentUrl && (
          <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
            <p className="text-xs font-medium text-text-secondary mb-3">Attachment / Proof</p>
            <div className="rounded-lg overflow-hidden border border-border">
              <img 
                src={getImageUrl(request.attachmentUrl)} 
                alt="Attendance Request Proof" 
                className="max-w-full h-auto max-h-96 object-contain bg-background"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
            <a 
              href={getImageUrl(request.attachmentUrl)} 
              target="_blank" 
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-sm text-primary-400 hover:text-primary-300"
            >
              <FileText size={14} /> View Full Image
            </a>
          </div>
        )}

        {/* Rejection reason */}
        {request.rejectionReason && (
          <div className="mt-4 p-4 bg-red-500/5 border border-red-500/20 rounded-xl">
            <p className="text-xs font-medium text-red-400 mb-1">Rejection Reason</p>
            <p className="text-sm text-text-primary">{request.rejectionReason}</p>
          </div>
        )}

        {/* Approval stage info */}
        {(request.workflowStatus === 'SUBMITTED' || request.workflowStatus === 'RM_APPROVED') && (
          <div className="mt-4 p-3 bg-yellow-500/5 border border-yellow-500/20 rounded-xl">
            {request.workflowStatus === 'SUBMITTED' ? (
              <>
                <p className="text-xs font-semibold text-yellow-400">Step 1 of 2 — Pending Manager Approval</p>
                <p className="text-xs text-text-muted mt-0.5">Reporting manager must approve before HR gives final approval.</p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-yellow-400">Step 2 of 2 — Pending HR Final Approval</p>
                <p className="text-xs text-text-muted mt-0.5">Manager has approved. Awaiting HR final approval.</p>
              </>
            )}
          </div>
        )}

        {/* Approval timeline */}
        <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
          <p className="text-xs font-medium text-text-secondary mb-3">Timeline</p>
          <div className="space-y-2 text-xs text-text-muted">
            <p>📋 Submitted: {new Date(request.createdAt).toLocaleString()}</p>
            {request.approvedAt && (
              <p>✅ Approved: {new Date(request.approvedAt).toLocaleString()} {request.approvedByName ? `by ${request.approvedByName}` : ''}</p>
            )}
            {request.rejectedAt && (
              <p>❌ Rejected: {new Date(request.rejectedAt).toLocaleString()} {request.rejectedByName ? `by ${request.rejectedByName}` : ''}</p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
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
