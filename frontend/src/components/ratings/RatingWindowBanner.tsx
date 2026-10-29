import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Star, Clock, ArrowRight, X } from 'lucide-react';

interface WindowStatus {
  isWindowOpen: boolean;
  canSubmitNow: boolean;
  targetMonth: number;
  targetYear: number;
  deadline: string;
  hasException: boolean;
  exceptionAllowedUntil: string | null;
  exceptionReason: string | null;
  hasReportees: boolean;
  totalReportees: number;
  pendingCount: number;
  completedCount: number;
  shouldShowFlyer: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function RatingWindowBanner() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<WindowStatus | null>(null);
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    let isMounted = true;
    api.get('/ratings/status')
      .then((res) => {
        if (isMounted) {
          setStatus(res.data.data);
        }
      })
      .catch((err) => {
        // Silently ignore if not authorized or network issue
        console.warn('Could not fetch rating status:', err);
      });

    return () => { isMounted = false; };
  }, []);

  // Live countdown timer effect
  useEffect(() => {
    if (!status?.deadline || !status.canSubmitNow) return;

    const targetTime = new Date(status.deadline).getTime();

    const updateTimer = () => {
      const now = Date.now();
      const diff = targetTime - now;

      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [status?.deadline, status?.canSubmitNow]);

  if (!status || !status.shouldShowFlyer || isDismissed) {
    return null;
  }

  const targetMonthName = MONTH_NAMES[(status.targetMonth - 1) % 12];

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 p-4 sm:p-5 text-white shadow-xl border border-amber-300/30 animate-in fade-in slide-in-from-top-4 duration-300">
      {/* Background glowing circles */}
      <div className="absolute -right-10 -top-10 w-44 h-44 bg-white/10 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute -left-10 -bottom-10 w-44 h-44 bg-yellow-300/15 rounded-full blur-2xl pointer-events-none" />

      <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        {/* Left: Info & Context */}
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 shadow-inner">
            <Star className="w-6 h-6 text-yellow-200 fill-yellow-300" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wide uppercase bg-black/25 text-yellow-200 border border-yellow-300/30">
                {status.hasException ? '⚡ Special Unlock Active' : 'Monthly Performance Review'}
              </span>
              <span className="text-xs text-white/90 font-medium">
                Review Period: <strong className="text-white underline">{targetMonthName} {status.targetYear}</strong>
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white mt-1 leading-snug">
              {status.hasException
                ? `Admin has unlocked the rating window for you!`
                : `Rating window is open for your team!`}
            </h3>
            <p className="text-xs sm:text-sm text-white/90 mt-0.5">
              You have <span className="font-extrabold text-white bg-black/20 px-1.5 py-0.5 rounded">{status.pendingCount}</span> direct reportee{status.pendingCount > 1 ? 's' : ''} awaiting your 10-criteria rating. Please submit before the window closes.
            </p>
          </div>
        </div>

        {/* Right: Live Countdown & Action Button */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-white/20">
          {timeLeft && (
            <div className="flex items-center gap-1.5 text-center">
              <div className="flex items-center gap-1 bg-black/30 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-white/10 shadow-sm">
                <Clock className="w-3.5 h-3.5 text-yellow-200" />
                <div className="flex gap-1.5 text-xs font-mono font-bold text-yellow-100">
                  <span>{String(timeLeft.days).padStart(2, '0')}d</span>:
                  <span>{String(timeLeft.hours).padStart(2, '0')}h</span>:
                  <span>{String(timeLeft.minutes).padStart(2, '0')}m</span>:
                  <span className="text-white">{String(timeLeft.seconds).padStart(2, '0')}s</span>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/ratings')}
              className="flex items-center gap-1.5 px-4 py-2 bg-white text-orange-700 hover:bg-yellow-50 active:scale-95 transition-all text-xs sm:text-sm font-bold rounded-xl shadow-lg hover:shadow-xl"
            >
              Fill Ratings Now
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsDismissed(true)}
              className="p-1.5 rounded-lg hover:bg-white/20 text-white/80 hover:text-white transition-colors"
              title="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
