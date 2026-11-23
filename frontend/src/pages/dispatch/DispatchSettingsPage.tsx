import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  Settings, 
  Layers, 
  Plus, 
  ArrowUp, 
  ArrowDown, 
  Edit, 
  Trash2, 
  AlertCircle, 
  X,
  CheckCircle2,
  ShieldCheck,
  Save,
  Building2,
  ClipboardCheck,
  ExternalLink
} from 'lucide-react';
import api from '../../services/api';
import SearchableDropdown from '../../components/common/SearchableDropdown';

type SettingsTab = 'roles' | 'auditors' | 'stock-permissions';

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
  const initialTab: SettingsTab = searchParams.get('tab') === 'auditors'
    ? 'auditors'
    : searchParams.get('tab') === 'stock-permissions'
      ? 'stock-permissions'
      : 'roles';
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

  // Godown Auditors state
  const [godownAuditors, setGodownAuditors] = useState<Record<string, any>>({});
  const [loadingAuditors, setLoadingAuditors] = useState(false);
  const [savingAuditorOfficeId, setSavingAuditorOfficeId] = useState<string | null>(null);

  // Team & Offices state (for Auditor Selection)
  const [team, setTeam] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stock Permissions state
  const [stockPermissions, setStockPermissions] = useState<Record<string, 'NONE' | 'VIEW' | 'UPDATE' | 'BOTH'>>({});
  const [crmRolesList, setCrmRolesList] = useState<any[]>([]);
  const [savingPermissions, setSavingPermissions] = useState(false);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    fetchRoles();
    fetchTeamAndOffices();
    fetchGodownAuditors();
    fetchStockPermissions();
  }, []);

  const fetchGodownAuditors = async () => {
    try {
      setLoadingAuditors(true);
      const res = await api.get('/dispatch/godowns/auditors');
      setGodownAuditors(res.data || {});
    } catch (err) {
      console.error('Failed to load godown auditors:', err);
    } finally {
      setLoadingAuditors(false);
    }
  };

  const handleSetGodownAuditor = async (officeId: string, auditorUserId: string | null) => {
    try {
      setSavingAuditorOfficeId(officeId);
      await api.post(`/dispatch/godowns/${officeId}/auditor`, { auditorUserId });
      showToast('success', 'Designated godown auditor updated successfully!');
      fetchGodownAuditors();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update designated auditor');
    } finally {
      setSavingAuditorOfficeId(null);
    }
  };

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
      const deprecated = ['DISPATCH_MANAGER', 'DELIVERY_AGENT', 'DRIVER', 'DISPATCH_DRIVER'];
      const cleanRoles = (res.data || []).filter((r: DispatchRoleItem) => !deprecated.includes(r.code.toUpperCase()));
      setRoles(cleanRoles);
    } catch (err) {
      console.error('Failed to load dispatch roles:', err);
    } finally {
      setLoadingRoles(false);
    }
  };

  const fetchTeamAndOffices = async () => {
    try {
      const [teamRes, officesRes] = await Promise.all([
        api.get('/dispatch/team-users'),
        api.get('/dispatch/offices'),
      ]);
      setTeam(teamRes.data || []);
      setOffices(officesRes.data || []);
    } catch (err) {
      console.error('Failed to load dispatch team & offices:', err);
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

      {/* Centralized User Management Banner */}
      <div className="bg-amber-50/80 border border-amber-200/80 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <Building2 size={18} className="text-amber-700 flex-shrink-0" />
          <div>
            <span className="font-bold block">User Accounts & Access Restrictions</span>
            <span className="text-amber-800 text-[11px]">
              Master accounts, passwords, and "Dispatch Only" user restrictions are managed centrally in <b>Main Settings &rarr; Users</b>.
            </span>
          </div>
        </div>
        <Link
          to="/settings?tab=users"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs whitespace-nowrap transition-colors self-start sm:self-auto shadow-xs"
        >
          <span>Open Main User Settings</span>
          <ExternalLink size={13} />
        </Link>
      </div>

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
            onClick={() => setActiveTab('auditors')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'auditors'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck size={14} />
            Godown Auditors ({offices.length})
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
                4-tier logistics hierarchy: Rank #1 Regional Manager & Rank #2 Dispatch Head (inter-office transfer), Rank #3 Central Coordinator (payment/credit & allocation), and Rank #4 Floor Executive (packaging & dispatch).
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
      {/* TAB 2: GODOWN PHYSICAL STOCK AUDITORS */}
      {/* ========================================================================= */}
      {activeTab === 'auditors' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ClipboardCheck size={16} className="text-amber-600" />
                Designated Godown Physical Stock Auditors
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign authorized personnel for each godown who conducts daily physical stock counts and submits worksheets for verification.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-center">
              <span className="text-xs text-slate-400 font-medium mr-1">
                {offices.length} Godown Location{offices.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Godown / Office Location</th>
                  <th className="px-4 py-3">City & State</th>
                  <th className="px-4 py-3">Physical Address</th>
                  <th className="px-4 py-3">Designated Physical Stock Auditor</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingAuditors ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      <div className="w-6 h-6 border-2 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      Loading designated auditors...
                    </td>
                  </tr>
                ) : offices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No offices or godowns found in this tenant.
                    </td>
                  </tr>
                ) : (
                  offices.map((off) => {
                    const currentAuditor = godownAuditors[off.id];
                    const isSaving = savingAuditorOfficeId === off.id;

                    return (
                      <tr key={off.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{off.name}</div>
                          {off.code && <div className="text-[11px] text-slate-400 font-mono">Code: {off.code}</div>}
                        </td>

                        <td className="px-4 py-3.5">
                          <span className="text-slate-700 font-medium">
                            {off.city || 'Jaipur'}, {off.state || off.stateName || 'Rajasthan'}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 max-w-xs truncate text-slate-500 text-[11px]">
                          {off.godownAddress || off.address || 'Standard Godown Address'}
                        </td>

                        <td className="px-4 py-3.5 min-w-64">
                          <SearchableDropdown
                            options={[
                              { value: '', label: '— No Designated Auditor —' },
                              ...team.map((m) => ({
                                value: m.id,
                                label: `${m.firstName} ${m.lastName}${m.dispatchRole ? ` (${m.dispatchRole})` : ''}`,
                              }))
                            ]}
                            value={currentAuditor?.auditorUserId || ''}
                            onChange={(val) => handleSetGodownAuditor(off.id, val || null)}
                            placeholder="Select Designated Auditor..."
                            allowClear={true}
                            buttonClassName="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold flex items-center justify-between cursor-pointer"
                          />
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          {isSaving ? (
                            <span className="text-amber-600 font-bold text-[11px] animate-pulse">Saving...</span>
                          ) : currentAuditor?.user ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                              <CheckCircle2 size={11} /> Assigned
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                              Unassigned
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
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
                    const currentAccess = stockPermissions[code] || (r.code === 'DISPATCH_COORDINATOR' || r.code === 'DISPATCH_HEAD' ? 'BOTH' : 'NONE');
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
            {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold text-white animate-fade-in ${
          toast.type === "success" ? "bg-emerald-600" : "bg-rose-600"
        }`}>
          {toast.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
