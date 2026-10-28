import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import { exportToCSV } from '../../utils/export';
import { Plane, FileText, Users, Plus, Clock, CheckCircle, XCircle, AlertCircle, Paperclip, X, Download } from 'lucide-react';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';

type Tab = 'my-applications' | 'team-applications';

export default function TravelPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const roles = user?.roles || [];
  const isSuperAdmin = roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return name === 'SUPER ADMIN' || name === 'SUPERADMIN';
  });
  const isHR = isSuperAdmin || roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return r.isSuperHR || name.includes('HR') || name.includes('ADMIN');
  });
  const isManager = roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return name === 'MANAGER';
  });
  const [showApply, setShowApply] = useState(false);

  // Tab ordering rules:
  //   Super Admin            → All Requests ONLY (no personal requests)
  //   Super HR / HR          → All Requests FIRST, personal tabs LAST
  //   Manager only           → Team Requests FIRST, personal tabs LAST
  //   Regular employee       → personal tabs only
  let tabs: { key: Tab; label: string; icon: any }[];
  if (isSuperAdmin) {
    tabs = [
      { key: 'team-applications', label: 'All Requests', icon: Users },
    ];
  } else if (isHR || isManager) {
    tabs = [
      { key: 'team-applications', label: isHR ? 'All Requests' : 'Team Requests', icon: Users },
      { key: 'my-applications', label: 'My Requests', icon: FileText },
    ];
  } else {
    tabs = [
      { key: 'my-applications', label: 'My Requests', icon: FileText },
    ];
  }

  const requestedTab = searchParams.get('tab') as Tab;
  const tab = (tabs.some(t => t.key === requestedTab) ? requestedTab : tabs[0].key);
  
  const setTab = (newTab: Tab) => {
    setSearchParams(prev => {
      prev.set('tab', newTab);
      return prev;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Travel Requests</h1>
          <p className="text-sm text-text-muted mt-1">Manage your travel requests and approvals</p>
        </div>
        {!isSuperAdmin && tab === 'my-applications' && (
          <button onClick={() => setShowApply(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
            <Plus size={16} /> New Request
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

      {tab === 'my-applications' && <MyApplicationsTab />}
      {tab === 'team-applications' && <TeamApplicationsTab isHR={!!isHR} />}

      {showApply && <ApplyTravelModal onClose={() => setShowApply(false)} onSuccess={() => { setShowApply(false); setTab('my-applications'); }} />}
    </div>
  );
}

// ─── MY APPLICATIONS TAB ────────────────────

function MyApplicationsTab() {
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/travel-expense/travel-requests/my')
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;

  if (apps.length === 0) {
    return (
      <div className="text-center py-16 text-text-muted">
        <Plane size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-sm">No travel requests yet. Click "New Request" to submit one.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {['Destination', 'Dates', 'Purpose', 'Project / Lead', 'Mode', 'Est. Cost', 'Status'].map(h => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {apps.map(app => (
            <tr key={app.id}
              onClick={() => navigate(`/travel-requests/${app.id}`)}
              className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer">
              <td className="px-4 py-3 text-sm font-medium text-text-primary">{app.destination}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{new Date(app.travelStartDate).toLocaleDateString('en', { day: '2-digit', month: 'short' })} – {new Date(app.travelEndDate).toLocaleDateString('en', { day: '2-digit', month: 'short' })}</td>
              <td className="px-4 py-3 text-sm text-text-secondary truncate max-w-[120px]">{app.purpose}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{app.projectLead || '—'}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{app.travelMode}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">{app.estimatedCost ? `₹${Number(app.estimatedCost).toLocaleString('en-IN')}` : '—'}</td>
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
  const { companyId: globalCompany, officeId: globalOffice, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  
  const initialStatus = searchParams.get('status');
  let defaultFilter = '';
  if (initialStatus === 'PENDING') defaultFilter = 'SUBMITTED';
  else if (initialStatus === 'APPROVED') defaultFilter = 'HR_APPROVED';
  else if (initialStatus === 'REJECTED') defaultFilter = 'REJECTED';
  else if (initialStatus) defaultFilter = initialStatus;
  
  const [filter, setFilter] = useState(defaultFilter);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(searchParams.get('companyId') || globalCompany);
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>(searchParams.get('officeId') || globalOffice);
  const [month, setMonth] = useState<string>(() => {
    const s = searchParams.get('startDate');
    if (s && s.includes('-')) {
      const parts = s.split('T')[0].split('-');
      if (parts.length >= 2) return `${parts[0]}-${parts[1]}`;
    }
    return searchParams.get('month') || globalMonth;
  });
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(searchParams.get('employeeId') || '');
  const navigate = useNavigate();
  const isSuperAdmin = useAuthStore.getState().user?.roles?.some((r: any) => /admin/i.test(r.name));

  useEffect(() => {
    const empId = searchParams.get('employeeId');
    if (empId !== null && empId !== selectedEmployeeId) setSelectedEmployeeId(empId);
    const s = searchParams.get('startDate');
    if (s && s.includes('-')) {
      const parts = s.split('T')[0].split('-');
      if (parts.length >= 2) {
        const derived = `${parts[0]}-${parts[1]}`;
        if (derived !== month) setMonth(derived);
      }
    }
    const st = searchParams.get('status');
    if (st) {
      if (st === 'PENDING') setFilter('SUBMITTED');
      else if (st === 'APPROVED') setFilter('HR_APPROVED');
      else if (st === 'REJECTED') setFilter('REJECTED');
      else setFilter(st);
    }
  }, [searchParams]);

  useEffect(() => {
    if (isHR || isSuperAdmin) {
      api.get('/employees?pageSize=1000').then(res => setEmployees(res.data.data?.items || res.data.data || []));
    }
    // Fetch companies and all offices upfront
    api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
    api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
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
    if (selectedOfficeId && e.officeId !== selectedOfficeId && e.office?.id !== selectedOfficeId) return false;
    if (selectedCompanyId && 
      e.primaryCompanyId !== selectedCompanyId &&
      e.office?.companyId !== selectedCompanyId &&
      e.office?.company?.id !== selectedCompanyId &&
      !e.employeeCompanies?.some((ec: any) => ec.companyId === selectedCompanyId || ec.company?.id === selectedCompanyId)
    ) return false;
    return true;
  });

  const fetchApps = () => {
    setLoading(true);
    const params: any = {};
    if (filter) params.status = filter;
    if (selectedCompanyId) params.companyId = selectedCompanyId;
    if (selectedOfficeId) params.officeId = selectedOfficeId;
    if (month) {
      params.month = month;
      const [y, m] = month.split('-').map(Number);
      params.startDate = new Date(Date.UTC(y, m - 1, 1)).toISOString().split('T')[0];
      params.endDate = new Date(Date.UTC(y, m, 0)).toISOString().split('T')[0];
    } else if (searchParams.get('startDate') && searchParams.get('endDate')) {
      params.startDate = searchParams.get('startDate');
      params.endDate = searchParams.get('endDate');
    }
    if (selectedEmployeeId) params.employeeId = selectedEmployeeId;
    api.get('/travel-expense/travel-requests/team', { params })
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchApps(); }, [filter, selectedCompanyId, selectedOfficeId, month, selectedEmployeeId]);

  const handleAction = async (id: string, status: string) => {
    try {
      await api.put(`/travel-expense/travel-requests/${id}/status`, { status });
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
            'Total Requests': 0,
            'Total Estimated Cost': 0,
            'Approved Cost': 0
          };
        }
        employeeMap[empName]['Total Requests'] += 1;
        employeeMap[empName]['Total Estimated Cost'] += (app.estimatedCost || 0);
        if (app.workflowStatus === 'HR_APPROVED' || app.workflowStatus === 'RM_APPROVED' || app.workflowStatus === 'COMPLETED') {
          employeeMap[empName]['Approved Cost'] += (app.estimatedCost || 0);
        }
      });
      exportToCSV(Object.values(employeeMap), `team_travel_requests_summary_${month}`);
    } else {
      // Single employee -> date-wise everyday data
      const exportData = apps.map(app => ({
        Employee: `${app.employee?.firstName} ${app.employee?.lastName}`,
        Department: app.employee?.department?.name || '',
        Destination: app.destination,
        TravelMode: app.travelMode,
        StartDate: new Date(app.travelStartDate).toLocaleDateString(),
        EndDate: new Date(app.travelEndDate).toLocaleDateString(),
        EstCost: app.estimatedCost || 0,
        Purpose: app.purpose || '',
        Status: app.workflowStatus
      }));
      exportToCSV(exportData, `travel_requests_${month}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {['', 'SUBMITTED', 'RM_APPROVED', 'HR_APPROVED', 'COMPLETED', 'REJECTED'].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
              }`}>
              {s ? s.replace(/_/g, ' ') : 'All'}
            </button>
          ))}
        </div>
        
        <div className="flex flex-wrap gap-3">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setGlobalFilters({ customMonth: e.target.value });
            }}
            className="w-full sm:w-auto px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500 transition-colors"
          />
          {(isHR || isSuperAdmin) && (
            <>
              <div className="w-full sm:w-64">
                <SearchableEmployeeSelect
                  employees={selectableEmployees}
                  value={selectedEmployeeId}
                  onChange={handleEmployeeChange}
                  placeholder="All Employees"
                />
              </div>
              <select
                value={selectedCompanyId}
                onChange={(e) => {
                  setSelectedCompanyId(e.target.value);
                  setSelectedOfficeId('');
                  setGlobalFilters({ companyId: e.target.value, officeId: '' });
                }}
                className="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500 transition-colors">
                <option value="">All Companies</option>
                {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>

              <select
                value={selectedOfficeId}
                onChange={(e) => {
                  setSelectedOfficeId(e.target.value);
                  setGlobalFilters({ officeId: e.target.value });
                }}
                className="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500 transition-colors">
                <option value="">All Offices</option>
                {offices.filter((o: any) => !selectedCompanyId || o.companyId === selectedCompanyId).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </>
          )}
          <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface-card border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:border-text-muted transition-colors">
            <Download size={16} /> Export
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
      ) : apps.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <Users size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">{isHR ? 'No travel requests from any employee.' : 'No travel requests from your reportees.'}</p>
        </div>
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Destination', 'Purpose', 'Project / Lead', 'Status', 'Actions'].map(h => (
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
                  <td className="px-4 py-3 text-sm text-text-secondary cursor-pointer hover:text-primary-400"
                    onClick={() => navigate(`/travel-requests/${app.id}`)}>
                    {app.destination}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary truncate max-w-[130px]">{app.purpose}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary">
                    {app.projectLead ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-primary-500/10 text-primary-400 border border-primary-500/20">{app.projectLead}</span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3"><WorkflowBadge status={app.workflowStatus} /></td>
                  <td className="px-4 py-3">
                    {((app.workflowStatus === 'SUBMITTED' && !isHR) || (app.workflowStatus === 'RM_APPROVED' && isHR) || (app.workflowStatus === 'SUBMITTED' && isHR)) ? (
                      <div className="flex gap-1.5">
                        <button onClick={() => handleAction(app.id, isHR ? 'HR_APPROVED' : 'RM_APPROVED')}
                          className="p-1.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20" title="Approve">
                          <CheckCircle size={16} />
                        </button>
                        <button onClick={() => handleAction(app.id, 'REJECTED')}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20" title="Reject">
                          <XCircle size={16} />
                        </button>
                      </div>
                    ) : null}
                    {(app.workflowStatus === 'HR_APPROVED' || app.workflowStatus === 'COMPLETED') && <span className="text-xs text-green-400">Approved</span>}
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

// ─── APPLY TRAVEL MODAL ──────────────────────

export function ApplyTravelModal({ onClose, onSuccess, initialData, requestId }: { onClose: () => void; onSuccess: () => void; initialData?: any; requestId?: string }) {
  const [form, setForm] = useState({
    purpose: initialData?.purpose || '',
    destination: initialData?.destination || '',
    projectLead: initialData?.projectLead || '',
    travelMode: initialData?.travelMode || 'Flight',
    travelStartDate: initialData?.travelStartDate ? new Date(initialData.travelStartDate).toISOString().split('T')[0] : '',
    travelEndDate: initialData?.travelEndDate ? new Date(initialData.travelEndDate).toISOString().split('T')[0] : '',
    description: initialData?.description || '',
    estimatedCost: initialData?.estimatedCost || '',
    advanceRequested: initialData?.advanceRequested || '',
  });
  const [loading, setLoading] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<string[]>(
    initialData?.attachmentUrl ? (Array.isArray(initialData.attachmentUrl) ? initialData.attachmentUrl : typeof initialData.attachmentUrl === 'string' && initialData.attachmentUrl.startsWith('[') ? JSON.parse(initialData.attachmentUrl) : [initialData.attachmentUrl]) : []
  );
  const [uploadingAttachments, setUploadingAttachments] = useState(false);

  const handleAttachmentUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingAttachments(true);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await api.post('/travel-expense/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        urls.push(res.data.data.url);
      } catch { /* skip */ }
    }
    setAttachmentUrls(prev => [...prev, ...urls]);
    setUploadingAttachments(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload: any = { ...form, attachmentUrls };
      if (payload.estimatedCost) payload.estimatedCost = parseFloat(payload.estimatedCost);
      if (payload.advanceRequested) payload.advanceRequested = parseFloat(payload.advanceRequested);
      
      if (requestId) {
        await api.put(`/travel-expense/travel-requests/${requestId}`, payload);
      } else {
        await api.post('/travel-expense/travel-requests', payload);
      }
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit request');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4 flex items-center gap-2">
          <Plane size={20} className="text-primary-500" /> {requestId ? 'Edit Travel Request' : 'New Travel Request'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Destination *</label>
              <input required type="text" value={form.destination} onChange={e => setForm({ ...form, destination: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
               <label className="block text-xs text-text-muted mb-1">Travel Mode</label>
               <select value={form.travelMode} onChange={e => setForm({...form, travelMode: e.target.value})} className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none">
                  <option value="Flight">Flight</option>
                  <option value="Train">Train</option>
                  <option value="Bus">Bus</option>
                  <option value="Car">Car</option>
               </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Purpose / Title *</label>
            <input required type="text" value={form.purpose} onChange={e => setForm({ ...form, purpose: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Project / Lead <span className="text-text-muted font-normal">(project name, enquiry no., or client name)</span></label>
            <input type="text" value={form.projectLead} onChange={e => setForm({ ...form, projectLead: e.target.value })}
              placeholder="e.g. Project Alpha, ENQ-2024-001, ABC Corp"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Start Date *</label>
              <input required type="date" value={form.travelStartDate} onChange={e => setForm({ ...form, travelStartDate: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">End Date *</label>
              <input required type="date" value={form.travelEndDate} min={form.travelStartDate}
                onChange={e => setForm({ ...form, travelEndDate: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Estimated Cost</label>
              <input type="number" step="0.01" value={form.estimatedCost} onChange={e => setForm({ ...form, estimatedCost: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Advance Requested</label>
              <input type="number" step="0.01" value={form.advanceRequested}
                onChange={e => setForm({ ...form, advanceRequested: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Description (optional)</label>
            <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={2}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          {/* Attachments */}
          <div>
            <label className="block text-xs text-text-muted mb-1">Attachments (optional)</label>
            <div className="flex flex-wrap gap-2 items-center">
              {attachmentUrls.map((url, i) => (
                <div key={i} className="flex items-center gap-1 bg-primary-600/10 border border-primary-500/30 rounded-lg px-2 py-1 text-xs text-primary-400">
                  <Paperclip size={12} />
                  <a href={url} target="_blank" rel="noopener noreferrer" className="underline max-w-[120px] truncate">{url.split('/').pop()}</a>
                  <button type="button" onClick={() => setAttachmentUrls(u => u.filter((_, j) => j !== i))} className="text-red-400 hover:text-red-300 ml-1"><X size={10} /></button>
                </div>
              ))}
              <label className={`cursor-pointer flex items-center gap-1 text-xs px-3 py-1 rounded-lg border border-dashed border-border text-text-muted hover:border-primary-500 hover:text-primary-400 transition-colors ${uploadingAttachments ? 'opacity-50 cursor-not-allowed' : ''}`}>
                <Paperclip size={12} />
                {uploadingAttachments ? 'Uploading...' : 'Attach Files'}
                <input type="file" multiple accept="image/*,.pdf,.doc,.docx" className="hidden" disabled={uploadingAttachments}
                  onChange={e => handleAttachmentUpload(e.target.files)} />
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2"><button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button><button type="submit" disabled={loading || uploadingAttachments} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">{loading ? 'Submitting...' : 'Submit Request'}</button></div>
        </form>
      </div>
    </div>
  );
}

// ─── SHARED ─────────────────────────────────

const workflowConfig: Record<string, { bg: string; text: string; icon: any }> = {
  DRAFT: { bg: 'bg-gray-500/15', text: 'text-gray-400', icon: AlertCircle },
  SUBMITTED: { bg: 'bg-blue-500/15', text: 'text-blue-400', icon: Clock },
  RM_APPROVED: { bg: 'bg-yellow-500/15', text: 'text-yellow-400', icon: CheckCircle },
  HR_APPROVED: { bg: 'bg-green-500/15', text: 'text-green-400', icon: CheckCircle },
  COMPLETED: { bg: 'bg-green-500/15', text: 'text-green-400', icon: CheckCircle },
  REJECTED: { bg: 'bg-red-500/15', text: 'text-red-400', icon: XCircle },
};

function WorkflowBadge({ status }: { status: string }) {
  const cfg = workflowConfig[status] || { bg: 'bg-gray-500/15', text: 'text-gray-400', icon: AlertCircle };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.text}`}>
      <Icon size={12} /> {status?.replace(/_/g, ' ')}
    </span>
  );
}
