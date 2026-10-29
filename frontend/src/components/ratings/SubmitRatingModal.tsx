import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import {
  Star,
  X,
  Clock,
  UserCheck,
  Sparkles,
  Smile,
  ShieldCheck,
  CheckCircle2,
  MessageSquare,
  Award,
  TrendingUp,
  Lightbulb,
  Check,
} from 'lucide-react';

interface SubmitRatingModalProps {
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode?: string;
    designation?: { name: string };
    department?: { name: string };
    existingRating?: any;
  };
  month: number;
  year: number;
  onClose: () => void;
  onSuccess: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

interface Criterion {
  key: string;
  label: string;
  description: string;
  icon: any;
}

const CRITERIA: Criterion[] = [
  {
    key: 'timingScore',
    label: 'Timing (Shift Punctuality)',
    description: 'Adherence to shift start and end times, on-time arrivals, and minimal late marks.',
    icon: Clock,
  },
  {
    key: 'presentScore',
    label: 'Present (Attendance & Regularity)',
    description: 'Consistency of attendance, minimal unplanned absenteeism, and timely leave requests.',
    icon: UserCheck,
  },
  {
    key: 'dressingSenseScore',
    label: 'Dressing Sense & Grooming',
    description: 'Professional attire, cleanliness, and adherence to company grooming standards.',
    icon: Sparkles,
  },
  {
    key: 'behaviorScore',
    label: 'Behavior & Attitude',
    description: 'Interpersonal conduct with colleagues, superiors, and positive workplace demeanor.',
    icon: Smile,
  },
  {
    key: 'disciplineScore',
    label: 'Discipline & Workplace Decorum',
    description: 'Adherence to company policies, rules, integrity, and professional ethics.',
    icon: ShieldCheck,
  },
  {
    key: 'workingScore',
    label: 'Working (Task Quality & Speed)',
    description: 'Completing tasks on time, output quality, diligence, and accuracy (manager evaluated).',
    icon: CheckCircle2,
  },
  {
    key: 'reportingScore',
    label: 'Reporting & Communication',
    description: 'Regular, proactive, and transparent daily reporting to reporting manager.',
    icon: MessageSquare,
  },
  {
    key: 'leadershipScore',
    label: 'Leadership & Ownership',
    description: 'Taking initiative, guiding peers, resolving issues proactively, and ownership of tasks.',
    icon: Award,
  },
  {
    key: 'salaryIncrementScore',
    label: 'Salary Increment Recommendation',
    description: 'Your rating/recommendation for future salary revision and performance incentive.',
    icon: TrendingUp,
  },
  {
    key: 'initiativeScore',
    label: 'New Initiative / Ideas',
    description: 'Proactiveness in proposing new ideas, innovation, and driving continuous improvement.',
    icon: Lightbulb,
  },
];

