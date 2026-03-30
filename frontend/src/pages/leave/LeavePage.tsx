import { useEffect, useState } from 'react';
import api from '../../services/api';
import { CalendarDays, Plus, Check, X } from 'lucide-react';

interface LeaveApplication {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  leaveUnit: string;
  reason: string;
  workflowStatus: string;
  employee?: { firstName: string; lastName: string; employeeCode: string };
  leaveType?: { name: string; code: string };
}

interface LeaveBalance {
  id: string;
  allocated: number;
  used: number;
  balance: number;
  leaveType: { name: string; code: string };
}

export default function LeavePage() {
  const [tab, setTab] = useState<'balance' | 'applications' | 'requests'>('balance');
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const fetch = async () => {
      try {
        if (tab === 'balance') {
          const { data } = await api.get('/leave/my-balance');
          setBalances(data.data);
        } else {
          const { data } = await api.get('/leave/applications');
          setApplications(data.data);
        }
      } catch (err) { console.error(err); }
      setLoading(false);
    };
    fetch();
  }, [tab]);

  const statusColors: Record<string, string> = {
    DRAFT: 'bg-text-muted/20 text-text-muted',
    SUBMITTED: 'bg-primary-500/20 text-primary-400',
    RM_APPROVED: 'bg-primary-500/20 text-primary-400',
    HR_APPROVED: 'bg-accent-500/20 text-accent-500',
    COMPLETED: 'bg-accent-500/20 text-accent-500',
    REJECTED: 'bg-danger-500/20 text-danger-500',
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Leave Management</h1>
          <p className="text-sm text-text-muted">Manage leave applications and balances</p>
        </div>
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-lg p-1 w-fit">
        {[
          { key: 'balance', label: 'My Balance' },
          { key: 'applications', label: 'All Applications' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as any)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all
              ${tab === t.key ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="animate-pulse space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-16 bg-surface-card border border-border rounded-xl" />)}
        </div>
      ) : tab === 'balance' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {balances.map((b) => (
            <div key={b.id} className="bg-surface-card border border-border rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <CalendarDays size={16} className="text-primary-400" />
                <span className="text-sm font-medium text-text-primary">{b.leaveType.name}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-lg font-bold text-text-primary">{b.allocated}</p>
                  <p className="text-xs text-text-muted">Allocated</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-warning-500">{b.used}</p>
                  <p className="text-xs text-text-muted">Used</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-accent-500">{b.balance}</p>
                  <p className="text-xs text-text-muted">Balance</p>
                </div>
              </div>
            </div>
          ))}
          {balances.length === 0 && <p className="text-text-muted text-sm col-span-full">No leave allocations found</p>}
        </div>
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Leave Type', 'Dates', 'Days', 'Status'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {applications.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-12 text-text-muted">No applications found</td></tr>
              ) : applications.map((app) => (
                <tr key={app.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3 text-sm text-text-primary">{app.employee?.firstName} {app.employee?.lastName}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{app.leaveType?.name}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary">
                    {new Date(app.startDate).toLocaleDateString()} - {new Date(app.endDate).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{app.totalDays}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[app.workflowStatus] || ''}`}>
                      {app.workflowStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
