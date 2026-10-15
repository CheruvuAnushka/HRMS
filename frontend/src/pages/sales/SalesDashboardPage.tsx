import { useState, useEffect } from 'react';
import { 
  Users, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  PhoneCall, 
  FileText, 
  CreditCard, 
  ArrowUpRight, 
  MapPin, 
  RefreshCw, 
  ChevronRight,
  UserCheck,
  CalendarDays,
  Filter,
  X,
  Trophy
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';
import { INDIAN_STATES, getDistrictsForState } from '../../utils/indiaGeo';

export default function SalesDashboardPage() {
  const navigate = useNavigate();

  // Timeframe filter state
  const [timeframe, setTimeframe] = useState<'today' | 'week' | 'month' | 'select_month' | 'date'>('today');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateStr());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );

  // Drilldown Filter state
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');

  // Team users for dropdown
  const [teamUsers, setTeamUsers] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<any>(null);

  // Fetch sales team users for drilldown dropdown
  useEffect(() => {
    api.get('/sales/team/users')
      .then(res => {
        const list = Array.isArray(res.data) ? res.data : (res.data?.teamUsers || []);
        setTeamUsers(list);
      })
      .catch(err => console.error('Failed to load team users:', err));
  }, []);

  const fetchDashboardStats = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params: any = { timeframe };
      if (timeframe === 'date') params.date = selectedDate;
      if (timeframe === 'select_month') params.month = selectedMonth;

      if (selectedEmployeeId) params.employeeId = selectedEmployeeId;
      if (selectedState) params.state = selectedState;
      if (selectedDistrict) params.district = selectedDistrict;
      if (pincode) params.pincode = pincode.trim();

      const res = await api.get('/sales/dashboard/dealer-stats', { params });
      setData(res.data);
    } catch (err) {
      console.error('Failed to load dealer CRM dashboard stats:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboardStats();
  }, [timeframe, selectedDate, selectedMonth, selectedEmployeeId, selectedState, selectedDistrict, pincode]);

  const clearFilters = () => {
    setSelectedEmployeeId('');
    setSelectedState('');
    setSelectedDistrict('');
    setPincode('');
    setTimeframe('today');
  };

  const hasActiveFilters = selectedEmployeeId || selectedState || selectedDistrict || pincode;

  const availableDistricts = selectedState ? getDistrictsForState(selectedState) : [];

  const overview = data?.overview || {
    totalDealers: 0,
    meetingsScheduled: 0,
    meetingsDone: 0,
    meetingsRemaining: 0,
    pendingFollowUps: 0,
    quotationsCount: 0,
    quotationsValue: 0,
    paymentsCollected: 0
  };

  const stateWiseDealerTable: any[] = data?.stateWiseDealerTable || [];
  const stateWiseDealerSummary = data?.stateWiseDealerSummary || {
    totalDealers: 0,
    totalGm: 0,
    totalRm: 0,
    totalSm: 0,
    totalAsm: 0,
    totalExecutive: 0,
    totalUnassigned: 0
  };

  const stateWiseVisitsTable: any[] = data?.stateWiseVisitsTable || [];
  const topStaffLeaderboard: any[] = data?.topStaffLeaderboard || [];
  const todaysMeetingsList: any[] = data?.todaysMeetingsList || [];
  const pendingFollowUpsList: any[] = data?.pendingFollowUpsList || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto py-2">
      {/* ─── Top Header & Timeframe Bar ─── */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Sales & Field CRM Dashboard</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-50 text-primary-700 border border-primary-100">
                5-Tier Territory & Field Ops
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              State GM, Region RM, SM, ASM & Executive dealer coverage, GPS visits, quotations & field leaderboard
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Timeframe selector controls matching Note 1 */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 flex-wrap">
              <button
                onClick={() => setTimeframe('today')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  timeframe === 'today'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                onClick={() => setTimeframe('week')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  timeframe === 'week'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                This Week (Mon–Sun)
              </button>
              <button
                onClick={() => setTimeframe('month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  timeframe === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                This Month
              </button>
              <button
                onClick={() => setTimeframe('select_month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  timeframe === 'select_month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Select Month
              </button>
              <button
                onClick={() => setTimeframe('date')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  timeframe === 'date'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Select Date
              </button>
            </div>

            {timeframe === 'select_month' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white shadow-2xs"
              />
            )}

            {timeframe === 'date' && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white shadow-2xs"
              />
            )}

            <button
              onClick={() => fetchDashboardStats(true)}
              disabled={refreshing}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors shadow-2xs"
              title="Refresh dashboard stats"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-primary-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* ─── Drilldown Filter Bar (Employee, State, District, Pincode) ─── */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 mr-1">
            <Filter className="w-3.5 h-3.5 text-indigo-600" />
            <span>Drilldown:</span>
          </div>

          {/* Particular Employee */}
          <div className="min-w-[180px]">
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium"
            >
              <option value="">All Employees / Roles</option>
              {teamUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.firstName} {u.lastName} {u.crmRole ? `[${u.crmRole}]` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Particular State */}
          <div className="min-w-[170px]">
            <select
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setSelectedDistrict('');
              }}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium"
            >
              <option value="">All States</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Particular District */}
          <div className="min-w-[160px]">
            {availableDistricts.length > 0 ? (
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium"
              >
                <option value="">All Districts</option>
                {availableDistricts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder={selectedState ? 'Enter District' : 'District (Pick state)'}
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium"
              />
            )}
          </div>

          {/* Pincode */}
          <div className="w-28">
            <input
              type="text"
              placeholder="Pincode"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium"
            />
          </div>

          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 flex items-center gap-1 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* ─── 7 Primary Interactive KPI Cards ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* Total Network Dealers */}
        <Link
          to="/sales/dealers"
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all relative overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-blue-600 transition-colors">
              Dealer Network
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900">
              {loading ? '—' : overview.totalDealers.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] font-semibold text-blue-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              Directory <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">Active in filtered territory</span>
        </Link>

        {/* Scheduled Visits */}
        <Link
          to={`/sales/meetings?view=${timeframe === 'today' ? 'today' : 'all'}${timeframe === 'date' ? `&date=${selectedDate}` : ''}`}
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 hover:shadow-md transition-all relative overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-indigo-600 transition-colors">
              Scheduled Visits
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900">
              {loading ? '—' : overview.meetingsScheduled.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] font-semibold text-indigo-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              View All <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">In selected timeframe</span>
        </Link>

        {/* Visits Done */}
        <Link
          to={`/sales/meetings?view=done${timeframe === 'date' ? `&date=${selectedDate}` : ''}`}
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all relative overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-emerald-600 transition-colors">
              Visits Completed
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-700">
              {loading ? '—' : overview.meetingsDone.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] font-semibold text-emerald-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              Verified <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-emerald-600/80 mt-1 block">GPS / notes checked-in</span>
        </Link>

        {/* Visits Remaining */}
        <Link
          to={`/sales/meetings?view=remaining${timeframe === 'date' ? `&date=${selectedDate}` : ''}`}
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all relative overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-amber-600 transition-colors">
              Visits Remaining
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-amber-700">
              {loading ? '—' : overview.meetingsRemaining.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] font-semibold text-amber-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              Pending <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-amber-600/80 mt-1 block">Yet to be checked-in</span>
        </Link>

        {/* Pending Follow-ups */}
        <Link
          to="/sales/meetings?view=follow_ups"
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-purple-400 hover:shadow-md transition-all relative overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-purple-600 transition-colors">
              Pending Follow-ups
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <PhoneCall className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-purple-700">
              {loading ? '—' : overview.pendingFollowUps.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] font-semibold text-purple-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              Action <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-purple-600/80 mt-1 block">Due callback reminders</span>
        </Link>

        {/* Quotations Count & Value */}
        <Link
          to="/sales/quotations"
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-teal-400 hover:shadow-md transition-all relative overflow-hidden"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-teal-600 transition-colors">
              Period Quotations
            </span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900">
              {loading ? '—' : overview.quotationsCount.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] font-semibold text-teal-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              Quotations <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block font-semibold">
            ₹{loading ? '—' : Number(overview.quotationsValue).toLocaleString('en-IN', { maximumFractionDigits: 0 })} value
          </span>
        </Link>

        {/* Payments Collected */}
        <Link
          to="/sales/quotations"
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-emerald-500 hover:shadow-md transition-all relative overflow-hidden col-span-2 sm:col-span-2 md:col-span-1 lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 group-hover:text-emerald-700 transition-colors">
              Payment Collections
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-700">
              ₹{loading ? '—' : Number(overview.paymentsCollected).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[11px] font-semibold text-emerald-600 flex items-center group-hover:translate-x-0.5 transition-transform">
              Ledger <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <span className="text-[11px] text-emerald-600/80 mt-1 block">Received payments in period</span>
        </Link>
      </div>

      {/* ─── TABLE 1: State-wise Dealer & Hierarchy Distribution (From Note 1) ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">Table 1: State-wise Dealer & Sales Hierarchy Breakdown</h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Live Network
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              State-wise dealer volume, designated State GM, Regional Managers (RM), Sales Managers (SM), ASM, and Executives
            </p>
          </div>
          <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
            {stateWiseDealerTable.length} States with Dealers
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">State</th>
                <th className="py-3 px-3 text-center">Total Dealers</th>
                <th className="py-3 px-3">Assigned GM (Names)</th>
                <th className="py-3 px-3">Assigned RM (Names)</th>
                <th className="py-3 px-3">Assigned SM (Names)</th>
                <th className="py-3 px-3 text-center">ASM</th>
                <th className="py-3 px-3 text-center">Executive</th>
                <th className="py-3 px-3 text-center">Unassigned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stateWiseDealerTable.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    No dealer territory data matching selected filters.
                  </td>
                </tr>
              ) : (
                stateWiseDealerTable.map((row) => (
                  <tr key={row.state} className="hover:bg-slate-50/70 transition-colors">
                    {/* State */}
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <button
                        onClick={() => setSelectedState(row.state)}
                        className="text-left hover:text-indigo-600 hover:underline flex items-center gap-1.5"
                      >
                        <MapPin className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                        <span>{row.state}</span>
                      </button>
                    </td>

                    {/* Total Dealers */}
                    <td className="py-3 px-3 text-center">
                      <Link
                        to={`/sales/dealers?state=${encodeURIComponent(row.state)}`}
                        className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors inline-block"
                      >
                        {row.totalDealers}
                      </Link>
                    </td>

                    {/* GM */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 text-[11px]">
                          {row.gm.count}
                        </span>
                        {row.gm.names.length > 0 && (
                          <span className="text-[11px] text-slate-600 truncate max-w-[140px]" title={row.gm.names.join(', ')}>
                            {row.gm.names.join(', ')}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* RM */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 text-[11px]">
                          {row.rm.count}
                        </span>
                        {row.rm.names.length > 0 && (
                          <span className="text-[11px] text-slate-600 truncate max-w-[140px]" title={row.rm.names.join(', ')}>
                            {row.rm.names.join(', ')}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* SM */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 text-[11px]">
                          {row.sm.count}
                        </span>
                        {row.sm.names.length > 0 && (
                          <span className="text-[11px] text-slate-600 truncate max-w-[140px]" title={row.sm.names.join(', ')}>
                            {row.sm.names.join(', ')}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* ASM */}
                    <td className="py-3 px-3 text-center">
                      <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        {row.asm.count}
                      </span>
                    </td>

                    {/* Executive */}
                    <td className="py-3 px-3 text-center">
                      <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        {row.executive.count}
                      </span>
                    </td>

                    {/* Unassigned */}
                    <td className="py-3 px-3 text-center">
                      {row.unassigned > 0 ? (
                        <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px]">
                          {row.unassigned}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">0</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* Bottom Summary Row Matching Note 1: Total 200 | GM 190 | RM 180 | SM 140 ... */}
            {stateWiseDealerTable.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 text-xs">
                <tr>
                  <td className="py-3 px-4">TOTAL SUMMARY</td>
                  <td className="py-3 px-3 text-center text-blue-800">{stateWiseDealerSummary.totalDealers}</td>
                  <td className="py-3 px-3 text-indigo-800">{stateWiseDealerSummary.totalGm} GM Total</td>
                  <td className="py-3 px-3 text-purple-800">{stateWiseDealerSummary.totalRm} RM Total</td>
                  <td className="py-3 px-3 text-teal-800">{stateWiseDealerSummary.totalSm} SM Total</td>
                  <td className="py-3 px-3 text-center">{stateWiseDealerSummary.totalAsm}</td>
                  <td className="py-3 px-3 text-center">{stateWiseDealerSummary.totalExecutive}</td>
                  <td className="py-3 px-3 text-center text-rose-700">{stateWiseDealerSummary.totalUnassigned}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ─── TABLE 2: State-wise Visits Breakdown (From Note 1) ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">Table 2: State-wise Field Visits & Meeting Progress</h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {timeframe === 'today' ? 'Today' : timeframe === 'week' ? 'This Week (Mon–Sun)' : timeframe === 'month' ? 'This Month' : 'Filtered Period'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Scheduled client visits, verified completions, outstanding visits, and follow-up reminders by State
            </p>
          </div>
          <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
            {stateWiseVisitsTable.length} States with Visits
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">State</th>
                <th className="py-3 px-3 text-center">Total Scheduled</th>
                <th className="py-3 px-3 text-center">Visits Completed</th>
                <th className="py-3 px-3 text-center">Remaining</th>
                <th className="py-3 px-3 text-center">Follow-ups Due</th>
                <th className="py-3 px-4 text-center">Completion Rate (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stateWiseVisitsTable.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                    No field visit activity recorded for this period & filters.
                  </td>
                </tr>
              ) : (
                stateWiseVisitsTable.map((st) => {
                  const rate = st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
                  return (
                    <tr key={st.state} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span>{st.state}</span>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-indigo-700">{st.total}</td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-700">{st.completed}</td>
                      <td className="py-3 px-3 text-center font-bold text-amber-700">{st.scheduled}</td>
                      <td className="py-3 px-3 text-center font-bold text-purple-700">{st.followUps}</td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-20 bg-slate-200 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                rate >= 80 ? 'bg-emerald-500' : rate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                              }`}
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <span className="font-bold text-[11px] text-slate-700">{rate}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── TABLE 3: TOP Visits / Staff Leaderboard (From Note 1 & 2) ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-extrabold text-slate-900">Table 3: Top Visits & Sales Staff Leaderboard</h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Top Performers
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranked by verified client visits completed, quotations generated, and closed orders
            </p>
          </div>
          <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
            {topStaffLeaderboard.length} Ranked Members
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-3 text-center">Rank</th>
                <th className="py-3 px-4">Sales Representative</th>
                <th className="py-3 px-3 text-center">CRM Role</th>
                <th className="py-3 px-3 text-center">Visits (Done / All)</th>
                <th className="py-3 px-3 text-center">Quotations Issued</th>
                <th className="py-3 px-3 text-center">Quotation Value (₹)</th>
                <th className="py-3 px-4 text-center">Orders / Deals Closed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topStaffLeaderboard.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                    No staff performance records for the selected period.
                  </td>
                </tr>
              ) : (
                topStaffLeaderboard.map((member, idx) => {
                  const rankIcon = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  return (
                    <tr key={member.userId} className="hover:bg-slate-50/70 transition-colors">
                      {/* Rank */}
                      <td className="py-3 px-3 text-center font-black text-sm">
                        {rankIcon}
                      </td>

                      {/* Name & Email */}
                      <td className="py-3 px-4">
                        <button
                          onClick={() => setSelectedEmployeeId(member.userId)}
                          className="text-left font-bold text-slate-900 hover:text-indigo-600 hover:underline block"
                        >
                          {member.name}
                        </button>
                        <span className="text-[10px] text-slate-400">{member.email}</span>
                      </td>

                      {/* Role Badge */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            member.crmRole === 'GM'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : member.crmRole === 'RM'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : member.crmRole === 'SM'
                              ? 'bg-teal-50 text-teal-700 border-teal-200'
                              : member.crmRole === 'ASM'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {member.crmRole || 'EXECUTIVE'}
                        </span>
                      </td>

                      {/* Visits */}
                      <td className="py-3 px-3 text-center">
                        <span className="font-bold text-emerald-700">{member.visitsDone}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-slate-600">{member.visitsScheduled}</span>
                      </td>

                      {/* Quotations Count */}
                      <td className="py-3 px-3 text-center font-bold text-teal-700">
                        {member.quotationsCount}
                      </td>

                      {/* Quotations Value */}
                      <td className="py-3 px-3 text-center font-bold text-slate-900">
                        ₹{(member.quotationsValue / 100000).toFixed(2)}L
                      </td>

                      {/* Orders Closed */}
                      <td className="py-3 px-4 text-center">
                        <span className="font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 text-xs">
                          {member.ordersClosedCount}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Two-Column Section: Today's Visits & Due Follow-ups ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Visits Schedule Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CalendarDays className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Visits Schedule Overview</h3>
                <p className="text-[11px] text-slate-500">Staggered field meetings for the day</p>
              </div>
            </div>
            <Link
              to="/sales/meetings?view=today"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Open Schedule <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto max-h-80 space-y-2.5 pr-1">
            {todaysMeetingsList.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No meetings scheduled for this period.
              </div>
            ) : (
              todaysMeetingsList.map((m: any) => (
                <div
                  key={m.id}
                  onClick={() => navigate(`/sales/meetings?view=today`)}
                  className="p-3 rounded-xl border border-slate-100 hover:border-slate-300 hover:bg-slate-50/70 transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {m.dealer?.name || 'Unknown Dealer'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          m.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {m.dealer?.area ? `${m.dealer.area}, ` : ''}{m.dealer?.district || '—'}
                      </span>
                      {m.assignedTo && (
                        <span className="flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-slate-400" />
                          {m.assignedTo.firstName} {m.assignedTo.lastName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="text-xs font-bold font-mono text-slate-700 block">
                      {m.scheduledTime || '—'}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {m.scheduledDate ? new Date(m.scheduledDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Due Follow-ups Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pending Follow-up Reminders</h3>
                <p className="text-[11px] text-slate-500">Dealers requiring prompt callbacks or revisits</p>
              </div>
            </div>
            <Link
              to="/sales/meetings?view=follow_ups"
              className="text-xs font-bold text-purple-600 hover:text-purple-800 flex items-center gap-1"
            >
              View All <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto max-h-80 space-y-2.5 pr-1">
            {pendingFollowUpsList.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No pending follow-ups currently due.
              </div>
            ) : (
              pendingFollowUpsList.map((m: any) => (
                <div
                  key={m.id}
                  onClick={() => navigate('/sales/meetings?view=follow_ups')}
                  className="p-3 rounded-xl border border-purple-100 bg-purple-50/20 hover:border-purple-200 hover:bg-purple-50/50 transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {m.dealer?.name || 'Dealer'}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200">
                        Follow-up Due
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-1 italic">
                      "{m.followUpNotes || 'Scheduled discussion callback'}"
                    </p>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="text-xs font-bold text-purple-800 block">
                      {m.followUpDate ? new Date(m.followUpDate).toLocaleDateString('en-IN') : 'Due'}
                    </span>
                    {m.dealer?.phone && (
                      <a
                        href={`tel:${m.dealer.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[10px] font-bold text-primary-600 hover:underline mt-0.5 block"
                      >
                        {m.dealer.phone}
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
