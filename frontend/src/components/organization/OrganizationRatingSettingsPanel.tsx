import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { Star } from 'lucide-react';

export default function OrganizationRatingSettingsPanel() {
  const { addToast } = useToast();
  const [config, setConfig] = useState({
    windowStartDay: 1,
    windowEndDay: 7,
    targetMonth: 'LAST_MONTH',
    cycleType: 'CALENDAR',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/ratings/config')
      .then((res) => {
        if (res.data.data) {
          setConfig(res.data.data);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/ratings/config', config);
      addToast('success', 'Rating Engine settings updated successfully!');
    } catch (err: any) {
      addToast('error', err.response?.data?.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-text-muted">Loading rating window settings...</div>;
  }

  return (
    <div className="bg-surface-card border border-border rounded-2xl p-6 max-w-3xl shadow-sm">
      <div className="flex items-center gap-3 pb-5 border-b border-border">
        <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-lg border border-amber-500/30">
          <Star className="w-5 h-5 fill-amber-400" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-text-primary">
            Performance Rating Engine Settings
          </h2>
          <p className="text-xs text-text-muted">
            Configure monthly evaluation window, cycle year alignment, and target review periods
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-6 space-y-5">
        <div>
          <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
            Target Review Month
          </label>
          <select
            value={config.targetMonth}
            onChange={(e) => setConfig({ ...config, targetMonth: e.target.value })}
            className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="LAST_MONTH">
              Previous Month (Recommended: e.g. Early in November, rate October performance)
            </option>
            <option value="CURRENT_MONTH">
              Current Month (Rate the ongoing month)
            </option>
          </select>
          <span className="text-[11px] text-text-muted block mt-1">
            Dictates which month reportees are evaluated for during the open window.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
              Window Open Day (Day of Month)
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={config.windowStartDay}
              onChange={(e) => setConfig({ ...config, windowStartDay: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 font-bold"
            />
            <span className="text-[11px] text-text-muted block mt-1">
              e.g. 1 (Window opens on the 1st of every month)
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
              Window Close Day (Day of Month)
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={config.windowEndDay}
              onChange={(e) => setConfig({ ...config, windowEndDay: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 font-bold"
            />
            <span className="text-[11px] text-text-muted block mt-1">
              e.g. 7 (Window locks at 23:59:59 on the 7th of every month)
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
            Rating Cycle Year
          </label>
          <select
            value={config.cycleType}
            onChange={(e) => setConfig({ ...config, cycleType: e.target.value as any })}
            className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="CALENDAR">Calendar Year (January to December)</option>
            <option value="FISCAL">Fiscal / Financial Year (April to March)</option>
          </select>
          <span className="text-[11px] text-text-muted block mt-1">
            Determines how the annual score is aggregated for scorecards and dashboards.
          </span>
        </div>

        <div className="pt-3 border-t border-border flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-primary-600 hover:bg-primary-500 active:scale-95 text-white rounded-xl text-sm font-bold shadow-md transition-all disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
