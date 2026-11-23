import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useToast } from '../../contexts/ToastContext';
import RatingWindowBanner from '../../components/ratings/RatingWindowBanner';
import SubmitRatingModal from '../../components/ratings/SubmitRatingModal';
import RatingDetailModal from '../../components/ratings/RatingDetailModal';
import GrantExceptionModal from '../../components/ratings/GrantExceptionModal';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import {
  Star,
  Users,
  Trophy,
  Unlock,
  Search,
  Award,
  Calendar,
  Plus,
  Trash2,
  ChevronRight,
  X,
} from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function RatingEnginePage() {
  const { user } = useAuthStore();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const isSuperAdminOrHR = user?.roles?.some((r: any) =>
    r.isSuperHR ||
    r.name === 'Super Admin' ||
    r.name === 'SuperAdmin' ||
    r.name === 'Super HR' ||
    r.name === 'SuperHR'
  );

  const activeTab = searchParams.get('tab') || 'team';
  const setTab = (t: string) => setSearchParams({ tab: t });

  const navigate = useNavigate();

  // State for My Team Tab
  const [windowStatus, setWindowStatus] = useState<any>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [selectedReportee, setSelectedReportee] = useState<any>(null);

  // Super Admin universal rate modal
  const [showSuperAdminRateModal, setShowSuperAdminRateModal] = useState(false);
  const [adminRateEmpId, setAdminRateEmpId] = useState('');
  const [adminRateMonth, setAdminRateMonth] = useState(new Date().getMonth() + 1);
  const [adminRateYear, setAdminRateYear] = useState(new Date().getFullYear());
  const [allEmployeesList, setAllEmployeesList] = useState<any[]>([]);

  useEffect(() => {
    if (isSuperAdminOrHR) {
      api.get('/employees?pageSize=300&status=ACTIVE')
        .then((res) => {
          setAllEmployeesList(res.data.data || []);
        })
        .catch((err) => console.error(err));
    }
  }, [isSuperAdminOrHR]);

  const eligibleReportees = windowStatus?.directReportees || windowStatus?.reportees || [];

  const handleProceedAdminRate = () => {
    if (!adminRateEmpId) return;
    const chosenEmp = allEmployeesList.find((e) => e.id === adminRateEmpId);
    if (!chosenEmp) {
      addToast('error', 'Employee not found');
      return;
    }
    setSelectedReportee({
      ...chosenEmp,
      overrideMonth: adminRateMonth,
      overrideYear: adminRateYear,
    });
    setShowSuperAdminRateModal(false);
  };

  // State for Scoreboard Tab
  const currentYear = new Date().getFullYear();
  const [scoreboardYear, setScoreboardYear] = useState<number>(currentYear);
  const [scoreboardFilterType, setScoreboardFilterType] = useState<'ALL' | 'QUARTERLY' | 'MONTHLY'>('ALL');
  const [scoreboardQuarter, setScoreboardQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');
  const [scoreboardMonth, setScoreboardMonth] = useState<string>('1');
  const [searchQuery, setSearchQuery] = useState('');
  const [scoreboard, setScoreboard] = useState<any>(null);
  const [loadingScoreboard, setLoadingScoreboard] = useState(false);
  const [inspectEmployee, setInspectEmployee] = useState<any>(null);

  // State for Exceptions Tab
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [loadingExceptions, setLoadingExceptions] = useState(false);
  const [showGrantModal, setShowGrantModal] = useState(false);

  const fetchStatus = useCallback(() => {
    setLoadingStatus(true);
    api.get('/ratings/status')
      .then((res) => setWindowStatus(res.data.data))
      .catch((err) => console.error(err))
      .finally(() => setLoadingStatus(false));
  }, []);

  const fetchScoreboard = useCallback(() => {
    setLoadingScoreboard(true);
    const params = new URLSearchParams({ year: String(scoreboardYear) });
    if (scoreboardFilterType === 'QUARTERLY') {
      params.append('quarter', scoreboardQuarter);
    } else if (scoreboardFilterType === 'MONTHLY' && scoreboardMonth) {
      params.append('month', scoreboardMonth);
    }

    api.get(`/ratings/scoreboard?${params.toString()}`)
      .then((res) => setScoreboard(res.data.data))
      .catch((err) => console.error(err))
      .finally(() => setLoadingScoreboard(false));
  }, [scoreboardYear, scoreboardFilterType, scoreboardQuarter, scoreboardMonth]);

  const fetchExceptions = useCallback(() => {
    if (!isSuperAdminOrHR) return;
    setLoadingExceptions(true);
    api.get('/ratings/exceptions')
      .then((res) => setExceptions(res.data.data))
      .catch((err) => console.error(err))
      .finally(() => setLoadingExceptions(false));
  }, [isSuperAdminOrHR]);

  useEffect(() => {
    fetchStatus();
    if (activeTab === 'scoreboard') fetchScoreboard();
    if (activeTab === 'exceptions') fetchExceptions();
  }, [activeTab, fetchStatus, fetchScoreboard, fetchExceptions]);

  const handleDeleteMonthRating = async (employeeId: string, month: number, year: number, empName: string) => {
    if (!confirm(`Are you sure you want to delete the rating for ${empName} (${MONTH_NAMES[(month - 1) % 12]} ${year})? This action cannot be undone.`)) return;
    try {
      await api.delete(`/ratings/entry?employeeId=${employeeId}&month=${month}&year=${year}`);
      addToast('success', 'Monthly rating deleted successfully');
      fetchStatus();
      if (activeTab === 'scoreboard') fetchScoreboard();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to delete rating');
    }
  };

  const handleDeleteAllRatings = async (employeeId: string, year: number, empName: string) => {
    if (!confirm(`Are you sure you want to delete ALL ratings for ${empName} in ${year}? This action cannot be undone.`)) return;
    try {
      await api.delete(`/ratings/employee/${employeeId}?year=${year}`);
      addToast('success', `All ratings for ${year} deleted successfully`);
      fetchStatus();
      if (activeTab === 'scoreboard') fetchScoreboard();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to delete ratings');
    }
  };

  const handleRevokeException = async (id: string) => {
    if (!confirm('Are you sure you want to revoke this exception?')) return;
    try {
      await api.delete(`/ratings/exceptions/${id}`);
      addToast('success', 'Exception revoked');
      fetchExceptions();
      fetchStatus();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to revoke exception');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary flex items-center gap-2.5">
            <Star className="w-7 h-7 text-amber-400 fill-amber-400" /> Performance Rating Engine
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Monthly 10-criteria evaluation, organizational scoreboard, and manager reviews
          </p>
        </div>

        {isSuperAdminOrHR && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowSuperAdminRateModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-sm font-bold shadow-md transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" /> Rate Any Employee
            </button>
          </div>
        )}
      </div>

      {/* Rating Window Active Banner with Countdown */}
      <RatingWindowBanner />

      {/* Tabs Navigation */}
      <div className="flex gap-1.5 bg-surface-card border border-border rounded-2xl p-1.5 overflow-x-auto">
        <button
          onClick={() => setTab('team')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all shrink-0 ${
            activeTab === 'team'
              ? 'bg-primary-600 text-white shadow-md'
              : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
          }`}
        >
          <Users className="w-4 h-4" /> My Team Ratings
          {windowStatus?.pendingCount > 0 && (
            <span className="px-1.5 py-0.5 text-xs font-black rounded-full bg-amber-400 text-slate-900 ml-1">
              {windowStatus.pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setTab('scoreboard')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all shrink-0 ${
            activeTab === 'scoreboard'
              ? 'bg-primary-600 text-white shadow-md'
              : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
          }`}
        >
          <Trophy className="w-4 h-4" /> Scoreboard & Leaderboard
        </button>

        {isSuperAdminOrHR && (
          <button
            onClick={() => setTab('exceptions')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all shrink-0 ${
              activeTab === 'exceptions'
                ? 'bg-primary-600 text-white shadow-md'
                : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
            }`}
          >
            <Unlock className="w-4 h-4" /> Unlock Exceptions
            {exceptions.length > 0 && (
              <span className="px-1.5 py-0.5 text-xs font-black rounded-full bg-slate-700 text-slate-300 ml-1">
                {exceptions.length}
              </span>
            )}
          </button>
        )}
      </div>

      {/* TAB 1: MY TEAM RATINGS */}
      {activeTab === 'team' && (
        <div className="space-y-5">
          {loadingStatus ? (
            <div className="py-16 text-center text-text-muted">Loading team ratings...</div>
          ) : !windowStatus?.hasReportees && !isSuperAdminOrHR ? (
            <div className="p-8 rounded-2xl bg-surface border border-border text-center space-y-3">
              <Award className="w-12 h-12 text-primary-400 mx-auto" />
              <h3 className="text-base font-bold text-text-primary">No Direct Reportees Assigned</h3>
              <p className="text-xs text-text-muted max-w-md mx-auto">
                You do not have any direct reporting employees in the system. When employees report to you, you will evaluate their monthly performance across 10 core criteria here.
              </p>
            </div>
          ) : (
            <>
              {/* Review Period Header Box */}
              <div className="p-4 sm:p-5 rounded-2xl bg-surface border border-border flex items-center justify-between flex-wrap gap-4">
                <div>
                  <span className="text-xs font-bold text-text-muted uppercase tracking-wider block">
                    Active Review Period
                  </span>
                  <h3 className="text-lg font-bold text-text-primary mt-0.5 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-primary-400" />
                    {MONTH_NAMES[(windowStatus?.targetMonth - 1) % 12]} {windowStatus?.targetYear}
                  </h3>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="text-xs text-text-muted uppercase tracking-wider block">Submission Status</span>
                    <span className="text-sm font-bold text-text-primary">
                      {windowStatus?.completedCount || 0} / {windowStatus?.totalReportees || 0} Completed
                    </span>
                  </div>

                  <div className="w-28 bg-surface-hover rounded-full h-2.5 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-2.5 rounded-full transition-all"
                      style={{
                        width: `${
                          windowStatus?.totalReportees > 0
                            ? (windowStatus.completedCount / windowStatus.totalReportees) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Team Members List */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {eligibleReportees.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-text-muted text-xs bg-surface rounded-2xl border border-border">
                    No eligible employees found for performance evaluation.
                  </div>
                ) : (
                  eligibleReportees.map((emp: any) => {
                    const isRated = emp.isRated;
                    const rating = emp.existingRating;
                    return (
                      <div
                        key={emp.id}
                        className="p-5 rounded-2xl bg-surface border border-border hover:border-border-hover transition-all flex flex-col justify-between space-y-4 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-bold text-text-primary">
                              {emp.firstName} {emp.lastName}
                            </h4>
                            <span className="text-xs text-text-muted block mt-0.5">
                              {emp.employeeCode || 'Emp'} • {emp.designation?.name || 'Executive'}
                            </span>
                            <span className="text-xs text-text-muted/80 block">
                              {emp.department?.name || 'Department'}
                            </span>
                          </div>

                          {isRated ? (
                            <div className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-black flex items-center gap-1 shrink-0">
                              <Star className="w-3.5 h-3.5 fill-emerald-500 text-emerald-500" /> {rating.averageScore.toFixed(1)}
                            </div>
                          ) : (
                            <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-bold shrink-0">
                              Pending
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-border flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => navigate(`/ratings/details?employeeId=${emp.id}&year=${windowStatus?.targetYear || currentYear}`)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-primary-600 dark:text-primary-400 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:hover:bg-primary-900/60 border border-primary-200 dark:border-primary-800 transition-all flex items-center gap-1 cursor-pointer"
                          >
                            View Details <ChevronRight className="w-3.5 h-3.5" />
                          </button>

                          <div className="flex items-center gap-1.5">
                            {isRated ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSelectedReportee(emp)}
                                  disabled={!windowStatus.canSubmitNow && !isSuperAdminOrHR}
                                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-surface-hover hover:bg-surface text-text-primary border border-border transition-colors disabled:opacity-40 cursor-pointer"
                                >
                                  Edit Rating
                                </button>
                                {isSuperAdminOrHR && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMonthRating(emp.id, windowStatus?.targetMonth, windowStatus?.targetYear, `${emp.firstName} ${emp.lastName}`)}
                                    className="p-1.5 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 border border-rose-500/20 transition-colors cursor-pointer"
                                    title="Delete this month's rating"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedReportee(emp)}
                                disabled={!windowStatus.canSubmitNow && !isSuperAdminOrHR}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary-600 hover:bg-primary-500 active:scale-95 text-white shadow-xs transition-all flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                              >
                                <Star className="w-3.5 h-3.5" /> Rate Performance
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: SCOREBOARD & LEADERBOARD */}
      {activeTab === 'scoreboard' && (
        <div className="space-y-6">
          {/* Filters Bar */}
          <div className="p-4 rounded-2xl bg-surface border border-border flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div>
                <label className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">
                  Year
                </label>
                <select
                  value={scoreboardYear}
                  onChange={(e) => setScoreboardYear(Number(e.target.value))}
                  className="px-3 py-1.5 bg-surface-hover border border-border rounded-xl text-xs font-bold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">
                  Period Type
                </label>
                <select
                  value={scoreboardFilterType}
                  onChange={(e) => setScoreboardFilterType(e.target.value as any)}
                  className="px-3 py-1.5 bg-surface-hover border border-border rounded-xl text-xs font-bold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="ALL">Annual (All Months)</option>
                  <option value="QUARTERLY">Quarterly</option>
                  <option value="MONTHLY">Monthly</option>
                </select>
              </div>

              {scoreboardFilterType === 'QUARTERLY' && (
                <div>
                  <label className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">
                    Quarter
                  </label>
                  <select
                    value={scoreboardQuarter}
                    onChange={(e) => setScoreboardQuarter(e.target.value as any)}
                    className="px-3 py-1.5 bg-surface-hover border border-border rounded-xl text-xs font-bold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="Q1">Q1 (Quarter 1)</option>
                    <option value="Q2">Q2 (Quarter 2)</option>
                    <option value="Q3">Q3 (Quarter 3)</option>
                    <option value="Q4">Q4 (Quarter 4)</option>
                  </select>
                </div>
              )}

              {scoreboardFilterType === 'MONTHLY' && (
                <div>
                  <label className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">
                    Month
                  </label>
                  <select
                    value={scoreboardMonth}
                    onChange={(e) => setScoreboardMonth(e.target.value)}
                    className="px-3 py-1.5 bg-surface-hover border border-border rounded-xl text-xs font-bold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {MONTH_NAMES.map((name, i) => (
                      <option key={name} value={String(i + 1)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="relative min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee or code..."
                className="w-full pl-9 pr-3.5 py-1.5 bg-surface-hover border border-border rounded-xl text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
          </div>

          {/* Top KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-surface border border-border">
              <span className="text-xs text-text-muted uppercase font-bold tracking-wider block">
                {scoreboard?.scopeType === 'TEAM'
                  ? 'Team Average Rating'
                  : scoreboard?.scopeType === 'SELF'
                    ? 'My Average Rating'
                    : 'Org Average Rating'}
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-black text-amber-400 flex items-center gap-1">
                  <Star className="w-5 h-5 fill-amber-400" /> {scoreboard?.overallOrgAverage?.toFixed(1) || '0.0'}
                </span>
                <span className="text-xs text-text-muted">/ 10</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-surface border border-border">
              <span className="text-xs text-text-muted uppercase font-bold tracking-wider block">
                Total Reviews
              </span>
              <span className="text-2xl font-black text-text-primary mt-1 block">
                {scoreboard?.totalRatings || 0}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-surface border border-border">
              <span className="text-xs text-text-muted uppercase font-bold tracking-wider block">
                {scoreboard?.scopeType === 'SELF' ? 'Months Evaluated' : 'Employees Rated'}
              </span>
              <span className="text-2xl font-black text-text-primary mt-1 block">
                {scoreboard?.ratedEmployeesCount || 0}
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-surface border border-border">
              <span className="text-xs text-text-muted uppercase font-bold tracking-wider block">
                Top Performer
              </span>
              <span className="text-sm font-bold text-emerald-400 mt-2 block truncate">
                {scoreboard?.leaderboard?.[0]?.employee
                  ? `${scoreboard.leaderboard[0].employee.firstName} ${scoreboard.leaderboard[0].employee.lastName}`
                  : '—'}
              </span>
            </div>
          </div>

          {/* Leaderboard Table */}
          <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  {scoreboard?.scopeType === 'TEAM'
                    ? 'Reporting Team Leaderboard'
                    : scoreboard?.scopeType === 'SELF'
                      ? 'My Performance Summary'
                      : 'Organization Performance Leaderboard'}
                </h3>
                {scoreboard?.scopeType === 'TEAM' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-500/10 text-primary-500 border border-primary-500/20">
                    Downline Hierarchy Only
                  </span>
                )}
                {scoreboard?.scopeType === 'SELF' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                    Personal Record
                  </span>
                )}
              </div>
              <span className="text-xs text-text-muted">
                Ranked by average 10-criteria performance
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface-hover/50 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Designation</th>
                    <th className="px-4 py-3 text-center">Months Rated</th>
                    <th className="px-4 py-3 text-right">Average Rating</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs text-text-secondary">
                  {loadingScoreboard ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-text-muted">
                        Loading leaderboard...
                      </td>
                    </tr>
                  ) : !scoreboard?.leaderboard || scoreboard.leaderboard.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-text-muted">
                        No performance ratings found for this period.
                      </td>
                    </tr>
                  ) : (
                    scoreboard.leaderboard
                      .filter((item: any) => {
                        if (!searchQuery) return true;
                        const fullName = `${item.employee.firstName} ${item.employee.lastName}`.toLowerCase();
                        const code = (item.employee.employeeCode || '').toLowerCase();
                        return fullName.includes(searchQuery.toLowerCase()) || code.includes(searchQuery.toLowerCase());
                      })
                      .map((item: any, idx: number) => {
                        const rankBadgeColor =
                          idx === 0
                            ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                            : idx === 1
                            ? 'bg-slate-300/20 text-slate-200 border-slate-300/40'
                            : idx === 2
                            ? 'bg-orange-600/20 text-orange-300 border-orange-600/40'
                            : 'bg-surface-hover text-text-muted border-border';

                        return (
                          <tr key={item.employee.id} className="hover:bg-surface-hover/30 transition-colors">
                            <td className="px-4 py-3 font-bold">
                              <span
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black border ${rankBadgeColor}`}
                              >
                                {idx + 1}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-bold text-text-primary whitespace-nowrap">
                              {item.employee.firstName} {item.employee.lastName}
                              <span className="text-[10px] text-text-muted block font-normal">
                                {item.employee.employeeCode || 'Emp'}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {item.employee.department?.name || '—'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {item.employee.designation?.name || '—'}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              {item.monthsRated}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap font-black">
                              <div className="flex items-center justify-end gap-1.5 text-amber-400">
                                <Star className="w-3.5 h-3.5 fill-amber-400" />
                                <span className="text-sm font-black">{item.overallAverage.toFixed(1)}</span>
                                <span className="text-[10px] text-text-muted font-normal">/ 10</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => navigate(`/ratings/details?employeeId=${item.employee.id}&year=${scoreboardYear}`)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-primary-600 dark:text-primary-400 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:hover:bg-primary-900/60 border border-primary-200 dark:border-primary-800 transition-all flex items-center gap-1 cursor-pointer"
                                >
                                  View Details <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                                {isSuperAdminOrHR && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAllRatings(item.employee.id, scoreboardYear, `${item.employee.firstName} ${item.employee.lastName}`)}
                                    className="p-1.5 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 border border-rose-500/20 transition-colors cursor-pointer"
                                    title={`Delete all ratings for ${item.employee.firstName} ${item.employee.lastName} in ${scoreboardYear}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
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
        </div>
      )}

      {/* TAB 3: UNLOCK EXCEPTIONS (SUPER ADMIN ONLY) */}
      {activeTab === 'exceptions' && isSuperAdminOrHR && (
        <div className="space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-4 p-4 rounded-2xl bg-surface border border-border">
            <div>
              <h3 className="text-sm font-bold text-text-primary">
                Manager Rating Unlock Exceptions
              </h3>
              <p className="text-xs text-text-muted">
                Allow specific managers to complete monthly performance ratings past the normal submission window
              </p>
            </div>
            <button
              onClick={() => setShowGrantModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold shadow-md transition-all"
            >
              <Plus className="w-4 h-4" /> Grant Unlock Exception
            </button>
          </div>

          <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface-hover/50 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    <th className="px-4 py-3">Manager</th>
                    <th className="px-4 py-3">Target Period</th>
                    <th className="px-4 py-3">Unlocked Until</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs text-text-secondary">
                  {loadingExceptions ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-muted">
                        Loading exceptions...
                      </td>
                    </tr>
                  ) : exceptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-text-muted">
                        No active rating exceptions found.
                      </td>
                    </tr>
                  ) : (
                    exceptions.map((ex) => {
                      const isExpired = new Date(ex.allowedUntil).getTime() < Date.now();
                      return (
                        <tr key={ex.id} className="hover:bg-surface-hover/30 transition-colors">
                          <td className="px-4 py-3 font-bold text-text-primary whitespace-nowrap">
                            {ex.rater?.firstName} {ex.rater?.lastName}
                            <span className="text-[10px] text-text-muted block font-normal">
                              {ex.rater?.employeeCode || 'Emp'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-medium">
                            {MONTH_NAMES[(ex.month - 1) % 12]} {ex.year}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px]">
                            {new Date(ex.allowedUntil).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isExpired ? (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-700 text-text-muted text-[11px]">
                                Expired
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold">
                                Active
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-text-muted max-w-xs truncate">
                            {ex.reason || '—'}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <button
                              onClick={() => handleRevokeException(ex.id)}
                              className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors"
                              title="Revoke exception"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Super Admin Rate Any Employee */}
      {showSuperAdminRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-surface-card border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-primary-500/10 text-primary-500 border border-primary-500/20">
                  <Star className="w-5 h-5 fill-primary-500" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-text-primary">Rate Any Employee</h3>
                  <p className="text-xs text-text-muted">Super Admin universal rating & editing</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSuperAdminRateModal(false)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
                  Select Employee *
                </label>
                <SearchableEmployeeSelect
                  employees={allEmployeesList}
                  value={adminRateEmpId}
                  onChange={setAdminRateEmpId}
                  placeholder="Search & select employee..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
                    Month
                  </label>
                  <select
                    value={adminRateMonth}
                    onChange={(e) => setAdminRateMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-surface-hover border border-border rounded-xl text-xs font-bold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {MONTH_NAMES.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
                    Year
                  </label>
                  <select
                    value={adminRateYear}
                    onChange={(e) => setAdminRateYear(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-surface-hover border border-border rounded-xl text-xs font-bold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSuperAdminRateModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleProceedAdminRate}
                disabled={!adminRateEmpId}
                className="px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold shadow-md transition-all disabled:opacity-50"
              >
                Continue to Rating
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Submit Rating Modal */}
      {selectedReportee && (
        <SubmitRatingModal
          employee={selectedReportee}
          month={selectedReportee.overrideMonth || windowStatus?.targetMonth || new Date().getMonth() + 1}
          year={selectedReportee.overrideYear || windowStatus?.targetYear || new Date().getFullYear()}
          onClose={() => setSelectedReportee(null)}
          onSuccess={() => {
            setSelectedReportee(null);
            fetchStatus();
          }}
        />
      )}

      {/* MODAL: Inspect Employee Breakdown */}
      {inspectEmployee && (
        <RatingDetailModal
          employeeId={inspectEmployee.id}
          employeeName={`${inspectEmployee.firstName} ${inspectEmployee.lastName}`}
          year={scoreboardYear}
          onClose={() => setInspectEmployee(null)}
        />
      )}

      {/* MODAL: Grant Unlock Exception */}
      {showGrantModal && (
        <GrantExceptionModal
          onClose={() => setShowGrantModal(false)}
          onSuccess={() => {
            setShowGrantModal(false);
            fetchExceptions();
            fetchStatus();
          }}
        />
      )}
    </div>
  );
}
