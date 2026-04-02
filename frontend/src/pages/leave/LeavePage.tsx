import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { CalendarDays, FileText, Users, Plus, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

type Tab = 'balance' | 'my-applications' | 'team-applications';

export default function LeavePage() {
  const [tab, setTab] = useState<Tab>('balance');
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const [showApply, setShowApply] = useState(false);

  const tabs = [
    { key: 'balance' as const, label: 'My Balance', icon: CalendarDays },
    { key: 'my-applications' as const, label: 'My Applications', icon: FileText },
    { key: 'team-applications' as const, label: isHR ? 'All Applications' : 'Team Applications', icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Leave Management</h1>
          <p className="text-sm text-text-muted mt-1">Manage leave applications and balances</p>
        </div>
        {(tab === 'balance' || tab === 'my-applications') && (
          <button onClick={() => setShowApply(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
            <Plus size={16} /> Apply Leave
          </button>
        )}
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === key ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'
            }`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {tab === 'balance' && <BalanceTab />}
      {tab === 'my-applications' && <MyApplicationsTab />}
      {tab === 'team-applications' && <TeamApplicationsTab isHR={!!isHR} />}

      {showApply && <ApplyLeaveModal onClose={() => setShowApply(false)} onSuccess={() => { setShowApply(false); setTab('my-applications'); }} />}
    </div>
  );
}

// ─── BALANCE TAB ────────────────────────────

function BalanceTab() {
  const [balances, setBalances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/leave/my-balance')
      .then(res => setBalances(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;

  if (balances.length === 0) {
    return (
      <div className="text-center py-16 text-text-muted">
        <CalendarDays size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-sm">No leave balances allocated yet. Contact your HR to set up leave allocations.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {balances.map((b: any) => (
        <div key={b.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/30 transition-colors">
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-primary-500/10"><CalendarDays size={16} className="text-primary-400" /></div>
            <span className="text-sm font-semibold text-text-primary">{b.leaveType?.name}</span>
            <span className="text-xs text-text-muted ml-auto">{b.leaveType?.code}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 bg-surface rounded-lg">
              <p className="text-xl font-bold text-text-primary">{b.allocated}</p>
              <p className="text-[10px] text-text-muted uppercase">Allocated</p>
            </div>
            <div className="p-2 bg-surface rounded-lg">
              <p className="text-xl font-bold text-yellow-400">{b.used}</p>
              <p className="text-[10px] text-text-muted uppercase">Used</p>
            </div>
            <div className="p-2 bg-surface rounded-lg">
              <p className="text-xl font-bold text-green-400">{b.balance}</p>
              <p className="text-[10px] text-text-muted uppercase">Balance</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── MY APPLICATIONS TAB ────────────────────

function MyApplicationsTab() {
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/leave/applications/my')
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;

  if (apps.length === 0) {
    return (
      <div className="text-center py-16 text-text-muted">
        <FileText size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-sm">No leave applications yet. Click "Apply Leave" to submit one.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {['Leave Type', 'From', 'To', 'Days', 'Unit', 'Reason', 'Status'].map(h => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {apps.map(app => (
            <tr key={app.id}
              onClick={() => navigate(`/leave/${app.id}`)}
              className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer">
              <td className="px-4 py-3 text-sm font-medium text-text-primary">{app.leaveType?.name}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{new Date(app.startDate).toLocaleDateString('en', { day: '2-digit', month: 'short' })}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{new Date(app.endDate).toLocaleDateString('en', { day: '2-digit', month: 'short' })}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{app.totalDays}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{app.leaveUnit?.replace('_', ' ')}</td>
              <td className="px-4 py-3 text-sm text-text-secondary truncate max-w-[150px]">{app.reason || '—'}</td>
              <td className="px-4 py-3"><WorkflowBadge status={app.workflowStatus} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── TEAM APPLICATIONS TAB ──────────────────

function TeamApplicationsTab({ isHR }: { isHR: boolean }) {
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const navigate = useNavigate();

  const fetchApps = () => {
    setLoading(true);
    const params: any = {};
    if (filter) params.status = filter;
    api.get('/leave/applications/team', { params })
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchApps(); }, [filter]);

  const handleAction = async (id: string, status: string) => {
    try {
      await api.put(`/leave/applications/${id}/status`, { status });
      fetchApps();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['', 'SUBMITTED', 'MANAGER_APPROVED', 'HR_APPROVED', 'REJECTED'].map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
            }`}>
            {s ? s.replace('_', ' ') : 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
      ) : apps.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <Users size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">{isHR ? 'No leave applications from any employee.' : 'No leave applications from your reportees.'}</p>
        </div>
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Leave Type', 'Dates', 'Days', 'Reason', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {apps.map(app => (
                <tr key={app.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-text-primary">{app.employee?.firstName} {app.employee?.lastName}</p>
                    <p className="text-xs text-text-muted">{app.employee?.department?.name || ''}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{app.leaveType?.name}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary cursor-pointer hover:text-primary-400"
                    onClick={() => navigate(`/leave/${app.id}`)}>
                    {new Date(app.startDate).toLocaleDateString('en', { day: '2-digit', month: 'short' })} – {new Date(app.endDate).toLocaleDateString('en', { day: '2-digit', month: 'short' })}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{app.totalDays}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary truncate max-w-[150px]">{app.reason || '—'}</td>
                  <td className="px-4 py-3"><WorkflowBadge status={app.workflowStatus} /></td>
                  <td className="px-4 py-3">
                    {(app.workflowStatus === 'SUBMITTED' || app.workflowStatus === 'MANAGER_APPROVED') && (
                      <div className="flex gap-1.5">
                        <button onClick={() => handleAction(app.id, isHR ? 'HR_APPROVED' : 'MANAGER_APPROVED')}
                          className="p-1.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20" title="Approve">
                          <CheckCircle size={16} />
                        </button>
                        <button onClick={() => handleAction(app.id, 'REJECTED')}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20" title="Reject">
                          <XCircle size={16} />
                        </button>
                      </div>
                    )}
                    {app.workflowStatus === 'HR_APPROVED' && <span className="text-xs text-green-400">Approved</span>}
                    {app.workflowStatus === 'REJECTED' && <span className="text-xs text-red-400">Rejected</span>}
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

// ─── APPLY LEAVE MODAL ──────────────────────

function ApplyLeaveModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [form, setForm] = useState({
    leaveTypeId: '',
    startDate: '',
    endDate: '',
    totalDays: 1,
    leaveUnit: 'FULL_DAY',
    reason: '',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/leave/types').then(res => {
      const types = res.data.data || [];
      setLeaveTypes(types);
      if (types.length > 0) setForm(f => ({ ...f, leaveTypeId: types[0].id }));
    });
  }, []);

  // Auto-calculate days
  useEffect(() => {
    if (form.startDate && form.endDate) {
      const start = new Date(form.startDate);
      const end = new Date(form.endDate);
      if (end >= start) {
        let days = 0;
        const d = new Date(start);
        while (d <= end) {
          if (d.getDay() !== 0) days++; // Skip Sundays
          d.setDate(d.getDate() + 1);
        }
        if (form.leaveUnit !== 'FULL_DAY') days = Math.max(days - 0.5, 0.5);
        setForm(f => ({ ...f, totalDays: days }));
      }
    }
  }, [form.startDate, form.endDate, form.leaveUnit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/leave/applications', form);
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to apply');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Apply for Leave</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-text-muted mb-1">Leave Type *</label>
            <select required value={form.leaveTypeId} onChange={e => setForm({ ...form, leaveTypeId: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
              {leaveTypes.map(t => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Start Date *</label>
              <input required type="date" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">End Date *</label>
              <input required type="date" value={form.endDate} min={form.startDate}
                onChange={e => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Leave Unit</label>
              <select value={form.leaveUnit} onChange={e => setForm({ ...form, leaveUnit: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="FULL_DAY">Full Day</option>
                <option value="FIRST_HALF">First Half</option>
                <option value="SECOND_HALF">Second Half</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Total Days</label>
              <input type="number" step="0.5" min={0.5} value={form.totalDays}
                onChange={e => setForm({ ...form, totalDays: parseFloat(e.target.value) || 1 })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Reason</label>
            <textarea value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} rows={3}
              placeholder="Optional reason for leave..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">
              {loading ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── SHARED ─────────────────────────────────

const workflowConfig: Record<string, { bg: string; text: string; icon: any }> = {
  DRAFT: { bg: 'bg-gray-500/15', text: 'text-gray-400', icon: AlertCircle },
  SUBMITTED: { bg: 'bg-blue-500/15', text: 'text-blue-400', icon: Clock },
  MANAGER_APPROVED: { bg: 'bg-yellow-500/15', text: 'text-yellow-400', icon: CheckCircle },
  HR_APPROVED: { bg: 'bg-green-500/15', text: 'text-green-400', icon: CheckCircle },
  REJECTED: { bg: 'bg-red-500/15', text: 'text-red-400', icon: XCircle },
};

function WorkflowBadge({ status }: { status: string }) {
  const cfg = workflowConfig[status] || { bg: 'bg-gray-500/15', text: 'text-gray-400', icon: AlertCircle };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.text}`}>
      <Icon size={12} /> {status?.replace('_', ' ')}
    </span>
  );
}
