import { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  RefreshCw, 
  Search, 
  MapPin, 
  Building2, 
  Settings, 
  List,
  GitBranch,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { useAuthStore } from '../../stores/authStore';

const CRM_ROLES = ['GM', 'RM', 'SM', 'ASM', 'EXECUTIVE'] as const;

export default function SalesTeamPage() {
  const { isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : false;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [teamUsers, setTeamUsers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'directory' | 'hierarchy'>('directory');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Edit Role Modal State
  const [roleModalUser, setRoleModalUser] = useState<any | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [selectedReportsToId, setSelectedReportsToId] = useState<string>('');
  const [savingRole, setSavingRole] = useState(false);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchTeamUsers = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await api.get('/sales/team/users');
      const users = Array.isArray(res.data) ? res.data : (res.data?.teamUsers || []);
      setTeamUsers(users);
    } catch (err) {
      console.error('Failed to fetch sales team:', err);
      showToast('error', 'Failed to load sales team members');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTeamUsers();
  }, []);

  // Filtered members
  const filteredUsers = useMemo(() => {
    return teamUsers.filter((user) => {
      // Role filter
      if (roleFilter !== 'ALL') {
        if (roleFilter === 'UNASSIGNED') {
          if (user.crmRole) return false;
        } else if (user.crmRole !== roleFilter) {
          return false;
        }
      }

      // Search query
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.toLowerCase();
      const email = (user.email || '').toLowerCase();
      const officeName = (user.employee?.office?.name || '').toLowerCase();
      const role = (user.crmRole || '').toLowerCase();
      const leader = user.crmReportsTo ? `${user.crmReportsTo.firstName} ${user.crmReportsTo.lastName}`.toLowerCase() : '';
      const territories = (user.crmTerritories || []).map((t: any) => `${t.state || ''} ${t.district || ''}`).join(' ').toLowerCase();

      return fullName.includes(q) || email.includes(q) || officeName.includes(q) || role.includes(q) || leader.includes(q) || territories.includes(q);
    });
  }, [teamUsers, roleFilter, searchQuery]);

  // Role Breakdown Stats
  const stats = useMemo(() => {
    const total = teamUsers.length;
    const gm = teamUsers.filter((u) => u.crmRole === 'GM').length;
    const rm = teamUsers.filter((u) => u.crmRole === 'RM').length;
    const sm = teamUsers.filter((u) => u.crmRole === 'SM').length;
    const asm = teamUsers.filter((u) => u.crmRole === 'ASM').length;
    const exe = teamUsers.filter((u) => u.crmRole === 'EXECUTIVE').length;
    const unassigned = teamUsers.filter((u) => !u.crmRole).length;
    return { total, gm, rm, sm, asm, exe, unassigned };
  }, [teamUsers]);

  // Open Edit Role Modal
  const handleOpenRoleModal = (user: any) => {
    setRoleModalUser(user);
    setSelectedRole(user.crmRole || '');
    setSelectedReportsToId(user.crmReportsToId || '');
  };

  // Save Role
  const handleSaveRole = async () => {
    if (!roleModalUser) return;
    setSavingRole(true);
    try {
      const res = await api.put(`/sales/team/users/${roleModalUser.id}/crm-role`, {
        crmRole: selectedRole || null,
        crmReportsToId: selectedReportsToId || null,
      });

      showToast('success', `CRM Role updated for ${roleModalUser.firstName}`);
      setTeamUsers((prev) =>
        prev.map((u) =>
          u.id === roleModalUser.id
            ? {
                ...u,
                crmRole: res.data?.crmRole ?? (selectedRole || null),
                crmReportsToId: res.data?.crmReportsToId ?? (selectedReportsToId || null),
                crmReportsTo: res.data?.crmReportsTo ?? u.crmReportsTo,
              }
            : u
        )
      );
      setRoleModalUser(null);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update CRM role');
    } finally {
      setSavingRole(false);
    }
  };

  // Helper for Role Badges
  const getRoleBadge = (role?: string) => {
    switch (role) {
      case 'GM':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">General Manager (GM)</span>;
      case 'RM':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">Regional Manager (RM)</span>;
      case 'SM':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">Sales Manager (SM)</span>;
      case 'ASM':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">Area Sales Manager (ASM)</span>;
      case 'EXECUTIVE':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">Sales Executive</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">No Role Assigned</span>;
    }
  };

  // Eligible leaders for reporting dropdown (cannot report to oneself)
  const eligibleLeaders = useMemo(() => {
    if (!roleModalUser) return [];
    return teamUsers.filter((u) => u.id !== roleModalUser.id);
  }, [teamUsers, roleModalUser]);

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold text-white animate-fade-in ${
          toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                <Users size={18} />
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                Sales Team & Hierarchy
              </h1>
              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-xs font-bold">
                {stats.total} Member{stats.total === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              5-Tier Sales Hierarchy (GM &rarr; RM &rarr; SM &rarr; ASM &rarr; Executive), reporting chains, territories, and base offices.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            {/* View Mode Toggle */}
            <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('directory')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all ${
                  viewMode === 'directory'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List size={13} />
                <span>Directory</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('hierarchy')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-all ${
                  viewMode === 'hierarchy'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GitBranch size={13} />
                <span>Hierarchy Tree</span>
              </button>
            </div>

            {isAdmin && (
              <Link
                to="/sales/settings?tab=access"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs"
              >
                <Settings size={14} />
                <span className="hidden sm:inline">Manage CRM Access</span>
              </Link>
            )}

            <button
              onClick={() => fetchTeamUsers(true)}
              disabled={refreshing}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors"
              title="Refresh Team List"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* 5-Tier Role Quick Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setRoleFilter('ALL')}
          className={`p-3 rounded-xl border text-left transition-all ${
            roleFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-[11px] font-semibold opacity-75 uppercase">All Members</div>
          <div className="text-xl font-black mt-0.5">{stats.total}</div>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter('GM')}
          className={`p-3 rounded-xl border text-left transition-all ${
            roleFilter === 'GM'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-indigo-50/50 text-indigo-950 border-indigo-200 hover:border-indigo-300'
          }`}
        >
          <div className="text-[11px] font-semibold text-indigo-700 uppercase">GM Total</div>
          <div className="text-xl font-black mt-0.5 text-indigo-900">{stats.gm}</div>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter('RM')}
          className={`p-3 rounded-xl border text-left transition-all ${
            roleFilter === 'RM'
              ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
              : 'bg-purple-50/50 text-purple-950 border-purple-200 hover:border-purple-300'
          }`}
        >
          <div className="text-[11px] font-semibold text-purple-700 uppercase">RM Total</div>
          <div className="text-xl font-black mt-0.5 text-purple-900">{stats.rm}</div>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter('SM')}
          className={`p-3 rounded-xl border text-left transition-all ${
            roleFilter === 'SM'
              ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
              : 'bg-teal-50/50 text-teal-950 border-teal-200 hover:border-teal-300'
          }`}
        >
          <div className="text-[11px] font-semibold text-teal-700 uppercase">SM Total</div>
          <div className="text-xl font-black mt-0.5 text-teal-900">{stats.sm}</div>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter('ASM')}
          className={`p-3 rounded-xl border text-left transition-all ${
            roleFilter === 'ASM'
              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
              : 'bg-blue-50/50 text-blue-950 border-blue-200 hover:border-blue-300'
          }`}
        >
          <div className="text-[11px] font-semibold text-blue-700 uppercase">ASM Total</div>
          <div className="text-xl font-black mt-0.5 text-blue-900">{stats.asm}</div>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter('EXECUTIVE')}
          className={`p-3 rounded-xl border text-left transition-all ${
            roleFilter === 'EXECUTIVE'
              ? 'bg-slate-700 text-white border-slate-700 shadow-sm'
              : 'bg-slate-50 text-slate-900 border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-600 uppercase">Executive</div>
          <div className="text-xl font-black mt-0.5 text-slate-800">{stats.exe}</div>
        </button>
      </div>

      {/* Search Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, email, office, or territory..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <span className="text-xs text-slate-500 font-medium">
            Showing <strong className="text-slate-900">{filteredUsers.length}</strong> of {teamUsers.length} members
          </span>
          {roleFilter !== 'ALL' && (
            <button
              onClick={() => setRoleFilter('ALL')}
              className="text-xs text-indigo-600 font-semibold hover:underline"
            >
              Clear filter
            </button>
          )}
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center animate-pulse space-y-3">
          <div className="h-6 bg-slate-100 rounded w-48 mx-auto"></div>
          <div className="h-4 bg-slate-100 rounded w-64 mx-auto"></div>
          <div className="h-32 bg-slate-50 rounded-xl mt-6"></div>
        </div>
      ) : viewMode === 'hierarchy' ? (
        /* ======================== HIERARCHY TREE VIEW ======================== */
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs">
          <div className="mb-4 pb-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <GitBranch size={14} className="text-indigo-600" />
                5-Tier Reporting Chain Tree
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Top-down command line: General Managers &rarr; Regional Managers &rarr; Sales Managers &rarr; Area Sales Managers &rarr; Executives
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {teamUsers.filter((u) => u.crmRole === 'GM' || (!u.crmReportsToId && u.crmRole)).length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                No General Managers (GM) or top-level leaders configured yet.
                {isAdmin && (
                  <div className="mt-2">
                    <Link to="/sales/settings?tab=access" className="text-indigo-600 font-semibold hover:underline">
                      Assign a General Manager in Sales Settings &rarr;
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              teamUsers
                .filter((u) => u.crmRole === 'GM' || !u.crmReportsToId)
                .map((leader) => {
                  const directReports = teamUsers.filter((u) => u.crmReportsToId === leader.id);
                  return (
                    <div key={leader.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                      {/* Top Leader Card */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-white rounded-lg border border-slate-200 shadow-2xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-800 font-bold text-xs flex items-center justify-center shrink-0 border border-indigo-200">
                            {leader.firstName?.[0]}{leader.lastName?.[0]}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-slate-900">
                                {leader.firstName} {leader.lastName}
                              </span>
                              {getRoleBadge(leader.crmRole)}
                              {leader.employee?.office?.name && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 rounded font-medium">
                                  {leader.employee.office.name}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {leader.email} &bull; {directReports.length} direct report{directReports.length === 1 ? '' : 's'}
                            </div>
                          </div>
                        </div>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleOpenRoleModal(leader)}
                            className="text-xs font-semibold px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors self-end sm:self-center"
                          >
                            Edit Role
                          </button>
                        )}
                      </div>

                      {/* Direct Reports Branch */}
                      {directReports.length > 0 && (
                        <div className="mt-4 pl-4 sm:pl-8 border-l-2 border-indigo-200 space-y-3">
                          {directReports.map((sub1) => {
                            const subReports = teamUsers.filter((u) => u.crmReportsToId === sub1.id);
                            return (
                              <div key={sub1.id} className="space-y-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-white rounded-lg border border-slate-200 shadow-2xs">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-800 font-bold text-xs flex items-center justify-center shrink-0 border border-purple-200">
                                      {sub1.firstName?.[0]}{sub1.lastName?.[0]}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-xs font-bold text-slate-900">
                                          {sub1.firstName} {sub1.lastName}
                                        </span>
                                        {getRoleBadge(sub1.crmRole)}
                                        {sub1.employee?.office?.name && (
                                          <span className="text-[10px] bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.5 rounded">
                                            {sub1.employee.office.name}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                        {sub1.email}
                                      </div>
                                    </div>
                                  </div>

                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenRoleModal(sub1)}
                                      className="text-xs font-semibold px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors self-end sm:self-center"
                                    >
                                      Edit Role
                                    </button>
                                  )}
                                </div>

                                {/* Tier 3 Sub-Reports */}
                                {subReports.length > 0 && (
                                  <div className="pl-4 sm:pl-6 border-l-2 border-purple-200 space-y-2">
                                    {subReports.map((sub2) => {
                                      const lowestReports = teamUsers.filter((u) => u.crmReportsToId === sub2.id);
                                      return (
                                        <div key={sub2.id} className="space-y-1.5">
                                          <div className="flex items-center justify-between gap-2 p-2 bg-white rounded-md border border-slate-200">
                                            <div className="flex items-center gap-2 min-w-0">
                                              <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-800 font-bold text-[11px] flex items-center justify-center shrink-0">
                                                {sub2.firstName?.[0]}{sub2.lastName?.[0]}
                                              </div>
                                              <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                  <span className="text-xs font-bold text-slate-900">
                                                    {sub2.firstName} {sub2.lastName}
                                                  </span>
                                                  {getRoleBadge(sub2.crmRole)}
                                                </div>
                                              </div>
                                            </div>
                                            {isAdmin && (
                                              <button
                                                type="button"
                                                onClick={() => handleOpenRoleModal(sub2)}
                                                className="text-[11px] font-semibold px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
                                              >
                                                Edit
                                              </button>
                                            )}
                                          </div>

                                          {/* Lowest reports (ASM / Executives) */}
                                          {lowestReports.length > 0 && (
                                            <div className="pl-4 sm:pl-6 border-l-2 border-teal-200 space-y-1">
                                              {lowestReports.map((lowest) => (
                                                <div key={lowest.id} className="flex items-center justify-between gap-2 p-1.5 bg-slate-50 rounded border border-slate-200 text-xs">
                                                  <div className="flex items-center gap-2 min-w-0">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                                                    <span className="font-semibold text-slate-900 truncate">
                                                      {lowest.firstName} {lowest.lastName}
                                                    </span>
                                                    {getRoleBadge(lowest.crmRole)}
                                                  </div>
                                                  {isAdmin && (
                                                    <button
                                                      type="button"
                                                      onClick={() => handleOpenRoleModal(lowest)}
                                                      className="text-[10px] text-indigo-600 font-bold hover:underline"
                                                    >
                                                      Edit
                                                    </button>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
            )}
          </div>
        </div>
      ) : (
        /* ======================== DIRECTORY TABLE VIEW ======================== */
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Sales Member</th>
                  <th className="py-3 px-3">CRM 5-Tier Role</th>
                  <th className="py-3 px-3">Reporting Manager (Leader)</th>
                  <th className="py-3 px-3">Base Office</th>
                  <th className="py-3 px-3">Assigned Territories</th>
                  {isAdmin && <th className="py-3 px-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                      No sales team members found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((member) => {
                    const assignedOffice = member.employee?.office;
                    const territories = member.crmTerritories || [];

                    return (
                      <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Member Name */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                              {member.firstName?.[0]}{member.lastName?.[0]}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">
                                {member.firstName} {member.lastName}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {member.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* CRM Role */}
                        <td className="py-3 px-3">
                          {getRoleBadge(member.crmRole)}
                        </td>

                        {/* Reporting Leader */}
                        <td className="py-3 px-3">
                          {member.crmReportsTo ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-slate-800 truncate">
                                {member.crmReportsTo.firstName} {member.crmReportsTo.lastName}
                              </span>
                              {member.crmReportsTo.crmRole && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1 py-0.2 rounded font-bold border border-slate-200 shrink-0">
                                  {member.crmReportsTo.crmRole}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Direct / Top Level</span>
                          )}
                        </td>

                        {/* Base Office */}
                        <td className="py-3 px-3">
                          {assignedOffice ? (
                            <div className="flex items-center gap-1 text-slate-700 truncate">
                              <Building2 size={13} className="text-slate-400 shrink-0" />
                              <span className="truncate">{assignedOffice.name}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">All / Unassigned</span>
                          )}
                        </td>

                        {/* Assigned Territories */}
                        <td className="py-3 px-3 max-w-[240px]">
                          {territories.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {territories.slice(0, 3).map((t: any) => (
                                <span
                                  key={t.id}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-medium"
                                >
                                  <MapPin size={9} />
                                  {t.state}{t.district ? ` - ${t.district}` : ''}
                                </span>
                              ))}
                              {territories.length > 3 && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  +{territories.length - 3} more
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">No territories set</span>
                          )}
                        </td>

                        {/* Actions */}
                        {isAdmin && (
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenRoleModal(member)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-semibold text-xs transition-colors"
                            >
                              Edit Role
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CRM Role Edit Modal */}
      {roleModalUser && (
        <Modal
          isOpen={true}
          onClose={() => setRoleModalUser(null)}
          title={`Edit CRM Role: ${roleModalUser.firstName} ${roleModalUser.lastName}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select 5-Tier CRM Role
              </label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
              >
                <option value="">No Role (Standard Member)</option>
                {CRM_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r === 'GM' && 'GM - General Manager (Top State / Regional Command)'}
                    {r === 'RM' && 'RM - Regional Manager (Reports to GM)'}
                    {r === 'SM' && 'SM - Sales Manager (Reports to RM)'}
                    {r === 'ASM' && 'ASM - Area Sales Manager (Reports to SM)'}
                    {r === 'EXECUTIVE' && 'EXECUTIVE - Sales Executive (Reports to ASM / SM)'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reports To (Immediate Reporting Leader)
              </label>
              <select
                value={selectedReportsToId}
                onChange={(e) => setSelectedReportsToId(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
              >
                <option value="">None (Top-Level Command)</option>
                {eligibleLeaders.map((leader) => (
                  <option key={leader.id} value={leader.id}>
                    {leader.firstName} {leader.lastName} ({leader.crmRole || 'Lead'}) - {leader.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRoleModalUser(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRole}
                disabled={savingRole}
                className="px-4 py-1.5 text-xs font-bold bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors shadow-xs disabled:opacity-50"
              >
                {savingRole ? 'Saving...' : 'Save Role'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
