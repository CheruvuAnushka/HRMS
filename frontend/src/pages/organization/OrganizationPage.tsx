import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { Building2, MapPin, Users, Plus, Calendar, Clock, Trash2, Laptop, MoreVertical, Edit2, AlertTriangle, Upload, Image, Phone, Mail, FileText, Sparkles, Copy, Smartphone, Monitor, Car, CreditCard, RotateCcw, User, Star } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import LocationPickerMap from '../../components/common/LocationPickerMap';
import { useAuthStore } from '../../stores/authStore';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';

interface Company { 
  id: string; 
  name: string; 
  code: string; 
  address?: string; 
  logoUrl?: string;
  email?: string;
  phone?: string;
  website?: string;
  gstin?: string;
  panNumber?: string;
  cinNumber?: string;
  godownAddress?: string;
  stateCode?: string;
  stateName?: string;
  bankDetails?: any;
  defaultTerms?: string;
  manager?: { id: string; firstName: string; lastName: string; }; 
  _count?: { offices: number; departments: number } 
}
interface Office {
  id: string;
  name: string;
  code: string;
  companyId?: string;
  city?: string;
  state?: string;
  address?: string;
  godownAddress?: string;
  gstin?: string;
  panNumber?: string;
  cinNumber?: string;
  stateCode?: string;
  stateName?: string;
  phone?: string;
  email?: string;
  website?: string;
  bankDetails?: any;
  defaultTerms?: string;
  geofenceRadius?: number;
  company?: Company;
  manager?: { id: string; firstName: string; lastName: string; };
  locations?: any[];
}
interface Department { id: string; name: string; code: string; companies?: { id: string; name: string }[]; company?: { id: string; name: string }; office?: { id: string; name: string }; manager?: { id: string; firstName: string; lastName: string; }; _count?: { employees: number } }

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const stripNulls = (obj: any) => {
  const cleaned = { ...obj };
  Object.keys(cleaned).forEach(key => {
    if (cleaned[key] === null) delete cleaned[key];
  });
  return cleaned;
};

