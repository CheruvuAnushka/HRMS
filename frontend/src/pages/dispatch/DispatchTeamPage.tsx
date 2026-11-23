import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Users, 
  Search, 
  X,
  Settings,
  Building2
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import SearchableDropdown from '../../components/common/SearchableDropdown';

export default function DispatchTeamPage() {
  const { isSuperAdmin, user } = useAuthStore();
  const [team, setTeam] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Edit User Modal
  const [editUser, setEditUser] = useState<any | null>(null);
  const [form, setForm] = useState({
    dispatchRole: '',
    dispatchReportsToId: '',
    isDispatchOnly: false,
    canManageStock: false,
    allowedOfficeIds: [] as string[],
    allowAllOffices: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roleCode = user?.dispatchRole?.toUpperCase();
  const canEditTeam = isSuperAdmin() || roleCode === 'DISPATCH_HEAD' || roleCode === 'DISPATCH_MANAGER';

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [usersRes, rolesRes, officesRes] = await Promise.all([
        api.get('/dispatch/team-users'),
        api.get('/dispatch/roles'),
        api.get('/dispatch/offices'),
      ]);
      setTeam(usersRes.data);
      setRoles(rolesRes.data);
      setOffices(officesRes.data || []);
    } catch (err) {
      console.error('Failed to load dispatch team:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEdit = (member: any) => {
    setEditUser(member);
    const existing = member.allowedOfficeIds || [];
    setForm({
      dispatchRole: member.dispatchRole || '',
      dispatchReportsToId: member.dispatchReportsToId || '',
      isDispatchOnly: Boolean(member.isDispatchOnly),
      canManageStock: Boolean(member.canManageStock),
      allowedOfficeIds: existing,
      allowAllOffices: existing.length === 0,
    });
    setError(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    try {
      setSubmitting(true);
      setError(null);
      await api.put(`/dispatch/users/${editUser.id}/dispatch-role`, {
        dispatchRole: form.dispatchRole || null,
        dispatchReportsToId: form.dispatchReportsToId || null,
        isDispatchOnly: form.isDispatchOnly,
        canManageStock: form.canManageStock,
        allowedOfficeIds: form.allowAllOffices ? [] : form.allowedOfficeIds,
      });
      setEditUser(null);
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update member');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTeam = team.filter((m) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    const name = `${m.firstName} ${m.lastName}`.toLowerCase();
    const email = m.email?.toLowerCase() || '';
    const role = m.dispatchRole?.toLowerCase() || '';
    return name.includes(q) || email.includes(q) || role.includes(q);
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users size={22} className="text-amber-600" />
            Dispatch & Logistics Team
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Personnel assigned to warehouse management, dispatch coordination, and field delivery.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, email, or role..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
            />
          </div>

          <Link
            to="/dispatch/settings?tab=users"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-all shadow-xs whitespace-nowrap"
          >
            <Settings size={14} />
            <span className="hidden sm:inline">Manage Team Access</span>
          </Link>
        </div>
      </div>

      {/* Team Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full p-12 text-center text-slate-500 text-xs">
            <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading team roster...
          </div>
        ) : filteredTeam.length === 0 ? (
          <div className="col-span-full p-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <Users size={32} className="text-slate-300" />
            <p className="font-semibold text-slate-600">No dispatch staff found</p>
            <p className="text-slate-400">Assign dispatch roles to users in Settings or using the button below.</p>
          </div>
        ) : (
          filteredTeam.map((member) => (
            <div key={member.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between hover:border-slate-300 transition-all">
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center text-white font-bold text-sm shadow-xs">
                      {member.firstName?.[0]}{member.lastName?.[0]}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        {member.firstName} {member.lastName}
                      </h3>
                      <p className="text-[11px] text-slate-400">{member.email}</p>
                    </div>
                  </div>

                  {member.dispatchRole ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200">
                      {member.dispatchRole}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500">
                      General
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="text-[11px] text-slate-400">Assigned Godowns:</span>
                    {(!member.allowedOfficeIds || member.allowedOfficeIds.length === 0) ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        🌐 All Godowns (Global)
                      </span>
                    ) : (
                      <span 
                        className="text-[11px] font-semibold text-slate-800 text-right truncate max-w-[150px]"
                        title={member.allowedOfficeIds.map((oid: string) => offices.find(o => o.id === oid)?.name).filter(Boolean).join(', ')}
                      >
                        📍 {member.allowedOfficeIds.length} Godown{member.allowedOfficeIds.length > 1 ? 's' : ''} ({member.allowedOfficeIds.map((oid: string) => offices.find(o => o.id === oid)?.name).filter(Boolean).join(', ')})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span className="text-[11px] text-slate-400">Stock Authority:</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      member.canManageStock 
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                        : 'bg-slate-50 text-slate-400'
                    }`}>
                      {member.canManageStock ? '✓ Stock Manager' : 'No Stock Access'}
                    </span>
                  </div>

                  {member.isDispatchOnly && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span className="text-[11px] text-slate-400">Portal Restriction:</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                        Dispatch Only
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {canEditTeam && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={() => handleOpenEdit(member)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-all"
                  >
                    Edit Role, Godowns & Access
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Edit Member Modal */}
      {editUser && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setEditUser(null)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Configure Dispatch Access: {editUser.firstName} {editUser.lastName}
              </h3>
              <button onClick={() => setEditUser(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {error}
              </div>
            )}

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
                      label: `Rank #${r.level}: ${r.name} (${r.code})`
                    }))
                  ]}
                  value={form.dispatchRole}
                  onChange={(val) => setForm({ ...form, dispatchRole: val })}
                  placeholder="Select Dispatch Role"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reporting Dispatch Manager
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- No Direct Reporting Manager --' },
                    ...team
                      .filter((t) => t.id !== editUser.id)
                      .map((t) => ({
                        value: t.id,
                        label: `${t.firstName} ${t.lastName} (${t.dispatchRole || 'Staff'})`
                      }))
                  ]}
                  value={form.dispatchReportsToId}
                  onChange={(val) => setForm({ ...form, dispatchReportsToId: val })}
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
                      Assigned Godowns / Offices ({form.allowAllOffices ? 'All Godowns' : `${form.allowedOfficeIds.length} Selected`})
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allowAllOffices}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm(prev => ({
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

                {!form.allowAllOffices && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                    {offices.map((off) => {
                      const isChecked = form.allowedOfficeIds.includes(off.id);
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
                                ? form.allowedOfficeIds.filter((id) => id !== off.id)
                                : [...form.allowedOfficeIds, off.id];
                              setForm(prev => ({ ...prev, allowedOfficeIds: next }));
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
                    checked={form.isDispatchOnly}
                    onChange={(e) => setForm({ ...form, isDispatchOnly: e.target.checked })}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    Dispatch Only User (Blocks all HRMS & Sales tabs)
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.canManageStock}
                    onChange={(e) => setForm({ ...form, canManageStock: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    Can Manage Stock (Inward, Outward & Adjustments)
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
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
