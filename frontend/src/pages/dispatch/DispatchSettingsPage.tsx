import { useState, useEffect } from 'react';
import { 
  Settings, 
  Layers, 
  Users, 
  Plus, 
  ArrowUp, 
  ArrowDown, 
  Edit, 
  Trash2, 
  AlertCircle, 
  X
} from 'lucide-react';
import api from '../../services/api';

type SettingsTab = 'roles' | 'users';

interface DispatchRoleItem {
  id: string;
  code: string;
  name: string;
  level: number;
  description?: string;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
}

export default function DispatchSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('roles');
  
  // Roles state
  const [roles, setRoles] = useState<DispatchRoleItem[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [reordering, setReordering] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<DispatchRoleItem | null>(null);
  const [deleteRoleConfirm, setDeleteRoleConfirm] = useState<DispatchRoleItem | null>(null);
  
  // Role Form
  const [roleForm, setRoleForm] = useState({
    name: '',
    code: '',
    level: 1,
    description: '',
  });

  // Users state
  const [team, setTeam] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [editUserModal, setEditUserModal] = useState<any | null>(null);
  const [userForm, setUserForm] = useState({
    dispatchRole: '',
    dispatchReportsToId: '',
    isDispatchOnly: false,
    canManageStock: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchRoles();
    fetchUsers();
  }, []);

  const fetchRoles = async () => {
    try {
      setLoadingRoles(true);
      const res = await api.get('/dispatch/roles');
      setRoles(res.data);
    } catch (err) {
      console.error('Failed to load dispatch roles:', err);
    } finally {
      setLoadingRoles(false);
    }
  };

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      const res = await api.get('/dispatch/assignable-users');
      setTeam(res.data);
    } catch (err) {
      console.error('Failed to load dispatch users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  // Reorder Handlers
  const handleMoveRole = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= roles.length) return;

    const newRoles = [...roles];
    const temp = newRoles[index];
    newRoles[index] = newRoles[targetIndex];
    newRoles[targetIndex] = temp;

    setRoles(newRoles);
    setReordering(true);

    try {
      const roleIds = newRoles.map(r => r.id);
      await api.put('/dispatch/roles/reorder', { roleIds });
      await fetchRoles();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to reorder roles');
      fetchRoles();
    } finally {
      setReordering(false);
    }
  };

  // Role Create / Edit Handlers
  const handleOpenRoleModal = (r?: DispatchRoleItem) => {
    setError(null);
    if (r) {
      setEditingRole(r);
      setRoleForm({
        name: r.name,
        code: r.code,
        level: r.level,
        description: r.description || '',
      });
    } else {
      setEditingRole(null);
      setRoleForm({
        name: '',
        code: '',
        level: roles.length + 1,
        description: '',
      });
    }
    setRoleModalOpen(true);
  };

  const handleRoleNameChange = (val: string) => {
    setRoleForm(prev => ({
      ...prev,
      name: val,
      code: editingRole ? prev.code : val.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
    }));
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleForm.name.trim()) {
      setError('Role Name is required');
      return;
    }
    try {
      setSubmitting(true);
      setError(null);

      if (editingRole) {
        await api.put(`/dispatch/roles/${editingRole.id}`, {
          name: roleForm.name.trim(),
          description: roleForm.description.trim() || undefined,
        });
      } else {
        await api.post('/dispatch/roles', {
          name: roleForm.name.trim(),
          code: roleForm.code.trim().toUpperCase() || undefined,
          level: Number(roleForm.level),
          description: roleForm.description.trim() || undefined,
        });
      }

      setRoleModalOpen(false);
      fetchRoles();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save role');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteRoleConfirm) return;
    try {
      setSubmitting(true);
      setError(null);
      await api.delete(`/dispatch/roles/${deleteRoleConfirm.id}`);
      setDeleteRoleConfirm(null);
      fetchRoles();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete role');
    } finally {
      setSubmitting(false);
    }
  };

  // User Handlers
  const handleOpenUserModal = (u: any) => {
    setEditUserModal(u);
    setUserForm({
      dispatchRole: u.dispatchRole || '',
      dispatchReportsToId: u.dispatchReportsToId || '',
      isDispatchOnly: Boolean(u.isDispatchOnly),
      canManageStock: Boolean(u.canManageStock),
    });
    setError(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserModal) return;
    try {
      setSubmitting(true);
      setError(null);
      await api.put(`/dispatch/users/${editUserModal.id}/dispatch-role`, {
        dispatchRole: userForm.dispatchRole || null,
        dispatchReportsToId: userForm.dispatchReportsToId || null,
        isDispatchOnly: userForm.isDispatchOnly,
        canManageStock: userForm.canManageStock,
      });
      setEditUserModal(null);
      fetchUsers();
      fetchRoles();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update user');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Settings size={22} className="text-amber-600" />
            Dispatch Settings & Roles
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Design dynamic organizational hierarchy ladders, configure logistics reporting lines, and manage stock authority.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            onClick={() => setActiveTab('roles')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'roles'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers size={14} />
            Roles & Hierarchy ({roles.length})
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'users'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users size={14} />
            Team Assignments ({team.length})
          </button>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: ROLES & HIERARCHY LADDER */}
      {/* ========================================================================= */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Dispatch Organizational Hierarchy Ladder
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Roles are ordered from highest authority (Rank #1) to field delivery staff. Use the <b>↑</b> and <b>↓</b> buttons to rearrange levels.
              </p>
            </div>

            <button
              onClick={() => handleOpenRoleModal()}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all"
            >
              <Plus size={14} />
              Add Custom Role
            </button>
          </div>

          {/* Hierarchy Ladder Container */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {loadingRoles ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                Loading dispatch roles...
              </div>
            ) : roles.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No dispatch roles found.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {roles.map((role, idx) => (
                  <div
                    key={role.id}
                    className={`p-4 flex items-center justify-between gap-4 transition-all ${
                      reordering ? 'opacity-50' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      {/* Rank Badge */}
                      <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center shrink-0 shadow-xs">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Rank</span>
                        <span className="text-sm font-black leading-none mt-0.5">#{role.level}</span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-extrabold text-slate-900 text-sm truncate">
                            {role.name}
                          </h4>
                          <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded font-bold">
                            {role.code}
                          </span>
                          {role.isSystem ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              System Base
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              Custom Role
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-500 mt-1 truncate max-w-xl">
                          {role.description || 'No description provided'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      {/* Active Members Counter */}
                      <div className="text-right hidden sm:block">
                        <span className="text-xs font-black text-slate-800">
                          {role.userCount} Active
                        </span>
                        <span className="text-[10px] text-slate-400 block">Members</span>
                      </div>

                      {/* Reorder Up/Down Buttons */}
                      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                        <button
                          onClick={() => handleMoveRole(idx, 'up')}
                          disabled={idx === 0 || reordering}
                          title="Move Role Up (Higher Rank)"
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg transition-all disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          onClick={() => handleMoveRole(idx, 'down')}
                          disabled={idx === roles.length - 1 || reordering}
                          title="Move Role Down (Lower Rank)"
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg transition-all disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowDown size={14} />
                        </button>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenRoleModal(role)}
                          className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all"
                          title="Edit Role Name & Description"
                        >
                          <Edit size={14} />
                        </button>

                        {!role.isSystem && (
                          <button
                            onClick={() => setDeleteRoleConfirm(role)}
                            className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-all"
                            title="Delete Custom Role"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: USER ASSIGNMENTS */}
      {/* ========================================================================= */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Dispatch Team Credentials & Permissions
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign dispatch hierarchy roles, direct reporting managers, and stock management privileges.
              </p>
            </div>
            <span className="text-xs text-slate-400 font-medium">
              {team.length} Active Accounts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">User & Email</th>
                  <th className="px-4 py-3">Dispatch Hierarchy Role</th>
                  <th className="px-4 py-3">Stock Management</th>
                  <th className="px-4 py-3">Portal Scope</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingUsers ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      Loading team members...
                    </td>
                  </tr>
                ) : team.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No team members found.
                    </td>
                  </tr>
                ) : (
                  team.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition-all">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 text-[13px]">
                        {u.firstName} {u.lastName}
                      </div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>

                    <td className="px-4 py-3">
                      {u.dispatchRole ? (
                        <span className="px-2 py-0.5 rounded text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                          {u.dispatchRole}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">None</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {u.canManageStock ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ✓ Authorized Stock Mgr
                        </span>
                      ) : (
                        <span className="text-slate-400">View Only</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {u.isDispatchOnly ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                          Dispatch Only
                        </span>
                      ) : (
                        <span className="text-slate-500">Standard Access</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleOpenUserModal(u)}
                        className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition-all"
                      >
                        Configure
                      </button>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT ROLE */}
      {/* ========================================================================= */}
      {roleModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setRoleModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingRole ? `Edit Role: ${editingRole.name}` : 'Create Custom Dispatch Role'}
              </h3>
              <button onClick={() => setRoleModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Role Display Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Logistics Coordinator"
                  value={roleForm.name}
                  onChange={(e) => handleRoleNameChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Role Code (Uppercase slug)</label>
                <input
                  type="text"
                  disabled={Boolean(editingRole)}
                  placeholder="e.g. SR_LOGISTICS_COORD"
                  value={roleForm.code}
                  onChange={(e) => setRoleForm({ ...roleForm, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 disabled:opacity-60"
                />
              </div>

              {!editingRole && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hierarchy Rank Position *</label>
                  <select
                    value={roleForm.level}
                    onChange={(e) => setRoleForm({ ...roleForm, level: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold"
                  >
                    <option value={1}>Top of Ladder (Level 1)</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.level + 1}>
                        Below {r.name} (Level {r.level + 1})
                      </option>
                    ))}
                    <option value={roles.length + 1}>Bottom of Ladder (Level {roles.length + 1})</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Responsibilities & scope of this dispatch role..."
                  value={roleForm.description}
                  onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingRole ? 'Save Changes' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DELETE ROLE CONFIRM */}
      {/* ========================================================================= */}
      {deleteRoleConfirm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setDeleteRoleConfirm(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-slate-900">
              Delete Dispatch Role: {deleteRoleConfirm.name}?
            </h3>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Are you sure you want to permanently delete this role? Any remaining rank levels below it will automatically adjust.
            </p>
            {deleteRoleConfirm.userCount > 0 && (
              <div className="mt-3 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-bold flex items-center gap-1.5">
                <AlertCircle size={14} />
                Warning: {deleteRoleConfirm.userCount} active user(s) currently have this role assigned. You must reassign them first.
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-4">
              <button
                type="button"
                onClick={() => setDeleteRoleConfirm(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || deleteRoleConfirm.userCount > 0}
                onClick={handleDeleteRole}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
              >
                {submitting ? 'Deleting...' : 'Delete Role'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CONFIGURE USER DISPATCH ROLE */}
      {/* ========================================================================= */}
      {editUserModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setEditUserModal(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Configure User: {editUserModal.firstName} {editUserModal.lastName}
              </h3>
              <button onClick={() => setEditUserModal(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dispatch Hierarchy Role
                </label>
                <select
                  value={userForm.dispatchRole}
                  onChange={(e) => setUserForm({ ...userForm, dispatchRole: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                >
                  <option value="">-- No Dispatch Role --</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.code}>
                      Rank #{r.level}: {r.name} ({r.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reporting Manager
                </label>
                <select
                  value={userForm.dispatchReportsToId}
                  onChange={(e) => setUserForm({ ...userForm, dispatchReportsToId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                >
                  <option value="">-- No Direct Reporting Manager --</option>
                  {team.filter(t => t.id !== editUserModal.id).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.firstName} {t.lastName} ({t.dispatchRole || 'Staff'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={userForm.isDispatchOnly}
                    onChange={(e) => setUserForm({ ...userForm, isDispatchOnly: e.target.checked })}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    Dispatch Only User (Strict portal isolation)
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={userForm.canManageStock}
                    onChange={(e) => setUserForm({ ...userForm, canManageStock: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    Authorize Stock & Inventory Adjustments
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUserModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
