import { useEffect, useState } from 'react';
import api from '../../services/api';
import { CalendarDays, Umbrella, Star } from 'lucide-react';

export default function PersonalStatsWidget() {
  const [balances, setBalances] = useState<any[]>([]);
  const [nextHoliday, setNextHoliday] = useState<any>(null);
  const [myRating, setMyRating] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/leave/my-balance').catch(() => ({ data: { data: [] } })),
      api.get('/holidays').catch(() => ({ data: { data: [] } })),
      api.get('/ratings/my').catch(() => ({ data: { data: null } }))
    ]).then(([resBal, resHol, resRating]) => {
      setBalances(resBal.data.data || []);
      setMyRating(resRating.data?.data || null);

      const hols = resHol.data.data || [];
      const now = new Date();
      now.setHours(0, 0, 0, 0);

      const upcoming = hols
        .filter((h: any) => new Date(h.date) >= now)
        .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

      setNextHoliday(upcoming[0] || null);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div className="bg-surface-card border border-border rounded-xl p-5 animate-pulse h-40" />
  );

  const totalBalance = balances.reduce((acc, curr) => acc + (curr.balance || 0), 0);

  return (
    <div className="bg-gradient-to-br from-surface-card to-surface border border-border rounded-xl p-5 shadow-sm">
      <h3 className="text-lg font-semibold text-text-primary mb-4 flex items-center gap-2">
        <Umbrella size={18} className="text-accent-400" />
        My Quick Stats
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Leave Balance */}
        <div className="bg-surface rounded-lg p-4 border border-border/50">
          <p className="text-xs text-text-muted mb-1 flex items-center gap-1.5 uppercase font-semibold">
            <CalendarDays size={14} /> Total Leave Balance
          </p>
          <p className="text-3xl font-bold text-text-primary">{totalBalance} <span className="text-sm font-normal text-text-muted">days</span></p>
          {balances.length > 0 ? (
            <div className="mt-2 text-xs flex gap-2 text-text-secondary">
               {balances.slice(0, 2).map((b: any) => (
                 <span key={b.id}>{b.leaveType?.code}: {b.balance}</span>
               ))}
               {balances.length > 2 && <span>...</span>}
            </div>
          ) : (
            <p className="mt-2 text-xs text-text-muted">No balances allocated</p>
          )}
        </div>

        {/* Next Holiday */}
        <div className="bg-surface rounded-lg p-4 border border-border/50">
          <p className="text-xs text-text-muted mb-1 flex items-center gap-1.5 uppercase font-semibold">
            <Umbrella size={14} /> Next Holiday
          </p>
          {nextHoliday ? (
            <>
              <p className="text-xl font-bold text-text-primary truncate" title={nextHoliday.name}>{nextHoliday.name}</p>
              <p className="mt-2 text-sm text-text-secondary">
                {new Date(nextHoliday.date).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold text-text-muted">No holidays</p>
              <p className="mt-2 text-xs text-text-secondary">None scheduled nearby</p>
            </>
          )}
        </div>

        {/* Performance Rating */}
        <div className="bg-surface rounded-lg p-4 border border-border/50">
          <p className="text-xs text-text-muted mb-1 flex items-center gap-1.5 uppercase font-semibold">
            <Star size={14} className="text-amber-400" /> Annual Rating
          </p>
          <div className="flex items-baseline gap-1.5">
            <p className="text-3xl font-bold text-amber-400 flex items-center gap-1">
              <Star size={20} className="fill-amber-400" />
              {myRating?.overallAverage ? myRating.overallAverage.toFixed(1) : '—'}
            </p>
            {myRating?.overallAverage ? (
              <span className="text-xs text-text-muted">/ 10</span>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-text-secondary">
            {myRating?.monthsRated > 0
              ? `${myRating.monthsRated} review${myRating.monthsRated > 1 ? 's' : ''} completed`
              : 'No reviews yet this year'}
          </p>
        </div>
      </div>
    </div>
  );
}
