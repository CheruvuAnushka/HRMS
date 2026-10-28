import { useEffect, useState } from 'react';
import api from '../../services/api';
import { exportToCSV } from '../../utils/export';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from 'recharts';
import { Download, BarChart3, Users, CalendarDays, Clock, UserCheck, FileText, Award, Trophy, Navigation, IndianRupee, CheckCircle2, Search, ArrowUpDown } from 'lucide-react';

const COLORS = ['#6366f1', '#22d3ee', '#f59e0b', '#ef4444', '#10b981', '#8b5cf6', '#f97316', '#ec4899'];

type ReportTab = 'scorecard' | 'team-attendance' | 'team-leave' | 'attendance' | 'leave' | 'headcount';

export default function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('scorecard');

  const tabs = [
    { key: 'scorecard' as const, label: 'Employee Scorecard', icon: Award },
    { key: 'team-attendance' as const, label: 'Team Attendance', icon: UserCheck },
    { key: 'team-leave' as const, label: 'Team Leave', icon: FileText },
    { key: 'attendance' as const, label: 'Attendance Summary', icon: Clock },
    { key: 'leave' as const, label: 'Leave Summary', icon: CalendarDays },
    { key: 'headcount' as const, label: 'Headcount', icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <BarChart3 size={24} className="text-primary-400" /> Reports & Analytics
        </h1>
        <p className="text-sm text-text-muted mt-1">Analytics, employee scorecards, and operational insights</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-surface-card border border-border rounded-xl p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              tab === key ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'
            }`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {tab === 'scorecard' && <ScorecardReport />}
      {tab === 'team-attendance' && <TeamAttendanceReport />}
      {tab === 'team-leave' && <TeamLeaveReport />}
      {tab === 'attendance' && <AttendanceReport />}
      {tab === 'leave' && <LeaveReport />}
      {tab === 'headcount' && <HeadcountReport />}
    </div>
  );
}

// ─── EMPLOYEE SCORECARD REPORT ──────────────

function ScorecardReport() {
  const now = new Date();
  const [period, setPeriod] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [quarter, setQuarter] = useState<number>(Math.floor(now.getMonth() / 3) + 1);
  const [companyId, setCompanyId] = useState('');
  const [officeId, setOfficeId] = useState('');
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'score' | 'presents' | 'km' | 'expenses' | 'ontime'>('score');

  useEffect(() => {
    api.get('/org/companies').then(r => setCompanies(r.data.data || [])).catch(() => {});
    api.get('/org/offices').then(r => setOffices(r.data.data || [])).catch(() => {});
  }, []);

  const fetchScorecard = async () => {
    setLoading(true);
    try {
      const params: any = { period, year };
      if (period === 'monthly') params.month = month;
      if (period === 'quarterly') params.quarter = quarter;
      if (companyId) params.companyId = companyId;
      if (officeId) params.officeId = officeId;

      const res = await api.get('/reports/scorecard', { params });
      setData(res.data.data);
    } catch (err) {
      console.error('Failed to load scorecard:', err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchScorecard();
  }, [period, year, month, quarter, companyId, officeId]);

  const handleExport = () => {
    if (!data?.leaderboard?.length) {
      alert('No data available to export');
      return;
    }
    const exportData = data.leaderboard.map((item: any) => ({
      'Rank': item.rank,
      'Performance Score': item.score,
      'Employee Code': item.code,
      'Employee Name': item.name,
      'Department': item.department,
      'Designation': item.designation,
      'Present Days': item.presentDays,
      'Full Days': item.fullPresentDays,
      'Half Days': item.halfDays,
      'Late Days': item.lateDays,
      'On-Time Days': item.onTimeDays,
      'On-Time %': `${item.onTimePercentage}%`,
      'Working Hours': item.totalWorkingHours,
      'Travel KM': item.totalKm,
      'Trips Count': item.tripsCount,
      'Total Expenses (₹)': item.totalExpenses,
      'Expense Claims Count': item.claimsCount,
    }));

    exportToCSV(exportData, `employee_scorecard_${(data.periodLabel || 'report').replace(/\s+/g, '_')}`);
  };

  const filteredLeaderboard = (data?.leaderboard || []).filter((emp: any) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      emp.name.toLowerCase().includes(q) ||
      emp.code.toLowerCase().includes(q) ||
      emp.department.toLowerCase().includes(q)
    );
  }).sort((a: any, b: any) => {
    if (sortBy === 'score') return b.score - a.score || b.presentDays - a.presentDays;
    if (sortBy === 'presents') return b.presentDays - a.presentDays || b.onTimeDays - a.onTimeDays;
    if (sortBy === 'km') return b.totalKm - a.totalKm;
    if (sortBy === 'expenses') return b.totalExpenses - a.totalExpenses;
    if (sortBy === 'ontime') return b.onTimeDays - a.onTimeDays || b.onTimePercentage - a.onTimePercentage;
    return 0;
  });

  const monthsList = [
    { value: 1, label: 'January' }, { value: 2, label: 'February' },
    { value: 3, label: 'March' }, { value: 4, label: 'April' },
    { value: 5, label: 'May' }, { value: 6, label: 'June' },
    { value: 7, label: 'July' }, { value: 8, label: 'August' },
    { value: 9, label: 'September' }, { value: 10, label: 'October' },
    { value: 11, label: 'November' }, { value: 12, label: 'December' },
  ];

  const yearsList = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const getRankBadge = (rank: number) => {
    if (rank === 1) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-500 text-black font-extrabold text-xs shadow-md">🥇</span>;
    if (rank === 2) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300 text-black font-extrabold text-xs shadow-md">🥈</span>;
    if (rank === 3) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700 text-white font-extrabold text-xs shadow-md">🥉</span>;
    return <span className="text-xs font-semibold text-text-muted w-6 text-center">#{rank}</span>;
  };

  return (
    <div className="space-y-6">
      {/* Period & Filter Controls */}
      <div className="bg-surface-card border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Period Selector Toggle */}
          <div className="flex items-center bg-surface border border-border rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                period === 'monthly' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setPeriod('quarterly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                period === 'quarterly' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Quarterly
            </button>
            <button
              type="button"
              onClick={() => setPeriod('yearly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                period === 'yearly' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Yearly
            </button>
          </div>

          {/* Period Specific Selectors */}
          {period === 'monthly' && (
            <div className="flex items-center gap-2">
              <select
                value={month}
                onChange={e => setMonth(Number(e.target.value))}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                {monthsList.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <select
                value={year}
                onChange={e => setYear(Number(e.target.value))}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                {yearsList.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          )}

          {period === 'quarterly' && (
            <div className="flex items-center gap-2">
              <select
                value={quarter}
                onChange={e => setQuarter(Number(e.target.value))}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value={1}>Q1 (Jan - Mar)</option>
                <option value={2}>Q2 (Apr - Jun)</option>
                <option value={3}>Q3 (Jul - Sep)</option>
                <option value={4}>Q4 (Oct - Dec)</option>
              </select>
              <select
                value={year}
                onChange={e => setYear(Number(e.target.value))}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                {yearsList.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          )}

          {period === 'yearly' && (
            <select
              value={year}
              onChange={e => setYear(Number(e.target.value))}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              {yearsList.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          )}

          {/* Org Scopes */}
          {companies.length > 0 && (
            <select
              value={companyId}
              onChange={e => { setCompanyId(e.target.value); setOfficeId(''); }}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-w-[130px]"
            >
              <option value="">All Companies</option>
              {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}

          {offices.filter(o => !companyId || o.companyId === companyId).length > 0 && (
            <select
              value={officeId}
              onChange={e => setOfficeId(e.target.value)}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-w-[130px]"
            >
              <option value="">All Offices</option>
              {offices.filter(o => !companyId || o.companyId === companyId).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={!data?.leaderboard?.length}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-500 transition-colors disabled:opacity-50"
        >
          <Download size={14} />
          Export Scorecard
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : !data ? (
        <EmptyState msg="Failed to load scorecard data" />
      ) : (
        <>
          {/* 4 Podium Highlight Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Top Presents */}
            <PodiumCard
              title="Top Presents"
              icon={<Award size={18} className="text-amber-400" />}
              badgeColor="bg-amber-500/10 text-amber-400 border-amber-500/20"
              leaders={data.podium?.topPresents || []}
              formatMetric={(l: any) => `${l.presentDays} Days`}
              secondaryMetric={(l: any) => `${l.fullPresentDays} full / ${l.halfDays} half`}
            />

            {/* 2. Top Travel KM */}
            <PodiumCard
              title="Top Travel KM"
              icon={<Navigation size={18} className="text-emerald-400" />}
              badgeColor="bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
              leaders={data.podium?.topKm || []}
              formatMetric={(l: any) => `${l.totalKm} KM`}
              secondaryMetric={(l: any) => `${l.tripsCount} approved trips`}
            />

            {/* 3. Most Expenses */}
            <PodiumCard
              title="Most Expenses"
              icon={<IndianRupee size={18} className="text-purple-400" />}
              badgeColor="bg-purple-500/10 text-purple-400 border-purple-500/20"
              leaders={data.podium?.mostExpenses || []}
              formatMetric={(l: any) => `₹${Number(l.totalExpenses).toLocaleString('en-IN')}`}
              secondaryMetric={(l: any) => `${l.claimsCount} claims submitted`}
            />

            {/* 4. Top On-Time */}
            <PodiumCard
              title="Top On-Time"
              icon={<CheckCircle2 size={18} className="text-sky-400" />}
              badgeColor="bg-sky-500/10 text-sky-400 border-sky-500/20"
              leaders={data.podium?.topOnTime || []}
              formatMetric={(l: any) => `${l.onTimeDays} Days`}
              secondaryMetric={(l: any) => `${l.onTimePercentage}% punctuality rate`}
            />
          </div>

          {/* Full Leaderboard Table Section */}
          <div className="bg-surface-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <Trophy size={18} className="text-primary-400" />
                  Scorecard Leaderboard — {data.periodLabel}
                </h3>
                <p className="text-xs text-text-muted">
                  Comprehensive performance, attendance, travel, and claim rankings ({filteredLeaderboard.length} employees)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search employee / dept..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="pl-8 pr-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-none w-48 sm:w-60"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                  <ArrowUpDown size={14} className="text-text-muted" />
                  <span>Sort By:</span>
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as any)}
                    className="px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs font-medium text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
                  >
                    <option value="score">Overall Score</option>
                    <option value="presents">Present Days</option>
                    <option value="ontime">On-Time Punctuality</option>
                    <option value="km">Travel KM</option>
                    <option value="expenses">Expenses (₹)</option>
                  </select>
                </div>
              </div>
            </div>

            {filteredLeaderboard.length === 0 ? (
              <EmptyState msg="No employees match your search or filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-light border-y border-border text-text-secondary uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-3 px-3 text-center w-12">Rank</th>
                      <th className="py-3 px-3">Employee</th>
                      <th className="py-3 px-3">Department</th>
                      <th className="py-3 px-3 text-center">Present Days</th>
                      <th className="py-3 px-3 text-center">On-Time</th>
                      <th className="py-3 px-3 text-right">Travel KM</th>
                      <th className="py-3 px-3 text-right">Expenses (₹)</th>
                      <th className="py-3 px-3 text-center">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredLeaderboard.map((emp: any) => (
                      <tr key={emp.employeeId} className="hover:bg-surface-hover/50 transition-colors">
                        <td className="py-3 px-3 text-center">
                          {getRankBadge(emp.rank)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-text-primary">{emp.name}</div>
                          <div className="text-[11px] text-text-muted">{emp.code} • {emp.designation}</div>
                        </td>
                        <td className="py-3 px-3 text-text-secondary">
                          {emp.department}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-bold text-text-primary">{emp.presentDays}</span>
                          <div className="text-[10px] text-text-muted">{emp.fullPresentDays} full • {emp.halfDays} half</div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="font-semibold text-text-primary">{emp.onTimeDays} Days</div>
                          <div className="flex items-center justify-center gap-1 mt-0.5">
                            <div className="w-12 bg-surface border border-border h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${emp.onTimePercentage >= 80 ? 'bg-emerald-500' : emp.onTimePercentage >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                                style={{ width: `${emp.onTimePercentage}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-text-muted">{emp.onTimePercentage}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-bold text-text-primary">{emp.totalKm.toLocaleString()} KM</span>
                          {emp.tripsCount > 0 && (
                            <div className="text-[10px] text-text-muted">{emp.tripsCount} trips</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span className="font-bold text-text-primary">₹{Number(emp.totalExpenses).toLocaleString('en-IN')}</span>
                          {emp.claimsCount > 0 && (
                            <div className="text-[10px] text-text-muted">{emp.claimsCount} claims</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-extrabold ${
                            emp.score >= 80 ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                            emp.score >= 60 ? 'bg-primary-500/20 text-primary-400 border border-primary-500/30' :
                            emp.score >= 40 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                            'bg-red-500/20 text-red-400 border border-red-500/30'
                          }`}>
                            {emp.score}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function PodiumCard({
  title,
  icon,
  badgeColor,
  leaders = [],
  formatMetric,
  secondaryMetric,
}: {
  title: string;
  icon: React.ReactNode;
  badgeColor: string;
  leaders: any[];
  formatMetric: (item: any) => string;
  secondaryMetric?: (item: any) => string;
}) {
  const winner = leaders[0];
  const runnerUps = leaders.slice(1, 3);

  return (
    <div className="bg-surface-card border border-border rounded-xl p-4 flex flex-col justify-between hover:border-primary-500/30 transition-colors">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-surface border border-border">
              {icon}
            </div>
            <h4 className="text-sm font-bold text-text-primary">{title}</h4>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeColor}`}>
            Top Ranked
          </span>
        </div>

        {winner ? (
          <div className="bg-surface/80 border border-border rounded-lg p-3 relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider flex items-center gap-1">
                  🥇 1st Place
                </span>
                <p className="font-bold text-text-primary text-sm mt-0.5 leading-tight">{winner.name}</p>
                <p className="text-[10px] text-text-muted">{winner.code} • {winner.department}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-primary-400">{formatMetric(winner)}</p>
                {secondaryMetric && (
                  <p className="text-[10px] text-text-muted mt-0.5">{secondaryMetric(winner)}</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-text-muted italic py-4 text-center">No activity recorded</p>
        )}
      </div>

      {runnerUps.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-border/60 space-y-1.5 text-xs">
          {runnerUps.map((runner, idx) => (
            <div key={runner.employeeId} className="flex items-center justify-between text-text-secondary">
              <span className="flex items-center gap-1.5 truncate pr-2">
                <span className="text-[11px] font-bold">{idx === 0 ? '🥈' : '🥉'}</span>
                <span className="font-medium text-text-primary truncate">{runner.name}</span>
              </span>
              <span className="font-semibold text-text-primary shrink-0">{formatMetric(runner)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TeamAttendanceReport() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api.get('/reports/team-attendance', { params: { month } })
      .then(res => setData(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [month]);

  if (loading) return <LoadingSpinner />;
  if (!data) return <EmptyState msg="No data available" />;

  const employees = data.employees || [];

  const handleExport = () => {
    const exportData = employees.map((e: any) => ({
      Code: e.code,
      Name: e.name,
      Department: e.department,
      Designation: e.designation,
      Present: e.present,
      Absent: e.absent,
      HalfDay: e.halfDay,
      OnLeave: e.leave,
      TotalHours: e.totalHours,
      AvgHours: e.avgHours,
      LateCount: e.lateCount,
    }));
    exportToCSV(exportData, `team_attendance_${month}`);
  };

  // Bar chart data for per-employee comparison
  const chartData = employees.map((e: any) => ({
    name: e.name.split(' ')[0], // first name only for chart
    Present: e.present,
    Absent: e.absent,
    HalfDay: e.halfDay,
    Leave: e.leave,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          <span className="text-sm text-text-muted">
            Showing <strong className="text-text-primary">{employees.length}</strong> employees
          </span>
        </div>
        <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
          <Download size={16} /> Export CSV
        </button>
      </div>

      {/* Bar chart */}
      {chartData.length > 0 && (
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">Employee Attendance Comparison</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2e2e42" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} />
              <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
              <Bar dataKey="Present" fill="#22d3ee" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Absent" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="HalfDay" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Leave" fill="#6366f1" radius={[4, 4, 0, 0]} />
              <Legend />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Employee table */}
      {employees.length === 0 ? (
        <EmptyState msg="No reportees found. Only reporting managers, HR managers and admins can view team reports." />
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  {['Employee', 'Department', 'Present', 'Absent', 'Half Day', 'Leave', 'Total Hrs', 'Avg Hrs', 'Late'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {employees.map((emp: any) => (
                  <>
                    <tr key={emp.id}
                      onClick={() => setExpandedId(expandedId === emp.id ? null : emp.id)}
                      className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                            {emp.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-text-primary">{emp.name}</p>
                            <p className="text-xs text-text-muted">{emp.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-text-secondary">{emp.department || '-'}</td>
                      <td className="px-4 py-3 text-sm font-medium text-green-400">{emp.present}</td>
                      <td className="px-4 py-3 text-sm font-medium text-red-400">{emp.absent}</td>
                      <td className="px-4 py-3 text-sm font-medium text-yellow-400">{emp.halfDay}</td>
                      <td className="px-4 py-3 text-sm font-medium text-blue-400">{emp.leave}</td>
                      <td className="px-4 py-3 text-sm text-text-secondary">{emp.totalHours}h</td>
                      <td className="px-4 py-3 text-sm text-text-secondary">{emp.avgHours}h</td>
                      <td className="px-4 py-3">
                        {emp.lateCount > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-warning-500/20 text-warning-400">{emp.lateCount}</span>
                        ) : (
                          <span className="text-sm text-text-muted">0</span>
                        )}
                      </td>
                    </tr>
                    {/* Expanded row: day-by-day records */}
                    {expandedId === emp.id && emp.records?.length > 0 && (
                      <tr key={`${emp.id}-detail`}>
                        <td colSpan={9} className="px-4 py-3 bg-surface/50">
                          <div className="ml-8">
                            <p className="text-xs font-semibold text-text-muted mb-2 uppercase">Daily Records</p>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 gap-2">
                              {emp.records.sort((a: any, b: any) => a.date.localeCompare(b.date)).map((r: any) => (
                                <div key={r.date} className={`rounded-lg p-2 text-xs border ${
                                  r.status === 'PRESENT' ? 'border-green-500/30 bg-green-500/5' :
                                  r.status === 'ABSENT' ? 'border-red-500/30 bg-red-500/5' :
                                  r.status === 'HALF_DAY' ? 'border-yellow-500/30 bg-yellow-500/5' :
                                  'border-blue-500/30 bg-blue-500/5'
                                }`}>
                                  <p className="font-medium text-text-primary">{new Date(r.date).toLocaleDateString('en', { day: '2-digit', month: 'short' })}</p>
                                  <p className={`text-[10px] font-medium mt-0.5 ${
                                    r.status === 'PRESENT' ? 'text-green-400' :
                                    r.status === 'ABSENT' ? 'text-red-400' :
                                    r.status === 'HALF_DAY' ? 'text-yellow-400' : 'text-blue-400'
                                  }`}>{r.status.replace('_', ' ')}</p>
                                  {r.checkIn && (
                                    <p className="text-text-muted mt-0.5">{new Date(r.checkIn).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TEAM LEAVE REPORT (PER-EMPLOYEE) ───────

function TeamLeaveReport() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());

  useEffect(() => {
    setLoading(true);
    api.get('/reports/team-leave', { params: { year } })
      .then(res => setData(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [year]);

  if (loading) return <LoadingSpinner />;
  if (!data) return <EmptyState msg="No data available" />;

  const employees = data.employees || [];

  const handleExport = () => {
    const exportData = employees.map((e: any) => ({
      Code: e.code,
      Name: e.name,
      Department: e.department,
      TotalDays: e.totalDays,
      Approved: e.approved,
      Pending: e.pending,
      Rejected: e.rejected,
    }));
    exportToCSV(exportData, `team_leave_${year}`);
  };

  const chartData = employees.map((e: any) => ({
    name: e.name.split(' ')[0],
    Approved: e.approved,
    Pending: e.pending,
    Rejected: e.rejected,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <select value={year} onChange={e => setYear(parseInt(e.target.value))}
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
            {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <span className="text-sm text-text-muted">
            Showing <strong className="text-text-primary">{employees.length}</strong> employees
          </span>
        </div>
        <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
          <Download size={16} /> Export CSV
        </button>
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">Employee Leave Comparison</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2e2e42" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} />
              <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
              <Bar dataKey="Approved" fill="#22d3ee" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Rejected" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Legend />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Table */}
      {employees.length === 0 ? (
        <EmptyState msg="No reportees found. Only reporting managers, HR managers and admins can view team reports." />
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  {['Employee', 'Department', 'Total Days', 'Approved', 'Pending', 'Rejected'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {employees.map((emp: any) => (
                  <tr key={emp.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                          {emp.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-text-primary">{emp.name}</p>
                          <p className="text-xs text-text-muted">{emp.code}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{emp.department || '-'}</td>
                    <td className="px-4 py-3 text-sm font-medium text-text-primary">{emp.totalDays}</td>
                    <td className="px-4 py-3 text-sm font-medium text-green-400">{emp.approved}</td>
                    <td className="px-4 py-3 text-sm font-medium text-yellow-400">{emp.pending}</td>
                    <td className="px-4 py-3 text-sm font-medium text-red-400">{emp.rejected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── ATTENDANCE SUMMARY REPORT ──────────────

function AttendanceReport() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => {
    setLoading(true);
    api.get('/reports/attendance-summary', { params: { month } })
      .then(res => setData(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [month]);

  if (loading) return <LoadingSpinner />;
  if (!data) return <EmptyState msg="No data available" />;

  const statusData = Object.entries(data.statusCounts || {}).map(([name, count]) => ({ name: name.replace('_', ' '), value: count as number }));

  const handleExport = () => {
    if (data.dailyBreakdown?.length) {
      exportToCSV(data.dailyBreakdown, `attendance_report_${month}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <input type="month" value={month} onChange={e => setMonth(e.target.value)}
          className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
        <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
          <Download size={16} /> Export
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard label="Total Records" value={data.totalRecords} color="primary" />
        <SummaryCard label="Total Hours" value={data.totalHours} color="accent" />
        <SummaryCard label="Avg Hours/Day" value={data.averageHours} color="green" />
        <SummaryCard label="Late Arrivals" value={data.lateCount} color="warning" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Pie */}
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">Status Distribution</h3>
          {statusData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} labelLine={false}
                  label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No status data" />}
        </div>

        {/* Daily Area Chart */}
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">Daily Breakdown</h3>
          {data.dailyBreakdown?.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.dailyBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2e2e42" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#9ca3af' }}
                  tickFormatter={(v: string) => new Date(v).getDate().toString()} />
                <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} />
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Area type="monotone" dataKey="present" stackId="1" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.4} />
                <Area type="monotone" dataKey="absent" stackId="1" stroke="#ef4444" fill="#ef4444" fillOpacity={0.4} />
                <Area type="monotone" dataKey="halfDay" stackId="1" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.4} />
                <Area type="monotone" dataKey="leave" stackId="1" stroke="#6366f1" fill="#6366f1" fillOpacity={0.4} />
                <Legend />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No daily data yet" />}
        </div>
      </div>
    </div>
  );
}

// ─── LEAVE SUMMARY REPORT ───────────────────

function LeaveReport() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());

  useEffect(() => {
    setLoading(true);
    api.get('/reports/leave-summary', { params: { year } })
      .then(res => setData(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [year]);

  if (loading) return <LoadingSpinner />;
  if (!data) return <EmptyState msg="No data available" />;

  const typeData = Object.entries(data.byType || {}).map(([name, val]: any) => ({
    name,
    approved: val.approved,
    rejected: val.rejected,
    pending: val.pending,
  }));

  const handleExport = () => {
    if (typeData.length) exportToCSV(typeData, `leave_report_${year}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <select value={year} onChange={e => setYear(parseInt(e.target.value))}
          className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
          {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
          <Download size={16} /> Export
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard label="Total Applications" value={data.totalApplications} color="primary" />
        <SummaryCard label="Total Days" value={data.totalDays} color="accent" />
        <SummaryCard label="Approved Days" value={data.approvedDays} color="green" />
        <SummaryCard label="Rejected Days" value={data.rejectedDays} color="warning" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">Leave by Type</h3>
          {typeData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={typeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2e2e42" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#9ca3af' }} />
                <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} />
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Bar dataKey="approved" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Legend />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No leave type data" />}
        </div>

        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">Monthly Leave Trend</h3>
          {data.monthlyData?.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2e2e42" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#9ca3af' }}
                  tickFormatter={(v: string) => {
                    const parts = v.split('-');
                    return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1).toLocaleDateString('en', { month: 'short' });
                  }} />
                <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} />
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Area type="monotone" dataKey="days" stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No monthly data" />}
        </div>
      </div>
    </div>
  );
}

// ─── HEADCOUNT REPORT ───────────────────────

function HeadcountReport() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/reports/headcount')
      .then(res => setData(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  if (!data) return <EmptyState msg="No data available" />;

  const handleExport = () => {
    if (data.byDepartment?.length) exportToCSV(data.byDepartment, 'headcount_by_department');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-text-secondary">
          Showing data for <strong className="text-text-primary">{data.totalEmployees}</strong> employees
        </p>
        <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
          <Download size={16} /> Export
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">By Department</h3>
          {data.byDepartment?.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data.byDepartment} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#2e2e42" />
                <XAxis type="number" tick={{ fontSize: 12, fill: '#9ca3af' }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} width={100} />
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No department data" />}
        </div>

        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">By Status</h3>
          {data.byStatus?.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={data.byStatus} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={100}
                  label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {data.byStatus.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No status data" />}
        </div>

        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">By Employment Type</h3>
          {data.byEmploymentType?.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={data.byEmploymentType} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={100}
                  label={({ name, percent }: any) => `${name.replace('_', ' ')} ${(percent * 100).toFixed(0)}%`}>
                  {data.byEmploymentType.map((_: any, i: number) => <Cell key={i} fill={COLORS[(i + 3) % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No type data" />}
        </div>

        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-text-primary mb-4">By Gender</h3>
          {data.byGender?.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={data.byGender} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={100}
                  label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {data.byGender.map((_: any, i: number) => <Cell key={i} fill={COLORS[(i + 5) % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#1e1e2f', border: '1px solid #2e2e42', borderRadius: 8 }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : <EmptyState msg="No gender data" />}
        </div>
      </div>
    </div>
  );
}

// ─── SHARED COMPONENTS ──────────────────────

function SummaryCard({ label, value, color }: { label: string; value: number | string; color: string }) {
  const bgMap: Record<string, string> = {
    primary: 'bg-primary-500/10 border-primary-500/20',
    accent: 'bg-accent-500/10 border-accent-500/20',
    green: 'bg-green-500/10 border-green-500/20',
    warning: 'bg-warning-500/10 border-warning-500/20',
  };
  return (
    <div className={`rounded-xl p-4 border ${bgMap[color] || bgMap.primary}`}>
      <p className="text-xs text-text-muted uppercase font-semibold mb-1">{label}</p>
      <p className="text-2xl font-bold text-text-primary">{value}</p>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" />
    </div>
  );
}

function EmptyState({ msg }: { msg: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-text-muted text-sm">{msg}</div>
  );
}