export default function SubmitRatingModal({
  employee,
  month,
  year,
  onClose,
  onSuccess,
}: SubmitRatingModalProps) {
  const { addToast } = useToast();
  const existing = employee.existingRating;
  const [existingRecord, setExistingRecord] = useState<any>(existing || null);

  const [scores, setScores] = useState<Record<string, number>>({
    timingScore: existing?.timingScore ?? 8,
    presentScore: existing?.presentScore ?? 8,
    dressingSenseScore: existing?.dressingSenseScore ?? 8,
    behaviorScore: existing?.behaviorScore ?? 8,
    disciplineScore: existing?.disciplineScore ?? 8,
    workingScore: existing?.workingScore ?? 8,
    reportingScore: existing?.reportingScore ?? 8,
    leadershipScore: existing?.leadershipScore ?? 7,
    salaryIncrementScore: existing?.salaryIncrementScore ?? 7,
    initiativeScore: existing?.initiativeScore ?? 7,
  });

  const [feedback, setFeedback] = useState(existing?.feedback || '');
  const [submitting, setSubmitting] = useState(false);

  // If no existing rating was passed, check backend if a rating was already added by someone
  useEffect(() => {
    if (!existing && employee.id) {
      api.get(`/ratings/entry?employeeId=${employee.id}&month=${month}&year=${year}`)
        .then((res) => {
          if (res.data?.data) {
            const r = res.data.data;
            setExistingRecord(r);
            setScores({
              timingScore: r.timingScore,
              presentScore: r.presentScore,
              dressingSenseScore: r.dressingSenseScore,
              behaviorScore: r.behaviorScore,
              disciplineScore: r.disciplineScore,
              workingScore: r.workingScore,
              reportingScore: r.reportingScore,
              leadershipScore: r.leadershipScore,
              salaryIncrementScore: r.salaryIncrementScore,
              initiativeScore: r.initiativeScore,
            });
            if (r.feedback) setFeedback(r.feedback);
          }
        })
        .catch(() => {});
    }
  }, [employee.id, existing, month, year]);

  // Calculate live total and average
  const totalScore = Object.values(scores).reduce((sum, v) => sum + v, 0);
  const averageScore = Math.round((totalScore / 10) * 10) / 10;

  const handleScoreChange = (key: string, val: number) => {
    setScores((prev) => ({ ...prev, [key]: Math.max(1, Math.min(10, val)) }));
  };

  const getScoreBadgeColor = (val: number) => {
    if (val >= 9) return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
    if (val >= 7) return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
    if (val >= 5) return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
    return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
  };

  const getPerformanceGrade = (avg: number) => {
    if (avg >= 9.0) return { label: 'Outstanding (Role Model)', color: 'text-emerald-400' };
    if (avg >= 7.5) return { label: 'Exceeds Expectations', color: 'text-blue-400' };
    if (avg >= 5.0) return { label: 'Meets Expectations', color: 'text-amber-400' };
    return { label: 'Needs Improvement', color: 'text-rose-400' };
  };

  const grade = getPerformanceGrade(averageScore);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/ratings', {
        employeeId: employee.id,
        month,
        year,
        ...scores,
        feedback,
      });

      addToast('success', `Rating for ${employee.firstName} ${employee.lastName} submitted successfully!`);
      onSuccess();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to submit rating');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-surface-card border border-border rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-surface-hover/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-500/20 text-primary-400 flex items-center justify-center font-bold text-lg border border-primary-500/30">
              <Star className="w-5 h-5 fill-primary-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text-primary">
                {existingRecord ? 'Edit / Update Performance Rating' : 'Performance Rating Form'}
              </h2>
              <p className="text-xs text-text-muted">
                Rating for <strong className="text-text-primary">{employee.firstName} {employee.lastName}</strong> ({employee.employeeCode || 'Emp'}) • {MONTH_NAMES[(month - 1) % 12]} {year}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Score KPI Bar */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-6 py-3.5 border-b border-border flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4">
            <div>
              <span className="text-xs text-text-muted uppercase tracking-wider block">Average Rating</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-amber-400 flex items-center gap-1">
                  <Star className="w-5 h-5 fill-amber-400" /> {averageScore.toFixed(1)}
                </span>
                <span className="text-xs text-text-muted">/ 10</span>
              </div>
            </div>
            <div className="h-8 w-px bg-slate-700 hidden sm:block" />
            <div>
              <span className="text-xs text-text-muted uppercase tracking-wider block">Total Score</span>
              <span className="text-lg font-bold text-white">
                {totalScore} <span className="text-xs text-text-muted">/ 100</span>
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-text-muted uppercase tracking-wider block">Performance Category</span>
            <span className={`text-sm font-bold ${grade.color}`}>
              {grade.label}
            </span>
          </div>
        </div>

        {/* Form Body - Scrollable */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary-500" /> 10 Core Performance Criteria (Scored 1 to 10 each)
            </h3>

            <div className="grid grid-cols-1 gap-4">
              {CRITERIA.map((criterion, idx) => {
                const Icon = criterion.icon;
                const score = scores[criterion.key] || 1;
                return (
                  <div
                    key={criterion.key}
                    className="p-3.5 sm:p-4 rounded-xl bg-surface border border-border hover:border-border-hover transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-surface-hover flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
                          <Icon className="w-4 h-4 text-primary-400" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-text-primary">
                            {idx + 1}. {criterion.label}
                          </h4>
                          <p className="text-xs text-text-muted mt-0.5">
                            {criterion.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-black border ${getScoreBadgeColor(
                            score
                          )}`}
                        >
                          {score} / 10
                        </span>
                      </div>
                    </div>

                    {/* Numeric Selector (1 - 10) */}
                    <div className="flex items-center gap-1 sm:gap-1.5 pt-1">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                        const isSelected = score === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleScoreChange(criterion.key, val)}
                            className={`flex-1 py-1.5 sm:py-2 text-xs font-bold rounded-lg transition-all ${
                              isSelected
                                ? 'bg-primary-600 text-white shadow-md scale-105 ring-2 ring-primary-400/50'
                                : 'bg-surface-hover text-text-secondary hover:bg-slate-700 hover:text-white'
                            }`}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Qualitative Manager Feedback */}
          <div className="pt-2">
            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
              Manager Feedback & Specific Accomplishments (Optional)
            </label>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              placeholder="Highlight standout contributions, achievements, or constructive areas of development..."
              className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 placeholder:text-text-muted/60 resize-none"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-border bg-surface-hover/30 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-500 active:scale-95 text-white rounded-xl text-sm font-bold shadow-lg transition-all disabled:opacity-50"
          >
            {submitting ? 'Saving...' : existingRecord ? 'Update Rating' : 'Submit Rating'}
            <Check className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

