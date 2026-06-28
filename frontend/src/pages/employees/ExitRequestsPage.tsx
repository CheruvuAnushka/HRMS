import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Check, X } from 'lucide-react';

export default function ExitRequestsPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR) || false;

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      const res = await api.get('/employees/exit-requests/all');
      setRequests(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (id: string, status: string, isHrAction: boolean) => {
    try {
      const endpoint = isHrAction ? `/employees/exit-requests/${id}/hr` : `/employees/exit-requests/${id}/manager`;
      await api.put(endpoint, { status });
      fetchRequests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update request');
    }
  };

  if (loading) return <div className="p-6">Loading...</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Exit Requests</h1>
          <p className="text-sm text-text-muted">Manage employee exit workflows</p>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-lighter text-text-muted font-semibold border-b border-border">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Last Working Day</th>
              <th className="px-4 py-3">Manager Status</th>
              <th className="px-4 py-3">HR Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {requests.map((req) => (
              <tr key={req.id} className="hover:bg-surface-hover transition-colors">
                <td className="px-4 py-3 font-medium text-text-primary">
                  {req.employee.firstName} {req.employee.lastName}
                  <div className="text-xs text-text-muted">{req.employee.employeeCode}</div>
                </td>
                <td className="px-4 py-3 text-text-secondary">{req.reason || 'N/A'}</td>
                <td className="px-4 py-3 text-text-secondary">
                  {req.lastWorkingDate ? new Date(req.lastWorkingDate).toLocaleDateString() : 'N/A'}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
                    req.managerStatus === 'APPROVED' ? 'bg-green-500/10 text-green-500' :
                    req.managerStatus === 'REJECTED' ? 'bg-red-500/10 text-red-500' : 'bg-yellow-500/10 text-yellow-600'
                  }`}>
                    {req.managerStatus}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
                    req.hrManagerStatus === 'APPROVED' ? 'bg-green-500/10 text-green-500' :
                    req.hrManagerStatus === 'REJECTED' ? 'bg-red-500/10 text-red-500' : 'bg-yellow-500/10 text-yellow-600'
                  }`}>
                    {req.hrManagerStatus}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  {/* Manager Actions */}
                  {req.managerStatus === 'SUBMITTED' && !isHR && (
                    <>
                      <button onClick={() => handleAction(req.id, 'APPROVED', false)} className="p-1 rounded bg-green-500/10 text-green-500 hover:bg-green-500/20" title="Approve as Manager">
                        <Check size={16} />
                      </button>
                      <button onClick={() => handleAction(req.id, 'REJECTED', false)} className="p-1 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20" title="Reject as Manager">
                        <X size={16} />
                      </button>
                    </>
                  )}
                  {/* HR Actions */}
                  {req.hrManagerStatus === 'SUBMITTED' && isHR && (
                    <>
                      <button onClick={() => handleAction(req.id, 'APPROVED', true)} className="p-1 rounded bg-green-500/10 text-green-500 hover:bg-green-500/20" title="Approve as HR">
                        <Check size={16} />
                      </button>
                      <button onClick={() => handleAction(req.id, 'REJECTED', true)} className="p-1 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20" title="Reject as HR">
                        <X size={16} />
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {requests.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-text-muted italic">
                  No exit requests found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
