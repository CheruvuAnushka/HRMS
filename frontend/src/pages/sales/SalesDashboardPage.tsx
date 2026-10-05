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
  Building2, 
  MapPin, 
  RefreshCw, 
  ChevronRight,
  UserCheck,
  CalendarDays
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';

export default function SalesDashboardPage() {
  const navigate = useNavigate();

  // Timeframe filters
  const [timeframe, setTimeframe] = useState<'today' | 'date' | 'month'>('today');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateStr());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<any>(null);

  const fetchDashboardStats = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params: any = { timeframe };
      if (timeframe === 'date') params.date = selectedDate;
      if (timeframe === 'month') params.month = selectedMonth;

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
  }, [timeframe, selectedDate, selectedMonth]);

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

  const userWiseStats: any[] = data?.userWiseStats || [];
  const companyWiseStats: any[] = data?.companyWiseStats || [];
  const todaysMeetingsList: any[] = data?.todaysMeetingsList || [];
  const pendingFollowUpsList: any[] = data?.pendingFollowUpsList || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto py-2">
      {/* ─── Top Header & Timeframe Bar ─── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Sales & Field CRM Dashboard</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-50 text-primary-700 border border-primary-100">
              Field Operations
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time dealer network coverage, scheduled visits, GPS check-ins, quotations & collections
          </p>
        </div>

        {/* Timeframe selector controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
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
              onClick={() => setTimeframe('date')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                timeframe === 'date'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Specific Date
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
          </div>

          {timeframe === 'date' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white shadow-2xs"
            />
          )}

          {timeframe === 'month' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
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

      {/* ─── 7 Primary Interactive KPI Cards (Drill-Down Links) ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 lg:grid-cols-3 md:grid-cols-2 gap-4">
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
          <span className="text-[11px] text-slate-400 mt-1 block">Active across India</span>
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
              Payment Realizations / Collections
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
          <span className="text-[11px] text-emerald-600/80 mt-1 block">Installments received in period</span>
        </Link>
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

      {/* ─── Section 2: User-wise Performance Table (Admin View) ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Sales Representative & User-wise Performance</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any count to directly drill-down into that representative's filtered meetings and dealers
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-lg">
            {userWiseStats.length} Sales Executives
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Sales Executive</th>
                <th className="py-3 px-3 text-center">Assigned Network</th>
                <th className="py-3 px-3 text-center">Scheduled Visits</th>
                <th className="py-3 px-3 text-center">Visits Completed</th>
                <th className="py-3 px-3 text-center">Remaining</th>
                <th className="py-3 px-3 text-center">Completion Rate</th>
                <th className="py-3 px-3 text-center">Quotations</th>
                <th className="py-3 px-4 text-right">Payments Realized (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {userWiseStats.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    No sales representative performance data recorded for this timeframe.
                  </td>
                </tr>
              ) : (
                userWiseStats.map((u) => {
                  const compRate = u.meetingsScheduled > 0 
                    ? Math.round((u.meetingsDone / u.meetingsScheduled) * 100) 
                    : 0;

                  return (
                    <tr key={u.userId} className="hover:bg-slate-50/60 transition-colors">
                      {/* Name & details */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{u.name}</div>
                        <div className="text-[11px] text-slate-400">{u.designation} • {u.companyName}</div>
                      </td>

                      {/* Assigned Dealers (Clickable Link) */}
                      <td className="py-3 px-3 text-center">
                        <Link
                          to={`/sales/dealers?assignedToId=${u.userId}`}
                          className="font-bold text-blue-600 hover:text-blue-800 hover:underline px-2 py-0.5 rounded-lg bg-blue-50/60 inline-block"
                        >
                          {u.assignedDealers}
                        </Link>
                      </td>

                      {/* Scheduled Meetings (Clickable Link) */}
                      <td className="py-3 px-3 text-center">
                        <Link
                          to={`/sales/meetings?userId=${u.userId}&view=all`}
                          className="font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-2 py-0.5 rounded-lg bg-indigo-50/60 inline-block"
                        >
                          {u.meetingsScheduled}
                        </Link>
                      </td>

                      {/* Completed Meetings (Clickable Link) */}
                      <td className="py-3 px-3 text-center">
                        <Link
                          to={`/sales/meetings?userId=${u.userId}&view=done`}
                          className="font-bold text-emerald-700 hover:text-emerald-900 hover:underline px-2 py-0.5 rounded-lg bg-emerald-50/60 inline-block"
                        >
                          {u.meetingsDone}
                        </Link>
                      </td>

                      {/* Remaining Meetings (Clickable Link) */}
                      <td className="py-3 px-3 text-center">
                        <Link
                          to={`/sales/meetings?userId=${u.userId}&view=remaining`}
                          className="font-bold text-amber-700 hover:text-amber-900 hover:underline px-2 py-0.5 rounded-lg bg-amber-50/60 inline-block"
                        >
                          {u.meetingsRemaining}
                        </Link>
                      </td>

                      {/* Completion Rate Progress */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-16 bg-slate-200 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                compRate >= 80 ? 'bg-emerald-500' : compRate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                              }`}
                              style={{ width: `${compRate}%` }}
                            />
                          </div>
                          <span className="font-bold text-[11px] text-slate-700">{compRate}%</span>
                        </div>
                      </td>

                      {/* Quotations (Clickable Link) */}
                      <td className="py-3 px-3 text-center">
                        <Link
                          to="/sales/quotations"
                          className="font-bold text-teal-700 hover:text-teal-900 hover:underline px-2 py-0.5 rounded-lg bg-teal-50/60 inline-block"
                        >
                          {u.quotationsCount}
                          <span className="text-[10px] text-slate-500 font-normal block">
                            ₹{(u.quotationsValue / 100000).toFixed(1)}L
                          </span>
                        </Link>
                      </td>

                      {/* Payments Realized */}
                      <td className="py-3 px-4 text-right font-black text-emerald-700">
                        ₹{Number(u.paymentsCollected).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Section 3: Company-wise Breakdown ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Assigned Companies & Invoicing Breakdown</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Proforma quotations and invoicing volume across organization entities
            </p>
          </div>
          <Building2 className="w-5 h-5 text-slate-400" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-4">
          {companyWiseStats.length === 0 ? (
            <div className="col-span-3 py-6 text-center text-slate-400 text-xs">
              No company-specific statistics found.
            </div>
          ) : (
            companyWiseStats.map((c) => (
              <div
                key={c.companyId}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 truncate">{c.name}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 text-slate-700">
                    {c.code || 'CO'}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <span className="text-xs text-slate-500">Quotations Issued</span>
                    <span className="text-lg font-bold text-slate-900 block">{c.quotationsCount}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500">Total Value</span>
                    <span className="text-lg font-black text-emerald-700 block">
                      ₹{Number(c.quotationsValue).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
