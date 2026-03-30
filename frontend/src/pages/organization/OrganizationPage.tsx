import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Building2, MapPin, Users, Plus, Edit2, Trash2 } from 'lucide-react';

interface Company { id: string; name: string; code: string; address?: string; _count?: { offices: number; departments: number } }
interface Office { id: string; name: string; code: string; city?: string; state?: string; geofenceRadius?: number; company?: { id: string; name: string } }
interface Department { id: string; name: string; code: string; company?: { id: string; name: string }; office?: { id: string; name: string }; _count?: { employees: number } }

export default function OrganizationPage() {
  const [tab, setTab] = useState<'companies' | 'offices' | 'departments' | 'designations'>('companies');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (tab === 'companies') { const { data } = await api.get('/org/companies'); setCompanies(data.data); }
      else if (tab === 'offices') { const { data } = await api.get('/org/offices'); setOffices(data.data); }
      else if (tab === 'departments') { const { data } = await api.get('/org/departments'); setDepartments(data.data); }
      else { const { data } = await api.get('/org/designations'); setDesignations(data.data); }
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [tab]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Organization</h1>
          <p className="text-sm text-text-muted">Manage your company structure</p>
        </div>
        <button onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary-600 to-primary-500 text-white rounded-lg text-sm font-medium hover:from-primary-500 hover:to-primary-400 transition-all shadow-lg shadow-primary-600/25">
          <Plus size={16} /> Add {tab.slice(0, -1).replace(/^./, c => c.toUpperCase())}
        </button>
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-lg p-1 w-fit">
        {(['companies', 'offices', 'departments', 'designations'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all capitalize
              ${tab === t ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}>
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <div key={i} className="bg-surface-card border border-border rounded-xl p-5 animate-pulse h-28" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tab === 'companies' && companies.map((c) => (
            <div key={c.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary-500/10"><Building2 size={20} className="text-primary-400" /></div>
                <div>
                  <h3 className="font-semibold text-text-primary">{c.name}</h3>
                  <p className="text-xs text-text-muted">{c.code}</p>
                </div>
              </div>
              {c.address && <p className="text-xs text-text-muted mt-3 flex items-center gap-1"><MapPin size={12} />{c.address}</p>}
              <div className="flex gap-4 mt-3 pt-3 border-t border-border">
                <span className="text-xs text-text-muted">{c._count?.offices || 0} offices</span>
                <span className="text-xs text-text-muted">{c._count?.departments || 0} departments</span>
              </div>
            </div>
          ))}
          {tab === 'offices' && offices.map((o) => (
            <div key={o.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-accent-500/10"><MapPin size={20} className="text-accent-500" /></div>
                <div>
                  <h3 className="font-semibold text-text-primary">{o.name}</h3>
                  <p className="text-xs text-text-muted">{o.company?.name} · {o.city}{o.state ? `, ${o.state}` : ''}</p>
                </div>
              </div>
              {o.geofenceRadius && <p className="text-xs text-text-muted mt-2">Geofence: {o.geofenceRadius}m</p>}
            </div>
          ))}
          {tab === 'departments' && departments.map((d) => (
            <div key={d.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-warning-500/10"><Users size={20} className="text-warning-500" /></div>
                <div>
                  <h3 className="font-semibold text-text-primary">{d.name}</h3>
                  <p className="text-xs text-text-muted">{d.company?.name}{d.office ? ` · ${d.office.name}` : ' · Company-wide'}</p>
                </div>
              </div>
              <p className="text-xs text-text-muted mt-2">{d._count?.employees || 0} employees</p>
            </div>
          ))}
          {tab === 'designations' && designations.map((d: any) => (
            <div key={d.id} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500/50 transition-colors">
              <h3 className="font-semibold text-text-primary">{d.name}</h3>
              <p className="text-xs text-text-muted">Level: {d.level || '-'}</p>
            </div>
          ))}
          {((tab === 'companies' && companies.length === 0) || (tab === 'offices' && offices.length === 0) ||
            (tab === 'departments' && departments.length === 0) || (tab === 'designations' && designations.length === 0)) && (
            <p className="text-text-muted text-sm col-span-full">No {tab} found. Click "Add" to create one.</p>
          )}
        </div>
      )}

      {/* Create Forms */}
      {showForm && tab === 'companies' && <CreateCompanyModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); }} />}
      {showForm && tab === 'offices' && <CreateOfficeModal companies={companies} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); }} />}
      {showForm && tab === 'departments' && <CreateDepartmentModal companies={companies} offices={offices} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); }} />}
      {showForm && tab === 'designations' && <CreateDesignationModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchData(); }} />}
    </div>
  );
}

