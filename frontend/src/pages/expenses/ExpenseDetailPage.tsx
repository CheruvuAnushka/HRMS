import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Wallet, ArrowLeft, Calendar, CheckCircle, XCircle, User, AlertCircle, Paperclip } from 'lucide-react';

export default function ExpenseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [claim, setClaim] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [approvedAmounts, setApprovedAmounts] = useState<Record<string, number>>({});

  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');

  const fetchClaim = () => {
    if (!id) return;
    api.get(`/travel-expense/expense-claims/${id}`)
      .then(res => {
        const data = res.data.data;
        setClaim(data);
        const amounts: Record<string, number> = {};
        data.items?.forEach((item: any) => {
          amounts[item.id] = item.approvedAmount != null ? item.approvedAmount : item.amount;
        });
        setApprovedAmounts(amounts);
      })
      .catch(() => navigate('/expenses'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchClaim(); }, [id]);

  const handleAction = async (status: string) => {
    setActionLoading(true);
    try {
      const payload: any = { status };
      if (status !== 'REJECTED') {
        payload.approvedItems = Object.entries(approvedAmounts).map(([itemId, approvedAmount]) => ({
          itemId,
          approvedAmount
        }));
      }
      await api.put(`/travel-expense/expense-claims/${id}/status`, payload);
      fetchClaim();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;
  if (!claim) return null;

  const statusColors: Record<string, string> = {
    SUBMITTED:   'bg-blue-500/20 text-blue-400',
    RM_APPROVED: 'bg-yellow-500/20 text-yellow-400',
    HR_APPROVED: 'bg-green-500/20 text-green-400',
    REJECTED:    'bg-red-500/20 text-red-400',
  };

  // RM can approve SUBMITTED; HR can approve SUBMITTED or RM_APPROVED
  const isRM = !isHR;
  const canApprove =
    (isRM && claim.workflowStatus === 'SUBMITTED') ||
    (isHR && (claim.workflowStatus === 'SUBMITTED' || claim.workflowStatus === 'RM_APPROVED'));
  const canReject =
    claim.workflowStatus === 'SUBMITTED' || claim.workflowStatus === 'RM_APPROVED';

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <button onClick={() => navigate('/expenses')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Expenses
      </button>

      {/* Header card */}
      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-start justify-between">
          <div className="flex gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary-500/10 flex items-center justify-center text-primary-500">
              <Wallet size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">{claim.title}</h1>
              <p className="text-sm text-text-secondary mt-1">
                Claimed by: {claim.employee?.firstName} {claim.employee?.lastName}
                {claim.employee?.employeeCode && <span className="text-text-muted ml-2">· EMP-{claim.employee.employeeCode}</span>}
              </p>
              {claim.employee?.department?.name && (
                <p className="text-xs text-text-muted mt-0.5 flex items-center gap-1">
                  <User size={11} /> {claim.employee.department.name}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${statusColors[claim.workflowStatus] || 'bg-gray-500/20 text-gray-400'}`}>
              {claim.workflowStatus?.replace(/_/g, ' ')}
            </span>
            {claim.approvedByName && (
              <div className="text-right">
                <p className="text-[10px] text-text-muted">Approved By</p>
                <p className="text-xs font-medium text-green-400">{claim.approvedByName}</p>
              </div>
            )}
            {claim.rejectedByName && (
              <div className="text-right">
                <p className="text-[10px] text-text-muted">Rejected By</p>
                <p className="text-xs font-medium text-red-400">{claim.rejectedByName}</p>
              </div>
            )}
          </div>
        </div>

        {/* Project / Lead tag */}
        {claim.projectLead && (
          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-500/10 border border-primary-500/20">
            <span className="text-xs text-text-muted">Project / Lead:</span>
            <span className="text-xs font-semibold text-primary-400">{claim.projectLead}</span>
          </div>
        )}

        {/* Linked travel request */}
        {claim.travelRequest && (
          <div className="mt-4 p-3 bg-primary-500/5 border border-primary-500/20 rounded-xl">
            <p className="text-xs text-text-muted mb-0.5">Linked Travel Request</p>
            <p className="text-sm font-medium text-primary-400">{claim.travelRequest.purpose} — {claim.travelRequest.destination}</p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-6 mt-6">
          <div>
            <p className="text-xs text-text-muted mb-1">Total Amount</p>
            <p className="text-2xl font-bold text-text-primary">₹{claim.totalAmount?.toLocaleString('en-IN')}</p>
          </div>
          {claim.approvedAmount != null && (
            <div>
              <p className="text-xs text-text-muted mb-1">Approved Amount</p>
              <p className="text-2xl font-bold text-green-400">₹{claim.approvedAmount?.toLocaleString('en-IN')}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-text-muted mb-1">Date Submitted</p>
            <p className="text-sm font-medium text-text-primary flex items-center gap-2">
              <Calendar size={14} className="text-text-secondary" />
              {new Date(claim.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </p>
          </div>
        </div>

        {/* Rejection reason */}
        {claim.rejectionReason && (
          <div className="mt-4 p-4 bg-red-500/5 border border-red-500/20 rounded-xl flex gap-3">
            <AlertCircle size={16} className="text-red-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-medium text-red-400 mb-1">Rejection Reason</p>
              <p className="text-sm text-text-primary">{claim.rejectionReason}</p>
            </div>
          </div>
        )}

        {/* Action buttons */}
        {(canApprove || canReject) && (
          <div className="flex gap-3 mt-6 pt-4 border-t border-border">
            {canApprove && (
              <button
                onClick={() => handleAction(isHR ? 'HR_APPROVED' : 'RM_APPROVED')}
                disabled={actionLoading}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-500 text-sm font-medium transition-colors disabled:opacity-50">
                <CheckCircle size={16} /> {actionLoading ? 'Processing...' : 'Approve'}
              </button>
            )}
            {canReject && (
              <button
                onClick={() => handleAction('REJECTED')}
                disabled={actionLoading}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-500 text-sm font-medium transition-colors disabled:opacity-50">
                <XCircle size={16} /> {actionLoading ? 'Processing...' : 'Reject'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Line items */}
      <div>
        <h3 className="text-lg font-bold text-text-primary mb-3">Line Items</h3>
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-surface-light border-b border-border text-xs text-text-muted uppercase font-medium">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Attachments</th>
                <th className="px-4 py-3 text-right">Claimed</th>
                <th className="px-4 py-3 text-right">Approved</th>
              </tr>
            </thead>
            <tbody className="text-sm divide-y divide-border">
              {claim.items?.map((item: any) => (
                <tr key={item.id} className="hover:bg-surface transition-colors">
                  <td className="px-4 py-3 text-text-secondary">{new Date(item.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                  <td className="px-4 py-3 font-medium text-text-primary">{item.expenseType?.name}</td>
                  <td className="px-4 py-3 text-text-secondary">{item.description || '—'}</td>
                  <td className="px-4 py-3 text-text-secondary">
                    {item.receiptUrls && item.receiptUrls.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {item.receiptUrls.map((url: string, idx: number) => (
                          <a key={idx} href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2 py-1 bg-primary-500/10 text-primary-500 hover:bg-primary-500/20 rounded text-xs transition-colors">
                            <Paperclip size={12} /> View {idx + 1}
                          </a>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 font-bold text-text-primary text-right">
                    <span className={item.approvedAmount != null && item.approvedAmount !== item.amount ? 'line-through text-text-muted text-xs mr-2' : ''}>
                      ₹{item.amount?.toLocaleString('en-IN')}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-bold text-text-primary text-right">
                    {canApprove ? (
                      <input
                        type="number"
                        step="0.01"
                        value={approvedAmounts[item.id] !== undefined ? approvedAmounts[item.id] : ''}
                        onChange={e => setApprovedAmounts({ ...approvedAmounts, [item.id]: parseFloat(e.target.value) || 0 })}
                        className="w-24 px-2 py-1 bg-surface border border-border rounded text-sm text-right focus:outline-none focus:border-primary-500 ml-auto"
                      />
                    ) : (
                      <span className={item.approvedAmount != null && item.approvedAmount !== item.amount ? 'text-green-500' : ''}>
                        ₹{(item.approvedAmount != null ? item.approvedAmount : item.amount)?.toLocaleString('en-IN')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-border bg-surface-light">
              <tr>
                <td colSpan={4} className="px-4 py-3 text-sm font-semibold text-text-secondary text-right">Total</td>
                <td className="px-4 py-3 text-sm font-bold text-text-primary text-right">₹{claim.totalAmount?.toLocaleString('en-IN')}</td>
                <td className="px-4 py-3 text-base font-bold text-primary-500 text-right">
                  {canApprove ? (
                    `₹${Object.values(approvedAmounts).reduce((a, b) => a + (b || 0), 0).toLocaleString('en-IN')}`
                  ) : (
                    `₹${(claim.approvedAmount != null ? claim.approvedAmount : claim.totalAmount)?.toLocaleString('en-IN')}`
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
