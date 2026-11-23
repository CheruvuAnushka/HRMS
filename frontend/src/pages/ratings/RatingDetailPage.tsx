import { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useToast } from '../../contexts/ToastContext';
import SubmitRatingModal from '../../components/ratings/SubmitRatingModal';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import {
  Star,
  Calendar,
  ArrowLeft,
  Trophy,
  User,
  Building2,
  TrendingUp,
  Award,
  Clock,
  Sparkles,
  Smile,
  ShieldCheck,
  CheckCircle2,
  MessageSquare,
  Lightbulb,
  Edit2,
  Plus,
  Printer,
  Trash2,
  TrendingDown,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const CRITERIA_META: Record<string, { label: string; icon: any; desc: string }> = {
  timingScore: {
    label: 'Timing (Shift Punctuality)',
    icon: Clock,
    desc: 'Adherence to shift start and end times, on-time arrivals, and minimal late marks.',
  },
  presentScore: {
    label: 'Present (Attendance & Regularity)',
    icon: User,
    desc: 'Consistency of attendance, minimal unplanned absenteeism, and notice for leaves.',
  },
  dressingSenseScore: {
    label: 'Dressing Sense & Grooming',
    icon: Sparkles,
    desc: 'Professional attire, cleanliness, and adherence to company dress code.',
  },
  behaviorScore: {
    label: 'Behavior & Attitude',
    icon: Smile,
    desc: 'Interpersonal conduct with colleagues, superiors, clients, and workplace positivity.',
  },
  disciplineScore: {
    label: 'Discipline & Decorum',
    icon: ShieldCheck,
    desc: 'Adherence to organizational policies, rules, compliance, and professional ethics.',
  },
  workingScore: {
    label: 'Working (Quality & Speed)',
    icon: CheckCircle2,
    desc: 'Completing assigned tasks on time, accuracy, high quality, and minimal errors.',
  },
  reportingScore: {
    label: 'Reporting & Communication',
    icon: MessageSquare,
    desc: 'Regular and transparent status reporting to manager and clear communication.',
  },
  leadershipScore: {
    label: 'Leadership & Ownership',
    icon: Award,
    desc: 'Demonstrating responsibility, stepping up during challenges, taking ownership, and guiding peers.',
  },
  salaryIncrementScore: {
    label: 'Salary Increment Suggestion',
    icon: TrendingUp,
    desc: 'Manager rating recommendation for future salary increment consideration.',
  },
  initiativeScore: {
    label: 'New Initiative / Ideas',
    icon: Lightbulb,
    desc: 'Proactiveness, problem-solving, innovative suggestions, and driving improvements.',
  },
};

export default function RatingDetailPage() {
  const { id: paramId } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { addToast } = useToast();

  const isSuperAdminOrHR = user?.roles?.some((r: any) =>
    r.isSuperHR ||
    r.name === 'Super Admin' ||
    r.name === 'SuperAdmin' ||
    r.name === 'Super HR' ||
    r.name === 'SuperHR'
  );

  const selectedEmployeeId = paramId || searchParams.get('employeeId') || user?.employeeId || '';
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<number>(
    searchParams.get('year') ? Number(searchParams.get('year')) : currentYear
  );

  // Period Filter: 'monthly' | 'quarterly' | 'half_yearly' | 'annual'
  const [periodType, setPeriodType] = useState<'monthly' | 'quarterly' | 'half_yearly' | 'annual'>(
    (searchParams.get('period') as any) || 'monthly'
  );

  // Selected period values
  const currentMonthNum = new Date().getMonth() + 1;
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthNum);
  const [selectedQuarter, setSelectedQuarter] = useState<string>('Q1');
  const [selectedHalf, setSelectedHalf] = useState<string>('H1');

  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [ratingData, setRatingData] = useState<any>(null);
  const [employeesList, setEmployeesList] = useState<any[]>([]);

  useEffect(() => {
    api.get('/ratings/accessible-employees')
      .then((res) => setEmployeesList(res.data.data || res.data || []))
      .catch((err) => console.error('Failed to load accessible employees:', err));
  }, []);
  const [editRatingModal, setEditRatingModal] = useState<{
    open: boolean;
    employee: any;
    month: number;
    year: number;
  }>({
    open: false,
    employee: null,
    month: currentMonthNum,
    year,
  });

  const fetchRatingDetails = useCallback(() => {
    if (!selectedEmployeeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setAccessDenied(false);
    api.get(`/ratings/employee/${selectedEmployeeId}?year=${year}`)
      .then((res) => {
        setRatingData(res.data.data);
      })
      .catch((err) => {
        console.error(err);
        if (err.response?.status === 403) {
          setAccessDenied(true);
          setRatingData(null);
        } else {
          addToast('error', err.response?.data?.message || 'Failed to load employee rating details');
        }
      })
      .finally(() => setLoading(false));
  }, [selectedEmployeeId, year, addToast]);

  useEffect(() => {
    fetchRatingDetails();
  }, [fetchRatingDetails]);

  const handleDeleteMonthRating = async (monthNum: number) => {
    const empName = `${employee?.firstName || ''} ${employee?.lastName || ''}`.trim() || 'this employee';
    if (!confirm(`Are you sure you want to delete the rating for ${empName} (${MONTH_NAMES[(monthNum - 1) % 12]} ${year})? This action cannot be undone.`)) return;
    try {
      await api.delete(`/ratings/entry?employeeId=${selectedEmployeeId}&month=${monthNum}&year=${year}`);
      addToast('success', 'Monthly rating deleted successfully');
      fetchRatingDetails();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to delete rating');
    }
  };

  const handleDeleteAllYearRatings = async () => {
    const empName = `${employee?.firstName || ''} ${employee?.lastName || ''}`.trim() || 'this employee';
    if (!confirm(`Are you sure you want to delete ALL performance ratings for ${empName} in ${year}? This action cannot be undone.`)) return;
    try {
      await api.delete(`/ratings/employee/${selectedEmployeeId}?year=${year}`);
      addToast('success', `All ratings for ${year} deleted successfully`);
      fetchRatingDetails();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to delete ratings');
    }
  };

  // Update query params on change
  const handleSelectEmployee = (empId: string) => {
    setSearchParams({ employeeId: empId, year: String(year), period: periodType });
  };

  const getScoreColor = (val: number | null | undefined) => {
    if (val === null || val === undefined) return 'text-text-muted';
    if (val >= 9) return 'text-emerald-500';
    if (val >= 7.5) return 'text-blue-500';
    if (val >= 6) return 'text-amber-500';
    return 'text-rose-500';
  };

  const getScoreBg = (val: number | null | undefined) => {
    if (val === null || val === undefined) return 'bg-slate-500/10 border-slate-500/20';
    if (val >= 9) return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400';
    if (val >= 7.5) return 'bg-blue-500/15 border-blue-500/30 text-blue-400';
    if (val >= 6) return 'bg-amber-500/15 border-amber-500/30 text-amber-400';
    return 'bg-rose-500/15 border-rose-500/30 text-rose-400';
  };

  const employee = ratingData?.employee || {};
  const isDetailedView = ratingData?.isDetailedView ?? false;
  const canEdit = ratingData?.canEdit ?? isSuperAdminOrHR;

  // Active Month Data
  const activeMonthData = ratingData?.monthly?.find((m: any) => m.month === selectedMonth);
  // Active Quarter Data
  const activeQuarterData = ratingData?.quarterly?.find((q: any) => q.quarter === selectedQuarter);
  // Active Half Data
  const activeHalfData = ratingData?.halfYearly?.find((h: any) => h.half === selectedHalf);

  // Chart data for current criteria
  const getChartData = (criteriaAverages: Record<string, number> | null) => {
    if (!criteriaAverages) return [];
    return Object.entries(CRITERIA_META).map(([key, meta]) => ({
      name: meta.label.split(' ')[0],
      fullName: meta.label,
      score: criteriaAverages[key] || 0,
    }));
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* Top Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl bg-surface border border-border hover:bg-surface-hover text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            title="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-text-primary tracking-tight">
                Performance Rating Details
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-500/10 text-primary-500 border border-primary-500/20">
                10 Criteria Evaluation
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Comprehensive performance breakdown across Monthly, Quarterly, and Half-Yearly periods
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Year Selector */}
          <div className="flex items-center gap-1.5 bg-surface border border-border rounded-xl px-3 py-1.5 text-xs font-bold text-text-primary">
            <Calendar className="w-4 h-4 text-primary-500" />
            <select
              value={year}
              onChange={(e) => {
                const y = Number(e.target.value);
                setYear(y);
                setSearchParams({ employeeId: selectedEmployeeId, year: String(y), period: periodType });
              }}
              className="bg-transparent font-bold outline-none cursor-pointer"
            >
              {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                <option key={y} value={y} className="bg-surface text-text-primary">
                  {y} {ratingData?.cycleType === 'FISCAL' ? `(FY ${y}-${y + 1})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Print / Save Report Button */}
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-surface hover:bg-surface-hover border border-border text-text-primary rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-text-secondary" /> Print Report
          </button>

          {isSuperAdminOrHR && ratingData?.monthly?.some((m: any) => m.isRated) && (
            <button
              onClick={handleDeleteAllYearRatings}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              title={`Delete all ratings for ${year}`}
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete All {year} Ratings
            </button>
          )}
        </div>
      </div>

      {/* Employee Selector Bar (for Super Admin & Managers with Reportees) */}
      {(isSuperAdminOrHR || employeesList.length > 1) ? (
        <div className="p-3.5 rounded-2xl bg-surface border border-border flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-text-secondary">
            <User className="w-4 h-4 text-primary-500" />
            <span>
              {isSuperAdminOrHR ? 'Select Organization Employee:' : 'Select Team Reportee to Inspect:'}
            </span>
          </div>
          <div className="w-full sm:w-80">
            <SearchableEmployeeSelect
              employees={employeesList}
              value={selectedEmployeeId}
              onChange={handleSelectEmployee}
              placeholder="Search by name or employee code..."
            />
          </div>
        </div>
      ) : (
        <div className="px-4 py-2.5 rounded-xl bg-surface border border-border flex items-center gap-2 text-xs font-semibold text-text-muted">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Viewing Confidential Personal Performance Evaluation</span>
        </div>
      )}

      {accessDenied ? (
        <div className="p-12 text-center bg-surface border border-rose-200 dark:border-rose-900/50 rounded-2xl space-y-4">
          <ShieldCheck className="w-12 h-12 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-text-primary">Reporting Line Access Restricted</h3>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            Performance evaluations are strictly confidential. In accordance with organizational hierarchy, you are only permitted to view evaluations for yourself and your direct or indirect reportees.
          </p>
          <button
            onClick={() => {
              if (user?.employeeId) {
                setSearchParams({ employeeId: user.employeeId, year: String(year), period: periodType });
              } else {
                navigate('/ratings');
              }
            }}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
          >
            Return to My Performance
          </button>
        </div>
      ) : loading ? (
        <div className="py-24 text-center">
          <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-500 mx-auto" />
          <p className="text-xs text-text-muted mt-3">Loading performance evaluation metrics...</p>
        </div>
      ) : !ratingData ? (
        <div className="p-12 text-center bg-surface border border-border rounded-2xl space-y-3">
          <Trophy className="w-12 h-12 text-text-muted mx-auto opacity-40" />
          <h3 className="text-base font-bold text-text-primary">No Performance Records Available</h3>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            No rating records were found for this employee in {year}. Select a different employee or year to view evaluations.
          </p>
        </div>
      ) : (
        <>
          {/* Employee Profile & KPI Header Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-surface border border-border shadow-xs grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            {/* Col 1: Employee Identity */}
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 text-white font-black text-xl flex items-center justify-center shadow-md">
                {employee.firstName?.[0] || 'E'}
                {employee.lastName?.[0] || ''}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-text-primary truncate">
                  {employee.firstName} {employee.lastName}
                </h2>
                <div className="text-xs text-text-muted mt-0.5 space-y-0.5">
                  <p className="font-semibold text-text-secondary">
                    {employee.employeeCode || 'Emp'} • {employee.designation?.name || 'Executive'}
                  </p>
                  <p className="flex items-center gap-1 text-[11px]">
                    <Building2 className="w-3 h-3 text-text-muted" />
                    {employee.department?.name || 'General Department'}
                  </p>
                  {employee.reportingManager && (
                    <p className="text-[11px] text-text-muted">
                      Reports to: <strong className="text-text-secondary">{employee.reportingManager.firstName} {employee.reportingManager.lastName}</strong>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Col 2: Annual Performance Score Badge */}
            <div className="flex flex-col items-center md:items-start justify-center border-y md:border-y-0 md:border-x border-border py-4 md:py-0 md:px-6">
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block">
                Annual Evaluation Average ({year})
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className={`text-3xl font-black ${getScoreColor(ratingData.overallAverage)}`}>
                  {ratingData.overallAverage > 0 ? ratingData.overallAverage.toFixed(1) : '—'}
                </span>
                <span className="text-sm font-bold text-text-muted">/ 10</span>
                {ratingData.overallAverage > 0 && (
                  <div className="flex items-center text-amber-400 ml-1">
                    <Star className="w-4 h-4 fill-amber-400" />
                  </div>
                )}
              </div>
              <span className="text-xs font-semibold text-text-secondary mt-1">
                Based on {ratingData.monthsRated} month{ratingData.monthsRated !== 1 ? 's' : ''} rated in {year}
              </span>
            </div>

            {/* Col 3: Key Strengths & Growth Areas */}
            <div className="space-y-2 text-xs">
              {ratingData.bestCriterion ? (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase font-bold text-emerald-400 block">Top Strength</span>
                      <span className="font-bold text-text-primary text-[11px]">{ratingData.bestCriterion.label}</span>
                    </div>
                  </div>
                  <span className="font-mono font-black text-emerald-400 text-sm">
                    {ratingData.bestCriterion.score.toFixed(1)}
                  </span>
                </div>
              ) : null}

              {ratingData.weakestCriterion ? (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase font-bold text-amber-400 block">Development Area</span>
                      <span className="font-bold text-text-primary text-[11px]">{ratingData.weakestCriterion.label}</span>
                    </div>
                  </div>
                  <span className="font-mono font-black text-amber-400 text-sm">
                    {ratingData.weakestCriterion.score.toFixed(1)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              PERIOD FILTER TABS: Monthly | Quarterly | Half-Yearly | Annual
             ══════════════════════════════════════════════════════════════════════ */}
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-border pb-3">
            <div className="flex items-center gap-1.5 p-1 bg-surface-card border border-border rounded-xl">
              <button
                onClick={() => setPeriodType('monthly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  periodType === 'monthly'
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                Monthly Filter
              </button>
              <button
                onClick={() => setPeriodType('quarterly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  periodType === 'quarterly'
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                Quarterly Filter
              </button>
              <button
                onClick={() => setPeriodType('half_yearly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  periodType === 'half_yearly'
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                Half-Yearly Filter
              </button>
              <button
                onClick={() => setPeriodType('annual')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  periodType === 'annual'
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                Annual Summary
              </button>
            </div>

            {/* Quick Action Button for Admin / Manager */}
            {canEdit && (
              <button
                onClick={() =>
                  setEditRatingModal({
                    open: true,
                    employee,
                    month: selectedMonth,
                    year,
                  })
                }
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-primary-600 to-primary-700 hover:from-primary-500 hover:to-primary-600 text-white rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add / Edit Rating
              </button>
            )}
          </div>

          {/* ══════════════════════════════════════════════════════════════════════
              VIEW 1: MONTHLY FILTER VIEW
             ══════════════════════════════════════════════════════════════════════ */}
          {periodType === 'monthly' && (
            <div className="space-y-6">
              {/* 12-Month Selector Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                {ratingData.monthly?.map((m: any) => {
                  const isSelected = m.month === selectedMonth;
                  return (
                    <button
                      key={m.month}
                      onClick={() => setSelectedMonth(m.month)}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-between min-h-[64px] ${
                        isSelected
                          ? 'border-primary-500 bg-primary-500/10 shadow-xs ring-2 ring-primary-500/20'
                          : m.isRated
                          ? 'border-border bg-surface hover:border-border-hover'
                          : 'border-dashed border-border/70 bg-surface/50 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <span className="text-[11px] font-bold text-text-primary">
                        {m.monthName.slice(0, 3)}
                      </span>
                      {m.isRated ? (
                        <span className={`text-xs font-black mt-1 ${getScoreColor(m.averageScore)}`}>
                          ★ {m.averageScore.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-[10px] text-text-muted mt-1 font-medium">Unrated</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Month Breakdown Card */}
              {activeMonthData?.isRated ? (
                <div className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-6">
                  {/* Month Header Banner */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                    <div>
                      <span className="text-xs font-bold text-text-muted uppercase tracking-wider block">
                        Monthly Review Details
                      </span>
                      <h3 className="text-xl font-black text-text-primary mt-0.5">
                        {activeMonthData.monthName} {year}
                      </h3>
                      {activeMonthData.rater && (
                        <p className="text-xs text-text-muted mt-1">
                          Evaluated by: <strong className="text-text-secondary">{activeMonthData.rater.firstName} {activeMonthData.rater.lastName}</strong>
                          {activeMonthData.updatedAt && (
                            <span> • {new Date(activeMonthData.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className={`px-4 py-2 rounded-2xl border text-center ${getScoreBg(activeMonthData.averageScore)}`}>
                        <span className="text-[10px] font-bold uppercase tracking-wider block opacity-80">Monthly Score</span>
                        <span className="text-2xl font-black">{activeMonthData.averageScore.toFixed(1)} / 10</span>
                      </div>
                      {canEdit && (
                        <button
                          onClick={() =>
                            setEditRatingModal({
                              open: true,
                              employee,
                              month: selectedMonth,
                              year,
                            })
                          }
                          className="px-3.5 py-2 rounded-xl bg-surface-hover hover:bg-surface text-text-primary border border-border text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit Rating
                        </button>
                      )}
                      {isSuperAdminOrHR && (
                        <button
                          onClick={() => handleDeleteMonthRating(activeMonthData.month)}
                          className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                          title="Delete this month's rating"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 10 Criteria Detailed Grid (if Detailed View authorized) */}
                  {isDetailedView && activeMonthData.criteriaScores ? (
                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-2">
                        <Award className="w-4 h-4 text-primary-500" /> 10 Core Evaluation Criteria Scores
                      </h4>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {Object.entries(CRITERIA_META).map(([key, meta]) => {
                          const Icon = meta.icon;
                          const score = activeMonthData.criteriaScores[key] || 0;
                          return (
                            <div
                              key={key}
                              className="p-3.5 rounded-xl bg-surface-card border border-border flex items-start gap-3 justify-between"
                            >
                              <div className="flex items-start gap-2.5">
                                <div className="p-2 rounded-lg bg-surface border border-border text-primary-400 shrink-0 mt-0.5">
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div>
                                  <h5 className="text-xs font-bold text-text-primary">{meta.label}</h5>
                                  <p className="text-[10.5px] text-text-muted mt-0.5 leading-snug">{meta.desc}</p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <span className={`text-base font-mono font-black ${getScoreColor(score)}`}>
                                  {score.toFixed(1)}
                                </span>
                                <span className="text-[10px] text-text-muted block">/ 10</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Manager Feedback */}
                      {activeMonthData.feedback && (
                        <div className="p-4 rounded-xl bg-primary-500/5 border border-primary-500/15 space-y-1 mt-4">
                          <span className="text-[10px] font-bold text-primary-400 uppercase tracking-wider block">
                            Manager Comments & Qualitative Feedback
                          </span>
                          <p className="text-xs text-text-primary italic leading-relaxed">
                            "{activeMonthData.feedback}"
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-surface-card border border-border text-center space-y-1 text-xs text-text-muted">
                      <Info className="w-5 h-5 text-primary-400 mx-auto" />
                      <p className="font-semibold text-text-primary">Sanitized Employee Privacy View</p>
                      <p>Detailed criteria breakdown and manager notes are accessible to reporting managers and Super Admins only.</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-10 rounded-2xl bg-surface border border-dashed border-border text-center space-y-3">
                  <Clock className="w-10 h-10 text-text-muted mx-auto opacity-50" />
                  <h4 className="text-sm font-bold text-text-primary">
                    Rating Not Submitted for {MONTH_NAMES[selectedMonth - 1]} {year}
                  </h4>
                  <p className="text-xs text-text-muted max-w-sm mx-auto">
                    There are no recorded performance evaluation scores for this month.
                  </p>
                  {canEdit && (
                    <button
                      onClick={() =>
                        setEditRatingModal({
                          open: true,
                          employee,
                          month: selectedMonth,
                          year,
                        })
                      }
                      className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Evaluate {MONTH_NAMES[selectedMonth - 1]} Now
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════
              VIEW 2: QUARTERLY FILTER VIEW
             ══════════════════════════════════════════════════════════════════════ */}
          {periodType === 'quarterly' && (
            <div className="space-y-6">
              {/* Quarter Selector Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {ratingData.quarterly?.map((q: any) => {
                  const isSelected = q.quarter === selectedQuarter;
                  return (
                    <button
                      key={q.quarter}
                      onClick={() => setSelectedQuarter(q.quarter)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-primary-500 bg-primary-500/10 shadow-xs ring-2 ring-primary-500/20'
                          : 'border-border bg-surface hover:border-border-hover'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-bold text-text-muted uppercase tracking-wider block">
                          {q.quarter}
                        </span>
                        <h4 className="text-sm font-black text-text-primary mt-0.5">{q.label}</h4>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between">
                        <span className={`text-xl font-black ${getScoreColor(q.averageScore)}`}>
                          {q.averageScore > 0 ? q.averageScore.toFixed(1) : '—'}
                          <span className="text-xs text-text-muted font-normal ml-0.5">/ 10</span>
                        </span>
                        <span className="text-[10px] text-text-muted font-semibold">
                          {q.monthsRated}/3 Rated
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Quarter Detailed Card */}
              {activeQuarterData && (
                <div className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-6">
                  <div className="flex items-center justify-between pb-4 border-b border-border flex-wrap gap-4">
                    <div>
                      <span className="text-xs font-bold text-text-muted uppercase tracking-wider block">
                        Quarter Evaluation Breakdown
                      </span>
                      <h3 className="text-xl font-black text-text-primary mt-0.5">
                        {activeQuarterData.label} • {year}
                      </h3>
                      <p className="text-xs text-text-muted mt-1">
                        Average of {activeQuarterData.monthsRated} rated month(s) in this quarter
                      </p>
                    </div>

                    <div className={`px-5 py-2.5 rounded-2xl border text-center ${getScoreBg(activeQuarterData.averageScore)}`}>
                      <span className="text-[10px] font-bold uppercase tracking-wider block opacity-80">Quarter Average</span>
                      <span className="text-2xl font-black">{activeQuarterData.averageScore > 0 ? activeQuarterData.averageScore.toFixed(1) : '—'} / 10</span>
                    </div>
                  </div>

                  {/* 10 Criteria Quarterly Averages */}
                  {isDetailedView && activeQuarterData.criteriaAverages ? (
                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-text-muted uppercase tracking-wider">
                        10 Criteria Quarterly Aggregates
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {Object.entries(CRITERIA_META).map(([key, meta]) => {
                          const Icon = meta.icon;
                          const avg = activeQuarterData.criteriaAverages[key] || 0;
                          return (
                            <div key={key} className="p-3.5 rounded-xl bg-surface-card border border-border flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-surface border border-border text-primary-400">
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-text-primary">{meta.label}</span>
                              </div>
                              <span className={`text-base font-mono font-black ${getScoreColor(avg)}`}>
                                {avg > 0 ? avg.toFixed(1) : '—'}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Feedbacks in this quarter */}
                      {activeQuarterData.feedbacks?.length > 0 && (
                        <div className="p-4 rounded-xl bg-primary-500/5 border border-primary-500/15 space-y-2 mt-4">
                          <span className="text-[10px] font-bold text-primary-400 uppercase tracking-wider block">
                            Manager Feedback Recorded During This Quarter
                          </span>
                          <ul className="space-y-1.5 text-xs text-text-primary italic">
                            {activeQuarterData.feedbacks.map((fb: string, idx: number) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span>•</span> <span>"{fb}"</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════
              VIEW 3: HALF-YEARLY FILTER VIEW
             ══════════════════════════════════════════════════════════════════════ */}
          {periodType === 'half_yearly' && (
            <div className="space-y-6">
              {/* Half-Year Selector Tabs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {ratingData.halfYearly?.map((h: any) => {
                  const isSelected = h.half === selectedHalf;
                  return (
                    <button
                      key={h.half}
                      onClick={() => setSelectedHalf(h.half)}
                      className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'border-primary-500 bg-primary-500/10 shadow-xs ring-2 ring-primary-500/20'
                          : 'border-border bg-surface hover:border-border-hover'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-bold text-text-muted uppercase tracking-wider block">
                          {h.half}
                        </span>
                        <h4 className="text-base font-black text-text-primary mt-0.5">{h.label}</h4>
                        <span className="text-xs text-text-muted mt-1 block">
                          {h.monthsRated} / 6 Months Evaluated
                        </span>
                      </div>

                      <div className={`px-4 py-2 rounded-2xl border text-center ${getScoreBg(h.averageScore)}`}>
                        <span className="text-[10px] font-bold uppercase tracking-wider block opacity-80">Half Average</span>
                        <span className="text-2xl font-black">{h.averageScore > 0 ? h.averageScore.toFixed(1) : '—'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Half Detailed Card */}
              {activeHalfData && (
                <div className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-6">
                  <div className="flex items-center justify-between pb-4 border-b border-border flex-wrap gap-4">
                    <div>
                      <span className="text-xs font-bold text-text-muted uppercase tracking-wider block">
                        Half-Year Performance Aggregation
                      </span>
                      <h3 className="text-xl font-black text-text-primary mt-0.5">
                        {activeHalfData.label} • {year}
                      </h3>
                      <p className="text-xs text-text-muted mt-1">
                        Average calculated across {activeHalfData.monthsRated} rated months
                      </p>
                    </div>

                    <div className={`px-5 py-2.5 rounded-2xl border text-center ${getScoreBg(activeHalfData.averageScore)}`}>
                      <span className="text-[10px] font-bold uppercase tracking-wider block opacity-80">Average</span>
                      <span className="text-2xl font-black">{activeHalfData.averageScore > 0 ? activeHalfData.averageScore.toFixed(1) : '—'} / 10</span>
                    </div>
                  </div>

                  {isDetailedView && activeHalfData.criteriaAverages ? (
                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-text-muted uppercase tracking-wider">
                        10 Evaluation Criteria Scores for {activeHalfData.half}
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {Object.entries(CRITERIA_META).map(([key, meta]) => {
                          const Icon = meta.icon;
                          const avg = activeHalfData.criteriaAverages[key] || 0;
                          return (
                            <div key={key} className="p-3.5 rounded-xl bg-surface-card border border-border flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-surface border border-border text-primary-400">
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-text-primary">{meta.label}</span>
                              </div>
                              <span className={`text-base font-mono font-black ${getScoreColor(avg)}`}>
                                {avg > 0 ? avg.toFixed(1) : '—'}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {activeHalfData.feedbacks?.length > 0 && (
                        <div className="p-4 rounded-xl bg-primary-500/5 border border-primary-500/15 space-y-2 mt-4">
                          <span className="text-[10px] font-bold text-primary-400 uppercase tracking-wider block">
                            Manager Feedback Recorded During {activeHalfData.half}
                          </span>
                          <ul className="space-y-1.5 text-xs text-text-primary italic">
                            {activeHalfData.feedbacks.map((fb: string, idx: number) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span>•</span> <span>"{fb}"</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════════
              VIEW 4: ANNUAL SUMMARY & RADAR/BAR CHARTS
             ══════════════════════════════════════════════════════════════════════ */}
          {periodType === 'annual' && (
            <div className="space-y-6">
              {/* Annual 10 Criteria Chart */}
              {isDetailedView && ratingData.criteriaAverages && (
                <div className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-4">
                  <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    Annual 10-Criteria Performance Distribution ({year})
                  </h3>

                  <div className="h-64 sm:h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getChartData(ratingData.criteriaAverages)} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                        <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} interval={0} angle={-25} textAnchor="end" />
                        <YAxis domain={[0, 10]} stroke="#94a3b8" fontSize={11} />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#f8fafc' }}
                          formatter={(value: any) => [`${value} / 10`, 'Average Score']}
                        />
                        <Bar dataKey="score" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Monthly Progression Ledger Table */}
              <div className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-4">
                <h3 className="text-sm font-bold text-text-primary">
                  Month-by-Month Evaluation History ({year})
                </h3>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-border text-text-muted uppercase text-[10px] font-bold">
                        <th className="py-2.5 px-3">Month</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Score</th>
                        {isDetailedView && <th className="py-2.5 px-3">Evaluator</th>}
                        {isDetailedView && <th className="py-2.5 px-3">Feedback</th>}
                        {canEdit && <th className="py-2.5 px-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {ratingData.monthly?.map((m: any) => (
                        <tr key={m.month} className="hover:bg-surface-hover/50 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-text-primary">{m.monthName}</td>
                          <td className="py-2.5 px-3">
                            {m.isRated ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold">
                                Completed
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-500/15 border border-slate-500/30 text-text-muted text-[10px] font-medium">
                                Unrated
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">
                            {m.isRated ? (
                              <span className={getScoreColor(m.averageScore)}>
                                {m.averageScore.toFixed(1)} / 10
                              </span>
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                          {isDetailedView && (
                            <td className="py-2.5 px-3 text-text-secondary">
                              {m.rater ? `${m.rater.firstName} ${m.rater.lastName}` : '—'}
                            </td>
                          )}
                          {isDetailedView && (
                            <td className="py-2.5 px-3 text-text-muted italic max-w-xs truncate">
                              {m.feedback ? `"${m.feedback}"` : '—'}
                            </td>
                          )}
                          {canEdit && (
                            <td className="py-2.5 px-3 text-right">
                              <button
                                onClick={() =>
                                  setEditRatingModal({
                                    open: true,
                                    employee,
                                    month: m.month,
                                    year,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-surface hover:bg-slate-700 text-text-primary border border-border text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                {m.isRated ? 'Edit' : 'Rate'}
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit / Submit Rating Modal */}
      {editRatingModal.open && (
        <SubmitRatingModal
          employee={editRatingModal.employee}
          month={editRatingModal.month}
          year={editRatingModal.year}
          onClose={() => setEditRatingModal({ open: false, employee: null, month: 1, year })}
          onSuccess={() => {
            setEditRatingModal({ open: false, employee: null, month: 1, year });
            fetchRatingDetails();
          }}
        />
      )}
    </div>
  );
}
