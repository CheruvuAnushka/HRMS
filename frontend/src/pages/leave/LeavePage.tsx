import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { CalendarDays, FileText, Users, Plus, Clock, CheckCircle, XCircle, AlertCircle, Download } from 'lucide-react';
import { exportToCSV } from '../../utils/export';
import { ApplyLeaveModal } from './ApplyLeaveModal';

type Tab = 'balance' | 'my-applications' | 'team-applications';

export default function LeavePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get('tab') as Tab) || 'balance';
  
  const setTab = (newTab: Tab) => {
    setSearchParams({ tab: newTab });
  };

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
  const [searchParams] = useSearchParams();
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  
  // Dashboard routes PENDING, APPROVED, REJECTED. 
  // Let's map Dashboard status to Leave workflow status.
  const initialStatus = searchParams.get('status');
  let defaultFilter = '';
  if (initialStatus === 'PENDING') defaultFilter = 'SUBMITTED';
  else if (initialStatus === 'APPROVED') defaultFilter = 'HR_APPROVED';
  else if (initialStatus === 'REJECTED') defaultFilter = 'REJECTED';
  else if (initialStatus) defaultFilter = initialStatus; // fallback
  
  const [filter, setFilter] = useState(defaultFilter);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(searchParams.get('companyId') || '');
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>(searchParams.get('officeId') || '');
  const [month, setMonth] = useState<string>(searchParams.get('month') || '');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedCompanyId) {
      api.get('/org/offices').then(res => {
        const allOffices = res.data.data || [];
        setOffices(allOffices.filter((o: any) => o.companyId === selectedCompanyId));
      }).catch(() => {});
    } else {
      setOffices([]);
      setSelectedOfficeId('');
    }
  }, [selectedCompanyId]);

  const fetchApps = () => {
    setLoading(true);
    const params: any = {};
    if (filter) params.status = filter;
    if (selectedCompanyId) params.companyId = selectedCompanyId;
    if (selectedOfficeId) params.officeId = selectedOfficeId;
    if (month) params.month = month;
    api.get('/leave/applications/team', { params })
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchApps(); }, [filter, selectedCompanyId, selectedOfficeId, month]);

  const handleAction = async (id: string, status: string) => {
    try {
      await api.put(`/leave/applications/${id}/status`, { status });
      fetchApps();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  const handleExport = () => {
    const exportData = apps.map(app => ({
      Employee: `${app.employee?.firstName} ${app.employee?.lastName}`,
      Department: app.employee?.department?.name || '',
      LeaveType: app.leaveType?.name,
      StartDate: new Date(app.startDate).toLocaleDateString(),
      EndDate: new Date(app.endDate).toLocaleDateString(),
      Days: app.totalDays,
      Reason: app.reason || '',
      Status: app.workflowStatus
    }));
    exportToCSV(exportData, 'team_leave_applications');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {['', 'SUBMITTED', 'MANAGER_APPROVED', 'HR_APPROVED', 'REJECTED'].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
              }`}>
              {s ? s.replace('_', ' ') : 'All'}
            </button>
          ))}
          
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          
          {isHR && (
            <>
              <select value={selectedCompanyId} onChange={e => setSelectedCompanyId(e.target.value)}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="">All Companies</option>
                {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>

              {selectedCompanyId && offices.length > 0 && (
                <select value={selectedOfficeId} onChange={e => setSelectedOfficeId(e.target.value)}
                  className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                  <option value="">All Offices</option>
                  {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              )}
            </>
          )}
        </div>
        
        <button onClick={handleExport} className="flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:border-text-muted transition-colors">
          <Download size={14} /> Export
        </button>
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
                <tr key={app.id} 
                    className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer"
                    onClick={(e) => {
                      // Prevent navigation if clicking action buttons
                      if ((e.target as HTMLElement).closest('button')) return;
                      navigate(`/leave/${app.id}`);
                    }}>
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-text-primary">{app.employee?.firstName} {app.employee?.lastName}</p>
                    <p className="text-xs text-text-muted">{app.employee?.department?.name || ''}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{app.leaveType?.name}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary">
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