export default function OrganizationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = (searchParams.get('tab') as any) || 'companies';
  const setTab = (t: string) => setSearchParams({ tab: t });
  const [companies, setCompanies] = useState<Company[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [holidayGroups, setHolidayGroups] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [expenseTypes, setExpenseTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);
  const [deleteItem, setDeleteItem] = useState<any>(null);
  const [managingGroup, setManagingGroup] = useState<any>(null);
  const [assignAsset, setAssignAsset] = useState<any>(null);
  const [returnAsset, setReturnAsset] = useState<any>(null);
  const { addToast } = useToast();
  const { hasPermission } = useAuthStore();

  // Rating Settings State (Card & Modal)
  const [ratingConfig, setRatingConfig] = useState<any>({
    targetMonth: 'LAST_MONTH',
    windowStartDay: 1,
    windowEndDay: 7,
    cycleType: 'CALENDAR',
  });
  const [ratingStatus, setRatingStatus] = useState<any>(null);
  const [showRatingEditModal, setShowRatingEditModal] = useState(false);
  const [editRatingForm, setEditRatingForm] = useState<any>({
    targetMonth: 'LAST_MONTH',
    windowStartDay: 1,
    windowEndDay: 7,
    cycleType: 'CALENDAR',
  });
  const [savingRatingConfig, setSavingRatingConfig] = useState(false);

  const fetchData = async () => {
    if (tab === 'rating-settings') {
      setLoading(true);
      try {
        const [cfgRes, statusRes] = await Promise.all([
          api.get('/ratings/config'),
          api.get('/ratings/status').catch(() => ({ data: { data: null } })),
        ]);
        if (cfgRes.data?.data) {
          setRatingConfig(cfgRes.data.data);
          setEditRatingForm(cfgRes.data.data);
        }
        if (statusRes.data?.data) {
          setRatingStatus(statusRes.data.data);
        }
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (tab === 'companies') { 
        const { data } = await api.get('/org/companies'); setCompanies(data.data); 
      }
      else if (tab === 'offices') { 
        const [officesRes, compRes] = await Promise.all([api.get('/org/offices'), api.get('/org/companies')]);
        setOffices(officesRes.data.data); setCompanies(compRes.data.data);
      }
      else if (tab === 'departments') { 
        const [deptRes, compRes, offRes] = await Promise.all([api.get('/org/departments'), api.get('/org/companies'), api.get('/org/offices')]);
        setDepartments(deptRes.data.data); setCompanies(compRes.data.data); setOffices(offRes.data.data);
      }
      else if (tab === 'shifts') { 
        const [shiftRes, compRes] = await Promise.all([api.get('/attendance/shifts'), api.get('/org/companies')]);
        setShifts(shiftRes.data.data); setCompanies(compRes.data.data);
      }
      else if (tab === 'holiday-lists') { 
        const [holRes, compRes] = await Promise.all([api.get('/org/holiday-groups'), api.get('/org/companies')]);
        setHolidayGroups(holRes.data.data); setCompanies(compRes.data.data);
      }
      else if (tab === 'assets') { 
        const { data } = await api.get('/assets?pageSize=100'); setAssets(data.data); 
      }
      else if (tab === 'leave-types') {
        const { data } = await api.get('/leave/types'); setLeaveTypes(data.data);
      }
      else if (tab === 'expense-types') {
        const { data } = await api.get('/travel-expense/expense-types'); setExpenseTypes(data.data);
      }
      else { 
        const { data } = await api.get('/org/designations'); setDesignations(data.data); 
      }
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  const handleSaveRatingConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRatingConfig(true);
    try {
      const res = await api.put('/ratings/config', editRatingForm);
      setRatingConfig(res.data.data);
      addToast('success', 'Rating configuration saved successfully');
      setShowRatingEditModal(false);
      api.get('/ratings/status').then((r) => setRatingStatus(r.data.data)).catch(() => {});
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to save configuration');
    } finally {
      setSavingRatingConfig(false);
    }
  };

  useEffect(() => { fetchData(); }, [tab]);

  const tabs = [
    { key: 'companies' as const, label: 'Companies', icon: Building2 },
    { key: 'offices' as const, label: 'Offices', icon: MapPin },
    { key: 'departments' as const, label: 'Departments', icon: Users },
    { key: 'designations' as const, label: 'Designations', icon: Users },
    { key: 'shifts' as const, label: 'Shifts', icon: Clock },
    { key: 'holiday-lists' as const, label: 'Holiday Lists', icon: Calendar },
    { key: 'leave-types' as const, label: 'Leave Types', icon: Calendar },
    { key: 'expense-types' as const, label: 'Expense Types', icon: Calendar },
    { key: 'assets' as const, label: 'Assets', icon: Laptop },
    { key: 'rating-settings' as const, label: 'Rating Settings', icon: Star },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Organization</h1>
          <p className="text-sm text-text-muted mt-1">Manage your organizational structure</p>
        </div>
        {((tab === 'companies' && hasPermission('company:create')) ||
          (tab === 'offices' && hasPermission('office:create')) ||
          (tab === 'departments' && hasPermission('department:create')) ||
          (tab === 'designations' && hasPermission('designation:create')) ||
          (tab === 'shifts' && hasPermission('shift:manage')) ||
          (tab === 'holiday-lists' && hasPermission('holiday:manage')) ||
          (tab === 'leave-types' && hasPermission('leave:manage_types')) ||
          (tab === 'expense-types' && hasPermission('travel:manage_expenses')) ||
          (tab === 'assets' && hasPermission('asset:manage'))) && (
          <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
            <Plus size={18} />
            Add {tab === 'companies' ? 'Company' : tab === 'holiday-lists' ? 'Holiday List' : tab === 'leave-types' ? 'Leave Type' : tab === 'expense-types' ? 'Expense Type' : tab.charAt(0).toUpperCase() + tab.slice(1, -1)}
          </button>
        )}
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1 overflow-x-auto">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === key ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'} whitespace-nowrap flex-shrink-0`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tab === 'companies' && companies.map((c) => (
            <div key={c.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors space-y-3.5 shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1 overflow-hidden flex-shrink-0">
                  {c.logoUrl ? (
                    <img src={c.logoUrl} alt={c.name} className="w-full h-full object-contain" />
                  ) : (
                    <Building2 size={22} className="text-slate-600 dark:text-slate-300" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-base text-text-primary truncate">{c.name}</h3>
                  <p className="text-xs text-text-secondary mt-0.5 leading-relaxed line-clamp-2">
                    <span className="font-semibold text-text-primary">{c.code}</span>
                    {c.address ? ` · ${c.address}` : ''}
                  </p>
                </div>
                <ActionMenu show={hasPermission('company:edit')} onEdit={() => setEditItem(c)} onDelete={() => setDeleteItem(c)} />
              </div>

              {(c.gstin || c.email || c.phone) && (
                <div className="pt-2.5 border-t border-border flex flex-wrap items-center gap-2.5 text-xs text-text-primary">
                  {c.gstin && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 text-white rounded-md font-mono text-[11px] font-bold shadow-xs">
                      <span className="text-slate-400 font-normal text-[10px]">GSTIN:</span>
                      {c.gstin}
                    </span>
                  )}
                  {c.phone && (
                    <span className="inline-flex items-center gap-1 text-text-primary font-medium">
                      <Phone size={13} className="text-text-muted" />
                      {c.phone}
                    </span>
                  )}
                  {c.email && (
                    <span className="inline-flex items-center gap-1 text-text-primary font-medium truncate max-w-[220px]">
                      <Mail size={13} className="text-text-muted flex-shrink-0" />
                      {c.email}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-2.5 border-t border-border text-xs text-text-secondary font-medium">
                <div className="flex gap-3">
                  <span>{c._count?.offices || 0} offices</span>
                  <span>{c._count?.departments || 0} depts</span>
                </div>
                {c.godownAddress && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800 dark:text-emerald-200 bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded-md font-semibold">
                    ✓ Godown Linked
                  </span>
                )}
              </div>
            </div>
          ))}
          {tab === 'offices' && offices.map((o) => (
            <div key={o.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-accent-500/10"><MapPin size={20} className="text-accent-500" /></div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-text-primary">{o.name}</h3>
                    {o.code && <span className="px-1.5 py-0.5 text-[10px] font-mono bg-surface border border-border rounded text-text-muted">{o.code}</span>}
                  </div>
                  <p className="text-xs text-text-muted mt-0.5">{o.company?.name} · {o.city}{o.state ? `, ${o.state}` : ''}</p>
                </div>
                <ActionMenu show={hasPermission('office:edit')} onEdit={() => setEditItem(o)} onDelete={() => setDeleteItem(o)} />
              </div>

              {/* Quotation & Billing Summary */}
              <div className="mt-3 pt-3 border-t border-border flex flex-wrap gap-1.5 text-xs text-text-secondary">
                {o.gstin ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary-500/10 text-primary-400 border border-primary-500/20 rounded-md text-[11px] font-mono font-medium">
                    GSTIN: {o.gstin}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-surface text-text-muted border border-border rounded-md text-[11px]">
                    GSTIN: {o.company?.gstin ? `Inherits (${o.company.gstin})` : 'Inherits Company'}
                  </span>
                )}
                {o.godownAddress ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-amber-500 border border-amber-500/20 rounded-md text-[11px]">
                    Godown Configured
                  </span>
                ) : o.company?.godownAddress ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-surface text-text-muted border border-border rounded-md text-[11px]">
                    Godown: Company Default
                  </span>
                ) : null}
                {o.bankDetails?.bankName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded-md text-[11px]">
                    Bank: {o.bankDetails.bankName}
                  </span>
                )}
              </div>

              {o.geofenceRadius && <p className="text-xs text-text-muted mt-2">Geofence: {o.geofenceRadius}m · {o.locations?.length || 0} location(s)</p>}
            </div>
          ))}
          {tab === 'departments' && departments.map((d) => (
            <div key={d.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-warning-500/10"><Users size={20} className="text-warning-500" /></div>
                <div className="flex-1">
                  <h3 className="font-semibold text-text-primary">{d.name}</h3>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(d.companies && d.companies.length > 0)
                      ? d.companies.map((c: any) => (
                          <span key={c.id} className="px-2 py-0.5 text-[10px] font-medium bg-primary-500/10 text-primary-400 border border-primary-500/20 rounded-full">{c.name}</span>
                        ))
                      : d.company && <span className="px-2 py-0.5 text-[10px] font-medium bg-primary-500/10 text-primary-400 border border-primary-500/20 rounded-full">{d.company.name}</span>
                    }
                    {d.office && <span className="px-2 py-0.5 text-[10px] text-text-muted bg-surface border border-border rounded-full">{d.office.name}</span>}
                  </div>
                </div>
                <ActionMenu show={hasPermission('department:edit')} onEdit={() => setEditItem(d)} onDelete={() => setDeleteItem(d)} />
              </div>
              <p className="text-xs text-text-muted mt-2">{d._count?.employees || 0} employees</p>
            </div>
          ))}
          {tab === 'designations' && designations.map((d: any) => (
            <div key={d.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start justify-between">
                <h3 className="font-semibold text-text-primary">{d.name}</h3>
                <ActionMenu show={hasPermission('designation:edit')} onEdit={() => setEditItem(d)} onDelete={() => setDeleteItem(d)} />
              </div>
              <p className="text-xs text-text-muted mt-2">Level: {d.level || 'N/A'}</p>
            </div>
          ))}
          {tab === 'shifts' && shifts.map((s: any) => (
            <div key={s.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-blue-500/10"><Clock size={20} className="text-blue-400" /></div>
                <div className="flex-1">
                  <h3 className="font-semibold text-text-primary">{s.name}</h3>
                  <p className="text-sm text-text-secondary">{s.startTime} – {s.endTime}</p>
                  {s.companies && s.companies.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {s.companies.map((c: any) => (
                        <span key={c.id} className="px-2 py-0.5 text-[10px] font-medium bg-primary-500/10 text-primary-400 border border-primary-500/20 rounded-full">{c.name}</span>
                      ))}
                    </div>
                  )}
                </div>
                <ActionMenu show={hasPermission('shift:manage')} onEdit={() => setEditItem(s)} onDelete={() => setDeleteItem(s)} />
              </div>
              <div className="flex flex-wrap gap-1 mt-3">
                {DAY_LABELS.map((day, i) => {
                  const isWorking = (s.workingDays || [1,2,3,4,5]).includes(i);
                  return (
                    <span key={i} className={`px-2 py-0.5 text-xs rounded-full font-medium ${isWorking ? 'bg-green-500/20 text-green-400' : 'bg-red-500/15 text-red-400'}`}>
                      {day}
                    </span>
                  );
                })}
              </div>
              <p className="text-xs text-text-muted mt-2">{s.isDefault ? 'Default Shift' : 'Custom Shift'}</p>
            </div>
          ))}
          {tab === 'leave-types' && leaveTypes.map((lt: any) => (
            <div key={lt.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-text-primary">{lt.name} <span className="text-xs px-2 py-0.5 ml-2 bg-surface border border-border rounded-full">{lt.code}</span></h3>
                  <p className="text-xs text-text-muted mt-1">{lt.maxDaysPerYear ? `${lt.maxDaysPerYear} days/year` : 'Unlimited'} · {lt.isCarryForward ? `Carry forward up to ${lt.maxCarryForward || 'unlimited'}` : 'No carry forward'}</p>
                  {lt.companies && lt.companies.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {lt.companies.map((c: any) => (
                        <span key={c.id} className="px-2 py-0.5 text-[10px] font-medium bg-primary-500/10 text-primary-400 border border-primary-500/20 rounded-full">{c.name}</span>
                      ))}
                    </div>
                  )}
                </div>
                <ActionMenu show={hasPermission('leave:manage_types')} onEdit={() => setEditItem(lt)} onDelete={() => setDeleteItem(lt)} />
              </div>
            </div>
          ))}
          {tab === 'expense-types' && expenseTypes.map((et: any) => (
            <div key={et.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-text-primary">{et.name} <span className="text-xs px-2 py-0.5 ml-2 bg-surface border border-border rounded-full">{et.code}</span></h3>
                  <p className="text-xs text-text-muted mt-1">
                    {et.maxAmount ? `Max: ₹${et.maxAmount}` : 'No limit'} · {et.requiresReceipt ? 'Receipt required' : 'No receipt required'}
                  </p>
                </div>
                <ActionMenu show={hasPermission('travel:manage_expenses')} onEdit={() => setEditItem(et)} onDelete={() => setDeleteItem(et)} />
              </div>
            </div>
          ))}
          {tab === 'holiday-lists' && holidayGroups.map((hg: any) => (
            <div key={hg.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-purple-500/10"><Calendar size={20} className="text-purple-400" /></div>
                <div className="flex-1">
                  <h3 className="font-semibold text-text-primary">{hg.name}</h3>
                  <p className="text-sm text-text-secondary">{hg.description || 'No description'}</p>
                </div>
                <ActionMenu show={hasPermission('holiday:manage')} onEdit={() => setEditItem(hg)} onDelete={() => setDeleteItem(hg)} />
              </div>
              <div className="flex items-center justify-between mt-3">
                <p className="text-xs text-text-muted">{hg._count?.holidays || 0} holidays configured</p>
                <button
                  onClick={() => setManagingGroup(hg)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary-400 bg-primary-500/10 rounded-lg hover:bg-primary-500/20 transition-colors"
                >
                  <Calendar size={14} /> {hasPermission('holiday:manage') ? 'Manage Dates' : 'View Dates'}
                </button>
              </div>
            </div>
          ))}
          {tab === 'assets' && assets.map((a: any) => {
            const assignedInfo = a.employeeAssets?.[0];
            const assignedEmp = assignedInfo?.employee;
            return (
              <div key={a.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-teal-500/10 text-teal-400">
                        {getAssetIcon(a.category)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-text-primary">{a.name}</h3>
                        <p className="text-xs text-text-muted">S/N: {a.serialNumber || 'N/A'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${a.isAvailable ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'}`}>
                        {a.isAvailable ? 'Available' : 'Assigned'}
                      </span>
                      <ActionMenu show={hasPermission('asset:manage')} onEdit={() => setEditItem(a)} onDelete={() => setDeleteItem(a)} />
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-text-secondary space-y-1">
                    <p>Category: <span className="font-medium text-text-primary">{formatAssetCategory(a.category)}</span></p>
                    <p>Condition: <span className="font-medium text-text-primary">{a.condition}</span></p>
                    {a.notes && <p className="text-[11px] text-text-muted italic">{a.notes}</p>}
                  </div>

                  {assignedEmp && (
                    <div className="mt-3 pt-3 border-t border-border/60 text-xs">
                      <span className="text-[11px] font-medium text-text-muted">Currently Assigned To:</span>
                      <div className="mt-1 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 font-medium text-text-primary">
                          <User size={13} className="text-primary-400" />
                          <span>{assignedEmp.firstName} {assignedEmp.lastName}</span>
                          {assignedEmp.employeeCode && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-surface border border-border rounded text-text-muted">
                              {assignedEmp.employeeCode}
                            </span>
                          )}
                        </div>
                      </div>
                      {assignedInfo.assignedDate && (
                        <p className="text-[10px] text-text-muted mt-0.5">
                          Since {new Date(assignedInfo.assignedDate).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {hasPermission('asset:manage') && (
                  <div className="mt-4 pt-3 border-t border-border flex items-center justify-end gap-2">
                    {a.isAvailable ? (
                      <button
                        type="button"
                        onClick={() => setAssignAsset(a)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-600/10 hover:bg-primary-600/20 text-primary-400 border border-primary-500/30 rounded-lg text-xs font-medium transition-colors"
                      >
                        <User size={13} />
                        Assign to Employee
                      </button>
                    ) : assignedInfo ? (
                      <button
                        type="button"
                        onClick={() => setReturnAsset({ ...a, assignmentId: assignedInfo.id })}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-lg text-xs font-medium transition-colors"
                      >
                        <RotateCcw size={13} />
                        Return Asset
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
          {tab === 'rating-settings' && (
            <div className="col-span-full max-w-xl">
              <div className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors space-y-4 shadow-sm">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
                      <Star size={22} className="fill-amber-400 text-amber-400" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-text-primary">Performance Rating Settings</h3>
                      <p className="text-xs text-text-muted mt-0.5">Evaluation window and annual cycle configuration</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditRatingForm(ratingConfig);
                      setShowRatingEditModal(true);
                    }}
                    className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Edit2 size={13} /> Edit Settings
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-border text-xs">
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">Target Review Period</span>
                    <span className="font-bold text-text-primary mt-1 block">
                      {ratingConfig.targetMonth === 'LAST_MONTH' ? 'Previous Month' : 'Current Month'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">Rating Cycle Alignment</span>
                    <span className="font-bold text-text-primary mt-1 block">
                      {ratingConfig.cycleType === 'FISCAL' ? 'Fiscal Year (Apr - Mar)' : 'Calendar Year (Jan - Dec)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">Submission Window</span>
                    <span className="font-bold text-text-primary mt-1 block">
                      Day {ratingConfig.windowStartDay} to Day {ratingConfig.windowEndDay} of Month
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block">Window Status</span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold mt-1 ${
                      ratingStatus?.isOpen
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                    }`}>
                      {ratingStatus?.isOpen ? '● Window Open' : '○ Window Closed'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
          {((tab === 'companies' && companies.length === 0) || (tab === 'offices' && offices.length === 0) ||
            (tab === 'departments' && departments.length === 0) || (tab === 'designations' && designations.length === 0) ||
            (tab === 'shifts' && shifts.length === 0) || (tab === 'holiday-lists' && holidayGroups.length === 0) ||
            (tab === 'leave-types' && leaveTypes.length === 0) ||
            (tab === 'expense-types' && expenseTypes.length === 0) ||
            (tab === 'assets' && assets.length === 0)) && (
              <p className="text-text-muted text-sm col-span-full">No {tab} found. Click "Add" to create one.</p>
            )}
        </div>
      )}

      {showForm && tab === 'companies' && <CreateCompanyModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Company created successfully'); }} />}
      {showForm && tab === 'offices' && <CreateOfficeModal companies={companies} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Office created successfully'); }} />}
      {showForm && tab === 'departments' && <CreateDepartmentModal companies={companies} offices={offices} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Department created successfully'); }} />}
      {showForm && tab === 'designations' && <CreateDesignationModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Designation created successfully'); }} />}
      {showForm && tab === 'shifts' && <CreateShiftModal companies={companies} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Shift created successfully'); }} />}
      {showForm && tab === 'holiday-lists' && <CreateHolidayGroupModal companies={companies} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Holiday Calendar created successfully'); }} />}
      {showForm && tab === 'leave-types' && <CreateLeaveTypeModal companies={companies} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Leave type created successfully'); }} />}
      {showForm && tab === 'expense-types' && <CreateExpenseTypeModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Expense type created successfully'); }} />}
      {showForm && tab === 'assets' && <CreateAssetModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); addToast('success', 'Asset created successfully'); }} />}

      {editItem && tab === 'companies' && <CreateCompanyModal initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Company updated successfully'); }} />}
      {editItem && tab === 'offices' && <CreateOfficeModal initialData={editItem} companies={companies} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Office updated successfully'); }} />}
      {editItem && tab === 'departments' && <CreateDepartmentModal initialData={editItem} companies={companies} offices={offices} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Department updated successfully'); }} />}
      {editItem && tab === 'designations' && <CreateDesignationModal initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Designation updated successfully'); }} />}
      {editItem && tab === 'shifts' && <CreateShiftModal initialData={editItem} companies={companies} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Shift updated successfully'); }} />}
      {editItem && tab === 'holiday-lists' && <CreateHolidayGroupModal initialData={editItem} companies={companies} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Holiday Calendar updated successfully'); }} />}
      {editItem && tab === 'leave-types' && <CreateLeaveTypeModal companies={companies} initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Leave type updated successfully'); }} />}
      {editItem && tab === 'expense-types' && <CreateExpenseTypeModal initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Expense type updated successfully'); }} />}
      {editItem && tab === 'assets' && <CreateAssetModal initialData={editItem} onClose={() => setEditItem(null)} onSuccess={() => { setEditItem(null); fetchData(); addToast('success', 'Asset updated successfully'); }} />}

      {showRatingEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-surface-card border border-border rounded-xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-bold text-text-primary">Edit Rating Settings</h3>
              <button
                type="button"
                onClick={() => setShowRatingEditModal(false)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRatingConfig} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1">
                  Target Review Period
                </label>
                <select
                  value={editRatingForm.targetMonth}
                  onChange={(e) => setEditRatingForm({ ...editRatingForm, targetMonth: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-hover border border-border rounded-lg text-xs font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="LAST_MONTH">Previous Month</option>
                  <option value="CURRENT_MONTH">Current Month</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1">
                    Window Opens (Day)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={editRatingForm.windowStartDay}
                    onChange={(e) => setEditRatingForm({ ...editRatingForm, windowStartDay: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-surface-hover border border-border rounded-lg text-xs font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1">
                    Window Closes (Day)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={editRatingForm.windowEndDay}
                    onChange={(e) => setEditRatingForm({ ...editRatingForm, windowEndDay: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-surface-hover border border-border rounded-lg text-xs font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase tracking-wider mb-1">
                  Rating Cycle Alignment
                </label>
                <select
                  value={editRatingForm.cycleType}
                  onChange={(e) => setEditRatingForm({ ...editRatingForm, cycleType: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-hover border border-border rounded-lg text-xs font-medium text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="CALENDAR">Calendar Year (Jan - Dec)</option>
                  <option value="FISCAL">Fiscal Year (Apr - Mar)</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowRatingEditModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-text-secondary hover:bg-surface-hover transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRatingConfig}
                  className="px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                >
                  {savingRatingConfig ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteItem && (
        <DeleteConfirmationModal 
          title={`Delete ${tab.slice(0, -1).replace('-', ' ')}`}
          message={`Are you sure you want to delete ${deleteItem.name}? This action cannot be undone.`}
          onClose={() => setDeleteItem(null)}
          onConfirm={async () => {
            try {
              let endpoint = `/org/${tab}`;
              if (tab === 'shifts') endpoint = '/attendance/shifts';
              if (tab === 'assets') endpoint = '/assets';
              if (tab === 'leave-types') endpoint = '/leave/types';
              if (tab === 'expense-types') endpoint = '/travel-expense/expense-types';
              
              await api.delete(`${endpoint}/${deleteItem.id}`);
              addToast('success', `${deleteItem.name} deleted successfully`);
              setDeleteItem(null);
              fetchData();
            } catch (err: any) {
              addToast('error', err.response?.data?.message || 'Failed to delete');
            }
          }}
        />
      )}

      {managingGroup && <ManageHolidayDatesModal group={managingGroup} onClose={() => { setManagingGroup(null); fetchData(); }} />}

      {assignAsset && (
        <AssignAssetModal
          asset={assignAsset}
          onClose={() => setAssignAsset(null)}
          onSuccess={() => {
            setAssignAsset(null);
            fetchData();
          }}
        />
      )}

      {returnAsset && (
        <ReturnAssetModal
          asset={returnAsset}
          onClose={() => setReturnAsset(null)}
          onSuccess={() => {
            setReturnAsset(null);
            fetchData();
          }}
        />
      )}
    </div>
  );
}

// ─── CREATE MODALS ───────────────────────────

function CreateCompanyModal({ initialData, onClose, onSuccess }: { initialData?: any; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({
    name: initialData?.name || '',
    code: initialData?.code || '',
    address: initialData?.address || '',
    logoUrl: initialData?.logoUrl || '',
    email: initialData?.email || '',
    phone: initialData?.phone || '',
    website: initialData?.website || '',
    gstin: initialData?.gstin || '',
    panNumber: initialData?.panNumber || '',
    cinNumber: initialData?.cinNumber || '',
    godownAddress: initialData?.godownAddress || '',
    stateCode: initialData?.stateCode || '',
    stateName: initialData?.stateName || '',
    defaultTerms: initialData?.defaultTerms || '',
    bankAccountHolder: initialData?.bankDetails?.accountHolder || '',
    bankName: initialData?.bankDetails?.bankName || '',
    bankAccountNumber: initialData?.bankDetails?.accountNumber || '',
    bankBranchAndIfsc: initialData?.bankDetails?.branchAndIfsc || '',
  });
  const [loading, setLoading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const { addToast } = useToast();

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast('error', 'Please select a valid image file (PNG, JPG, SVG, WebP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      addToast('error', 'File size exceeds 5MB limit');
      return;
    }

    setUploadingLogo(true);
    const formData = new FormData();
    formData.append('logo', file);

    try {
      const res = await api.post('/org/companies/upload-logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const url = res.data?.data?.url || res.data?.url;
      if (url) {
        setForm(prev => ({ ...prev, logoUrl: url }));
        addToast('success', 'Company logo uploaded successfully');
      }
    } catch (err: any) {
      console.error('Logo upload error:', err);
      addToast('error', err.response?.data?.message || 'Failed to upload logo');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try { 
      const bankDetails = (form.bankAccountHolder || form.bankName || form.bankAccountNumber || form.bankBranchAndIfsc) ? {
        accountHolder: form.bankAccountHolder || undefined,
        bankName: form.bankName || undefined,
        accountNumber: form.bankAccountNumber || undefined,
        branchAndIfsc: form.bankBranchAndIfsc || undefined,
      } : undefined;

      const payload = stripNulls({
        name: form.name,
        code: form.code || undefined,
        address: form.address || undefined,
        logoUrl: form.logoUrl || undefined,
        email: form.email || undefined,
        phone: form.phone || undefined,
        website: form.website || undefined,
        gstin: form.gstin || undefined,
        panNumber: form.panNumber || undefined,
        cinNumber: form.cinNumber || undefined,
        godownAddress: form.godownAddress || undefined,
        stateCode: form.stateCode || undefined,
        stateName: form.stateName || undefined,
        defaultTerms: form.defaultTerms || undefined,
        bankDetails,
      });

      if (initialData) await api.put(`/org/companies/${initialData.id}`, payload);
      else await api.post('/org/companies', payload); 
      onSuccess(); 
    } catch (err: any) { 
      addToast('error', err.response?.data?.message || 'Failed to save company details'); 
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">{initialData ? 'Edit' : 'Create'} Company Profile</h2>
            <p className="text-xs text-text-muted mt-0.5">Used across Quotations, HRMS, and Organization structure</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-text-muted hover:text-text-primary rounded-lg hover:bg-surface-hover transition-colors">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Section 1: General Info */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary flex items-center gap-1.5">
              <Building2 size={14} className="text-primary-600" />
              General Profile
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Company Legal Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
              <InputField label="Short Code" value={form.code} onChange={(v) => setForm({ ...form, code: v })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <InputField label="Email Address" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
              <InputField label="Phone Number" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
              <InputField label="Website" value={form.website} onChange={(v) => setForm({ ...form, website: v })} />
            </div>

            {/* Logo Upload Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-text-primary">
                  Company Brand Logo
                </label>
                <button
                  type="button"
                  onClick={() => setShowUrlInput(!showUrlInput)}
                  className="text-xs text-primary-600 dark:text-primary-400 hover:underline font-medium cursor-pointer"
                >
                  {showUrlInput ? 'Hide manual path' : 'Enter path / URL manually'}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5 p-3.5 bg-surface border border-border rounded-xl">
                {/* Logo Preview */}
                <div className="w-16 h-16 rounded-xl bg-white dark:bg-slate-900 border border-border flex items-center justify-center p-1.5 overflow-hidden shadow-2xs flex-shrink-0">
                  {form.logoUrl ? (
                    <img
                      src={form.logoUrl}
                      alt="Company Logo Preview"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <Image size={24} className="text-text-muted opacity-40" />
                  )}
                </div>

                {/* Upload action and metadata */}
                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-all shadow-xs cursor-pointer ${
                      uploadingLogo
                        ? 'bg-slate-400 cursor-not-allowed'
                        : 'bg-slate-900 hover:bg-slate-800 dark:bg-primary-600 dark:hover:bg-primary-700'
                    }`}>
                      <Upload size={14} className={uploadingLogo ? 'animate-spin' : ''} />
                      {uploadingLogo ? 'Uploading Logo...' : form.logoUrl ? 'Replace Logo' : 'Upload Logo File'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp"
                        className="hidden"
                        disabled={uploadingLogo}
                        onChange={handleLogoUpload}
                      />
                    </label>

                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoUrl: '' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-danger-600 hover:bg-danger-50 dark:hover:bg-danger-950/40 border border-danger-200 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Remove Logo
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Supports PNG, JPG, SVG, WebP up to 5MB. Applied automatically on Quotations and Proforma Invoices.
                  </p>
                </div>
              </div>

              {/* Manual URL Input */}
              {showUrlInput && (
                <div className="pt-1">
                  <InputField
                    label="Direct Logo Public Path or URL"
                    placeholder="e.g. /SK LOGO.png or https://example.com/logo.png"
                    value={form.logoUrl}
                    onChange={(v) => setForm({ ...form, logoUrl: v })}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Statutory & Tax */}
          <div className="space-y-3 pt-3 border-t border-border">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Tax & Statutory Numbers</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <InputField label="GSTIN / UIN" value={form.gstin} onChange={(v) => setForm({ ...form, gstin: v })} />
              <InputField label="PAN Number" value={form.panNumber} onChange={(v) => setForm({ ...form, panNumber: v })} />
              <InputField label="CIN Number" value={form.cinNumber} onChange={(v) => setForm({ ...form, cinNumber: v })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="State Name" value={form.stateName} onChange={(v) => setForm({ ...form, stateName: v })} />
              <InputField label="State Code" value={form.stateCode} onChange={(v) => setForm({ ...form, stateCode: v })} />
            </div>
          </div>

          {/* Section 3: Addresses */}
          <div className="space-y-3 pt-3 border-t border-border">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Addresses</h3>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Registered Office Address</label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Full registered office address..."
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Godown / Warehouse Address</label>
              <textarea
                rows={2}
                value={form.godownAddress}
                onChange={(e) => setForm({ ...form, godownAddress: e.target.value })}
                placeholder="Warehouse / godown dispatch address..."
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
              />
            </div>
          </div>

          {/* Section 4: Bank Details */}
          <div className="space-y-3 pt-3 border-t border-border">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Bank Account Details (Printed on Quotation)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Account Holder Name" value={form.bankAccountHolder} onChange={(v) => setForm({ ...form, bankAccountHolder: v })} />
              <InputField label="Bank Name" value={form.bankName} onChange={(v) => setForm({ ...form, bankName: v })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Account Number" value={form.bankAccountNumber} onChange={(v) => setForm({ ...form, bankAccountNumber: v })} />
              <InputField label="Branch & IFSC Code" value={form.bankBranchAndIfsc} onChange={(v) => setForm({ ...form, bankBranchAndIfsc: v })} />
            </div>
          </div>

          {/* Section 5: Terms & Conditions */}
          <div className="space-y-3 pt-3 border-t border-border">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Quotation Terms & Conditions</h3>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Default Terms & Conditions</label>
              <textarea
                rows={3}
                value={form.defaultTerms}
                onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
                placeholder="1. Payment terms...&#10;2. Warranty terms..."
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
              />
            </div>
          </div>

          <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Company'} />
        </form>
      </div>
    </div>
  );
}

function CreateOfficeModal({ initialData, companies, onClose, onSuccess }: { initialData?: any; companies: Company[]; onClose: () => void; onSuccess: () => void }) {
  const [activeTab, setActiveTab] = useState<'general' | 'quotation' | 'locations'>('general');
  const [form, setForm] = useState({
    companyId: initialData?.companyId || (companies.length === 1 ? companies[0].id : ''),
    name: initialData?.name || '',
    code: initialData?.code || '',
    city: initialData?.city || '',
    state: initialData?.state || '',
    address: initialData?.address || '',
    godownAddress: initialData?.godownAddress || '',
    gstin: initialData?.gstin || '',
    panNumber: initialData?.panNumber || '',
    cinNumber: initialData?.cinNumber || '',
    stateCode: initialData?.stateCode || '',
    stateName: initialData?.stateName || '',
    phone: initialData?.phone || '',
    email: initialData?.email || '',
    website: initialData?.website || '',
    bankAccountHolder: initialData?.bankDetails?.accountHolder || '',
    bankName: initialData?.bankDetails?.bankName || '',
    bankAccountNumber: initialData?.bankDetails?.accountNumber || '',
    bankBranchAndIfsc: initialData?.bankDetails?.branchAndIfsc || '',
    defaultTerms: initialData?.defaultTerms || '',
    locations: (initialData?.locations || []).map((l: any) => ({ ...l, _id: l.id || Math.random().toString() }))
  });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  const handleCopyCompanyDefaults = () => {
    const selectedComp = companies.find(c => c.id === form.companyId);
    if (!selectedComp) {
      addToast('error', 'Please select a company first to copy its defaults.');
      return;
    }
    setForm(prev => ({
      ...prev,
      gstin: selectedComp.gstin || prev.gstin,
      panNumber: selectedComp.panNumber || prev.panNumber,
      cinNumber: selectedComp.cinNumber || prev.cinNumber,
      stateCode: selectedComp.stateCode || prev.stateCode || '08',
      stateName: selectedComp.stateName || prev.stateName || 'Rajasthan',
      address: selectedComp.address || prev.address,
      godownAddress: selectedComp.godownAddress || prev.godownAddress,
      phone: selectedComp.phone || prev.phone,
      email: selectedComp.email || prev.email,
      website: selectedComp.website || prev.website,
      bankAccountHolder: selectedComp.bankDetails?.accountHolder || prev.bankAccountHolder,
      bankName: selectedComp.bankDetails?.bankName || prev.bankName,
      bankAccountNumber: selectedComp.bankDetails?.accountNumber || prev.bankAccountNumber,
      bankBranchAndIfsc: selectedComp.bankDetails?.branchAndIfsc || prev.bankBranchAndIfsc,
      defaultTerms: selectedComp.defaultTerms || prev.defaultTerms,
    }));
    addToast('success', `Copied quotation & billing defaults from ${selectedComp.name}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { 
      const bankDetails = (form.bankName || form.bankAccountNumber || form.bankBranchAndIfsc || form.bankAccountHolder) ? {
        accountHolder: form.bankAccountHolder || '',
        bankName: form.bankName || '',
        accountNumber: form.bankAccountNumber || '',
        branchAndIfsc: form.bankBranchAndIfsc || '',
      } : undefined;

      const payload: any = stripNulls({
        companyId: form.companyId,
        name: form.name,
        code: form.code || undefined,
        city: form.city || undefined,
        state: form.state || undefined,
        address: form.address || undefined,
        godownAddress: form.godownAddress || undefined,
        gstin: form.gstin || undefined,
        panNumber: form.panNumber || undefined,
        cinNumber: form.cinNumber || undefined,
        stateCode: form.stateCode || undefined,
        stateName: form.stateName || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
        website: form.website || undefined,
        bankDetails,
        defaultTerms: form.defaultTerms || undefined,
        locations: form.locations.map((loc: any) => ({
          name: loc.name,
          latitude: typeof loc.latitude === 'string' ? parseFloat(loc.latitude) : loc.latitude,
          longitude: typeof loc.longitude === 'string' ? parseFloat(loc.longitude) : loc.longitude,
          geofenceRadius: typeof loc.geofenceRadius === 'string' ? parseInt(loc.geofenceRadius, 10) : (loc.geofenceRadius || 500),
        }))
      });
      if (initialData) await api.put(`/org/offices/${initialData.id}`, payload);
      else await api.post('/org/offices', payload); 
      onSuccess(); 
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">{initialData ? 'Edit' : 'Create'} Office</h2>
            <p className="text-xs text-text-muted mt-0.5">Manage office profile, quotation billing parameters, and geofenced locations</p>
          </div>
        </div>

        {/* Modal Section Tabs */}
        <div className="flex border-b border-border mb-5 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'general'
                ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Building2 size={14} /> Basic Details
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quotation')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'quotation'
                ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <FileText size={14} /> Quotation & Billing Defaults
            {(form.gstin || form.godownAddress || form.bankName) && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('locations')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'locations'
                ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <MapPin size={14} /> Office Locations ({form.locations.length})
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* TAB 1: BASIC DETAILS */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-1">Company *</label>
                <select required value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                  <option value="">Select company...</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <InputField label="Office / Branch Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
              <InputField label="Office Code" placeholder="e.g. HQ, BR-01" value={form.code} onChange={(v) => setForm({ ...form, code: v })} />
              <div className="grid grid-cols-2 gap-4">
                <InputField label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} />
                <InputField label="State" value={form.state} onChange={(v) => setForm({ ...form, state: v })} />
              </div>
            </div>
          )}

          {/* TAB 2: QUOTATION & BILLING DEFAULTS */}
          {activeTab === 'quotation' && (
            <div className="space-y-4">
              {/* Copy Banner */}
              <div className="p-3.5 rounded-xl bg-primary-500/5 border border-primary-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                    <Sparkles size={14} className="text-primary-500" />
                    Quotation & Proforma Invoice Billing Defaults
                  </h4>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    These details appear on Quotations and Invoices issued by this Office. If left empty, quotations automatically inherit from the Company profile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCompanyDefaults}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white transition-colors cursor-pointer shadow-sm"
                >
                  <Copy size={13} />
                  Copy from Company
                </button>
              </div>

              {/* Tax & Statutory Numbers */}
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Tax & Statutory Numbers</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <InputField label="Office GSTIN / UIN" placeholder="e.g. 08ABNCS8715P1ZC" value={form.gstin} onChange={(v) => setForm({ ...form, gstin: v })} />
                  <InputField label="PAN Number" placeholder="e.g. ABNCS8715P" value={form.panNumber} onChange={(v) => setForm({ ...form, panNumber: v })} />
                  <InputField label="CIN Number" placeholder="e.g. U40106RJ2021PTC077180" value={form.cinNumber} onChange={(v) => setForm({ ...form, cinNumber: v })} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InputField label="State Name" placeholder="e.g. Rajasthan" value={form.stateName} onChange={(v) => setForm({ ...form, stateName: v })} />
                  <InputField label="State Code" placeholder="e.g. 08" value={form.stateCode} onChange={(v) => setForm({ ...form, stateCode: v })} />
                </div>
              </div>

              {/* Addresses */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Addresses (Printed on Quotation & Dispatch)</h3>
                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">Registered / Branch Billing Address</label>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Full registered office/branch address printed on quotation header..."
                    className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">Godown / Warehouse Dispatch Address</label>
                  <textarea
                    rows={2}
                    value={form.godownAddress}
                    onChange={(e) => setForm({ ...form, godownAddress: e.target.value })}
                    placeholder="Godown / Warehouse dispatch address printed on quotation dispatch note..."
                    className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* Official Contact Details */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Official Contact Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <InputField label="Billing / Quotation Email" placeholder="billing@example.com" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
                  <InputField label="Office Phone" placeholder="e.g. +91 98765 43210" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
                  <InputField label="Website" placeholder="e.g. https://shreekalyansolar.com" value={form.website} onChange={(v) => setForm({ ...form, website: v })} />
                </div>
              </div>

              {/* Bank Account Details */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Bank Account Details (Printed on Quotation for RTGS/NEFT)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InputField label="Account Holder Name" placeholder="e.g. SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED" value={form.bankAccountHolder} onChange={(v) => setForm({ ...form, bankAccountHolder: v })} />
                  <InputField label="Bank Name" placeholder="e.g. HDFC Bank" value={form.bankName} onChange={(v) => setForm({ ...form, bankName: v })} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InputField label="Account Number" placeholder="e.g. 50200067891234" value={form.bankAccountNumber} onChange={(v) => setForm({ ...form, bankAccountNumber: v })} />
                  <InputField label="Branch & IFSC Code" placeholder="e.g. IFSC: HDFC0001234, Mansarovar Jaipur" value={form.bankBranchAndIfsc} onChange={(v) => setForm({ ...form, bankBranchAndIfsc: v })} />
                </div>
              </div>

              {/* Terms and Conditions */}
              <div className="space-y-3 pt-3 border-t border-border">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">Quotation Terms & Conditions</h3>
                <div>
                  <label className="block text-xs font-semibold text-text-primary mb-1">Office Specific Default Terms</label>
                  <textarea
                    rows={3}
                    value={form.defaultTerms}
                    onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
                    placeholder="1. Payment terms: 50% advance...&#10;2. Warranty: 5 years on inverter..."
                    className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LOCATIONS & GEOFENCE */}
          {activeTab === 'locations' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">Office Geofence Locations</h3>
                  <p className="text-xs text-text-muted">Define GPS coordinates and radius for employee attendance check-in</p>
                </div>
                <button type="button" onClick={() => setForm({ ...form, locations: [...form.locations, { _id: Math.random().toString(), name: '', latitude: '', longitude: '', geofenceRadius: 500 }] })} className="text-xs text-primary-600 hover:text-primary-700 font-medium bg-primary-50 px-2.5 py-1.5 rounded-lg border border-primary-100 flex items-center gap-1 cursor-pointer">
                  <Plus size={13} /> Add Location
                </button>
              </div>
              {form.locations.map((loc: any, index: number) => (
                <div key={loc._id || index} className="bg-surface border border-border p-4 rounded-xl space-y-4 relative">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-text-muted uppercase tracking-wide">Location {index + 1}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setForm((prev: any) => ({ ...prev, locations: prev.locations.filter((_: any, i: number) => i !== index) }));
                      }}
                      className="relative z-10 flex items-center gap-1 px-2 py-1 text-xs text-danger-500 hover:bg-danger-500/10 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                  <div className="pr-6">
                    <InputField label="Location Name *" required value={loc.name} onChange={(v) => {
                      const newLocs = [...form.locations];
                      newLocs[index].name = v;
                      setForm({ ...form, locations: newLocs });
                    }} />
                  </div>
                  <div className="flex space-x-4">
                    <div className="flex-1">
                      <InputField label="Latitude *" required value={loc.latitude?.toString() || ''} onChange={(v) => {
                        const newLocs = [...form.locations];
                        newLocs[index].latitude = v;
                        setForm({ ...form, locations: newLocs });
                      }} />
                    </div>
                    <div className="flex-1">
                      <InputField label="Longitude *" required value={loc.longitude?.toString() || ''} onChange={(v) => {
                        const newLocs = [...form.locations];
                        newLocs[index].longitude = v;
                        setForm({ ...form, locations: newLocs });
                      }} />
                    </div>
                    <div className="w-1/3">
                      <label className="block text-sm text-text-secondary mb-1">Geofence (m)</label>
                      <input type="number" value={loc.geofenceRadius} onChange={(e) => {
                        const newLocs = [...form.locations];
                        newLocs[index].geofenceRadius = e.target.value;
                        setForm({ ...form, locations: newLocs });
                      }}
                        className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
                    </div>
                  </div>
                  <div className="pt-2 border-t border-border">
                    <LocationPickerMap
                      latitude={loc.latitude ? parseFloat(loc.latitude) : undefined}
                      longitude={loc.longitude ? parseFloat(loc.longitude) : undefined}
                      radius={loc.geofenceRadius ? parseInt(loc.geofenceRadius, 10) : 500}
                      onChange={(lat, lng) => {
                        const newLocs = [...form.locations];
                        newLocs[index].latitude = lat.toFixed(6);
                        newLocs[index].longitude = lng.toFixed(6);
                        setForm({ ...form, locations: newLocs });
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="sticky bottom-0 bg-surface-light pt-4 mt-6 border-t border-border z-[2000]">
            <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Office'} />
          </div>
        </form>
      </div>
    </div>
  );
}

function CreateDepartmentModal({ initialData, companies, offices, onClose, onSuccess }: { initialData?: any; companies: Company[]; offices: Office[]; onClose: () => void; onSuccess: () => void }) {
  // Support editing: pre-select companies from the companies[] array on the initialData
  const initialCompanyIds = initialData?.companies?.map((c: any) => c.id) ||
    (initialData?.companyId ? [initialData.companyId] : []);
  const [form, setForm] = useState({
    companyIds: initialCompanyIds as string[],
    officeId: initialData?.officeId || '',
    name: initialData?.name || '',
    code: initialData?.code || '',
  });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  // Filter offices based on selected companies
  const filteredOffices = offices.filter((o: any) => form.companyIds.includes(o.company?.id) || form.companyIds.includes(o.companyId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.companyIds.length === 0) { addToast('error', 'Please select at least one company'); return; }
    setLoading(true);
    try {
      const payload = { ...stripNulls(form), officeId: form.officeId || null };
      if (initialData) await api.put(`/org/departments/${initialData.id}`, payload);
      else await api.post('/org/departments', payload);
      onSuccess();
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{initialData ? 'Edit' : 'Create'} Department</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Companies * <span className="text-text-muted text-xs">(hold Ctrl/⌘ to select multiple)</span></label>
            <select
              multiple
              required
              value={form.companyIds}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions, o => o.value);
                setForm({ ...form, companyIds: selected, officeId: '' });
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-h-[90px]">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Office (Optional)</label>
            <select
              value={form.officeId}
              onChange={(e) => setForm({ ...form, officeId: e.target.value })}
              disabled={form.companyIds.length === 0}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed">
              <option value="">{form.companyIds.length > 0 ? 'Company-wide (no specific office)' : 'Select a company first'}</option>
              {filteredOffices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <InputField label="Code" value={form.code} onChange={(v) => setForm({ ...form, code: v })} />
          </div>
          <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Department'} />
        </form>
      </div>
    </div>
  );
}

function CreateDesignationModal({ initialData, onClose, onSuccess }: { initialData?: any; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState(initialData || { name: '', level: 5 });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { 
      const payload = stripNulls(form);
      if (initialData) await api.put(`/org/designations/${initialData.id}`, payload);
      else await api.post('/org/designations', payload); 
      onSuccess(); 
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{initialData ? 'Edit' : 'Create'} Designation</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <div>
            <label className="block text-sm text-text-secondary mb-1">Level (1=highest)</label>
            <input type="number" min={1} max={20} value={form.level} onChange={(e) => setForm({ ...form, level: parseInt(e.target.value) || 5 })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Designation'} />
        </form>
      </div>
    </div>
  );
}

function CreateHolidayGroupModal({ initialData, companies, onClose, onSuccess }: { initialData?: any; companies: Company[]; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState(initialData ? { ...initialData, companyIds: initialData.companies?.map((c: any) => c.id) || [] } : { name: '', description: '', companyIds: companies.length === 1 ? [companies[0].id] : [] });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { 
      const payload = stripNulls(form);
      if (initialData) await api.put(`/org/holiday-groups/${initialData.id}`, payload);
      else await api.post('/org/holiday-groups', payload); 
      onSuccess(); 
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{initialData ? 'Edit' : 'Create'} Holiday Calendar</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Companies *</label>
            <select multiple required value={form.companyIds} onChange={(e) => {
                const selectedOptions = Array.from(e.target.selectedOptions, option => option.value);
                setForm({ ...form, companyIds: selectedOptions });
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-h-[100px]">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <p className="text-xs text-text-tertiary mt-1">Hold Ctrl (Windows) or Command (Mac) to select multiple.</p>
          </div>
          <InputField label="Calendar Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <InputField label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
          <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Calendar'} />
        </form>
      </div>
    </div>
  );
}

function CreateShiftModal({ initialData, companies, onClose, onSuccess }: { initialData?: any; companies: Company[]; onClose: () => void; onSuccess: () => void }) {
  const initialCompanyIds = initialData?.companies?.map((c: any) => c.id) ||
    (initialData?.companyId ? [initialData.companyId] : companies.length === 1 ? [companies[0].id] : []);
  const [form, setForm] = useState({
    companyIds: initialCompanyIds as string[],
    name: initialData?.name || '',
    startTime: initialData?.startTime || '09:00',
    endTime: initialData?.endTime || '18:00',
    checkInBufferMin: initialData?.checkInBufferMin || 15,
    checkOutBufferMin: initialData?.checkOutBufferMin || 15,
    lateThresholdMin: initialData?.lateThresholdMin || 30,
    earlyExitThresholdMin: initialData?.earlyExitThresholdMin || 0,
    workingDays: initialData?.workingDays || [1, 2, 3, 4, 5] as number[],
    isDefault: initialData?.isDefault || false,
  });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  const toggleDay = (dayIndex: number) => {
    setForm((prev: any) => ({
      ...prev,
      workingDays: prev.workingDays.includes(dayIndex)
        ? prev.workingDays.filter((d: number) => d !== dayIndex)
        : [...prev.workingDays, dayIndex].sort()
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { 
      const payload = stripNulls(form);
      if (initialData) await api.put(`/attendance/shifts/${initialData.id}`, payload);
      else await api.post('/attendance/shifts', payload); 
      onSuccess(); 
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{initialData ? 'Edit' : 'Create'} Shift</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Companies * <span className="text-text-muted text-xs">(hold Ctrl/⌘ for multiple)</span></label>
            <select
              multiple
              value={form.companyIds}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions, o => o.value);
                setForm({ ...form, companyIds: selected });
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-h-[90px]">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <InputField label="Shift Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Start Time *</label>
              <input required type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">End Time *</label>
              <input required type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Check-in Buffer (mins)</label>
              <input type="number" min={0} value={form.checkInBufferMin} onChange={(e) => setForm({ ...form, checkInBufferMin: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Check-out Buffer (mins)</label>
              <input type="number" min={0} value={form.checkOutBufferMin} onChange={(e) => setForm({ ...form, checkOutBufferMin: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Late Grace Period (mins)</label>
              <input type="number" min={0} value={form.lateThresholdMin} onChange={(e) => setForm({ ...form, lateThresholdMin: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Early Exit Grace Period (mins)</label>
              <input type="number" min={0} value={form.earlyExitThresholdMin} onChange={(e) => setForm({ ...form, earlyExitThresholdMin: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          {/* Working Days Toggle */}
          <div>
            <label className="block text-sm text-text-secondary mb-2">Working Days <span className="text-xs text-text-muted">(unchecked = weekly off)</span></label>
            <div className="flex gap-2">
              {DAY_LABELS.map((day, i) => {
                const isActive = form.workingDays.includes(i);
                return (
                  <button key={i} type="button" onClick={() => toggleDay(i)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${isActive
                      ? 'bg-green-500/20 border-green-500/40 text-green-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                    }`}>
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
          <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Shift'} />
        </form>
      </div>
    </div>
  );
}

// ─── MANAGE HOLIDAY DATES MODAL ─────────────────

function ManageHolidayDatesModal({ group, onClose }: { group: any; onClose: () => void }) {
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addForm, setAddForm] = useState({ name: '', date: '', description: '' });
  const [adding, setAdding] = useState(false);
  const { hasPermission } = useAuthStore();
  const canManage = hasPermission('holiday:manage');

  const fetchHolidays = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/holidays?holidayGroupId=${group.id}`);
      setHolidays(data.data || []);
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  useEffect(() => { fetchHolidays(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault(); setAdding(true);
    try {
      await api.post('/holidays', {
        name: addForm.name,
        date: addForm.date,
        description: addForm.description || undefined,
        holidayGroupId: group.id,
        companyId: group.companyId,
      });
      setAddForm({ name: '', date: '', description: '' });
      fetchHolidays();
    } catch (err: any) { alert(err.response?.data?.message || 'Failed to add holiday'); }
    setAdding(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this holiday?')) return;
    try {
      await api.delete(`/holidays/${id}`);
      fetchHolidays();
    } catch (err: any) { alert(err.response?.data?.message || 'Failed to delete'); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">{group.name}</h2>
            <p className="text-xs text-text-muted">{canManage ? 'Manage holiday dates in this calendar' : 'View holiday dates in this calendar'}</p>
          </div>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary text-xl leading-none">&times;</button>
        </div>

        {/* Quick Add Form */}
        {canManage && (
        <form onSubmit={handleAdd} className="bg-surface border border-border rounded-xl p-4 mb-4 space-y-3">
          <p className="text-sm font-semibold text-text-secondary">Add Holiday Date</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-text-muted mb-1">Holiday Name *</label>
              <input required value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                placeholder="e.g. Republic Day"
                className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Date *</label>
              <input required type="date" value={addForm.date} onChange={(e) => setAddForm({ ...addForm, date: e.target.value })}
                className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs text-text-muted mb-1">Description (optional)</label>
              <input value={addForm.description} onChange={(e) => setAddForm({ ...addForm, description: e.target.value })}
                placeholder="e.g. National holiday"
                className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <button type="submit" disabled={adding}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium disabled:opacity-50 whitespace-nowrap">
              {adding ? 'Adding...' : '+ Add'}
            </button>
          </div>
        </form>
        )}

        {/* Holiday List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" /></div>
          ) : holidays.length === 0 ? (
            <p className="text-center text-text-muted text-sm py-8">No holidays added yet. {canManage ? 'Use the form above to start adding dates.' : ''}</p>
          ) : (
            <div className="space-y-2">
              {holidays.map((h: any) => (
                <div key={h.id} className="flex items-center justify-between bg-surface border border-border rounded-lg px-4 py-3 group hover:border-primary-500/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary-500/10 flex flex-col items-center justify-center">
                      <span className="text-xs font-bold text-primary-400 leading-none">
                        {new Date(h.date).toLocaleDateString('en', { day: '2-digit' })}
                      </span>
                      <span className="text-[10px] text-primary-400/70 uppercase leading-tight">
                        {new Date(h.date).toLocaleDateString('en', { month: 'short' })}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-text-primary">{h.name}</p>
                      <p className="text-xs text-text-muted">
                        {new Date(h.date).toLocaleDateString('en', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                        {h.description ? ` · ${h.description}` : ''}
                      </p>
                    </div>
                  </div>
                  {canManage && (
                    <button onClick={() => handleDelete(h.id)}
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-all">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getAssetIcon(category?: string) {
  const cat = (category || '').toUpperCase();
  if (cat.includes('LAPTOP')) return <Laptop size={20} />;
  if (cat.includes('PHONE') || cat.includes('MOBILE')) return <Smartphone size={20} />;
  if (cat.includes('SIM')) return <Smartphone size={20} />;
  if (cat.includes('MONITOR')) return <Monitor size={20} />;
  if (cat.includes('VEHICLE')) return <Car size={20} />;
  if (cat.includes('ID_CARD') || cat.includes('CARD')) return <CreditCard size={20} />;
  return <Laptop size={20} />;
}

function formatAssetCategory(category?: string) {
  if (!category) return 'N/A';
  if (category.startsWith('OTHER: ')) return category.replace('OTHER: ', '');
  if (category === 'SIM_CARD') return 'SIM Card';
  if (category === 'ID_CARD') return 'ID Card';
  if (category === 'TABLET') return 'Tablet / iPad';
  if (category === 'VEHICLE') return 'Vehicle';
  return category.charAt(0).toUpperCase() + category.slice(1).toLowerCase();
}

function CreateAssetModal({ initialData, onClose, onSuccess }: { initialData?: any; onClose: () => void; onSuccess: () => void }) {
  const initCat = initialData?.category || 'LAPTOP';
  const isOther = initCat.startsWith('OTHER') || !['LAPTOP', 'PHONE', 'SIM_CARD', 'MONITOR', 'TABLET', 'VEHICLE', 'ID_CARD'].includes(initCat);
  const otherName = initCat.startsWith('OTHER: ') ? initCat.replace('OTHER: ', '') : (isOther && initCat !== 'OTHER' ? initCat : '');

  const [form, setForm] = useState({
    name: initialData?.name || '',
    category: isOther ? 'OTHER' : initCat,
    customCategoryName: otherName,
    serialNumber: initialData?.serialNumber || '',
    condition: initialData?.condition || 'NEW',
    notes: initialData?.notes || '',
    isAvailable: initialData?.isAvailable !== undefined ? initialData.isAvailable : true,
  });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const categoryToSave = form.category === 'OTHER' && form.customCategoryName?.trim()
        ? `OTHER: ${form.customCategoryName.trim()}`
        : form.category;

      const payload = stripNulls({
        name: form.name,
        category: categoryToSave,
        serialNumber: form.serialNumber,
        condition: form.condition,
        notes: form.notes,
        isAvailable: form.isAvailable,
      });

      if (initialData) await api.put(`/assets/${initialData.id}`, payload);
      else await api.post('/assets', payload);
      onSuccess();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{initialData ? 'Edit' : 'Create'} Asset</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <InputField label="Serial Number" value={form.serialNumber} onChange={(v) => setForm({ ...form, serialNumber: v })} />
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value="LAPTOP">Laptop</option>
                <option value="PHONE">Phone</option>
                <option value="SIM_CARD">SIM Card</option>
                <option value="MONITOR">Monitor</option>
                <option value="TABLET">Tablet / iPad</option>
                <option value="VEHICLE">Vehicle</option>
                <option value="ID_CARD">ID Card</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Condition</label>
              <select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value="NEW">New</option>
                <option value="GOOD">Good</option>
                <option value="FAIR">Fair</option>
                <option value="DAMAGED">Damaged</option>
              </select>
            </div>
          </div>

          {form.category === 'OTHER' && (
            <InputField
              label="Specify Asset Type / Name *"
              required
              placeholder="e.g. Dongle, Tool Set, Uniform, Keycard..."
              value={form.customCategoryName}
              onChange={(v) => setForm({ ...form, customCategoryName: v })}
            />
          )}

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Notes / Description</label>
            <input
              value={form.notes}
              placeholder="Additional specifications or remarks..."
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-none"
            />
          </div>

          <ModalActions loading={loading} onClose={onClose} label={initialData ? 'Save Changes' : 'Create Asset'} />
        </form>
      </div>
    </div>
  );
}

function AssignAssetModal({
  asset,
  onClose,
  onSuccess,
}: {
  asset: any;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchingEmployees, setFetchingEmployees] = useState(true);
  const { addToast } = useToast();

  useEffect(() => {
    // Only active employees as requested
    api.get('/employees?pageSize=2000&status=ACTIVE')
      .then(res => {
        setEmployees(res.data?.data?.items || res.data?.data || []);
      })
      .catch(console.error)
      .finally(() => setFetchingEmployees(false));
  }, []);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      addToast('error', 'Please select an employee');
      return;
    }
    setLoading(true);
    try {
      await api.post('/assets/assign', {
        assetId: asset.id,
        employeeId,
        notes: notes || undefined,
      });
      addToast('success', 'Asset assigned successfully');
      onSuccess();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to assign asset');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-1">Assign Asset</h2>
        <p className="text-xs text-text-muted mb-4">
          Assigning <span className="font-semibold text-text-primary">{asset.name}</span> ({formatAssetCategory(asset.category)})
        </p>
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              Select Active Employee *
            </label>
            {fetchingEmployees ? (
              <p className="text-xs text-text-muted py-2">Loading employees...</p>
            ) : (
              <SearchableEmployeeSelect
                employees={employees}
                value={employeeId}
                onChange={setEmployeeId}
                placeholder="-- Choose Active Employee --"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Assignment Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Handed over with charger, SIM card activated..."
              rows={3}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-none"
            />
          </div>
          <ModalActions loading={loading} onClose={onClose} label="Confirm Assignment" />
        </form>
      </div>
    </div>
  );
}

function ReturnAssetModal({
  asset,
  onClose,
  onSuccess,
}: {
  asset: any;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [returnCondition, setReturnCondition] = useState('GOOD');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post(`/assets/return/${asset.assignmentId}`, {
        returnCondition,
        notes: notes || undefined,
      });
      addToast('success', 'Asset returned successfully');
      onSuccess();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to return asset');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-1">Return Asset</h2>
        <p className="text-xs text-text-muted mb-4">
          Returning <span className="font-semibold text-text-primary">{asset.name}</span>
        </p>
        <form onSubmit={handleReturn} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Return Condition *</label>
            <select
              value={returnCondition}
              onChange={e => setReturnCondition(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="NEW">New</option>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
              <option value="DAMAGED">Damaged</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Return Notes / Comments</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Returned in intact condition, cable included..."
              rows={3}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-none"
            />
          </div>
          <ModalActions loading={loading} onClose={onClose} label="Confirm Return" />
        </form>
      </div>
    </div>
  );
}

// ─── SHARED COMPONENTS ──────────────────────

function InputField({ label, value, onChange, required, placeholder }: { label: string; value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-text-secondary mb-1">{label}</label>
      <input required={required} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-none transition-colors" />
    </div>
  );
}

function ModalActions({ loading, onClose, label }: { loading: boolean; onClose: () => void; label: string }) {
  return (
    <div className="flex justify-end gap-3 pt-2">
      <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
      <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
        {loading ? 'Saving...' : label}
      </button>
    </div>
  );
}

export function ActionMenu({ onEdit, onDelete, show = true }: { onEdit: () => void; onDelete: () => void; show?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!show) return null;
  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen(!open)} className="p-1 rounded-md text-text-muted hover:bg-surface-hover hover:text-text-primary transition-colors">
        <MoreVertical size={16} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 w-32 bg-surface border border-border rounded-lg shadow-xl z-20 py-1 overflow-hidden">
            <button onClick={() => { setOpen(false); onEdit(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-secondary hover:bg-surface-hover hover:text-text-primary text-left transition-colors">
              <Edit2 size={14} /> Edit
            </button>
            <button onClick={() => { setOpen(false); onDelete(); }} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 text-left transition-colors">
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function DeleteConfirmationModal({ title, message, onConfirm, onClose }: { title: string; message: string; onConfirm: () => void; onClose: () => void }) {
  const [loading, setLoading] = useState(false);
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-sm p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-3 text-red-400">
          <AlertTriangle size={24} />
          <h2 className="text-lg font-bold text-text-primary">{title}</h2>
        </div>
        <p className="text-sm text-text-secondary mb-6">{message}</p>
        <div className="flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors">Cancel</button>
          <button onClick={async () => { setLoading(true); await onConfirm(); setLoading(false); }} disabled={loading} className="px-4 py-2 text-sm bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-lg transition-colors disabled:opacity-50 font-medium">
            {loading ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CreateLeaveTypeModal({ initialData, companies, onClose, onSuccess }: { initialData?: any; companies: Company[]; onClose: () => void; onSuccess: () => void }) {
  const initialCompanyIds = initialData?.companies?.map((c: any) => c.id) || 
    (companies.length === 1 ? [companies[0].id] : []);
  const [companyIds, setCompanyIds] = useState<string[]>(initialCompanyIds);
  const [name, setName] = useState(initialData?.name || '');
  const [code, setCode] = useState(initialData?.code || '');
  const [maxDaysPerYear, setMaxDaysPerYear] = useState(initialData?.maxDaysPerYear || '');
  const [isCarryForward, setIsCarryForward] = useState(initialData?.isCarryForward || false);
  const [maxCarryForward, setMaxCarryForward] = useState(initialData?.maxCarryForward || '');
  const [isCompOff, setIsCompOff] = useState(initialData?.isCompOff || false);
  const [isPaid, setIsPaid] = useState(initialData?.isPaid !== undefined ? initialData.isPaid : true);
  const [requiresAllocation, setRequiresAllocation] = useState(initialData?.requiresAllocation !== undefined ? initialData.requiresAllocation : true);
  const [linkedLeaveTypeId, setLinkedLeaveTypeId] = useState(initialData?.linkedLeaveTypeId || '');
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();

  useEffect(() => {
    if (isCompOff) {
      api.get('/leave/types').then(r => {
        setLeaveTypes((r.data.data || []).filter((lt: any) => !lt.isCompOff && lt.id !== initialData?.id));
      }).catch(() => {});
    }
  }, [isCompOff]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload: any = { 
        companyIds,
        name, code, 
        maxDaysPerYear: maxDaysPerYear ? parseInt(maxDaysPerYear) : undefined, 
        isCarryForward, 
        maxCarryForward: maxCarryForward ? parseInt(maxCarryForward) : undefined, 
        isCompOff,
        isPaid,
        requiresAllocation,
        linkedLeaveTypeId: isCompOff && linkedLeaveTypeId ? linkedLeaveTypeId : null,
      };
      if (initialData) {
        await api.put(`/leave/types/${initialData.id}`, stripNulls(payload));
      } else {
        await api.post('/leave/types', stripNulls(payload));
      }
      onSuccess();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to save leave type');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-text-primary mb-6">{initialData ? 'Edit' : 'Create'} Leave Type</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Applicable Companies *</label>
            <select
              multiple
              required
              value={companyIds}
              onChange={(e) => {
                const selected = Array.from(e.target.selectedOptions, option => option.value);
                setCompanyIds(selected);
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-h-[90px]">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Name</label>
            <input required type="text" value={name} onChange={e => setName(e.target.value)}
              className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500" placeholder="E.g., Casual Leave" />
          </div>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Code</label>
            <input required type="text" value={code} onChange={e => setCode(e.target.value)}
              className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500" placeholder="E.g., CL" />
          </div>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Max Days Per Year (Optional)</label>
            <input type="number" value={maxDaysPerYear} onChange={e => setMaxDaysPerYear(e.target.value)}
              className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500" placeholder="E.g., 20" />
          </div>

          {/* Flags */}
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isPaid} onChange={e => { setIsPaid(e.target.checked); if (!e.target.checked) setRequiresAllocation(false); }}
                className="rounded border-border text-primary-600 focus:ring-primary-500 bg-surface" />
              <span className="text-sm font-medium text-text-secondary">Paid Leave</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={requiresAllocation} onChange={e => setRequiresAllocation(e.target.checked)}
                className="rounded border-border text-primary-600 focus:ring-primary-500 bg-surface" />
              <span className="text-sm font-medium text-text-secondary">Requires Allocation <span className="text-xs text-text-muted">(uncheck for unpaid/LWP)</span></span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" id="isCarryForward" checked={isCarryForward} onChange={e => setIsCarryForward(e.target.checked)}
                className="rounded border-border text-primary-600 focus:ring-primary-500 bg-surface" />
              <span className="text-sm font-medium text-text-secondary">Allow Carry Forward</span>
            </label>
            {isCarryForward && (
              <div className="ml-6">
                <label className="block text-sm font-medium text-text-secondary mb-1">Max Carry Forward (Optional)</label>
                <input type="number" value={maxCarryForward} onChange={e => setMaxCarryForward(e.target.value)}
                  className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500" placeholder="E.g., 5" />
              </div>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" id="isCompOff" checked={isCompOff} onChange={e => setIsCompOff(e.target.checked)}
                className="rounded border-border text-primary-600 focus:ring-primary-500 bg-surface" />
              <span className="text-sm font-medium text-text-secondary">Is Compensatory Off (Comp-Off)</span>
            </label>
          </div>

          {/* Comp-off credit target */}
          {isCompOff && (
            <div className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-lg">
              <label className="block text-sm font-medium text-amber-400 mb-1">
                Credits to Leave Type (on HR approval)
              </label>
              <select
                value={linkedLeaveTypeId}
                onChange={e => setLinkedLeaveTypeId(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-primary-500">
                <option value="">— No credit (informational only) —</option>
                {leaveTypes.map((lt: any) => (
                  <option key={lt.id} value={lt.id}>{lt.name} ({lt.code})</option>
                ))}
              </select>
              <p className="text-xs text-text-muted mt-1">When HR approves a comp-off request, the selected leave type balance will be incremented.</p>
            </div>
          )}

          <ModalActions loading={loading} onClose={onClose} label={initialData ? "Update" : "Create"} />
        </form>
      </div>
    </div>
  );
}

function CreateExpenseTypeModal({ initialData, onClose, onSuccess }: { initialData?: any; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState(initialData || { name: '', code: '', maxAmount: '', requiresReceipt: false });
  const [loading, setLoading] = useState(false);
  const { addToast } = useToast();
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const payload = { ...form, maxAmount: form.maxAmount ? Number(form.maxAmount) : null };
      if (initialData) await api.put(`/travel-expense/expense-types/${initialData.id}`, payload);
      else await api.post('/travel-expense/expense-types', payload);
      onSuccess();
    } catch (err: any) { addToast('error', err.response?.data?.message || 'Failed to save'); }
    finally { setLoading(false); }
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-card w-full max-w-md rounded-2xl shadow-xl border border-border">
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-xl font-bold text-text-primary">{initialData ? 'Edit' : 'Create'} Expense Type</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-lg"><Plus size={20} className="rotate-45" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Name *</label>
            <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg" placeholder="e.g. Flight, Hotel, Food" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Code *</label>
            <input required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg uppercase" placeholder="e.g. FLIGHT" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Max Amount (Optional)</label>
            <input type="number" min="0" value={form.maxAmount} onChange={e => setForm({ ...form, maxAmount: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg" placeholder="Limit for this expense" />
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" checked={form.requiresReceipt} onChange={e => setForm({ ...form, requiresReceipt: e.target.checked })} id="reqReceipt" />
            <label htmlFor="reqReceipt" className="text-sm text-text-primary cursor-pointer">Requires Receipt/Attachment</label>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 hover:bg-surface rounded-lg text-text-primary">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 bg-primary-600 text-white rounded-lg disabled:opacity-50">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}
