import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { ArrowLeft, Plane, User, Clock, CheckCircle, XCircle, CreditCard, Edit2, Trash2 } from 'lucide-react';
import { ApplyTravelModal } from './TravelPage';

export default function TravelRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [request, setRequest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const [showEdit, setShowEdit] = useState(false);

  const fetchRequest = () => {
    if (!id) return;
    api.get(`/travel-expense/travel-requests/${id}`)
      .then(res => setRequest(res.data.data))
      .catch(() => navigate('/travel-expense'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRequest(); }, [id]);

  const handleAction = async (status: string) => {
    try {
      await api.put(`/travel-expense/travel-requests/${id}/status`, { status });
      fetchRequest();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this travel request?')) return;
    try {
      await api.delete(`/travel-expense/travel-requests/${id}`);
      navigate('/travel-expense');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete');
    }
  };

  if (loading) return <div className="flex items-center justify-center py-32"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500" /></div>;
  if (!request) return <div className="text-center py-20 text-text-muted">Travel request not found.</div>;

  const workflowColors: Record<string, string> = {
    SUBMITTED: 'bg-blue-500/20 text-blue-400',
    RM_APPROVED: 'bg-yellow-500/20 text-yellow-400',
    HR_APPROVED: 'bg-green-500/20 text-green-400',
    COMPLETED: 'bg-green-500/20 text-green-400',
    REJECTED: 'bg-red-500/20 text-red-400',
  };

  // RM can approve SUBMITTED; HR can approve SUBMITTED or RM_APPROVED
  const isRM = !isHR;
  const canApprove =
    (isRM && request.workflowStatus === 'SUBMITTED') ||
    (isHR && (request.workflowStatus === 'SUBMITTED' || request.workflowStatus === 'RM_APPROVED'));
  const canReject =
    (isRM && request.workflowStatus === 'SUBMITTED') ||
    (isHR && (request.workflowStatus === 'SUBMITTED' || request.workflowStatus === 'RM_APPROVED'));

  const isCreator = request.employeeId === user?.employeeId;
  const canEdit = (isCreator && request.workflowStatus === 'SUBMITTED') || isHR || user?.roles?.some(r => r.name === 'SuperAdmin');
  const canDelete = canEdit;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/travel-expense')}
          className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
          <ArrowLeft size={16} /> Back to Travel
        </button>
        <div className="flex items-center gap-3">
          {canEdit && (
            <button onClick={() => setShowEdit(true)} className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-text-secondary bg-surface border border-border rounded-lg hover:bg-surface-hover transition-colors">
              <Edit2 size={14} /> Edit
            </button>
          )}
          {canDelete && (
            <button onClick={handleDelete} className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-red-500 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100 transition-colors">
              <Trash2 size={14} /> Delete
            </button>
          )}
        </div>
      </div>

      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Travel Request</h1>
            <p className="text-sm text-text-muted mt-1">{request.purpose}</p>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-sm font-semibold ${workflowColors[request.workflowStatus] || 'bg-gray-500/20 text-gray-400'}`}>
            {request.workflowStatus?.replace('_', ' ')}
          </span>
        </div>

        {request.employee && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 p-3 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary-500/10"><User size={18} className="text-primary-400" /></div>
              <div>
                <p className="text-sm font-medium text-text-primary">{request.employee.firstName} {request.employee.lastName}</p>
                <p className="text-xs text-text-muted">{request.employee.department?.name || ''} · {request.employee.office?.name || ''} · EMP-{request.employee.employeeCode}</p>
              </div>
            </div>
            {request.approvedByName && (
              <div className="text-right">
                <p className="text-xs text-text-muted">Approved By</p>
                <p className="text-sm font-medium text-green-400">{request.approvedByName}</p>
              </div>
            )}
            
            {request.rejectedByName && (
              <div className="text-right">
                <p className="text-xs text-text-muted">Rejected By</p>
                <p className="text-sm font-medium text-red-400">{request.rejectedByName}</p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <InfoBox icon={Plane} label="Destination" value={request.destination} />
          <InfoBox icon={Plane} label="Travel Mode" value={request.travelMode} />
          <InfoBox icon={Clock} label="Start Date" value={new Date(request.travelStartDate).toLocaleDateString('en', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' })} />
          <InfoBox icon={Clock} label="End Date" value={new Date(request.travelEndDate).toLocaleDateString('en', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' })} />
          <InfoBox icon={CreditCard} label="Estimated Cost" value={request.estimatedCost ? `₹${Number(request.estimatedCost).toLocaleString('en-IN')}` : 'Not provided'} />
          <InfoBox icon={CreditCard} label="Advance Requested" value={request.advanceRequested ? `₹${Number(request.advanceRequested).toLocaleString('en-IN')}` : 'None'} />
          {request.projectLead && <InfoBox icon={CreditCard} label="Project / Lead" value={request.projectLead} />}
        </div>

        {request.description && (
          <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
            <p className="text-xs font-medium text-text-secondary mb-2">Description</p>
            <p className="text-sm text-text-primary">{request.description}</p>
          </div>
        )}

        {request.rejectionReason && (
          <div className="mt-4 p-4 bg-red-500/5 border border-red-500/20 rounded-xl">
            <p className="text-xs font-medium text-red-400 mb-1">Rejection Reason</p>
            <p className="text-sm text-text-primary">{request.rejectionReason}</p>
          </div>
        )}

        <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
          <p className="text-xs font-medium text-text-secondary mb-3">Timeline</p>
          <div className="space-y-2 text-xs text-text-muted">
            <p>📋 Submitted: {new Date(request.createdAt).toLocaleString()}</p>
            {request.approvedAt && <p>✅ Approved: {new Date(request.approvedAt).toLocaleString()}</p>}
            {request.rejectedAt && <p>❌ Rejected: {new Date(request.rejectedAt).toLocaleString()}</p>}
          </div>
        </div>

        {(canApprove || canReject) && (
          <div className="flex gap-3 mt-6 pt-4 border-t border-border">
            {canApprove && (
              <button onClick={() => handleAction(isHR ? 'HR_APPROVED' : 'RM_APPROVED')}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-500 text-sm font-medium transition-colors">
                <CheckCircle size={16} /> Approve
              </button>
            )}
            {canReject && (
              <button onClick={() => handleAction('REJECTED')}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-500 text-sm font-medium transition-colors">
                <XCircle size={16} /> Reject
              </button>
            )}
          </div>
        )}
      </div>
      {showEdit && (
        <ApplyTravelModal 
          initialData={request} 
          requestId={request.id} 
          onClose={() => setShowEdit(false)} 
          onSuccess={() => { setShowEdit(false); fetchRequest(); }} 
        />
      )}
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
