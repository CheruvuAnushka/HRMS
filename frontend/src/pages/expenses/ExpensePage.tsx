import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import { exportToCSV } from '../../utils/export';
import { Wallet, FileText, Users, Plus, CheckCircle, XCircle, AlertCircle, Paperclip, X, Download } from 'lucide-react';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';

type Tab = 'my-claims' | 'team-claims';

export default function ExpensePage() {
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
  //   Super Admin            → All Claims ONLY (no personal claims)
  //   Super HR / HR          → All Claims FIRST, personal tabs LAST
  //   Manager only           → Team Claims FIRST, personal tabs LAST
  //   Regular employee       → personal tabs only
  let tabs: { key: Tab; label: string; icon: any }[];
  if (isSuperAdmin) {
    tabs = [
      { key: 'team-claims', label: 'All Claims', icon: Users },
    ];
  } else if (isHR || isManager) {
    tabs = [
      { key: 'team-claims', label: isHR ? 'All Claims' : 'Team Claims', icon: Users },
      { key: 'my-claims', label: 'My Claims', icon: FileText },
    ];
  } else {
    tabs = [
      { key: 'my-claims', label: 'My Claims', icon: FileText },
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
          <h1 className="text-2xl font-bold text-text-primary">Expense Claims</h1>
          <p className="text-sm text-text-muted mt-1">Manage and track your expense reimbursements</p>
        </div>
        {!isSuperAdmin && tab === 'my-claims' && (
          <button onClick={() => setShowApply(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
            <Plus size={16} /> New Claim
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

      {tab === 'my-claims' && <MyClaimsTab />}
      {tab === 'team-claims' && <TeamClaimsTab isHR={!!isHR} />}

      {showApply && <ApplyExpenseModal onClose={() => setShowApply(false)} onSuccess={() => { setShowApply(false); setTab('my-claims'); }} />}
    </div>
  );
}

// ─── MY CLAIMS TAB ────────────────────

function MyClaimsTab() {
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { user } = useAuthStore();

  useEffect(() => {
    // Pass employeeId so the backend correctly scopes to only this user's claims
    // even for HR users who would otherwise see all claims
    const params: any = { pageSize: 100 };
    // employeeId is set after login; employee.id is set after /me profile load
    const myEmpId = user?.employeeId || user?.employee?.id;
    if (myEmpId) params.employeeId = myEmpId;
    api.get('/travel-expense/expense-claims', { params })
      .then(res => {
        setApps(res.data.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;

  if (apps.length === 0) {
    return (
      <div className="text-center py-16 text-text-muted">
        <Wallet size={40} className="mx-auto mb-3 opacity-40" />
        <p className="text-sm">No expense claims yet. Click "New Claim" to submit one.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {['Title', 'Project / Lead', 'Date', 'Total Amount', 'Status'].map(h => (
              <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {apps.map(app => (
            <tr key={app.id}
              onClick={() => navigate(`/expenses/${app.id}`)}
              className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer">
              <td className="px-4 py-3 text-sm font-medium text-text-primary">{app.title}</td>
              <td className="px-4 py-3 text-sm text-text-secondary">
                {app.projectLead ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-primary-500/10 text-primary-400 border border-primary-500/20">{app.projectLead}</span>
                ) : '—'}
              </td>
              <td className="px-4 py-3 text-sm text-text-secondary">{new Date(app.createdAt).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
              <td className="px-4 py-3 text-sm text-text-secondary font-medium">₹{Number(app.totalAmount).toLocaleString('en-IN')}</td>
              <td className="px-4 py-3"><WorkflowBadge status={app.workflowStatus} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── TEAM CLAIMS TAB ──────────────────

function TeamClaimsTab({ isHR }: { isHR: boolean }) {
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
    if (globalCompany !== undefined) setSelectedCompanyId(globalCompany);
  }, [globalCompany]);

  useEffect(() => {
    if (globalOffice !== undefined) setSelectedOfficeId(globalOffice);
  }, [globalOffice]);

  useEffect(() => {
    if (globalMonth !== undefined) setMonth(globalMonth);
  }, [globalMonth]);

  useEffect(() => {
    api.get('/employees?pageSize=1000').then(res => setEmployees(res.data.data?.items || res.data.data || [])).catch(() => {});
    // Fetch companies and all offices upfront
    api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
    api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
  }, [isHR]);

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
      const [year, m] = month.split('-').map(Number);
      params.startDate = new Date(Date.UTC(year, m - 1, 1)).toISOString().split('T')[0];
      params.endDate = new Date(Date.UTC(year, m, 0)).toISOString().split('T')[0];
    } else if (searchParams.get('startDate') && searchParams.get('endDate')) {
      params.startDate = searchParams.get('startDate');
      params.endDate = searchParams.get('endDate');
    }
    if (selectedEmployeeId) params.employeeId = selectedEmployeeId;
    if (isHR) params.includeSelf = 'true';
    api.get(isHR ? '/travel-expense/expense-claims/all' : '/travel-expense/expense-claims/team', { params })
      .then(res => setApps(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchApps(); }, [filter, selectedCompanyId, selectedOfficeId, month, selectedEmployeeId]);

  const handleAction = async (id: string, status: string) => {
    try {
      await api.put(`/travel-expense/expense-claims/${id}/status`, { status });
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
            'Total Claims': 0,
            'Total Amount': 0,
            'Approved Amount': 0
          };
        }
        employeeMap[empName]['Total Claims'] += 1;
        employeeMap[empName]['Total Amount'] += (app.totalAmount || 0);
        if (app.workflowStatus === 'HR_APPROVED' || app.workflowStatus === 'RM_APPROVED') {
          employeeMap[empName]['Approved Amount'] += (app.totalAmount || 0);
        }
      });
      exportToCSV(Object.values(employeeMap), `team_expense_claims_summary_${month}`);
    } else {
      // Single employee -> date-wise everyday data
      const exportData = apps.map(app => ({
        Employee: `${app.employee?.firstName} ${app.employee?.lastName}`,
        Department: app.employee?.department?.name || '',
        Title: app.title,
        ProjectLead: app.projectLead || '',
        Date: new Date(app.createdAt).toLocaleDateString(),
        TotalAmount: app.totalAmount || 0,
        Status: app.workflowStatus
      }));
      exportToCSV(exportData, `expense_claims_${month}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {['', 'SUBMITTED', 'RM_APPROVED', 'HR_APPROVED', 'REJECTED'].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                filter === s ? 'bg-primary-600 text-white' : 'bg-surface-card text-text-secondary border border-border hover:bg-surface-hover'
              }`}>
              {s || 'ALL'}
            </button>
          ))}
        </div>
        
        <div className="flex flex-wrap gap-3">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              const val = e.target.value;
              setMonth(val);
              setGlobalFilters({ customMonth: val });
            }}
            className="w-full sm:w-auto px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500 transition-colors"
          />
          {isHR && (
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
                  const val = e.target.value;
                  setSelectedCompanyId(val);
                  setSelectedOfficeId('');
                  setGlobalFilters({ companyId: val, officeId: '' });
                }}
                className="w-full sm:w-auto px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500 transition-colors"
              >
                <option value="">All Companies</option>
                {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select
                value={selectedOfficeId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedOfficeId(val);
                  setGlobalFilters({ officeId: val });
                }}
                className="w-full sm:w-auto px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-primary-500 transition-colors"
              >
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
          <p className="text-sm">{isHR ? 'No expense claims from any employee.' : 'No expense claims from your reportees.'}</p>
        </div>
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Title', 'Project / Lead', 'Amount', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {apps.map(app => (
                <tr key={app.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-text-primary">{app.employee?.firstName} {app.employee?.lastName}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary cursor-pointer hover:text-primary-400"
                    onClick={() => navigate(`/expenses/${app.id}`)}>
                    {app.title}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">
                    {app.projectLead ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-primary-500/10 text-primary-400 border border-primary-500/20">{app.projectLead}</span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">₹{Number(app.totalAmount).toLocaleString('en-IN')}</td>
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

// ─── APPLY EXPENSE MODAL ──────────────────────

function ApplyExpenseModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({
    title: '',
    projectLead: '',
  });
  const [items, setItems] = useState<{ expenseTypeId: string; amount: string; date: string; description: string; receiptUrls: string[]; uploading: boolean }[]>([{ expenseTypeId: '', amount: '', date: '', description: '', receiptUrls: [], uploading: false }]);
  const [expenseTypes, setExpenseTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/travel-expense/expense-types')
      .then(res => setExpenseTypes(res.data.data))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload: any = {
        title: form.title,
        projectLead: form.projectLead || undefined,
        items: items.map(i => ({ expenseTypeId: i.expenseTypeId, amount: parseFloat(i.amount), date: i.date, description: i.description, receiptUrls: i.receiptUrls }))
      };
      await api.post('/travel-expense/expense-claims', payload);
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit claim');
    }
    setLoading(false);
  };

  const updateItem = (index: number, field: string, value: string) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleFileUpload = async (index: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems = [...items];
    newItems[index] = { ...newItems[index], uploading: true };
    setItems(newItems);
    const uploadedUrls: string[] = [];
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await api.post('/travel-expense/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        uploadedUrls.push(res.data.data.url);
      } catch { /* skip failed uploads */ }
    }
    const updated = [...items];
    updated[index] = { ...updated[index], receiptUrls: [...updated[index].receiptUrls, ...uploadedUrls], uploading: false };
    setItems(updated);
  };

  const removeReceipt = (itemIndex: number, urlIndex: number) => {
    const updated = [...items];
    updated[itemIndex].receiptUrls = updated[itemIndex].receiptUrls.filter((_, i) => i !== urlIndex);
    setItems(updated);
  };

  const addItem = () => setItems([...items, { expenseTypeId: '', amount: '', date: '', description: '', receiptUrls: [], uploading: false }]);
  const removeItem = (index: number) => setItems(items.filter((_, i) => i !== index));

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-6 shadow-2xl overflow-y-auto max-h-[90vh]" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4 flex items-center gap-2">
          <Wallet size={20} className="text-primary-500" /> New Expense Claim
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-text-muted mb-1">Claim Title *</label>
            <input required type="text" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="E.g., Client meeting at Mumbai"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Project / Lead <span className="text-text-muted font-normal">(project name, enquiry no., or client name)</span></label>
            <input type="text" value={form.projectLead} onChange={e => setForm({ ...form, projectLead: e.target.value })}
              placeholder="e.g. Project Alpha, ENQ-2024-001, ABC Corp"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-text-primary border-b border-border pb-2">Line Items</h3>
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-12 gap-3 items-end bg-surface-card p-3 rounded-lg border border-border">
                <div className="col-span-3">
                  <label className="block text-xs text-text-muted mb-1">Expense Type *</label>
                  <select required value={item.expenseTypeId} onChange={e => updateItem(index, 'expenseTypeId', e.target.value)}
                    className="w-full bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text-primary focus:ring-1 focus:ring-primary-500 outline-none">
                    <option value="">Select Type</option>
                    {expenseTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="col-span-3">
                  <label className="block text-xs text-text-muted mb-1">Date *</label>
                  <input required type="date" value={item.date} onChange={e => updateItem(index, 'date', e.target.value)}
                    className="w-full bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text-primary focus:ring-1 focus:ring-primary-500 outline-none" />
                </div>
                <div className="col-span-4">
                  <label className="block text-xs text-text-muted mb-1">Description</label>
                  <input type="text" value={item.description} onChange={e => updateItem(index, 'description', e.target.value)} placeholder="Remarks"
                    className="w-full bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text-primary focus:ring-1 focus:ring-primary-500 outline-none" />
                </div>
                <div className="col-span-2 flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-xs text-text-muted mb-1">Amount *</label>
                    <input required type="number" step="0.01" value={item.amount} onChange={e => updateItem(index, 'amount', e.target.value)}
                      className="w-full bg-surface border border-border rounded-lg px-2 py-2 text-sm text-text-primary focus:ring-1 focus:ring-primary-500 outline-none" />
                  </div>
                  {items.length > 1 && (
                    <button type="button" onClick={() => removeItem(index)} className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg mt-5">
                      <XCircle size={16} />
                    </button>
                  )}
                </div>
                {/* Receipt Uploads */}
                <div className="col-span-12">
                  <label className="block text-xs text-text-muted mb-1">Receipts / Documents</label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {item.receiptUrls.map((url, ui) => (
                      <div key={ui} className="flex items-center gap-1 bg-primary-600/10 border border-primary-500/30 rounded-lg px-2 py-1 text-xs text-primary-400">
                        <Paperclip size={12} />
                        <a href={url} target="_blank" rel="noopener noreferrer" className="underline max-w-[120px] truncate">{url.split('/').pop()}</a>
                        <button type="button" onClick={() => removeReceipt(index, ui)} className="text-red-400 hover:text-red-300 ml-1"><X size={10} /></button>
                      </div>
                    ))}
                    <label className={`cursor-pointer flex items-center gap-1 text-xs px-3 py-1 rounded-lg border border-dashed border-border text-text-muted hover:border-primary-500 hover:text-primary-400 transition-colors ${item.uploading ? 'opacity-50 cursor-not-allowed' : ''}`}>
                      <Paperclip size={12} />
                      {item.uploading ? 'Uploading...' : 'Attach Files'}
                      <input type="file" multiple accept="image/*,.pdf,.doc,.docx" className="hidden" disabled={item.uploading}
                        onChange={e => handleFileUpload(index, e.target.files)} />
                    </label>
                  </div>
                </div>
              </div>
            ))}
            <button type="button" onClick={addItem} className="text-sm text-primary-500 hover:text-primary-400 font-medium flex items-center gap-1">
              <Plus size={14} /> Add another item
            </button>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">
              {loading ? 'Submitting...' : 'Submit Claim'}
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
  SUBMITTED: { bg: 'bg-blue-500/15', text: 'text-blue-400', icon: Wallet },
  RM_APPROVED: { bg: 'bg-yellow-500/15', text: 'text-yellow-400', icon: CheckCircle },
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
