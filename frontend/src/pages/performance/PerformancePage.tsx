import { useEffect, useState, useCallback } from 'react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import {
  Target, Award, Plus, CheckCircle, TrendingUp, Users,
  BarChart2, AlertCircle, Edit3, X, Zap, Star,
  Calendar, RotateCcw
} from 'lucide-react';

type Tab = 'my-performance' | 'team' | 'cycles' | 'analytics';

export default function PerformancePage() {
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const isManager = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager' || r.name === 'Manager');
  const [tab, setTab] = useState<Tab>('my-performance');
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [showNewCycle, setShowNewCycle] = useState(false);

  const tabs = [
    { key: 'my-performance' as const, label: 'My Performance', icon: Target },
    ...(isManager ? [{ key: 'team' as const, label: 'Team', icon: Users }] : []),
    ...(isHR ? [{ key: 'cycles' as const, label: 'Appraisal Cycles', icon: Calendar }] : []),
    ...(isManager ? [{ key: 'analytics' as const, label: 'Analytics', icon: BarChart2 }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Performance & OKRs</h1>
          <p className="text-sm text-text-muted mt-1">Track goals, appraisals, and team performance</p>
        </div>
        <div className="flex gap-2">
          {(tab === 'my-performance' || tab === 'team') && (
            <button onClick={() => setShowNewGoal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium shadow-md transition-colors">
              <Plus size={16} /> New Goal
            </button>
          )}
          {tab === 'cycles' && isHR && (
            <button onClick={() => setShowNewCycle(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium shadow-md transition-colors">
              <Plus size={16} /> New Cycle
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1 overflow-x-auto">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              tab === key ? 'bg-primary-600 text-white shadow' : 'text-text-secondary hover:bg-surface-hover'
            }`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {tab === 'my-performance' && <MyPerformanceTab onGoalCreated={() => setShowNewGoal(true)} />}
      {tab === 'team' && <TeamTab />}
      {tab === 'cycles' && <CyclesTab />}
      {tab === 'analytics' && <AnalyticsTab />}

      {showNewGoal && (
        <CreateGoalModal
          isTeam={tab === 'team'}
          onClose={() => setShowNewGoal(false)}
          onCreated={() => { setShowNewGoal(false); window.location.reload(); }}
        />
      )}
      {showNewCycle && (
        <CreateCycleModal
          onClose={() => setShowNewCycle(false)}
          onCreated={() => { setShowNewCycle(false); window.location.reload(); }}
        />
      )}
    </div>
  );
}

// ─── MY PERFORMANCE TAB ─────────────────────────────────────────────

function MyPerformanceTab({ onGoalCreated }: { onGoalCreated: () => void }) {
  const [goals, setGoals] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [progressGoal, setProgressGoal] = useState<any>(null);
  const [selfReview, setSelfReview] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [g, r] = await Promise.all([
        api.get('/performance/goals'),
        api.get('/performance/reviews/my'),
      ]);
      setGoals(g.data.data);
      setReviews(r.data.data);
      // Find open review for self-appraisal
      const open = r.data.data.find((rv: any) => rv.status === 'DRAFT' || rv.status === 'SELF_ASSESSMENT');
      setSelfReview(open || null);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;

  const completed = goals.filter(g => g.status === 'COMPLETED').length;
  const inProgress = goals.filter(g => g.status === 'IN_PROGRESS').length;
  const overdue = goals.filter(g => g.status !== 'COMPLETED' && g.dueDate && new Date(g.dueDate) < new Date()).length;

  const finalized = reviews.find(r => r.status === 'FINALIZED');

  return (
    <div className="space-y-6">
      {/* OKR Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatMini icon={Target} label="Total Goals" value={goals.length} color="primary" />
        <StatMini icon={CheckCircle} label="Completed" value={completed} color="green" />
        <StatMini icon={TrendingUp} label="In Progress" value={inProgress} color="blue" />
        <StatMini icon={AlertCircle} label="Overdue" value={overdue} color="red" />
      </div>

      {/* Finalized Appraisal Banner */}
      {finalized && (
        <div className="bg-gradient-to-r from-primary-600/20 to-purple-600/20 border border-primary-500/30 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase text-primary-400 tracking-wider mb-1">Appraisal Result</div>
              <h3 className="font-bold text-text-primary text-lg">
                {finalized.cycle} Review — {new Date(finalized.periodStart).toLocaleDateString()} – {new Date(finalized.periodEnd).toLocaleDateString()}
              </h3>
              {finalized.hrComments && <p className="text-sm text-text-secondary mt-1">{finalized.hrComments}</p>}
            </div>
            <div className="text-center">
              <div className="text-4xl font-black text-primary-400">{finalized.finalRating}</div>
              <div className="text-xs text-text-muted">/ 5.0</div>
              <StarRating rating={finalized.finalRating} size="sm" />
            </div>
          </div>
        </div>
      )}

      {/* Self-Appraisal Card */}
      {selfReview && (
        <SelfAppraisalCard review={selfReview} onSubmitted={load} />
      )}

      {/* Goals Section */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-text-primary">My Goals</h2>
        <button onClick={onGoalCreated} className="text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1">
          <Plus size={12} /> Add Goal
        </button>
      </div>

      {goals.length === 0 ? (
        <EmptyState icon={Target} text="No goals yet. Click 'New Goal' to get started." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {goals.map(goal => (
            <GoalCard key={goal.id} goal={goal} onUpdate={() => setProgressGoal(goal)} />
          ))}
        </div>
      )}

      {progressGoal && (
        <UpdateProgressModal goal={progressGoal} onClose={() => setProgressGoal(null)} onUpdated={() => { setProgressGoal(null); load(); }} />
      )}
    </div>
  );
}

// ─── SELF APPRAISAL CARD ─────────────────────────────────────────────

function SelfAppraisalCard({ review, onSubmitted }: { review: any, onSubmitted: () => void }) {
  const [selfRating, setSelfRating] = useState<number>(review.selfRating || 0);
  const [selfComments, setSelfComments] = useState(review.selfComments || '');
  const [saving, setSaving] = useState(false);
  const submitted = review.status === 'SELF_ASSESSMENT';

  const handleSubmit = async () => {
    if (!selfRating) return alert('Please select a rating');
    setSaving(true);
    try {
      await api.patch(`/performance/reviews/${review.id}/self`, { selfRating, selfComments });
      onSubmitted();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to submit');
    }
    setSaving(false);
  };

  return (
    <div className="bg-surface-card border border-amber-500/30 rounded-xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <div className="p-1.5 rounded-lg bg-amber-500/10">
          <Award size={16} className="text-amber-400" />
        </div>
        <div>
          <h3 className="font-bold text-text-primary text-sm">Self Appraisal Open</h3>
          <p className="text-xs text-text-muted">{review.cycle} — {new Date(review.periodStart).toLocaleDateString()} to {new Date(review.periodEnd).toLocaleDateString()}</p>
        </div>
        {submitted && <span className="ml-auto px-2 py-0.5 text-[10px] bg-green-500/15 text-green-400 rounded-full font-bold">SUBMITTED</span>}
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-text-secondary mb-2">Your Self Rating</label>
        <div className="flex gap-1">
          {[1,2,3,4,5].map(n => (
            <button key={n} onClick={() => setSelfRating(n)}
              className={`text-2xl transition-transform hover:scale-110 ${n <= selfRating ? 'text-amber-400' : 'text-text-muted/30'}`}>★</button>
          ))}
          {selfRating > 0 && <span className="ml-2 text-sm font-medium text-text-secondary self-center">{selfRating}/5</span>}
        </div>
      </div>

      <div className="mb-4">
        <label className="block text-xs font-medium text-text-secondary mb-1">Self Comments</label>
        <textarea value={selfComments} onChange={e => setSelfComments(e.target.value)} rows={3}
          placeholder="Describe your achievements, challenges, and areas for growth..."
          className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
      </div>

      <button onClick={handleSubmit} disabled={saving}
        className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-50">
        {saving ? 'Submitting...' : submitted ? 'Update Self Appraisal' : 'Submit Self Appraisal'}
      </button>
    </div>
  );
}

// ─── TEAM TAB ────────────────────────────────────────────────────────

function TeamTab() {
  const [goals, setGoals] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [managerReviewTarget, setManagerReviewTarget] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [g, r] = await Promise.all([
        api.get('/performance/goals'),
        api.get('/performance/reviews'),
      ]);
      setGoals(g.data.data);
      setReviews(r.data.data);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;

  // Group goals by employee
  const byEmployee: Record<string, { info: any, goals: any[] }> = {};
  for (const g of goals) {
    if (!byEmployee[g.employeeId]) byEmployee[g.employeeId] = { info: g.employee, goals: [] };
    byEmployee[g.employeeId].goals.push(g);
  }

  return (
    <div className="space-y-4">
      {Object.keys(byEmployee).length === 0 ? (
        <EmptyState icon={Users} text="No team goals found. Assign goals to team members using 'New Goal'." />
      ) : (
        Object.entries(byEmployee).map(([empId, { info, goals: empGoals }]) => {
          const completed = empGoals.filter(g => g.status === 'COMPLETED').length;
          const pct = empGoals.length > 0 ? Math.round((completed / empGoals.length) * 100) : 0;
          const review = reviews.find(r => r.employeeId === empId);

          return (
            <div key={empId} className="bg-surface-card border border-border rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-primary-600 flex items-center justify-center text-white text-sm font-bold">
                    {info?.firstName?.[0]}{info?.lastName?.[0]}
                  </div>
                  <div>
                    <div className="font-bold text-text-primary text-sm">{info?.firstName} {info?.lastName}</div>
                    <div className="text-xs text-text-muted">{info?.designation?.name || 'Employee'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-sm font-bold text-text-primary">{pct}%</div>
                    <div className="text-xs text-text-muted">Goals done</div>
                  </div>
                  {review && review.status !== 'FINALIZED' && (
                    <button onClick={() => setManagerReviewTarget(review)}
                      className="px-3 py-1.5 bg-primary-600 text-white text-xs font-medium rounded-lg hover:bg-primary-500 transition-colors">
                      Review
                    </button>
                  )}
                  {review?.status === 'FINALIZED' && (
                    <span className="px-3 py-1.5 bg-green-500/15 text-green-400 text-xs font-bold rounded-lg">Finalized ✓</span>
                  )}
                </div>
              </div>

              {/* Progress bar */}
              <div className="h-1.5 bg-surface-light rounded-full mb-4 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-primary-600 to-primary-400 transition-all duration-500"
                  style={{ width: `${pct}%` }} />
              </div>

              {/* Goal chips */}
              <div className="flex flex-wrap gap-2">
                {empGoals.map(g => (
                  <span key={g.id} className={`px-2.5 py-1 text-xs rounded-full border font-medium ${
                    g.status === 'COMPLETED' ? 'bg-green-500/10 border-green-500/20 text-green-500' :
                    g.status === 'IN_PROGRESS' ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' :
                    'bg-surface border-border text-text-muted'
                  }`}>
                    {g.title}
                  </span>
                ))}
              </div>
            </div>
          );
        })
      )}

      {managerReviewTarget && (
        <ManagerReviewModal review={managerReviewTarget} onClose={() => setManagerReviewTarget(null)} onSubmitted={() => { setManagerReviewTarget(null); load(); }} />
      )}
    </div>
  );
}

// ─── APPRAISAL CYCLES TAB ────────────────────────────────────────────

function CyclesTab() {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [finalizeTarget, setFinalizeTarget] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/performance/reviews');
      setReviews(data.data);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;

  // Group by cycle + periodStart
  const cycleGroups: Record<string, { cycle: string, periodStart: string, periodEnd: string, reviews: any[] }> = {};
  for (const r of reviews) {
    const key = `${r.cycle}_${r.periodStart}`;
    if (!cycleGroups[key]) cycleGroups[key] = { cycle: r.cycle, periodStart: r.periodStart, periodEnd: r.periodEnd, reviews: [] };
    cycleGroups[key].reviews.push(r);
  }

  return (
    <div className="space-y-4">
      {Object.keys(cycleGroups).length === 0 ? (
        <EmptyState icon={Calendar} text="No appraisal cycles found. Click 'New Cycle' to create one." />
      ) : (
        Object.entries(cycleGroups).map(([key, group]) => {
          const total = group.reviews.length;
          const selfDone = group.reviews.filter(r => r.status !== 'DRAFT').length;
          const managerDone = group.reviews.filter(r => r.status === 'MANAGER_REVIEW' || r.status === 'HR_REVIEW' || r.status === 'FINALIZED').length;
          const finalized = group.reviews.filter(r => r.status === 'FINALIZED').length;
          const allManagerDone = managerDone === total;

          return (
            <div key={key} className="bg-surface-card border border-border rounded-xl p-5">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold text-text-primary">{group.cycle} Appraisal Cycle</h3>
                    {finalized === total && total > 0
                      ? <span className="px-2 py-0.5 text-[10px] bg-green-500/15 text-green-400 rounded-full font-bold">FINALIZED</span>
                      : <span className="px-2 py-0.5 text-[10px] bg-amber-500/15 text-amber-400 rounded-full font-bold">IN PROGRESS</span>
                    }
                  </div>
                  <p className="text-xs text-text-muted">
                    {new Date(group.periodStart).toLocaleDateString()} – {new Date(group.periodEnd).toLocaleDateString()} · {total} employees
                  </p>
                </div>
                {allManagerDone && finalized < total && (
                  <button onClick={() => setFinalizeTarget(group)}
                    className="px-3 py-1.5 bg-green-600 hover:bg-green-500 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1">
                    <Zap size={12} /> Finalize All
                  </button>
                )}
              </div>

              {/* Progress stats */}
              <div className="grid grid-cols-3 gap-3 mb-4 text-center">
            {[{ label: 'Self Done', value: selfDone, total },
              { label: 'Manager Done', value: managerDone, total },
              { label: 'Finalized', value: finalized, total },
            ].map(stat => (
                  <div key={stat.label} className="bg-surface border border-border rounded-lg p-2">
                    <div className="text-lg font-bold text-text-primary">{stat.value}<span className="text-xs text-text-muted">/{stat.total}</span></div>
                    <div className="text-[10px] text-text-muted">{stat.label}</div>
                    <div className="h-1 bg-surface-light rounded-full mt-1 overflow-hidden">
                      <div className="h-full bg-primary-500 rounded-full" style={{ width: `${stat.total > 0 ? (stat.value / stat.total) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Individual review status */}
              <div className="flex flex-wrap gap-1.5">
                {group.reviews.map(r => (
                  <div key={r.id} title={`${r.employee?.firstName} ${r.employee?.lastName}`}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border ${
                      r.status === 'FINALIZED' ? 'bg-green-500/10 border-green-500/20 text-green-400' :
                      r.status === 'MANAGER_REVIEW' ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' :
                      r.status === 'HR_REVIEW' ? 'bg-purple-500/10 border-purple-500/20 text-purple-400' :
                      r.status === 'SELF_ASSESSMENT' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' :
                      'bg-surface border-border text-text-muted'
                    }`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    {r.employee?.firstName} {r.employee?.lastName?.charAt(0)}.
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}

      {finalizeTarget && (
        <FinalizeAllModal cycleGroup={finalizeTarget} onClose={() => setFinalizeTarget(null)} onDone={() => { setFinalizeTarget(null); load(); }} />
      )}
    </div>
  );
}

// ─── ANALYTICS TAB ──────────────────────────────────────────────────

function AnalyticsTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/performance/analytics').then(r => setData(r.data.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;
  if (!data) return <EmptyState icon={BarChart2} text="Could not load analytics." />;

  const { summary, ratingDistribution, topPerformers, departmentBreakdown } = data;
  const maxRatingCount = Math.max(...(ratingDistribution?.map((r: any) => r.count) || [1]), 1);

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatMini icon={Users} label="Active Employees" value={summary.totalEmployees} color="primary" />
        <StatMini icon={Star} label="Avg Rating" value={summary.avgRating > 0 ? `${summary.avgRating}/5` : 'N/A'} color="amber" />
        <StatMini icon={AlertCircle} label="Reviews Pending" value={summary.reviewsPending} color="red" />
        <StatMini icon={Target} label="Goal Completion" value={`${summary.goalCompletionRate}%`} color="green" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rating Distribution */}
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="font-bold text-text-primary mb-4">Rating Distribution</h3>
          {ratingDistribution?.every((r: any) => r.count === 0) ? (
            <div className="text-center py-8 text-text-muted text-sm">No finalized reviews yet</div>
          ) : (
            <div className="space-y-3">
              {[5, 4, 3, 2, 1].map((star: number) => {
                const rd = ratingDistribution?.find((r: any) => r.star === star);
                const count = rd?.count || 0;
                const pct = (count / maxRatingCount) * 100;
                return (
                  <div key={star} className="flex items-center gap-3">
                    <div className="flex items-center gap-0.5 w-16 shrink-0">
                      <span className="text-sm text-amber-400">{'★'.repeat(star)}</span>
                    </div>
                    <div className="flex-1 h-2 bg-surface-light rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-amber-400 transition-all duration-700"
                        style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-text-muted w-6 text-right">{count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Performers */}
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="font-bold text-text-primary mb-4">Top Performers</h3>
          {topPerformers?.length === 0 ? (
            <div className="text-center py-8 text-text-muted text-sm">No finalized appraisals yet</div>
          ) : (
            <div className="space-y-3">
              {topPerformers?.map((emp: any, i: number) => (
                <div key={i} className="flex items-center gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${
                    i === 0 ? 'bg-amber-400 text-black' : i === 1 ? 'bg-gray-300 text-black' : i === 2 ? 'bg-amber-700 text-white' : 'bg-surface text-text-muted border border-border'
                  }`}>{i + 1}</div>
                  <div className="flex-1">
                    <div className="text-sm font-medium text-text-primary">{emp.name}</div>
                    <div className="text-xs text-text-muted">{emp.designation?.name || emp.department?.name || '—'}</div>
                  </div>
                  <div className="flex items-center gap-1 text-amber-400">
                    <span className="text-sm font-bold">{emp.rating}</span>
                    <span className="text-xs">★</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Department Breakdown */}
      {departmentBreakdown?.length > 0 && (
        <div className="bg-surface-card border border-border rounded-xl p-5">
          <h3 className="font-bold text-text-primary mb-4">Department Breakdown</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  {['Department', 'Employees Reviewed', 'Avg Rating'].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-xs font-medium text-text-muted uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {departmentBreakdown.map((d: any, i: number) => (
                  <tr key={i} className="border-b border-border hover:bg-surface-hover">
                    <td className="px-3 py-2 font-medium text-text-primary">{d.department}</td>
                    <td className="px-3 py-2 text-text-secondary">{d.employees}</td>
                    <td className="px-3 py-2">
                      {d.avgRating > 0 ? (
                        <span className="flex items-center gap-1 text-amber-400 font-bold">
                          {d.avgRating} <span className="text-xs">★</span>
                        </span>
                      ) : '—'}
                    </td>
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

// ─── GOAL CARD ──────────────────────────────────────────────────────

function GoalCard({ goal, onUpdate }: { goal: any, onUpdate: () => void }) {
  const pct = goal.targetValue && goal.achievedValue
    ? Math.min(100, Math.round((parseFloat(goal.achievedValue) / parseFloat(goal.targetValue)) * 100))
    : 0;

  const isOverdue = goal.status !== 'COMPLETED' && goal.dueDate && new Date(goal.dueDate) < new Date();

  return (
    <div className={`bg-surface-card border rounded-xl p-5 flex flex-col gap-3 transition-colors hover:border-primary-500/40 ${isOverdue ? 'border-red-500/30' : 'border-border'}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold text-text-primary text-sm leading-snug">{goal.title}</h3>
        <StatusBadge status={goal.status} />
      </div>

      {goal.description && <p className="text-xs text-text-muted line-clamp-2">{goal.description}</p>}

      {/* Progress bar */}
      {goal.targetValue && (
        <div>
          <div className="flex justify-between text-xs text-text-muted mb-1">
            <span>Progress</span>
            <span>{goal.achievedValue || 0} / {goal.targetValue}</span>
          </div>
          <div className="h-2 bg-surface-light rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-700 ${pct >= 100 ? 'bg-green-500' : pct >= 60 ? 'bg-primary-500' : pct >= 30 ? 'bg-amber-500' : 'bg-red-500'}`}
              style={{ width: `${pct}%` }} />
          </div>
          <div className="text-right text-xs text-text-muted mt-0.5">{pct}%</div>
        </div>
      )}

      <div className="flex items-center justify-between mt-auto pt-2 border-t border-border">
        {goal.dueDate ? (
          <span className={`text-xs ${isOverdue ? 'text-red-400 font-medium' : 'text-text-muted'}`}>
            {isOverdue ? '⚠ ' : ''}Due {new Date(goal.dueDate).toLocaleDateString()}
          </span>
        ) : <span />}
        <button onClick={onUpdate}
          className="flex items-center gap-1 text-xs text-primary-400 hover:text-primary-300 font-medium transition-colors">
          <Edit3 size={12} /> Update
        </button>
      </div>
    </div>
  );
}

// ─── MODALS ─────────────────────────────────────────────────────────

function UpdateProgressModal({ goal, onClose, onUpdated }: { goal: any, onClose: () => void, onUpdated: () => void }) {
  const [achievedValue, setAchievedValue] = useState(goal.achievedValue || '');
  const [status, setStatus] = useState(goal.status || 'IN_PROGRESS');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.patch(`/performance/goals/${goal.id}/progress`, { achievedValue, status });
      onUpdated();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
    setSaving(false);
  };

  return (
    <Modal title={`Update: ${goal.title}`} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Achieved Value (Target: {goal.targetValue || 'N/A'})</label>
          <input type="text" value={achievedValue} onChange={e => setAchievedValue(e.target.value)}
            className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
            placeholder="e.g. 80, ₹90,000" />
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Status</label>
          <select value={status} onChange={e => setStatus(e.target.value)}
            className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
            <option value="NOT_STARTED">Not Started</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
        <ModalFooter onClose={onClose} onSave={handleSave} saving={saving} saveLabel="Save Progress" />
      </div>
    </Modal>
  );
}

function ManagerReviewModal({ review, onClose, onSubmitted }: { review: any, onClose: () => void, onSubmitted: () => void }) {
  const [managerRating, setManagerRating] = useState<number>(review.managerRating || 0);
  const [managerComments, setManagerComments] = useState(review.managerComments || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!managerRating) return alert('Please select a rating');
    setSaving(true);
    try {
      await api.patch(`/performance/reviews/${review.id}/manager`, { managerRating, managerComments });
      onSubmitted();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
    setSaving(false);
  };

  return (
    <Modal title={`Manager Review: ${review.employee?.firstName} ${review.employee?.lastName}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="bg-surface border border-border rounded-lg p-3 text-xs text-text-secondary space-y-1">
          <div>Period: {new Date(review.periodStart).toLocaleDateString()} – {new Date(review.periodEnd).toLocaleDateString()}</div>
          {review.selfRating && <div>Self Rating: {review.selfRating}/5</div>}
          {review.selfComments && <div>Self Comments: "{review.selfComments}"</div>}
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-2">Your Rating for this Employee</label>
          <div className="flex gap-1">
            {[1,2,3,4,5].map(n => (
              <button key={n} onClick={() => setManagerRating(n)}
                className={`text-2xl transition-transform hover:scale-110 ${n <= managerRating ? 'text-amber-400' : 'text-text-muted/30'}`}>★</button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Manager Comments</label>
          <textarea value={managerComments} onChange={e => setManagerComments(e.target.value)} rows={4}
            placeholder="Share your feedback on performance, strengths, and areas to improve..."
            className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
        </div>
        <ModalFooter onClose={onClose} onSave={handleSubmit} saving={saving} saveLabel="Submit Review" />
      </div>
    </Modal>
  );
}

function CreateGoalModal({ isTeam, onClose, onCreated }: { isTeam: boolean, onClose: () => void, onCreated: () => void }) {
  const [form, setForm] = useState({ employeeId: '', title: '', description: '', targetValue: '', dueDate: '', weightage: '' });
  const [employees, setEmployees] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isTeam) {
      api.get('/employees?pageSize=200').then(r => setEmployees(r.data.data)).catch(() => {});
    } else {
      api.get('/auth/me').then(r => setForm(p => ({ ...p, employeeId: r.data.data.employee?.id }))).catch(() => {});
    }
  }, [isTeam]);

  const handleSave = async () => {
    if (!form.title) return alert('Title is required');
    if (!form.employeeId) return alert('Employee is required');
    setSaving(true);
    try {
      await api.post('/performance/goals', {
        ...form,
        weightage: form.weightage ? parseFloat(form.weightage) : undefined,
      });
      onCreated();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
    setSaving(false);
  };

  return (
    <Modal title={isTeam ? 'Assign Goal to Team Member' : 'Add My Goal'} onClose={onClose}>
      <div className="space-y-4">
        {isTeam && (
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Employee *</label>
            <select value={form.employeeId} onChange={e => setForm({...form, employeeId: e.target.value})}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
              <option value="">Select Employee</option>
              {employees.map(e => <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Goal Title *</label>
          <input type="text" value={form.title} onChange={e => setForm({...form, title: e.target.value})}
            placeholder="e.g. Increase sales by 20%" className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Target Value</label>
            <input type="text" value={form.targetValue} onChange={e => setForm({...form, targetValue: e.target.value})}
              placeholder="e.g. 100 or ₹50,000" className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Due Date</label>
            <input type="date" value={form.dueDate} onChange={e => setForm({...form, dueDate: e.target.value})}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Description</label>
          <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={3}
            className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
        </div>
        <ModalFooter onClose={onClose} onSave={handleSave} saving={saving} saveLabel="Create Goal" />
      </div>
    </Modal>
  );
}

function CreateCycleModal({ onClose, onCreated }: { onClose: () => void, onCreated: () => void }) {
  const [form, setForm] = useState({ cycle: 'ANNUAL', periodStart: '', periodEnd: '' });
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!form.periodStart || !form.periodEnd) return alert('Period dates are required');
    setSaving(true);
    try {
      const { data } = await api.post('/performance/reviews/bulk-create', form);
      alert(`Cycle created! ${data.data.created} reviews generated, ${data.data.skipped} skipped (already exist).`);
      onCreated();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
    setSaving(false);
  };

  return (
    <Modal title="Create Appraisal Cycle" onClose={onClose}>
      <div className="space-y-4">
        <div className="bg-primary-500/10 border border-primary-500/20 rounded-lg p-3 text-xs text-primary-300">
          This will automatically generate performance review records for <strong>all active employees</strong> in this cycle.
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Cycle Type</label>
          <select value={form.cycle} onChange={e => setForm({...form, cycle: e.target.value})}
            className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
            <option value="ANNUAL">Annual</option>
            <option value="HALF_YEARLY">Half-Yearly</option>
            <option value="QUARTERLY">Quarterly</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Period Start *</label>
            <input type="date" value={form.periodStart} onChange={e => setForm({...form, periodStart: e.target.value})}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Period End *</label>
            <input type="date" value={form.periodEnd} onChange={e => setForm({...form, periodEnd: e.target.value})}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
        </div>
        <ModalFooter onClose={onClose} onSave={handleCreate} saving={saving} saveLabel="Create Cycle & Generate Reviews" />
      </div>
    </Modal>
  );
}

function FinalizeAllModal({ cycleGroup, onClose, onDone }: { cycleGroup: any, onClose: () => void, onDone: () => void }) {
  const [finalRating, setFinalRating] = useState<number>(0);
  const [hrComments, setHrComments] = useState('');
  const [saving, setSaving] = useState(false);

  const handleFinalize = async () => {
    setSaving(true);
    try {
      const pending = cycleGroup.reviews.filter((r: any) => r.status !== 'FINALIZED');
      for (const r of pending) {
        const rating = finalRating || r.managerRating || r.selfRating || 3;
        await api.post(`/performance/reviews/${r.id}/finalize`, { finalRating: rating, hrComments });
      }
      onDone();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
    setSaving(false);
  };

  return (
    <Modal title={`Finalize ${cycleGroup.cycle} Cycle`} onClose={onClose}>
      <div className="space-y-4">
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-xs text-amber-300">
          ⚠ This will finalize {cycleGroup.reviews.filter((r: any) => r.status !== 'FINALIZED').length} remaining reviews. This action marks reviews as complete and employees will be able to see their final rating.
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">Override Final Rating (optional, 0 = use manager rating)</label>
          <div className="flex gap-1">
            {[1,2,3,4,5].map(n => (
              <button key={n} onClick={() => setFinalRating(finalRating === n ? 0 : n)}
                className={`text-2xl transition-transform hover:scale-110 ${n <= finalRating ? 'text-amber-400' : 'text-text-muted/30'}`}>★</button>
            ))}
            {finalRating > 0 && <button onClick={() => setFinalRating(0)} className="ml-2 text-xs text-text-muted hover:text-text-secondary self-center"><RotateCcw size={12} /></button>}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-text-secondary mb-1">HR Comments (applied to all)</label>
          <textarea value={hrComments} onChange={e => setHrComments(e.target.value)} rows={3}
            placeholder="General HR note for this cycle..."
            className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
        </div>
        <ModalFooter onClose={onClose} onSave={handleFinalize} saving={saving} saveLabel="Finalize Reviews" />
      </div>
    </Modal>
  );
}

// ─── SHARED COMPONENTS ──────────────────────────────────────────────

function Modal({ title, onClose, children }: { title: string, onClose: () => void, children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-bold text-text-primary">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-hover text-text-muted transition-colors"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalFooter({ onClose, onSave, saving, saveLabel }: { onClose: () => void, onSave: () => void, saving: boolean, saveLabel: string }) {
  return (
    <div className="flex justify-end gap-3 pt-4 border-t border-border">
      <button onClick={onClose} className="px-4 py-2 text-sm text-text-secondary hover:bg-surface-hover rounded-lg transition-colors">Cancel</button>
      <button onClick={onSave} disabled={saving}
        className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 transition-colors">
        {saving ? 'Saving...' : saveLabel}
      </button>
    </div>
  );
}

function StatMini({ icon: Icon, label, value, color }: { icon: any, label: string, value: any, color: 'primary' | 'green' | 'blue' | 'red' | 'amber' }) {
  const colors = {
    primary: 'bg-primary-500/10 text-primary-400',
    green: 'bg-green-500/10 text-green-400',
    blue: 'bg-blue-500/10 text-blue-400',
    red: 'bg-red-500/10 text-red-400',
    amber: 'bg-amber-500/10 text-amber-400',
  };
  return (
    <div className="bg-surface-card border border-border rounded-xl p-4">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${colors[color]}`}>
        <Icon size={16} />
      </div>
      <div className="text-2xl font-bold text-text-primary">{value}</div>
      <div className="text-xs text-text-muted mt-0.5">{label}</div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    COMPLETED: 'bg-green-500/15 text-green-400',
    IN_PROGRESS: 'bg-blue-500/15 text-blue-400',
    NOT_STARTED: 'bg-surface text-text-muted border border-border',
  };
  return (
    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${map[status] || 'bg-surface text-text-muted'}`}>
      {status?.replace(/_/g, ' ')}
    </span>
  );
}

function StarRating({ rating, size = 'md' }: { rating: number, size?: 'sm' | 'md' }) {
  return (
    <div className={`flex ${size === 'sm' ? 'text-sm' : 'text-lg'}`}>
      {[1,2,3,4,5].map(n => (
        <span key={n} className={n <= Math.round(rating) ? 'text-amber-400' : 'text-text-muted/30'}>★</span>
      ))}
    </div>
  );
}

function Spinner() {
  return <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;
}

function EmptyState({ icon: Icon, text }: { icon: any, text: string }) {
  return (
    <div className="text-center py-16 text-text-muted">
      <Icon size={40} className="mx-auto mb-3 opacity-30" />
      <p className="text-sm">{text}</p>
    </div>
  );
}
