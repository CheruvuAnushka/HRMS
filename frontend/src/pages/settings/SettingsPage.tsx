import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Settings, Users, Shield, Plus, Edit2, Trash2, X, Eye, EyeOff, RefreshCw, Search } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';

//
// ─── SETTINGS PAGE (Tabbed: Tenant / Roles / Users) ─────
//

export default function SettingsPage() {
  const [tab, setTab] = useState<'tenant' | 'roles' | 'users'>('roles');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Settings</h1>
        <p className="text-sm text-text-muted">Manage tenant, roles, and users</p>
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-lg p-1 overflow-x-auto w-fit">
        {[
          { key: 'tenant', label: 'Tenant', icon: Settings },
          { key: 'roles', label: 'Roles & Permissions', icon: Shield },
          { key: 'users', label: 'Users', icon: Users },
        ].map((t) => (
          <button key={t.key} onClick={() => setTab(t.key as any)}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all
              ${tab === t.key ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'} whitespace-nowrap flex-shrink-0`}>
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'tenant' && <TenantSettingsTab />}
      {tab === 'roles' && <RolesTab />}
      {tab === 'users' && <UsersTab />}
    </div>
  );
}

// ─── TENANT SETTINGS ────────────────────────

function TenantSettingsTab() {
  const [tenant, setTenant] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [fullDay, setFullDay] = useState('7');
  const [halfDay, setHalfDay] = useState('4');

  useEffect(() => {
    api.get('/org/tenant').then((r) => {
      setTenant(r.data.data);
      if (r.data.data.settings) {
        setFullDay(r.data.data.settings.fullDayHours?.toString() || '7');
        setHalfDay(r.data.data.settings.halfDayHours?.toString() || '4');
      }
    }).catch(console.error);
  }, []);

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      const newSettings = {
        ...(tenant.settings || {}),
        fullDayHours: parseFloat(fullDay),
        halfDayHours: parseFloat(halfDay)
      };
      await api.put('/org/tenant/settings', { settings: newSettings });
      setTenant({ ...tenant, settings: newSettings });
      alert('Settings updated successfully!');
    } catch (e: any) {
      alert(e.response?.data?.message || 'Failed to update settings');
    }
    setIsSaving(false);
  };

  if (!tenant) return <div className="animate-pulse h-40 bg-surface-card rounded-xl" />;

  return (
    <div className="bg-surface-card border border-border rounded-xl p-6 max-w-2xl">
      <h3 className="text-lg font-semibold text-text-primary mb-4">Tenant Information</h3>
      <div className="grid grid-cols-2 gap-8">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Name</label>
            <p className="text-sm font-semibold text-text-primary">{tenant.name}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Domain</label>
            <p className="text-sm font-semibold text-text-primary">{tenant.domain || '-'}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Created</label>
            <p className="text-sm font-semibold text-text-primary">{new Date(tenant.createdAt).toLocaleDateString()}</p>
          </div>
        </div>

        <div className="space-y-4 bg-surface p-4 rounded-lg border border-border">
          <h4 className="font-semibold text-text-primary border-b border-border pb-2">Attendance Configuration</h4>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Full Day Minimum Working Hours</label>
            <input type="number" step="0.5" value={fullDay} onChange={e => setFullDay(e.target.value)}
              className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Half Day Minimum Working Hours</label>
            <input type="number" step="0.5" value={halfDay} onChange={e => setHalfDay(e.target.value)}
              className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" />
            <p className="text-xs text-text-muted mt-2">Hours worked below this threshold will mark attendance as Absent.</p>
          </div>
          <button onClick={handleSaveSettings} disabled={isSaving}
            className="w-full mt-2 bg-primary-600 hover:bg-primary-500 text-white font-medium py-2 rounded-lg text-sm transition-colors">
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── ROLES TAB ───────────────────────────────

function RolesTab() {
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [allPerms, setAllPerms] = useState<{ all: string[]; grouped: Record<string, string[]> }>({ all: [], grouped: {} });

  const fetchRoles = async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        api.get('/roles'),
        api.get('/roles/permissions'),
      ]);
      setRoles(rolesRes.data.data);
      setAllPerms(permsRes.data.data);
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  useEffect(() => { fetchRoles(); }, []);

  const scopeColors: Record<string, string> = {
    TENANT: 'bg-primary-500/20 text-primary-400',
    COMPANY: 'bg-accent-500/20 text-accent-500',
    OFFICE: 'bg-warning-500/20 text-warning-500',
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-text-primary">{roles.length} Roles</h3>
        <button onClick={() => { setEditingRole(null); setShowForm(true); }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm hover:bg-primary-500 transition-colors">
          <Plus size={16} /> Create Role
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 bg-surface-card border border-border rounded-xl animate-pulse" />)}</div>
      ) : (
        <div className="space-y-3">
          {roles.map((role) => (
            <div key={role.id} className="bg-surface-card border border-border rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-medium text-text-primary">{role.name}</h4>
                    {role.isSuperHR && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-500/20 text-danger-500">SUPER HR</span>}
                    {role.isSystem && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-text-muted/20 text-text-muted">SYSTEM</span>}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${scopeColors[role.scope] || ''}`}>{role.scope}</span>
                    <span className="text-xs text-text-muted">{role.description}</span>
                    <span className="text-xs text-text-muted">• {role._count?.userRoles || 0} users</span>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setEditingRole(role); setShowForm(true); }}
                  className="p-2 rounded-lg hover:bg-surface-hover text-text-muted"><Edit2 size={16} /></button>
                {!role.isSystem && (
                  <button onClick={async () => {
                    if (confirm('Delete this role?')) {
                      try { await api.delete(`/roles/${role.id}`); fetchRoles(); } catch (err: any) { alert(err.response?.data?.message || 'Failed'); }
                    }
                  }} className="p-2 rounded-lg hover:bg-surface-hover text-danger-500"><Trash2 size={16} /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && <RoleFormModal role={editingRole} allPerms={allPerms} onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchRoles(); }} />}
    </div>
  );
}

function RoleFormModal({ role, allPerms, onClose, onSuccess }: { role: any; allPerms: any; onClose: () => void; onSuccess: () => void }) {
  const isEdit = !!role;
  const [form, setForm] = useState({
    name: role?.name || '',
    description: role?.description || '',
    scope: role?.scope || 'COMPANY',
    isSuperHR: role?.isSuperHR || false,
    permissions: (role?.permissions as string[]) || [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const togglePerm = (perm: string) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(perm) ? f.permissions.filter((p) => p !== perm) : [...f.permissions, perm],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      if (isEdit) await api.put(`/roles/${role.id}`, form);
      else await api.post('/roles', form);
      onSuccess();
    } catch (err: any) { setError(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{isEdit ? 'Edit Role' : 'Create Role'}</h2>
        {error && <div className="mb-4 text-sm text-danger-500 bg-danger-50/10 border border-danger-500/30 rounded-lg p-3">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Scope *</label>
              <select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="TENANT">Tenant</option>
                <option value="COMPANY">Company</option>
                <option value="OFFICE">Office</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Description</label>
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.isSuperHR} onChange={(e) => setForm({ ...form, isSuperHR: e.target.checked })}
              className="w-4 h-4 rounded border-border text-primary-600 focus:ring-primary-500" />
            <span className="text-sm text-text-primary">Super HR (full tenant-wide override)</span>
          </label>

          <div>
            <label className="block text-sm text-text-secondary mb-2">Permissions</label>
            <div className="space-y-3 max-h-60 overflow-y-auto">
              {Object.entries(allPerms.grouped || {}).map(([module, perms]) => (
                <div key={module} className="border border-border rounded-lg p-3">
                  <p className="text-xs font-semibold text-text-muted uppercase mb-2">{module}</p>
                  <div className="flex flex-wrap gap-2">
                    {(perms as string[]).map((perm) => (
                      <button key={perm} type="button" onClick={() => togglePerm(perm)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors
                          ${form.permissions.includes(perm) ? 'bg-primary-600 text-white' : 'bg-surface text-text-muted border border-border hover:border-primary-500'}`}>
                        {perm.split(':')[1]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
              {loading ? 'Saving...' : isEdit ? 'Update Role' : 'Create Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── USERS TAB ───────────────────────────────

function UsersTab() {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [resetPasswordUser, setResetPasswordUser] = useState<any>(null);
  const [assigningRole, setAssigningRole] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [search, setSearch] = useState('');

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [usersRes, rolesRes, companiesRes, officesRes] = await Promise.all([
        api.get(`/users`, { params: { page, pageSize: 20, search: search || undefined } }),
        api.get('/roles'),
        api.get('/org/companies'),
        api.get('/org/offices'),
      ]);
      setUsers(usersRes.data.data);
      setTotalPages(usersRes.data.meta?.totalPages || 1);
      setTotalUsers(usersRes.data.meta?.totalItems || usersRes.data.meta?.total || usersRes.data.data.length);
      setRoles(rolesRes.data.data);
      setCompanies(companiesRes.data.data || []);
      setOffices(officesRes.data.data || []);
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [page, search]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-text-primary">{totalUsers} Users</h3>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
            <input
              type="text"
              placeholder="Search users..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-10 pr-4 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 w-64"
            />
          </div>
          <button onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm hover:bg-primary-500 transition-colors">
            <Plus size={16} /> Create User
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 bg-surface-card border border-border rounded-xl animate-pulse" />)}</div>
      ) : (
        <div className="space-y-3">
          {users.map((user) => (
            <div key={user.id} className="bg-surface-card border border-border rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-sm font-bold">
                    {user.firstName[0]}{user.lastName[0]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium text-text-primary">{user.firstName} {user.lastName}</h4>
                      {user.isSalesOnly && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                          CRM ONLY
                        </span>
                      )}
                      {user.crmRole && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {user.crmRole}
                        </span>
                      )}
                      {user.isDispatchOnly && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                          DISPATCH ONLY
                        </span>
                      )}
                      {user.dispatchRole && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          {user.dispatchRole}
                        </span>
                      )}
                      {user.canManageStock && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Stock Mgr
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted">
                      {user.email?.includes('#archived#') ? (
                        <span className="text-amber-500 italic" title="Email archived to allow credential re-use">
                          {user.email.split('#archived#')[0]} (Archived)
                        </span>
                      ) : user.email}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${user.isActive ? 'bg-accent-500/20 text-accent-500' : 'bg-danger-500/20 text-danger-500'}`}>
                    {user.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <button onClick={() => setAssigningRole(user.id)}
                    className="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-hover text-text-secondary">
                    + Assign Role
                  </button>
                  <div className="flex items-center gap-1 border-l border-border pl-2 ml-1">
                    <button onClick={() => setEditingUser(user)} className="p-1.5 rounded hover:bg-surface-hover text-text-muted hover:text-primary-500" title="Edit Details"><Edit2 size={16} /></button>
                    <button onClick={() => setResetPasswordUser(user)} className="p-1.5 rounded hover:bg-surface-hover text-text-muted hover:text-primary-500" title="Reset Password"><Shield size={16} /></button>
                    {user.isActive ? (
                      <button onClick={async () => {
                        if (confirm('Deactivate this user? Their login credentials will be archived so the email can be re-used.')) {
                          await api.delete(`/users/${user.id}`);
                          fetchAll();
                        }
                      }} className="p-1.5 rounded hover:bg-surface-hover text-text-muted hover:text-danger-500" title="Deactivate & Archive Credentials"><Trash2 size={16} /></button>
                    ) : (
                      <>
                        <button onClick={async () => {
                          if (confirm('Reactivate this user and restore their login credentials (and linked employee profile if any)?')) {
                            try {
                              await api.put(`/users/${user.id}`, { isActive: true });
                              fetchAll();
                            } catch (err: any) {
                              alert(err.response?.data?.message || 'Failed to reactivate user');
                            }
                          }
                        }} className="p-1.5 rounded hover:bg-surface-hover text-green-500 hover:text-green-400" title="Reactivate User & Linked Employee"><RefreshCw size={16} /></button>
                        <button onClick={async () => {
                          if (confirm('Permanently delete this user from the database? (Warning: This action cannot be undone!)')) {
                            try {
                              await api.delete(`/users/${user.id}?permanent=true`);
                              fetchAll();
                            } catch (err: any) {
                              alert(err.response?.data?.message || 'Failed to permanently delete user');
                            }
                          }
                        }} className="p-1.5 rounded hover:bg-surface-hover text-danger-500 hover:text-danger-400" title="Permanently Delete User"><Trash2 size={16} /></button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* User's roles */}
              {user.userRoles?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {user.userRoles.map((ur: any) => (
                    <div key={ur.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface text-xs border border-border">
                      <Shield size={12} className="text-primary-400" />
                      <span className="text-text-primary font-medium">{ur.role.name}</span>
                      {ur.role.scope !== 'TENANT' && (
                        <span className="text-text-muted">
                          ({ur.role.scope === 'COMPANY' ? companies.find(c => c.id === ur.companyId)?.name || 'Unknown Company' : ur.role.scope === 'OFFICE' ? offices.find(o => o.id === ur.officeId)?.name || 'Unknown Office' : ur.role.scope})
                        </span>
                      )}
                      <button onClick={async () => {
                        if (confirm('Remove this role?')) {
                          await api.delete(`/users/${user.id}/roles/${ur.id}`);
                          fetchAll();
                        }
                      }} className="ml-1 text-danger-500 hover:text-danger-600"><X size={12} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-between items-center mt-4 p-4 bg-surface-card border border-border rounded-xl">
          <p className="text-sm text-text-muted">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-3 py-1.5 border border-border rounded-lg text-sm text-text-secondary hover:bg-surface-hover disabled:opacity-50"
            >
              Previous
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage(p => p + 1)}
              className="px-3 py-1.5 border border-border rounded-lg text-sm text-text-secondary hover:bg-surface-hover disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {showCreateForm && <UserFormModal onClose={() => setShowCreateForm(false)} onSuccess={() => { setShowCreateForm(false); fetchAll(); }} />}
      {editingUser && <UserFormModal initialData={editingUser} onClose={() => setEditingUser(null)} onSuccess={() => { setEditingUser(null); fetchAll(); }} />}
      {resetPasswordUser && <ResetPasswordModal user={resetPasswordUser} onClose={() => setResetPasswordUser(null)} onSuccess={() => { setResetPasswordUser(null); fetchAll(); }} />}
      {assigningRole && <AssignRoleModal userId={assigningRole} roles={roles} companies={companies} offices={offices} onClose={() => setAssigningRole(null)} onSuccess={() => { setAssigningRole(null); fetchAll(); }} />}
    </div>
  );
}

function UserFormModal({ initialData, onClose, onSuccess }: { initialData?: any; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ 
    email: initialData?.email || '', 
    password: '', 
    firstName: initialData?.firstName || '', 
    lastName: initialData?.lastName || '',
    isSalesOnly: Boolean(initialData?.isSalesOnly),
    crmRole: initialData?.crmRole || '',
    isDispatchOnly: Boolean(initialData?.isDispatchOnly),
    dispatchRole: initialData?.dispatchRole || '',
    canManageStock: Boolean(initialData?.canManageStock)
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try { 
      if (initialData) {
        await api.put(`/users/${initialData.id}`, {
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          isSalesOnly: form.isSalesOnly,
          crmRole: form.crmRole || undefined,
          isSalesUser: form.isSalesOnly ? true : undefined,
          isDispatchOnly: form.isDispatchOnly,
          dispatchRole: form.dispatchRole || undefined,
          isDispatchUser: form.isDispatchOnly || Boolean(form.dispatchRole) ? true : undefined,
          canManageStock: form.canManageStock
        });
      } else {
        await api.post('/users', {
          ...form,
          isSalesUser: form.isSalesOnly ? true : undefined,
          isDispatchUser: form.isDispatchOnly || Boolean(form.dispatchRole) ? true : undefined
        }); 
      }
      onSuccess(); 
    }
    catch (err: any) { setError(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">{initialData ? 'Edit User Details' : 'Create User'}</h2>
        {error && <div className="mb-4 text-sm text-danger-500 bg-danger-50/10 border border-danger-500/30 rounded-lg p-3">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">First Name *</label>
              <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Last Name *</label>
              <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Email *</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>
          
          {!initialData && (
            <div>
              <label className="block text-sm text-text-secondary mb-1">Password *</label>
              <div className="relative">
                <input required type={showPassword ? 'text' : 'password'} minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3 pr-10 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
                <button 
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary focus:outline-none"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {/* CRM-Only User Configuration */}
          <div className="p-3.5 bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/40 rounded-xl space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isSalesOnly}
                onChange={(e) => setForm({ ...form, isSalesOnly: e.target.checked })}
                className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Sales CRM Only User
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Designates this user strictly for Sales CRM. When logged in, all HRMS tabs (Employees, Attendance, Payroll, Leave, Settings) will be hidden and blocked.
                </p>
              </div>
            </label>

            {form.isSalesOnly && (
              <div className="pt-2 border-t border-indigo-100 dark:border-indigo-900/40">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  CRM Hierarchy Role
                </label>
                <select
                  value={form.crmRole}
                  onChange={(e) => setForm({ ...form, crmRole: e.target.value })}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs text-text-primary focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="">Select Role (Default: EXECUTIVE)</option>
                  <option value="GM">General Manager (State GM)</option>
                  <option value="RM">Regional Manager (RM)</option>
                  <option value="SM">Sales Manager (SM)</option>
                  <option value="ASM">Area Sales Manager (ASM)</option>
                  <option value="EXECUTIVE">Sales Representative / Executive</option>
                </select>
              </div>
            )}
          </div>

          {/* Dispatch-Only & Stock Configuration */}
          <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 rounded-xl space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDispatchOnly}
                onChange={(e) => setForm({ ...form, isDispatchOnly: e.target.checked })}
                className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
              />
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Dispatch & Logistics Only User
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  Restricts this user strictly to the Dispatch & Inventory module. All other HRMS and Sales tabs will be hidden.
                </p>
              </div>
            </label>

            <div className="pt-2 border-t border-amber-100 dark:border-amber-900/40 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Dispatch Hierarchy Role
                </label>
                <select
                  value={form.dispatchRole}
                  onChange={(e) => setForm({ ...form, dispatchRole: e.target.value })}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs text-text-primary focus:ring-2 focus:ring-amber-500 focus:outline-none"
                >
                  <option value="">No Dispatch Role Assigned</option>
                  <option value="DISPATCH_HEAD">Dispatch Head (Level 1)</option>
                  <option value="DISPATCH_MANAGER">Dispatch / Warehouse Manager (Level 2)</option>
                  <option value="DISPATCH_COORDINATOR">Dispatch Coordinator (Level 3)</option>
                  <option value="DISPATCH_EXECUTIVE">Dispatch Executive (Level 4)</option>
                  <option value="DELIVERY_AGENT">Delivery Agent / Driver (Level 5)</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.canManageStock}
                  onChange={(e) => setForm({ ...form, canManageStock: e.target.checked })}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Allow Stock & Inventory Management (Inward, Outward & SKU creation)
                </span>
              </label>
            </div>
          </div>
          
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
              {loading ? 'Saving...' : initialData ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ResetPasswordModal({ user, onClose, onSuccess }: { user: any; onClose: () => void; onSuccess: () => void }) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const { addToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try { 
      await api.post(`/users/${user.id}/reset-password`, { newPassword: password });
      addToast('success', 'Password reset successfully');
      onSuccess(); 
    }
    catch (err: any) { setError(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-sm p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-2">Reset Password</h2>
        <p className="text-xs text-text-muted mb-4">Set a new password for {user.firstName} {user.lastName}</p>
        
        {error && <div className="mb-4 text-sm text-danger-500 bg-danger-50/10 border border-danger-500/30 rounded-lg p-3">{error}</div>}
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">New Password *</label>
            <div className="relative">
              <input required type={showPassword ? 'text' : 'password'} minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 pr-10 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary focus:outline-none"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
              {loading ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AssignRoleModal({ userId, roles, companies, offices, onClose, onSuccess }: any) {
  const [roleId, setRoleId] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [officeId, setOfficeId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedRole = roles.find((r: any) => r.id === roleId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await api.post(`/users/${userId}/roles`, {
        roleId,
        companyId: companyId || null,
        officeId: officeId || null,
      });
      onSuccess();
    } catch (err: any) { setError(err.response?.data?.message || 'Failed'); }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Assign Role</h2>
        {error && <div className="mb-4 text-sm text-danger-500 bg-danger-50/10 border border-danger-500/30 rounded-lg p-3">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Role *</label>
            <select required value={roleId} onChange={(e) => setRoleId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
              <option value="">Select role...</option>
              {roles.map((r: any) => <option key={r.id} value={r.id}>{r.name} ({r.scope})</option>)}
            </select>
          </div>
          {selectedRole && selectedRole.scope !== 'TENANT' && (
            <div>
              <label className="block text-sm text-text-secondary mb-1">Company</label>
              <select value={companyId} onChange={(e) => setCompanyId(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="">All companies</option>
                {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          {selectedRole && selectedRole.scope === 'OFFICE' && (
            <div>
              <label className="block text-sm text-text-secondary mb-1">Office</label>
              <select value={officeId} onChange={(e) => setOfficeId(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="">All offices</option>
                {offices.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading || !roleId} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
              {loading ? 'Assigning...' : 'Assign Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
