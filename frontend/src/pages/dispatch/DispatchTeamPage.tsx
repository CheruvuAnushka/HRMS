import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { 
  Users, 
  Search, 
  X,
  Settings,
  Building2,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  Lock,
  Layers,
  UserCheck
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
  const [officeFilter, setOfficeFilter] = useState('ALL');
  const [activeTierTab, setActiveTierTab] = useState<'ALL' | 'RM' | 'HEAD' | 'COORDINATOR' | 'EXECUTIVE'>('ALL');

  // Edit User Modal
  const [editUser, setEditUser] = useState<any | null>(null);
  const [form, setForm] = useState({
    dispatchRole: '',
    dispatchReportsToId: '',
    canManageStock: false,
    allowedOfficeIds: [] as string[],
    allowAllOffices: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roleCode = user?.dispatchRole?.toUpperCase();
  const canEditTeam = isSuperAdmin() || roleCode === 'DISPATCH_HEAD' || roleCode === 'DISPATCH_RM';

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
      setTeam(usersRes.data || []);
      const deprecated = ['DISPATCH_MANAGER', 'DELIVERY_AGENT', 'DRIVER', 'DISPATCH_DRIVER'];
      const cleanRoles = (rolesRes.data || []).filter((r: any) => !deprecated.includes(r.code.toUpperCase()));
      setRoles(cleanRoles);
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

  // Helper to map code to human-readable label and tier
  const getRoleBadge = (code?: string) => {
    const c = (code || '').toUpperCase();
    if (c === 'DISPATCH_RM' || c === 'REGIONAL_MANAGER') {
      return {
        label: 'Regional Manager',
        rank: 'Rank #1',
        tier: 'RM',
        className: 'bg-purple-100 text-purple-900 border-purple-300 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
      };
    }
    if (c === 'DISPATCH_HEAD' || c === 'HEAD' || c === 'DISPATCH_MANAGER') {
      return {
        label: 'Warehouse Head',
        rank: 'Rank #2',
        tier: 'HEAD',
        className: 'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800',
      };
    }
    if (c === 'DISPATCH_COORDINATOR' || c === 'COORDINATOR') {
      return {
        label: 'Dispatch Coordinator',
        rank: 'Rank #3',
        tier: 'COORDINATOR',
        className: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
      };
    }
    return {
      label: 'Floor Executive',
      rank: 'Rank #4',
      tier: 'EXECUTIVE',
      className: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
    };
  };

  const filteredTeam = useMemo(() => {
    return team.filter((m) => {
      // 1. Office filter
      if (officeFilter !== 'ALL') {
        const hasOffice = !m.allowedOfficeIds || m.allowedOfficeIds.length === 0 || m.allowedOfficeIds.includes(officeFilter);
        if (!hasOffice) return false;
      }

      // 2. Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const name = `${m.firstName} ${m.lastName}`.toLowerCase();
        const email = m.email?.toLowerCase() || '';
        const phone = m.employee?.phone || m.phone || '';
        const role = m.dispatchRole?.toLowerCase() || '';
        if (!name.includes(q) && !email.includes(q) && !role.includes(q) && !phone.includes(q)) {
          return false;
        }
      }

      // 3. Tier tab
      if (activeTierTab !== 'ALL') {
        const meta = getRoleBadge(m.dispatchRole);
        if (meta.tier !== activeTierTab) return false;
      }

      return true;
    });
  }, [team, officeFilter, searchTerm, activeTierTab]);

  // Counts by canonical tiers
  const tierCounts = useMemo(() => {
    let rms = 0;
    let heads = 0;
    let coords = 0;
    let execs = 0;

    team.forEach((m) => {
      const meta = getRoleBadge(m.dispatchRole);
      if (meta.tier === 'RM') rms++;
      else if (meta.tier === 'HEAD') heads++;
      else if (meta.tier === 'COORDINATOR') coords++;
      else execs++;
    });

    return { total: team.length, rms, heads, coords, execs };
  }, [team]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users size={22} className="text-amber-600" />
            Dispatch & Logistics Roster
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            4-Tier logistics hierarchy: Regional Managers, Warehouse Heads, Dispatch Coordinators, and Floor Executives.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Godown Filter */}
          <div className="w-full sm:w-56">
            <SearchableDropdown
              options={[
                { value: 'ALL', label: 'All Godowns & Warehouses' },
                ...offices.map((off) => ({
                  value: off.id,
                  label: `${off.name} (${off.city})`,
                })),
              ]}
              value={officeFilter}
              onChange={setOfficeFilter}
              placeholder="Filter by Godown..."
              buttonClassName="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-bold flex items-center justify-between cursor-pointer"
            />
          </div>

          {/* Search Bar */}
          <div className="relative flex-1 sm:w-60">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, role, phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-slate-100"
            />
          </div>

          <Link
            to="/dispatch/settings"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs whitespace-nowrap cursor-pointer"
            title="Configure hierarchy roles, godown auditors, and permissions in Settings"
          >
            <Settings size={14} />
            <span className="hidden sm:inline">Dispatch Settings</span>
          </Link>
        </div>
      </div>

      {/* KPI Stat Cards Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setActiveTierTab('ALL')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTierTab === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-900/20'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider ${activeTierTab === 'ALL' ? 'text-slate-300' : 'text-slate-400'}`}>
              All Team
            </span>
            <Users size={16} className={activeTierTab === 'ALL' ? 'text-white' : 'text-slate-500'} />
          </div>
          <div className="text-2xl font-black mt-1">{tierCounts.total}</div>
          <div className={`text-[11px] font-medium mt-0.5 ${activeTierTab === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>
            Active Staff
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTierTab('RM')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTierTab === 'RM'
              ? 'bg-purple-700 text-white border-purple-700 shadow-md ring-2 ring-purple-700/20'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-purple-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider ${activeTierTab === 'RM' ? 'text-purple-200' : 'text-purple-600'}`}>
              Rank #1 • RM
            </span>
            <ShieldCheck size={16} className={activeTierTab === 'RM' ? 'text-white' : 'text-purple-600'} />
          </div>
          <div className="text-2xl font-black mt-1">{tierCounts.rms}</div>
          <div className={`text-[11px] font-medium mt-0.5 ${activeTierTab === 'RM' ? 'text-purple-200' : 'text-slate-500'}`}>
            Regional Mgrs
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTierTab('HEAD')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTierTab === 'HEAD'
              ? 'bg-indigo-700 text-white border-indigo-700 shadow-md ring-2 ring-indigo-700/20'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-indigo-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider ${activeTierTab === 'HEAD' ? 'text-indigo-200' : 'text-indigo-600'}`}>
              Rank #2 • Head
            </span>
            <Building2 size={16} className={activeTierTab === 'HEAD' ? 'text-white' : 'text-indigo-600'} />
          </div>
          <div className="text-2xl font-black mt-1">{tierCounts.heads}</div>
          <div className={`text-[11px] font-medium mt-0.5 ${activeTierTab === 'HEAD' ? 'text-indigo-200' : 'text-slate-500'}`}>
            Warehouse Heads
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTierTab('COORDINATOR')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTierTab === 'COORDINATOR'
              ? 'bg-amber-600 text-white border-amber-600 shadow-md ring-2 ring-amber-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider ${activeTierTab === 'COORDINATOR' ? 'text-amber-100' : 'text-amber-700'}`}>
              Rank #3 • Center
            </span>
            <Layers size={16} className={activeTierTab === 'COORDINATOR' ? 'text-white' : 'text-amber-600'} />
          </div>
          <div className="text-2xl font-black mt-1">{tierCounts.coords}</div>
          <div className={`text-[11px] font-medium mt-0.5 ${activeTierTab === 'COORDINATOR' ? 'text-amber-100' : 'text-slate-500'}`}>
            Coordinators
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTierTab('EXECUTIVE')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTierTab === 'EXECUTIVE'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-md ring-2 ring-emerald-700/20'
              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-extrabold uppercase tracking-wider ${activeTierTab === 'EXECUTIVE' ? 'text-emerald-200' : 'text-emerald-700'}`}>
              Rank #4 • Floor
            </span>
            <UserCheck size={16} className={activeTierTab === 'EXECUTIVE' ? 'text-white' : 'text-emerald-600'} />
          </div>
          <div className="text-2xl font-black mt-1">{tierCounts.execs}</div>
          <div className={`text-[11px] font-medium mt-0.5 ${activeTierTab === 'EXECUTIVE' ? 'text-emerald-200' : 'text-slate-500'}`}>
            Floor Executives
          </div>
        </button>
      </div>

      {/* Roster Grid */}
      {loading ? (
        <div className="p-16 text-center text-slate-500 text-xs bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          Loading logistics team roster...
        </div>
      ) : filteredTeam.length === 0 ? (
        <div className="p-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Users size={32} className="text-slate-300 dark:text-slate-600" />
          <p className="font-semibold text-slate-700 dark:text-slate-300">No staff members found matching this filter</p>
          <p className="text-slate-400">Try changing your tier tab or godown selection above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTeam.map((member) => {
            const roleMeta = getRoleBadge(member.dispatchRole);
            const phone = member.employee?.phone || member.phone || '';

            return (
              <div
                key={member.id}
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between hover:border-amber-300 dark:hover:border-slate-700 transition-all"
              >
                <div>
                  {/* Top: Avatar, Name, Role Badge */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center text-white font-extrabold text-sm shadow-xs flex-shrink-0">
                        {member.firstName?.[0]}{member.lastName?.[0]}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-slate-900 dark:text-white text-sm truncate">
                          {member.firstName} {member.lastName}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border uppercase tracking-wider ${roleMeta.className}`}>
                            {roleMeta.rank} • {roleMeta.label}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Contact Info (Mobile Phone & Email) */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                        <Phone size={12} className="text-slate-400" /> Mobile:
                      </span>
                      {phone ? (
                        <a
                          href={`tel:${phone}`}
                          className="font-mono font-bold text-primary-600 hover:underline"
                        >
                          {phone}
                        </a>
                      ) : (
                        <span className="text-slate-400 italic text-[11px]">Not provided</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                        <Mail size={12} className="text-slate-400" /> Email:
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 truncate max-w-[180px]" title={member.email}>
                        {member.email}
                      </span>
                    </div>
                  </div>

                  {/* Operational Godowns & Authority */}
                  <div className="space-y-2 pt-3 text-xs">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                        <MapPin size={12} /> Godown Scope:
                      </span>
                      {(!member.allowedOfficeIds || member.allowedOfficeIds.length === 0) ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300">
                          🌐 Global (All Godowns)
                        </span>
                      ) : (
                        <span 
                          className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 text-right truncate max-w-[170px]"
                          title={member.allowedOfficeIds.map((oid: string) => offices.find(o => o.id === oid)?.name).filter(Boolean).join(', ')}
                        >
                          📍 {member.allowedOfficeIds.length} Godown{member.allowedOfficeIds.length > 1 ? 's' : ''} ({member.allowedOfficeIds.map((oid: string) => offices.find(o => o.id === oid)?.name).filter(Boolean).join(', ')})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                        <ShieldCheck size={12} /> Stock Authority:
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        member.canManageStock 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300' 
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}>
                        {member.canManageStock ? '✓ Stock Manager' : 'Restricted (No Stock Update)'}
                      </span>
                    </div>

                    {member.isDispatchOnly && (
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                        <span className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                          <Lock size={12} /> Portal Scope:
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          Dispatch Only
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {canEditTeam && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      onClick={() => handleOpenEdit(member)}
                      className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                      Configure Role & Godowns
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Member Modal */}
      {editUser && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setEditUser(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Configure Logistics Access: {editUser.firstName} {editUser.lastName}
              </h3>
              <button onClick={() => setEditUser(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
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
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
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
                  buttonClassName="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Reporting Dispatch Manager / Head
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
                  buttonClassName="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-between cursor-pointer"
                />
              </div>

              {/* Assigned Godowns / Offices (Single or Multiple) */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Building2 size={14} className="text-amber-600" />
                    <span>
                      Assigned Godowns / Offices ({form.allowAllOffices ? 'All Godowns' : `${form.allowedOfficeIds.length} Selected`})
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 font-semibold cursor-pointer">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                    {offices.map((off) => {
                      const isChecked = form.allowedOfficeIds.includes(off.id);
                      return (
                        <label
                          key={off.id}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                            isChecked
                              ? 'bg-amber-50/80 border-amber-300 text-amber-900 font-medium dark:bg-amber-950/60 dark:border-amber-700 dark:text-amber-200'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100/60'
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

              <div className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.canManageStock}
                    onChange={(e) => setForm({ ...form, canManageStock: e.target.checked })}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Can Manage Stock (Inward, Outward & Adjustments)
                  </span>
                </label>

                <p className="text-[11px] text-slate-500">
                  Note: Module restrictions (e.g. restricting this user strictly to "Dispatch Only") are managed centrally in{' '}
                  <Link to="/settings?tab=users" className="text-amber-600 font-bold hover:underline">
                    Main Settings &rarr; Users
                  </Link>.
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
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