// ─── CREATE MODALS ───────────────────────────

function CreateCompanyModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ name: '', code: '', address: '' });
  const [loading, setLoading] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { await api.post('/org/companies', form); onSuccess(); } catch (err: any) { alert(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Create Company</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <InputField label="Code" value={form.code} onChange={(v) => setForm({ ...form, code: v })} />
          <InputField label="Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
          <ModalActions loading={loading} onClose={onClose} label="Create Company" />
        </form>
      </div>
    </div>
  );
}

function CreateOfficeModal({ companies, onClose, onSuccess }: { companies: Company[]; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ companyId: '', name: '', code: '', address: '', city: '', state: '', country: 'India', geofenceRadius: 500 });
  const [loading, setLoading] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { await api.post('/org/offices', form); onSuccess(); } catch (err: any) { alert(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Create Office</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Company *</label>
            <select required value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
              <option value="">Select company...</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <InputField label="Code" value={form.code} onChange={(v) => setForm({ ...form, code: v })} />
          </div>
          <InputField label="Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
          <div className="grid grid-cols-3 gap-4">
            <InputField label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} />
            <InputField label="State" value={form.state} onChange={(v) => setForm({ ...form, state: v })} />
            <InputField label="Country" value={form.country} onChange={(v) => setForm({ ...form, country: v })} />
          </div>
          <ModalActions loading={loading} onClose={onClose} label="Create Office" />
        </form>
      </div>
    </div>
  );
}

function CreateDepartmentModal({ companies, offices, onClose, onSuccess }: { companies: Company[]; offices: Office[]; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ companyId: '', officeId: '', name: '', code: '' });
  const [loading, setLoading] = useState(false);
  const filteredOffices = offices.filter((o) => o.company?.id === form.companyId);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      await api.post('/org/departments', { ...form, officeId: form.officeId || undefined });
      onSuccess();
    } catch (err: any) { alert(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Create Department</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Company *</label>
            <select required value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value, officeId: '' })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
              <option value="">Select company...</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Office (optional — leave empty for company-wide)</label>
            <select value={form.officeId} onChange={(e) => setForm({ ...form, officeId: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
              <option value="">Company-wide (no specific office)</option>
              {filteredOffices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <InputField label="Code" value={form.code} onChange={(v) => setForm({ ...form, code: v })} />
          </div>
          <ModalActions loading={loading} onClose={onClose} label="Create Department" />
        </form>
      </div>
    </div>
  );
}

function CreateDesignationModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ name: '', level: 5 });
  const [loading, setLoading] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try { await api.post('/org/designations', form); onSuccess(); } catch (err: any) { alert(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Create Designation</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <InputField label="Name *" required value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <div>
            <label className="block text-sm text-text-secondary mb-1">Level (1=highest)</label>
            <input type="number" min={1} max={20} value={form.level} onChange={(e) => setForm({ ...form, level: parseInt(e.target.value) || 5 })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          <ModalActions loading={loading} onClose={onClose} label="Create Designation" />
        </form>
      </div>
    </div>
  );
}

// ─── SHARED COMPONENTS ──────────────────────

function InputField({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <div>
      <label className="block text-sm text-text-secondary mb-1">{label}</label>
      <input required={required} value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
    </div>
  );
}

function ModalActions({ loading, onClose, label }: { loading: boolean; onClose: () => void; label: string }) {
  return (
    <div className="flex justify-end gap-3 pt-2">
      <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
      <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
        {loading ? 'Creating...' : label}
      </button>
    </div>
  );
}
