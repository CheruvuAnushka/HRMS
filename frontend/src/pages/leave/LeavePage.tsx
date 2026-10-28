import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import { CalendarDays, FileText, Users, Plus, Clock, CheckCircle, XCircle, AlertCircle, Download } from 'lucide-react';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import { exportToCSV } from '../../utils/export';
import { ApplyLeaveModal } from './ApplyLeaveModal';

type Tab = 'balance' | 'my-applications' | 'all-applications';

export default function LeavePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const isSuperAdmin = user?.roles?.some(r => r.name === 'Super Admin' || r.name === 'SuperAdmin');
  const isManager = user?.roles?.some(r => r.name === 'Manager');
  const [showApply, setShowApply] = useState(false);
  const [editLeave, setEditLeave] = useState<any>(null);

  // Tab ordering rules:
  //   Super Admin            → All Applications ONLY (no personal leaves)
  //   Super HR / HR          → All Applications FIRST, personal tabs LAST
  //   Manager only           → Team Applications FIRST, personal tabs LAST
  //   Regular employee       → personal tabs only
  let tabs: { key: Tab; label: string; icon: any }[];
  if (isSuperAdmin) {
    tabs = [
      { key: 'all-applications', label: 'All Applications', icon: Users },
    ];
  } else if (isHR || isManager) {
    tabs = [
      { key: 'all-applications', label: isHR ? 'All Applications' : 'Team Applications', icon: Users },
      { key: 'balance', label: 'My Balance', icon: CalendarDays },
      { key: 'my-applications', label: 'My Applications', icon: FileText },
    ];
  } else {
    tabs = [
      { key: 'balance', label: 'My Balance', icon: CalendarDays },
      { key: 'my-applications', label: 'My Applications', icon: FileText },
    ];
  }

  const requestedTab = searchParams.get('tab') as Tab;
  const tab = (tabs.some(t => t.key === requestedTab) ? requestedTab : tabs[0].key);
  
  const setTab = (newTab: Tab) => {
    setSearchParams({ tab: newTab });
  };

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

      {tabs.length > 1 && (
        <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1 overflow-x-auto">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === key ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'
              } whitespace-nowrap flex-shrink-0`}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      )}

      {tab === 'balance' && <BalanceTab />}
      {tab === 'my-applications' && <MyApplicationsTab setEditLeave={setEditLeave} />}
      {tab === 'all-applications' && <TeamApplicationsTab isHR={!!isHR} setEditLeave={setEditLeave} />}

      {showApply && <ApplyLeaveModal onClose={() => setShowApply(false)} onSuccess={() => { setShowApply(false); setTab('my-applications'); }} />}
      {editLeave && <ApplyLeaveModal initialData={editLeave} onClose={() => setEditLeave(null)} onSuccess={() => { setEditLeave(null); window.location.reload(); }} />}
    </div>
  );
}

// ─── BALANCE TAB ────────────────────────────

function BalanceTab() {
  const [allocations, setAllocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editAlloc, setEditAlloc] = useState<any>(null);
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'Super Admin' || r.name === 'Admin' || r.name === 'HR Manager');

  const fetchAllocations = () => {
    setLoading(true);
    api.get('/leave/allocations?limit=1000')
      .then(res => setAllocations(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAllocations(); }, []);

  const handleUpdate = async (newAllocated: number) => {
    try {
      await api.post('/leave/allocations', {
        employeeId: editAlloc.employeeId,
        leaveTypeId: editAlloc.leaveTypeId,
        year: editAlloc.year,
        allocated: newAllocated
      });
      setEditAlloc(null);
      fetchAllocations();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update');
    }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;

  if (allocations.length === 0) {
    return (
      <div className="text-center py-16 text-text-muted">
        <CalendarDays size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-sm">No leave balances allocated yet.</p>
      </div>
    );
  }

  // Only show cards if it's strictly the current user's own allocations, and they are not an HR admin.
  const isOnlyMyAllocations = allocations.length > 0 && allocations.every(a => a.employeeId === user?.employee?.id);
  
  if (isOnlyMyAllocations && !isHR) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 lg:grid-cols-3 md:grid-cols-2 gap-4">
        {allocations.map((b: any) => (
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
            {isHR && (
               <button onClick={() => setEditAlloc(b)} className="mt-4 w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary transition-colors">Edit Allocation</button>
            )}
          </div>
        ))}
        {editAlloc && <EditModal editAlloc={editAlloc} setEditAlloc={setEditAlloc} handleUpdate={handleUpdate} />}
      </div>
    );
  }

  return (
    <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-surface">
        <div>
           <h3 className="text-sm font-bold text-text-primary">Employee Leave Balances</h3>
           <p className="text-xs text-text-muted mt-0.5">Manage leave allocations across the organization</p>
        </div>
        {isHR && (
          <button onClick={() => setShowAllocateModal(true)} className="flex items-center gap-2 px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-500 transition-colors">
            <Plus size={14} /> Allocate Leaves
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface border-b border-border text-xs font-semibold text-text-muted uppercase tracking-wider">
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Leave Type</th>
              <th className="px-4 py-3 text-center">Allocated</th>
              <th className="px-4 py-3 text-center">Used</th>
              <th className="px-4 py-3 text-center">Balance</th>
              {isHR && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {allocations.map(a => (
              <tr key={a.id} className="hover:bg-surface-hover transition-colors">
                <td className="px-4 py-3">
                  <p className="text-sm font-medium text-text-primary">{a.employee?.firstName} {a.employee?.lastName}</p>
                  <p className="text-xs text-text-muted">{a.employee?.employeeCode}</p>
                </td>
                <td className="px-4 py-3 text-sm text-text-secondary">{a.leaveType?.name} <span className="text-xs opacity-70">({a.leaveType?.code})</span></td>
                <td className="px-4 py-3 text-sm text-text-secondary text-center">{a.allocated}</td>
                <td className="px-4 py-3 text-sm text-yellow-500 text-center">{a.used}</td>
                <td className="px-4 py-3 text-sm font-bold text-green-500 text-center">{a.balance}</td>
                {isHR && (
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setEditAlloc(a)} className="text-xs text-primary-500 hover:text-primary-600 font-medium">Edit</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editAlloc && <EditModal editAlloc={editAlloc} setEditAlloc={setEditAlloc} handleUpdate={handleUpdate} />}
      {showAllocateModal && <AllocateNewModal onClose={() => { setShowAllocateModal(false); fetchAllocations(); }} />}
    </div>
  );
}

function EditModal({ editAlloc, setEditAlloc, handleUpdate }: any) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-surface-card w-full max-w-sm rounded-xl shadow-xl overflow-visible border border-border" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-border flex justify-between items-center">
          <h2 className="text-lg font-bold text-text-primary">Edit Allocation</h2>
          <button onClick={() => setEditAlloc(null)} className="text-text-muted hover:text-text-primary"><XCircle size={20} /></button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-sm text-text-secondary">Update allocation for <strong>{editAlloc.employee?.firstName} {editAlloc.employee?.lastName}</strong> ({editAlloc.leaveType?.name}).</p>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Allocated Days</label>
            <input 
              type="number" 
              defaultValue={editAlloc.allocated} 
              id="newAllocInput"
              className="w-full px-4 py-2 bg-surface border border-border rounded-lg text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" 
            />
          </div>
        </div>
        <div className="px-6 py-4 bg-surface border-t border-border flex justify-end gap-3">
          <button onClick={() => setEditAlloc(null)} className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary">Cancel</button>
          <button 
            onClick={() => {
              const val = parseFloat((document.getElementById('newAllocInput') as HTMLInputElement).value);
              if (!isNaN(val)) handleUpdate(val);
            }} 
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}


// ─── MY APPLICATIONS TAB ────────────────────

function MyApplicationsTab({ setEditLeave }: { setEditLeave: (app: any) => void }) {
  const [searchParams] = useSearchParams();
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(searchParams.get('status') || '');
  const navigate = useNavigate();
  const isSuperAdmin = useAuthStore.getState().user?.roles?.some(r => r.name === 'Super Admin' || r.name === 'SuperAdmin');

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this leave application?')) return;
    try {
      await api.delete(`/leave/applications/${id}`);
      setApps(apps.filter(a => a.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete');
    }
  };


  useEffect(() => {
    api.get('/leave/applications/my')
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;

  const filteredApps = filter 
    ? (filter === 'PENDING' 
        ? apps.filter(a => ['SUBMITTED', 'MANAGER_APPROVED', 'RM_APPROVED'].includes(a.workflowStatus))
        : filter === 'APPROVED'
        ? apps.filter(a => ['HR_APPROVED', 'APPROVED', 'COMPLETED'].includes(a.workflowStatus))
        : apps.filter(a => a.workflowStatus === filter))
    : apps;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <div className="flex gap-2">
          {['', 'PENDING', 'APPROVED', 'REJECTED'].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
              }`}>
              {s ? s.replace('_', ' ') : 'All'}
            </button>
          ))}
        </div>
      </div>

      {apps.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <FileText size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No leave applications yet. Click "Apply Leave" to submit one.</p>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <p className="text-sm">No applications match this filter.</p>
        </div>
      ) : (
    <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {['Leave Type', 'From', 'To', 'Days', 'Unit', 'Reason', 'Status', 'Actions'].map(h => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filteredApps.map(app => (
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
              <td className="px-4 py-3">
                {(app.workflowStatus === 'DRAFT' || app.workflowStatus === 'SUBMITTED' || isSuperAdmin) && (
                  <div className="flex gap-2">
                    <button onClick={(e) => { e.stopPropagation(); setEditLeave(app); }} className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"><FileText size={16} /></button>
                    <button onClick={(e) => handleDelete(app.id, e)} className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"><XCircle size={16} /></button>
                  </div>
                )}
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

// ─── TEAM APPLICATIONS TAB ──────────────────

function TeamApplicationsTab({ isHR, setEditLeave }: { isHR: boolean; setEditLeave: (app: any) => void }) {
  const [searchParams] = useSearchParams();
  const { companyId: globalCompany, officeId: globalOffice, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  const [companyId, setCompanyId] = useState(searchParams.get('companyId') || globalCompany);
  const [officeId, setOfficeId] = useState(searchParams.get('officeId') || globalOffice);
  const [month, setMonth] = useState<string>(() => {
    const s = searchParams.get('startDate');
    if (s && s.includes('-')) {
      const parts = s.split('T')[0].split('-');
      if (parts.length >= 2) return `${parts[0]}-${parts[1]}`;
    }
    return searchParams.get('month') || globalMonth;
  });
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(searchParams.get('status') || '');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(searchParams.get('employeeId') || '');
  const [employees, setEmployees] = useState<any[]>([]);
  const navigate = useNavigate();
  const isSuperAdmin = useAuthStore.getState().user?.roles?.some(r => r.name === 'Super Admin' || r.name === 'SuperAdmin');

  useEffect(() => {
    const empId = searchParams.get('employeeId');
    if (empId !== null && empId !== selectedEmployeeId) {
      setSelectedEmployeeId(empId);
    }
    const s = searchParams.get('startDate');
    if (s && s.includes('-')) {
      const parts = s.split('T')[0].split('-');
      if (parts.length >= 2) {
        const derived = `${parts[0]}-${parts[1]}`;
        if (derived !== month) setMonth(derived);
      }
    }
    const st = searchParams.get('status');
    if (st !== null && st !== filter) {
      setFilter(st);
    }
  }, [searchParams]);

  useEffect(() => {
    if (isHR || isSuperAdmin) {
      api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
      api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
      api.get('/employees?pageSize=1000').then(res => setEmployees(res.data.data?.items || res.data.data || [])).catch(() => {});
    }
  }, [isHR, isSuperAdmin]);

  const handleEmployeeChange = (empId: string) => {
    setSelectedEmployeeId(empId);
    const params = new URLSearchParams(searchParams.toString());
    if (empId) params.set('employeeId', empId);
    else params.delete('employeeId');
    navigate(`?${params.toString()}`, { replace: true });
  };

  const selectableEmployees = employees.filter((e: any) => {
    if (selectedEmployeeId && e.id === selectedEmployeeId) return true;
    if (officeId && e.officeId !== officeId && e.office?.id !== officeId) return false;
    if (companyId && 
      e.primaryCompanyId !== companyId &&
      e.office?.companyId !== companyId &&
      e.office?.company?.id !== companyId &&
      !e.employeeCompanies?.some((ec: any) => ec.companyId === companyId || ec.company?.id === companyId)
    ) return false;
    return true;
  });

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this leave application?')) return;
    try {
      await api.delete(`/leave/applications/${id}`);
      setApps(apps.filter(a => a.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete');
    }
  };

  const fetchApps = () => {
    setLoading(true);
    const params: any = {};
    if (filter && !['PENDING', 'APPROVED'].includes(filter)) params.status = filter;
    if (companyId) params.companyId = companyId;
    if (officeId) params.officeId = officeId;
    if (selectedEmployeeId) params.employeeId = selectedEmployeeId;
    if (month) {
      const [year, m] = month.split('-').map(Number);
      params.startDate = new Date(Date.UTC(year, m - 1, 1)).toISOString().split('T')[0];
      params.endDate = new Date(Date.UTC(year, m, 0)).toISOString().split('T')[0];
    }
    api.get('/leave/applications/team', { params })
      .then(res => {
        let data = res.data.data || [];
        if (filter === 'PENDING') {
          data = data.filter((a: any) => ['SUBMITTED', 'MANAGER_APPROVED', 'RM_APPROVED'].includes(a.workflowStatus));
        } else if (filter === 'APPROVED') {
          data = data.filter((a: any) => ['HR_APPROVED', 'APPROVED', 'COMPLETED'].includes(a.workflowStatus));
        }
        setApps(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchApps(); }, [filter, companyId, officeId, month, selectedEmployeeId]);

  const handleAction = async (id: string, status: string) => {
    try {
      await api.put(`/leave/applications/${id}/status`, { status });
      fetchApps();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  const handleExport = () => {
    if (!selectedEmployeeId) {
      // Multiple employees -> group by employee and aggregate
      const employeeMap: Record<string, any> = {};
      apps.forEach(app => {
        const empName = `${app.employee?.firstName} ${app.employee?.lastName}`;
        if (!employeeMap[empName]) {
          employeeMap[empName] = {
            Employee: empName,
            Department: app.employee?.department?.name || '',
            'Total Applications': 0,
            'Total Days': 0,
            'Approved Days': 0
          };
        }
        employeeMap[empName]['Total Applications'] += 1;
        employeeMap[empName]['Total Days'] += (app.totalDays || 0);
        if (app.workflowStatus === 'APPROVED' || app.workflowStatus === 'HR_APPROVED' || app.workflowStatus === 'RM_APPROVED') {
          employeeMap[empName]['Approved Days'] += (app.totalDays || 0);
        }
      });
      exportToCSV(Object.values(employeeMap), `team_leave_applications_summary_${month}`);
    } else {
      // Single employee -> date-wise everyday data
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
      exportToCSV(exportData, `leave_applications_${month}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {['', 'PENDING', 'APPROVED', 'REJECTED'].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
              }`}>
              {s ? s.replace('_', ' ') : 'All'}
            </button>
          ))}
          <input
            type="month"
            value={month}
            onChange={e => {
              setMonth(e.target.value);
              setGlobalFilters({ customMonth: e.target.value });
            }}
            className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
          />
          {(isHR || isSuperAdmin) && (
            <>
              <select
                value={companyId}
                onChange={e => {
                  setCompanyId(e.target.value);
                  setOfficeId('');
                  setGlobalFilters({ companyId: e.target.value, officeId: '' });
                }}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value="">All Companies</option>
                {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              
              <select
                value={officeId}
                onChange={e => {
                  setOfficeId(e.target.value);
                  setGlobalFilters({ officeId: e.target.value });
                }}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value="">All Offices</option>
                {offices.filter((o: any) => !companyId || o.companyId === companyId).map((o: any) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            </>
          )}
          {(isHR || isSuperAdmin) && (
            <div className="w-48">
              <SearchableEmployeeSelect
                employees={selectableEmployees.map((u: any) => ({ ...u, employeeCode: u.employeeCode || u.email }))}
                value={selectedEmployeeId}
                onChange={handleEmployeeChange}
                placeholder="All Employees"
              />
            </div>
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
                      <div className="flex gap-1.5 mb-1">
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

                    {isSuperAdmin && (
                      <div className="flex gap-1.5 mt-1 border-t border-border pt-1">
                        <button onClick={(e) => { e.stopPropagation(); setEditLeave(app); }} className="p-1 text-blue-500 hover:text-blue-600"><FileText size={14} /></button>
                        <button onClick={(e) => handleDelete(app.id, e)} className="p-1 text-red-500 hover:text-red-600"><XCircle size={14} /></button>
                      </div>
                    )}
  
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
  APPROVED: { bg: 'bg-green-500/15', text: 'text-green-400', icon: CheckCircle },
  COMPLETED: { bg: 'bg-green-500/15', text: 'text-green-400', icon: CheckCircle },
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


function AllocateNewModal({ onClose }: { onClose: () => void }) {
  const [employeeId, setEmployeeId] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [employees, setEmployees] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/employees?limit=1000').then(res => setEmployees(res.data.data || []));
  }, []);

  useEffect(() => {
    if (!employeeId) {
      setLeaveTypes([]);
      setAllocations([]);
      return;
    }
    setLoading(true);
    Promise.all([
      api.get('/leave/types'),
      api.get(`/leave/allocations?employeeId=${employeeId}&year=${year}`)
    ]).then(([typesRes, allocRes]) => {
      const types = typesRes.data.data || [];
      const allocs = allocRes.data.data || [];
      setLeaveTypes(types);
      const formData = types.map((t: any) => {
        const existing = allocs.find((a: any) => a.leaveTypeId === t.id);
        return {
          leaveTypeId: t.id,
          name: t.name,
          code: t.code,
          maxDaysPerYear: t.maxDaysPerYear,
          allocated: existing?.allocated || t.maxDaysPerYear || 0,
          used: existing?.used || 0,
          balance: existing?.balance || 0,
        };
      });
      setAllocations(formData);
    }).catch(() => {})
      .finally(() => setLoading(false));
  }, [employeeId, year]);

  const updateAlloc = (index: number, value: number) => {
    setAllocations(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], allocated: value };
      return copy;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const alloc of allocations) {
        if (alloc.allocated > 0) {
          await api.post('/leave/allocations', {
            employeeId,
            leaveTypeId: alloc.leaveTypeId,
            year,
            allocated: alloc.allocated,
          });
        }
      }
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
      <div className="bg-surface-light border border-border w-full max-w-lg rounded-2xl shadow-xl flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-border flex justify-between items-center">
          <h2 className="text-lg font-bold text-text-primary">Allocate Leaves</h2>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary"><XCircle size={20} /></button>
        </div>
        
        <div className="p-6 overflow-y-auto space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Select Employee</label>
              <SearchableEmployeeSelect 
                employees={employees}
                value={employeeId}
                onChange={setEmployeeId}
                placeholder="Search..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Year</label>
              <input 
                type="number" 
                value={year}
                onChange={(e) => setYear(parseInt(e.target.value) || new Date().getFullYear())}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500" 
              />
            </div>
          </div>

          {loading ? (
             <div className="flex items-center justify-center py-10"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" /></div>
          ) : employeeId && leaveTypes.length > 0 ? (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-text-primary mb-2">Leave Types</h4>
              {allocations.map((alloc, i) => (
                <div key={alloc.leaveTypeId} className="flex items-center justify-between bg-surface border border-border p-3 rounded-xl">
                  <div>
                    <p className="text-sm font-semibold text-text-primary">{alloc.name}</p>
                    <p className="text-[10px] text-text-muted">
                      Default: {alloc.maxDaysPerYear} {alloc.used > 0 ? ` · Used: ${alloc.used}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-text-muted">Days:</label>
                    <input 
                      type="number" min={0} max={365} 
                      value={alloc.allocated}
                      onChange={(e) => updateAlloc(i, parseFloat(e.target.value) || 0)}
                      className="w-20 px-3 py-1.5 bg-surface-light border border-border rounded-lg text-sm text-text-primary text-center focus:ring-2 focus:ring-primary-500 focus:outline-none" 
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
             <div className="py-10 text-center text-sm text-text-muted italic">
               {employeeId ? "No leave types found." : "Select an employee to allocate leaves."}
             </div>
          )}
        </div>

        <div className="px-6 py-4 bg-surface border-t border-border flex justify-end gap-3 rounded-b-2xl">
          <button onClick={onClose} disabled={saving} className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary">Cancel</button>
          <button 
            onClick={handleSave} 
            disabled={saving || !employeeId || allocations.length === 0}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Allocations'}
          </button>
        </div>
      </div>
    </div>
  );
}
