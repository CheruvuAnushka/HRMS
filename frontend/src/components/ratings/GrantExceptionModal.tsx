import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { Unlock, X, Check } from 'lucide-react';

interface GrantExceptionModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function GrantExceptionModal({ onClose, onSuccess }: GrantExceptionModalProps) {
  const { addToast } = useToast();
  const [managers, setManagers] = useState<any[]>([]);
  const [loadingManagers, setLoadingManagers] = useState(true);

  const currentDate = new Date();
  const [raterId, setRaterId] = useState('');
  const [month, setMonth] = useState<number>(currentDate.getMonth() + 1);
  const [year, setYear] = useState<number>(currentDate.getFullYear());
  const [hoursToAdd, setHoursToAdd] = useState<number>(48); // default 48h window
  const [reason, setReason] = useState('Authorized delayed review submission by Super Admin');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Fetch all active employees who have reportees or are managers
    api.get('/employees?pageSize=200&status=ACTIVE')
      .then((res) => {
        const emps = res.data.data || [];
        setManagers(emps);
        if (emps.length > 0) setRaterId(emps[0].id);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoadingManagers(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!raterId) {
      addToast('error', 'Please select a manager to grant an exception to.');
      return;
    }

    setSubmitting(true);
    try {
      // Calculate allowedUntil from hoursToAdd
      const allowedUntil = new Date(Date.now() + hoursToAdd * 60 * 60 * 1000);

      await api.post('/ratings/exceptions', {
        raterId,
        month,
        year,
        allowedUntil: allowedUntil.toISOString(),
        reason,
      });

      addToast('success', 'Rating window unlock exception granted successfully!');
      onSuccess();
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to grant exception');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-surface-card border border-border rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-border bg-surface-hover/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center font-bold text-lg border border-orange-500/30">
              <Unlock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-primary">
                Grant Rating Unlock Exception
              </h2>
              <p className="text-xs text-text-muted">
                Allow a manager to fill ratings past the official deadline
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
              Select Manager / Rater
            </label>
            <select
              value={raterId}
              onChange={(e) => setRaterId(e.target.value)}
              disabled={loadingManagers}
              className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50"
            >
              {loadingManagers ? (
                <option value="">Loading managers...</option>
              ) : (
                managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.firstName} {m.lastName} ({m.employeeCode || 'Emp'}) - {m.department?.name || 'Department'}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
                Review Month
              </label>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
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
                Review Year
              </label>
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {[currentDate.getFullYear() - 1, currentDate.getFullYear(), currentDate.getFullYear() + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
              Unlock Duration
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { h: 24, l: '24 Hours' },
                { h: 48, l: '48 Hours' },
                { h: 72, l: '3 Days' },
              ].map((opt) => (
                <button
                  key={opt.h}
                  type="button"
                  onClick={() => setHoursToAdd(opt.h)}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                    hoursToAdd === opt.h
                      ? 'bg-primary-600 text-white border-primary-500 shadow-md'
                      : 'bg-surface border-border text-text-secondary hover:bg-surface-hover'
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5">
              Reason / Admin Note
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-sm font-bold shadow-lg transition-all disabled:opacity-50"
            >
              {submitting ? 'Granting...' : 'Grant Exception'}
              <Check className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
