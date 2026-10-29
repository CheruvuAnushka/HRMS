import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Star, X, Calendar, User, MessageSquare, Award } from 'lucide-react';

interface RatingDetailModalProps {
  employeeId: string;
  employeeName: string;
  year?: number;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function RatingDetailModal({
  employeeId,
  employeeName,
  year = new Date().getFullYear(),
  onClose,
}: RatingDetailModalProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    api.get(`/ratings/employee/${employeeId}?year=${year}`)
      .then((res) => {
        setData(res.data.data);
        if (res.data.data?.ratings?.length > 0) {
          // Default to latest rated month
          const latest = res.data.data.ratings[res.data.data.ratings.length - 1];
          setSelectedMonth(latest.month);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [employeeId, year]);

  const activeReview = data?.ratings?.find((r: any) => r.month === selectedMonth);

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-surface-card border border-border rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-surface-hover/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-lg border border-amber-500/30">
              <Star className="w-5 h-5 fill-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text-primary">
                Performance Rating Details
              </h2>
              <p className="text-xs text-text-muted">
                {employeeName} • {year} Review Cycle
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-text-muted">Loading rating details...</div>
          ) : !data || (data.ratings?.length === 0 && data.monthlyScores?.length === 0) ? (
            <div className="py-16 text-center text-text-muted">
              No performance ratings recorded for {employeeName} in {year}.
            </div>
          ) : (
            <>
              {/* Overall Annual Summary Card */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 border border-border flex items-center justify-between flex-wrap gap-4">
                <div>
                  <span className="text-xs text-text-muted uppercase tracking-wider block">Annual Average Rating</span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-3xl font-black text-amber-400 flex items-center gap-1.5">
                      <Star className="w-6 h-6 fill-amber-400" /> {data.overallAverage?.toFixed(1) || '—'}
                    </span>
                    <span className="text-xs text-text-muted">/ 10</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs text-text-muted uppercase tracking-wider block">Completed Reviews</span>
                  <span className="text-lg font-bold text-white">
                    {data.monthsRated || 0} Month{data.monthsRated !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              {/* Month Selector Pills */}
              <div>
                <span className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-2">
                  Select Month
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {(data.ratings || data.monthlyScores || []).map((m: any) => {
                    const isSelected = selectedMonth === m.month;
                    return (
                      <button
                        key={m.month}
                        onClick={() => setSelectedMonth(m.month)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-primary-600 text-white shadow-md'
                            : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        {MONTH_NAMES[(m.month - 1) % 12]} ({m.averageScore?.toFixed(1) || '—'})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detailed Breakdown for Selected Month (if detailed view permitted) */}
              {data.isDetailedView && activeReview ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <h3 className="text-sm font-bold text-text-primary">
                      {MONTH_NAMES[(activeReview.month - 1) % 12]} {activeReview.year} Breakdown
                    </h3>
                    {activeReview.rater && (
                      <span className="text-xs text-text-muted flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />
                        Rated by: <strong className="text-text-secondary">{activeReview.rater.firstName} {activeReview.rater.lastName}</strong>
                      </span>
                    )}
                  </div>

                  {/* 10 Criteria Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { label: 'Timing (Punctuality)', val: activeReview.timingScore },
                      { label: 'Present (Attendance)', val: activeReview.presentScore },
                      { label: 'Dressing Sense', val: activeReview.dressingSenseScore },
                      { label: 'Behavior & Attitude', val: activeReview.behaviorScore },
                      { label: 'Discipline & Decorum', val: activeReview.disciplineScore },
                      { label: 'Working (Quality & Speed)', val: activeReview.workingScore },
                      { label: 'Reporting & Comms', val: activeReview.reportingScore },
                      { label: 'Leadership Qualities', val: activeReview.leadershipScore },
                      { label: 'Salary Increment Suggestion', val: activeReview.salaryIncrementScore },
                      { label: 'New Initiative / Ideas', val: activeReview.initiativeScore },
                    ].map((c) => (
                      <div
                        key={c.label}
                        className="p-3 rounded-xl bg-surface border border-border flex items-center justify-between"
                      >
                        <span className="text-xs font-medium text-text-secondary">{c.label}</span>
                        <div className="flex items-center gap-1 font-bold text-sm text-text-primary">
                          <span
                            className={`px-2 py-0.5 rounded-lg text-xs font-black ${
                              c.val >= 8
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : c.val >= 6
                                ? 'bg-blue-500/20 text-blue-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            {c.val} / 10
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Feedback */}
                  {activeReview.feedback && (
                    <div className="p-4 rounded-xl bg-surface border border-border mt-4">
                      <span className="text-xs font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-primary-400" /> Manager Feedback
                      </span>
                      <p className="text-sm text-text-secondary whitespace-pre-wrap">
                        {activeReview.feedback}
                      </p>
                    </div>
                  )}
                </div>
              ) : !data.isDetailedView ? (
                /* Privacy view for employee */
                <div className="p-4 rounded-xl bg-surface border border-border text-center space-y-2">
                  <Award className="w-8 h-8 text-primary-400 mx-auto" />
                  <h4 className="text-sm font-bold text-text-primary">Monthly Performance Score</h4>
                  <p className="text-xs text-text-muted max-w-md mx-auto">
                    Your manager has evaluated your monthly performance. Detailed 10-criteria managerial rubrics are strictly confidential and accessible only to managers and leadership.
                  </p>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-surface-hover/30 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-surface hover:bg-surface-hover text-text-primary text-sm font-medium rounded-xl border border-border transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
