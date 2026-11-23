import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  X,
  UserPlus,
  Search,
  UserX,
  CheckCircle2,
  ShieldCheck,
  Save,
  Building2,
  ChevronRight
} from 'lucide-react';
import api from '../../services/api';
import SearchableDropdown from '../../components/common/SearchableDropdown';

type SettingsTab = 'roles' | 'users' | 'stock-permissions';

interface DispatchRoleItem {
  id: string;
  code: string;
  name: string;
  level: number;
  description?: string;
  isCoordinator?: boolean;
  isAuditor?: boolean;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
}

export default function DispatchSettingsPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'users' ? 'users' : 'roles';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  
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
    isCoordinator: false,
    isAuditor: false,
  });

  // Users & Access state
  const [team, setTeam] = useState<any[]>([]);
  const [allPortalUsers, setAllPortalUsers] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [selectedUserToGrant, setSelectedUserToGrant] = useState<any | null>(null);
  const [grantForm, setGrantForm] = useState({
    dispatchRole: '',
    dispatchReportsToId: '',
    isDispatchOnly: false,
    canManageStock: false,
    allowedOfficeIds: [] as string[],
    allowAllOffices: false,
  });
  const [portalUserSearch, setPortalUserSearch] = useState('');
  const [togglingAccessUserId, setTogglingAccessUserId] = useState<string | null>(null);
  const [revokeConfirmUser, setRevokeConfirmUser] = useState<any | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [loadingUsers, setLoadingUsers] = useState(true);
  const [editUserModal, setEditUserModal] = useState<any | null>(null);
  const [userForm, setUserForm] = useState({
    dispatchRole: '',
    dispatchReportsToId: '',
    isDispatchOnly: false,
    canManageStock: false,
    allowedOfficeIds: [] as string[],
    allowAllOffices: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stock Permissions state
  const [stockPermissions, setStockPermissions] = useState<Record<string, 'NONE' | 'VIEW' | 'UPDATE' | 'BOTH'>>({});
  const [crmRolesList, setCrmRolesList] = useState<any[]>([]);
  const [savingPermissions, setSavingPermissions] = useState(false);

  const unassignedPortalUsers = useMemo(() => {
    return allPortalUsers
      .filter((u) => !u.isDispatchUser && !team.some((t) => t.id === u.id))
      .filter((u) => {
        if (!portalUserSearch.trim()) return true;
        const q = portalUserSearch.toLowerCase();
        const name = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
        const email = (u.email || '').toLowerCase();
        const desig = (u.employee?.designation?.name || '').toLowerCase();
        const dept = (u.employee?.department?.name || '').toLowerCase();
        return name.includes(q) || email.includes(q) || desig.includes(q) || dept.includes(q);
      });
  }, [allPortalUsers, team, portalUserSearch]);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    fetchRoles();
    fetchUsers();
    fetchStockPermissions();
  }, []);

  const fetchStockPermissions = async () => {
    try {
      const [permsRes, crmRes] = await Promise.all([
        api.get('/dispatch/stock-permissions').catch(() => ({ data: [] })),
        api.get('/sales/roles').catch(() => ({ data: [] })),
      ]);
      const permMap: Record<string, 'NONE' | 'VIEW' | 'UPDATE' | 'BOTH'> = {};
      (permsRes.data || []).forEach((p: any) => {
        permMap[p.roleCode.toUpperCase()] = p.accessType;
      });
      setStockPermissions(permMap);
      setCrmRolesList(crmRes.data || []);
    } catch (err) {
      console.error('Failed to load stock permissions:', err);
    }
  };

  const handleSaveStockPermissions = async () => {
    try {
      setSavingPermissions(true);
      setError(null);
      const payload = Object.entries(stockPermissions).map(([roleCode, accessType]) => ({
        roleCode: roleCode.toUpperCase(),
        accessType,
        module: 'GLOBAL',
      }));
      await api.post('/dispatch/stock-permissions', { permissions: payload });
      showToast('success', 'Stock role permissions updated successfully!');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save stock permissions');
    } finally {
      setSavingPermissions(false);
    }
  };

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
      const [teamRes, portalRes, officesRes] = await Promise.all([
        api.get('/dispatch/team-users'),
        api.get('/dispatch/all-portal-users'),
        api.get('/dispatch/offices'),
      ]);
      setTeam(teamRes.data);
      setAllPortalUsers(portalRes.data);
      setOffices(officesRes.data || []);
    } catch (err) {
      console.error('Failed to load dispatch users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleToggleAccess = async (
    userId: string,
    grant: boolean,
    opts?: {
      isDispatchOnly?: boolean;
      dispatchRole?: string;
      dispatchReportsToId?: string;
      canManageStock?: boolean;
      allowedOfficeIds?: string[];
    }
  ) => {
    try {
      setTogglingAccessUserId(userId);
      await api.post('/dispatch/access/toggle', {
        userId,
        grant,
        isDispatchOnly: opts?.isDispatchOnly || false,
        dispatchRole: opts?.dispatchRole || null,
        dispatchReportsToId: opts?.dispatchReportsToId || null,
        canManageStock: opts?.canManageStock || false,
        allowedOfficeIds: opts?.allowedOfficeIds || [],
      });
      showToast('success', grant ? 'Dispatch module access granted successfully' : 'Dispatch access revoked');
      await fetchUsers();
      if (grant) {
        setShowAddUserModal(false);
        setSelectedUserToGrant(null);
      } else {
        setRevokeConfirmUser(null);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update dispatch access');
    } finally {
      setTogglingAccessUserId(null);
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
        isCoordinator: Boolean(r.isCoordinator),
        isAuditor: Boolean(r.isAuditor),
      });
    } else {
      setEditingRole(null);
      setRoleForm({
        name: '',
        code: '',
        level: roles.length + 1,
        description: '',
        isCoordinator: false,
        isAuditor: false,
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
          isCoordinator: roleForm.isCoordinator,
          isAuditor: roleForm.isAuditor,
        });
      } else {
        await api.post('/dispatch/roles', {
          name: roleForm.name.trim(),
          code: roleForm.code.trim().toUpperCase() || undefined,
          level: Number(roleForm.level),
          description: roleForm.description.trim() || undefined,
          isCoordinator: roleForm.isCoordinator,
          isAuditor: roleForm.isAuditor,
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
    const existing = u.allowedOfficeIds || [];
    setUserForm({
      dispatchRole: u.dispatchRole || '',
      dispatchReportsToId: u.dispatchReportsToId || '',
      isDispatchOnly: Boolean(u.isDispatchOnly),
      canManageStock: Boolean(u.canManageStock),
      allowedOfficeIds: existing,
      allowAllOffices: existing.length === 0,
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
        allowedOfficeIds: userForm.allowAllOffices ? [] : userForm.allowedOfficeIds,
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
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold text-white animate-fade-in ${
          toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.msg}</span>
        </div>
      )}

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
          <button
            onClick={() => setActiveTab('stock-permissions')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'stock-permissions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck size={14} />
            Stock Permissions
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
      {/* TAB 2: DISPATCH TEAM & ACCESS MANAGEMENT */}
      {/* ========================================================================= */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Dispatch Team & Access Management
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Grant or revoke Dispatch module access, assign hierarchy roles, direct reporting managers, and stock privileges.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-center">
              <span className="text-xs text-slate-400 font-medium mr-1">
                {team.length} Active Dispatch Account{team.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPortalUserSearch('');
                  setShowAddUserModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-all shadow-xs"
              >
                <UserPlus size={14} />
                <span>Grant Dispatch Access</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">User & Designation</th>
                  <th className="px-4 py-3">Dispatch Hierarchy Role</th>
                  <th className="px-4 py-3">Assigned Godowns / Offices</th>
                  <th className="px-4 py-3">Direct Reporting Line</th>
                  <th className="px-4 py-3">Stock Management</th>
                  <th className="px-4 py-3">Portal Scope</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingUsers ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <div className="w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      Loading dispatch team members...
                    </td>
                  </tr>
                ) : team.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <p className="font-semibold text-slate-700 mb-1">No dispatch users assigned yet</p>
                      <p className="text-xs text-slate-400 mb-3">Click "Grant Dispatch Access" to invoke users from your organization.</p>
                      <button
                        onClick={() => { setPortalUserSearch(''); setShowAddUserModal(true); }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700 transition-all"
                      >
                        <UserPlus size={14} />
                        Grant Dispatch Access
                      </button>
                    </td>
                  </tr>
                ) : (
                  team.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-all">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {u.firstName?.[0]}{u.lastName?.[0]}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-[13px]">
                              {u.firstName} {u.lastName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {u.email} {u.employee?.designation?.name ? `• ${u.employee.designation.name}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {u.dispatchRole ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                            {u.dispatchRole}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">No Role Assigned</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {(!u.allowedOfficeIds || u.allowedOfficeIds.length === 0) ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
                            <span>🌐 All Godowns (Global)</span>
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {u.allowedOfficeIds.map((oid: string) => {
                              const off = offices.find((o) => o.id === oid);
                              return (
                                <span
                                  key={oid}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                                >
                                  📍 {off ? off.name : 'Godown'}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {u.dispatchReportsTo ? (
                          <span className="text-slate-700 font-medium">
                            {u.dispatchReportsTo.firstName} {u.dispatchReportsTo.lastName}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">None (Top Tier)</span>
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
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenUserModal(u)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition-all"
                            title="Configure Role & Stock Authority"
                          >
                            Configure
                          </button>
                          <button
                            onClick={() => setRevokeConfirmUser(u)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                            title="Revoke Dispatch Module Access"
                          >
                            <UserX size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: STOCK ROLE PERMISSIONS */}
      {/* ========================================================================= */}
      {activeTab === 'stock-permissions' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                Stock & Warehouse Inventory Role Permissions
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                Configure role-based access for inventory. Roles with <b>VIEW</b> or <b>BOTH</b> automatically view the live stock of their assigned office in CRM and Dispatch. <b>UPDATE</b> rights allow inward, deduction, and adjustments from Dispatch.
              </p>
            </div>

            <button
              onClick={handleSaveStockPermissions}
              disabled={savingPermissions}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
            >
              <Save size={14} />
              {savingPermissions ? 'Saving...' : 'Save All Permissions'}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3.5">Role Name & System Code</th>
                    <th className="px-4 py-3.5">Module Scope</th>
                    <th className="px-4 py-3.5">Stock Access Authority</th>
                    <th className="px-4 py-3.5">Behavior & Permissions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {/* System Super Admin Row */}
                  <tr className="bg-amber-50/30">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">Super Admin</div>
                      <div className="text-[11px] text-slate-400 font-mono">SUPER ADMIN</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        System Global
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                        BOTH (Full Authority)
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 text-[11px]">
                      Permanent global authority across all branch offices, inter-office transfers, and order office routing.
                    </td>
                  </tr>

                  {/* Dispatch Roles */}
                  {roles.map((r) => {
                    const code = r.code.toUpperCase();
                    const currentAccess = stockPermissions[code] || (r.code === 'DISPATCH_COORDINATOR' || r.code === 'DISPATCH_MANAGER' || r.code === 'DISPATCH_HEAD' ? 'BOTH' : 'NONE');
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{r.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{r.code}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Dispatch
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1 text-[11px]">
                            {(['NONE', 'VIEW', 'UPDATE', 'BOTH'] as const).map((acc) => (
                              <button
                                key={acc}
                                type="button"
                                onClick={() => setStockPermissions((prev) => ({ ...prev, [code]: acc }))}
                                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                                  currentAccess === acc
                                    ? acc === 'NONE'
                                      ? 'bg-rose-100 text-rose-800 shadow-xs'
                                      : acc === 'BOTH'
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'bg-blue-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {acc}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 text-[11px]">
                          {currentAccess === 'NONE' && 'Cannot view or update warehouse stocks.'}
                          {currentAccess === 'VIEW' && 'Can view live stocks of assigned office; cannot make adjustments.'}
                          {currentAccess === 'UPDATE' && 'Can execute stock adjustments only.'}
                          {currentAccess === 'BOTH' && 'Full visibility and adjustment authority for assigned office.'}
                        </td>
                      </tr>
                    );
                  })}

                  {/* CRM Roles */}
                  {crmRolesList.map((cr: any) => {
                    const code = (cr.code || cr.name).toUpperCase();
                    const currentAccess = stockPermissions[code] || 'NONE';
                    return (
                      <tr key={cr.id || cr.code} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{cr.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{code}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            Sales CRM
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1 text-[11px]">
                            {(['NONE', 'VIEW', 'UPDATE', 'BOTH'] as const).map((acc) => (
                              <button
                                key={acc}
                                type="button"
                                onClick={() => setStockPermissions((prev) => ({ ...prev, [code]: acc }))}
                                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                                  currentAccess === acc
                                    ? acc === 'NONE'
                                      ? 'bg-rose-100 text-rose-800 shadow-xs'
                                      : acc === 'BOTH'
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'bg-blue-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {acc}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 text-[11px]">
                          {currentAccess === 'NONE' && 'No warehouse stock columns shown in CRM items.'}
                          {currentAccess === 'VIEW' && 'Automatically displays live stock for assigned office in CRM.'}
                          {currentAccess === 'UPDATE' && 'Authorized to adjust stock via dispatch.'}
                          {currentAccess === 'BOTH' && 'Views assigned office stock in CRM & Dispatch, and can adjust.'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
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
                  <SearchableDropdown
                    options={[
                      { value: '1', label: 'Top of Ladder (Level 1)' },
                      ...roles.map((r) => ({
                        value: String(r.level + 1),
                        label: `Below ${r.name} (Level ${r.level + 1})`
                      })),
                      { value: String(roles.length + 1), label: `Bottom of Ladder (Level ${roles.length + 1})` }
                    ]}
                    value={String(roleForm.level)}
                    onChange={(val) => setRoleForm({ ...roleForm, level: Number(val) })}
                    placeholder="Hierarchy Rank Position"
                    buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold flex items-center justify-between cursor-pointer"
                  />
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

              {/* Special Capabilities & Authorities */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                  Role Capabilities & Gate Authorities
                </span>

                <label className="flex items-start gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/70 transition-all">
                  <input
                    type="checkbox"
                    checked={roleForm.isCoordinator}
                    onChange={(e) => setRoleForm({ ...roleForm, isCoordinator: e.target.checked })}
                    className="mt-0.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 block">Office / Godown Coordinator Authority</span>
                    <span className="text-[11px] text-slate-500">
                      Empowers this role to verify customer payments and unlock dispatch orders for floor staff assignment.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/70 transition-all">
                  <input
                    type="checkbox"
                    checked={roleForm.isAuditor}
                    onChange={(e) => setRoleForm({ ...roleForm, isAuditor: e.target.checked })}
                    className="mt-0.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 block">Inventory Physical Auditor Authority</span>
                    <span className="text-[11px] text-slate-500">
                      Empowers this role to submit daily physical godown audits and receive rejection recount flyer alerts.
                    </span>
                  </div>
                </label>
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
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- No Dispatch Role --' },
                    ...roles.map((r) => ({
                      value: r.code,
                      label: `Rank #${r.level}: ${r.name} (${r.code})${r.isCoordinator ? ' [Coordinator]' : ''}${r.isAuditor ? ' [Auditor]' : ''}`
                    }))
                  ]}
                  value={userForm.dispatchRole}
                  onChange={(val) => setUserForm({ ...userForm, dispatchRole: val })}
                  placeholder="Select Dispatch Role"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reporting Manager
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- No Direct Reporting Manager --' },
                    ...team
                      .filter((t) => t.id !== editUserModal.id)
                      .map((t) => ({
                        value: t.id,
                        label: `${t.firstName} ${t.lastName} (${t.dispatchRole || 'Staff'})`
                      }))
                  ]}
                  value={userForm.dispatchReportsToId}
                  onChange={(val) => setUserForm({ ...userForm, dispatchReportsToId: val })}
                  placeholder="Select Reporting Manager"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                />
              </div>

              {/* Assigned Godowns / Offices */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    Assigned Godowns / Offices ({userForm.allowAllOffices ? 'All Godowns' : `${userForm.allowedOfficeIds.length} Selected`})
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.allowAllOffices}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUserForm(prev => ({
                          ...prev,
                          allowAllOffices: checked,
                          allowedOfficeIds: checked ? [] : (prev.allowedOfficeIds.length > 0 ? prev.allowedOfficeIds : offices.map(o => o.id))
                        }));
                      }}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>All Godowns (Global)</span>
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Select single or multiple warehouses/godowns this user is authorized to manage, view, and fulfill orders from.
                </p>

                {!userForm.allowAllOffices && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {offices.map((off) => {
                      const isChecked = userForm.allowedOfficeIds.includes(off.id);
                      return (
                        <label
                          key={off.id}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                            isChecked
                              ? 'bg-amber-50/70 border-amber-300 text-amber-900 font-medium'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              const next = isChecked
                                ? userForm.allowedOfficeIds.filter((id) => id !== off.id)
                                : [...userForm.allowedOfficeIds, off.id];
                              setUserForm(prev => ({ ...prev, allowedOfficeIds: next }));
                            }}
                            className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                          />
                          <div className="min-w-0">
                            <div className="font-bold truncate">{off.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {off.city || off.stateName || 'Godown'} {off.code ? `• [${off.code}]` : ''}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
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

      {/* ========================================================================= */}
      {/* MODAL: GRANT DISPATCH ACCESS (WITH SINGLE OR MULTIPLE OFFICE ASSIGNMENT) */}
      {/* ========================================================================= */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => { setShowAddUserModal(false); setSelectedUserToGrant(null); }}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl flex flex-col max-h-[88vh]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus size={18} className="text-amber-600" />
                  <span>{selectedUserToGrant ? 'Configure Dispatch Access' : 'Grant Dispatch Module Access'}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedUserToGrant 
                    ? `Assign hierarchy role and single or multiple warehouse/godowns to ${selectedUserToGrant.firstName} ${selectedUserToGrant.lastName}`
                    : 'Select employees from your organization to assign dispatch roles and godowns.'}
                </p>
              </div>
              <button onClick={() => { setShowAddUserModal(false); setSelectedUserToGrant(null); }} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {/* STEP 2: Configure Selected User with Office Assignment */}
            {selectedUserToGrant ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleToggleAccess(selectedUserToGrant.id, true, {
                    isDispatchOnly: grantForm.isDispatchOnly,
                    dispatchRole: grantForm.dispatchRole || undefined,
                    dispatchReportsToId: grantForm.dispatchReportsToId || undefined,
                    canManageStock: grantForm.canManageStock,
                    allowedOfficeIds: grantForm.allowAllOffices ? [] : grantForm.allowedOfficeIds,
                  });
                }}
                className="flex-1 overflow-y-auto pr-1 py-3 space-y-4"
              >
                {/* User Summary Card */}
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-amber-600 text-white font-bold text-sm flex items-center justify-center">
                      {selectedUserToGrant.firstName?.[0]}{selectedUserToGrant.lastName?.[0]}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-xs">
                        {selectedUserToGrant.firstName} {selectedUserToGrant.lastName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {selectedUserToGrant.email} {selectedUserToGrant.employee?.designation?.name ? `• ${selectedUserToGrant.employee.designation.name}` : ''}
                      </div>
                      {selectedUserToGrant.employee?.office?.name && (
                        <div className="text-[10px] text-amber-800 font-semibold mt-0.5">
                          Base Office: {selectedUserToGrant.employee.office.name}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedUserToGrant(null)}
                    className="text-xs text-amber-700 font-semibold hover:underline"
                  >
                    Change User
                  </button>
                </div>

                {/* Role Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dispatch Hierarchy Role
                  </label>
                  <SearchableDropdown
                    options={[
                      { value: '', label: '-- No Dispatch Role (Staff) --' },
                      ...roles.map((r) => ({
                        value: r.code,
                        label: `Rank #${r.level}: ${r.name} (${r.code})${r.isCoordinator ? ' [Coordinator]' : ''}${r.isAuditor ? ' [Auditor]' : ''}`
                      }))
                    ]}
                    value={grantForm.dispatchRole}
                    onChange={(val) => setGrantForm({ ...grantForm, dispatchRole: val })}
                    placeholder="Select Dispatch Role"
                    allowClear={true}
                    buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                  />
                </div>

                {/* Reporting Manager */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Reporting Manager
                  </label>
                  <SearchableDropdown
                    options={[
                      { value: '', label: '-- No Direct Reporting Manager --' },
                      ...team.map((t) => ({
                        value: t.id,
                        label: `${t.firstName} ${t.lastName} (${t.dispatchRole || 'Staff'})`
                      }))
                    ]}
                    value={grantForm.dispatchReportsToId}
                    onChange={(val) => setGrantForm({ ...grantForm, dispatchReportsToId: val })}
                    placeholder="Select Reporting Manager"
                    allowClear={true}
                    buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                  />
                </div>

                {/* Assigned Godowns / Offices (Single or Multiple) */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Building2 size={14} className="text-amber-600" />
                      <span>
                        Assigned Godowns / Offices ({grantForm.allowAllOffices ? 'All Godowns' : `${grantForm.allowedOfficeIds.length} Selected`})
                      </span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grantForm.allowAllOffices}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setGrantForm(prev => ({
                            ...prev,
                            allowAllOffices: checked,
                            allowedOfficeIds: checked ? [] : (prev.allowedOfficeIds.length > 0 ? prev.allowedOfficeIds : offices.map(o => o.id))
                          }));
                        }}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span>All Godowns (Global)</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Assign single or multiple godowns/warehouses. Orders in these locations will be visible to this user.
                  </p>

                  {!grantForm.allowAllOffices && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                      {offices.map((off) => {
                        const isChecked = grantForm.allowedOfficeIds.includes(off.id);
                        return (
                          <label
                            key={off.id}
                            className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-amber-50/70 border-amber-300 text-amber-900 font-medium'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                const next = isChecked
                                  ? grantForm.allowedOfficeIds.filter((id) => id !== off.id)
                                  : [...grantForm.allowedOfficeIds, off.id];
                                setGrantForm(prev => ({ ...prev, allowedOfficeIds: next }));
                              }}
                              className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                            />
                            <div className="min-w-0">
                              <div className="font-bold truncate">{off.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {off.city || off.stateName || 'Godown'} {off.code ? `• [${off.code}]` : ''}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Additional Settings */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={grantForm.isDispatchOnly}
                      onChange={(e) => setGrantForm({ ...grantForm, isDispatchOnly: e.target.checked })}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-xs font-semibold text-slate-800">
                      Dispatch Only User (Strict portal isolation)
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={grantForm.canManageStock}
                      onChange={(e) => setGrantForm({ ...grantForm, canManageStock: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="text-xs font-semibold text-slate-800">
                      Authorize Stock & Inventory Adjustments
                    </span>
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedUserToGrant(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    Back to List
                  </button>
                  <button
                    type="submit"
                    disabled={togglingAccessUserId === selectedUserToGrant.id}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs disabled:opacity-50"
                  >
                    {togglingAccessUserId === selectedUserToGrant.id ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <UserPlus size={14} />
                        <span>Confirm & Grant Access</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              /* STEP 1: Search and Select Employee */
              <div className="flex-1 flex flex-col min-h-0">
                {/* Search Input */}
                <div className="pt-3 pb-2">
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search employee by name, email, or designation..."
                      value={portalUserSearch}
                      onChange={(e) => setPortalUserSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                      autoFocus
                    />
                  </div>
                </div>

                {/* Unassigned Users List */}
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-1 py-1">
                  {unassignedPortalUsers.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      {allPortalUsers.length === 0
                        ? 'Loading organization employees...'
                        : team.length === allPortalUsers.length
                        ? 'All organization employees already have Dispatch access.'
                        : `No employees found matching "${portalUserSearch}".`}
                    </div>
                  ) : (
                    unassignedPortalUsers.map((u) => (
                      <div key={u.id} className="py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-xl transition-colors">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {u.firstName?.[0]}{u.lastName?.[0]}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {u.firstName} {u.lastName}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {u.email} {u.employee?.designation?.name ? `• ${u.employee.designation.name}` : ''}
                            </div>
                            {u.employee?.office?.name && (
                              <div className="text-[10px] text-slate-500">
                                📍 Office: {u.employee.office.name}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUserToGrant(u);
                            const empOffice = u.employee?.officeId ? [u.employee.officeId] : [];
                            setGrantForm({
                              dispatchRole: '',
                              dispatchReportsToId: '',
                              isDispatchOnly: false,
                              canManageStock: false,
                              allowedOfficeIds: empOffice,
                              allowAllOffices: empOffice.length === 0,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex-shrink-0 cursor-pointer"
                        >
                          <span>Select & Configure</span>
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 flex justify-end">
                  <button
                    type="button"
                    onClick={() => { setShowAddUserModal(false); setSelectedUserToGrant(null); }}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: REVOKE ACCESS CONFIRMATION */}
      {/* ========================================================================= */}
      {revokeConfirmUser && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setRevokeConfirmUser(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <UserX size={24} />
            </div>

            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">
                Revoke Dispatch Access?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to revoke Dispatch access from <span className="font-bold text-slate-800">{revokeConfirmUser.firstName} {revokeConfirmUser.lastName}</span>?
              </p>
              <p className="text-[11px] text-slate-400 mt-2 bg-slate-50 p-2 rounded-lg border border-slate-200/60">
                This will unassign their dispatch hierarchy role, direct reporting line, and any stock management privileges.
              </p>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRevokeConfirmUser(null)}
                className="w-1/2 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleToggleAccess(revokeConfirmUser.id, false)}
                disabled={togglingAccessUserId === revokeConfirmUser.id}
                className="w-1/2 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
              >
                {togglingAccessUserId === revokeConfirmUser.id ? 'Revoking...' : 'Revoke Access'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
