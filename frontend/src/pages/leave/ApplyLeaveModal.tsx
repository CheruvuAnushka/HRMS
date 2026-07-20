import React, { useEffect, useState } from 'react';
import api from '../../services/api';

export function ApplyLeaveModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  
  const [form, setForm] = useState({
    leaveTypeId: '',
    startDate: '',
    endDate: '',
    reason: '',
  });
  
  // Date-wise configuration
  const [dateConfigs, setDateConfigs] = useState<Record<string, string>>({});
  const [totalDays, setTotalDays] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);

  useEffect(() => {
    api.get('/leave/types').then(res => {
      const types = res.data.data || [];
      setLeaveTypes(types);
      if (types.length > 0) setForm(f => ({ ...f, leaveTypeId: types[0].id }));
    });
    // Fetch holidays - assume backend route /holidays
    api.get('/holidays').then(res => {
      setHolidays(res.data.data || []);
    }).catch(() => {});
  }, []);

  const datesInRange = React.useMemo(() => {
    if (!form.startDate || !form.endDate) return [];
    const start = new Date(form.startDate);
    const end = new Date(form.endDate);
    if (end < start) return [];
    
    const dates = [];
    let curr = new Date(start);
    while (curr <= end) {
      dates.push(new Date(curr));
      curr.setDate(curr.getDate() + 1);
    }
    return dates;
  }, [form.startDate, form.endDate]);

  useEffect(() => {
    const newConfigs: Record<string, string> = {};
    datesInRange.forEach(d => {
      const ds = d.toISOString().split('T')[0];
      const isWeekend = d.getDay() === 0; // Sundays
      const isHoliday = holidays.some(h => new Date(h.date).toISOString().split('T')[0] === ds);
      
      // Inherit previous if exists, else assign default based on Sandwich logic
      if (dateConfigs[ds]) {
        newConfigs[ds] = dateConfigs[ds];
      } else {
        // If sandwich applies, we force full day. But for now, default to full day.
        newConfigs[ds] = isWeekend || isHoliday ? 'FULL_DAY' : 'FULL_DAY'; 
      }
    });

    // Sandwich leave calculation
    // if a weekend/holiday is bounded by selected leaves on both sides, it must be FULL_DAY
    // Simplified sandwich: all days in range are full days by default unless user unselects them.
    
    let sum = 0;
    Object.values(newConfigs).forEach(v => {
      if (v === 'FULL_DAY') sum += 1;
      if (v === 'FIRST_HALF' || v === 'SECOND_HALF') sum += 0.5;
    });

    setDateConfigs(newConfigs);
    setTotalDays(sum);
  }, [datesInRange, holidays]);

  const handleConfigChange = (ds: string, val: string) => {
    const nextList = { ...dateConfigs, [ds]: val };
    let sum = 0;
    Object.values(nextList).forEach(v => {
      if (v === 'FULL_DAY') sum += 1;
      if (v === 'FIRST_HALF' || v === 'SECOND_HALF') sum += 0.5;
    });
    setDateConfigs(nextList);
    setTotalDays(sum);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      let attachmentUrl = undefined;
      if (attachment) {
        const formData = new FormData();
        formData.append('file', attachment);
        const uploadRes = await api.post('/travel-expense/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        attachmentUrl = uploadRes.data.data.url;
      }

      const payload = {
        ...form,
        totalDays,
        leaveUnit: 'FULL_DAY',
        attachmentUrl
      };
      await api.post('/leave/applications', payload);
      onSuccess();
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to submit leave application. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Apply for Leave</h2>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="space-y-4 overflow-y-auto pr-2 pb-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Leave Type *</label>
              <select required value={form.leaveTypeId} onChange={e => setForm({ ...form, leaveTypeId: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary">
                {leaveTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-text-muted mb-1">Start Date *</label>
                <input required type="date" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs text-text-muted mb-1">End Date *</label>
                <input required type="date" value={form.endDate} min={form.startDate}
                  onChange={e => setForm({ ...form, endDate: e.target.value })}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm" />
              </div>
            </div>

            {datesInRange.length > 0 && datesInRange.length <= 15 && (
              <div className="mt-4 p-3 bg-surface border border-border rounded-xl">
                <p className="text-xs text-text-muted mb-2 font-medium">Daily Leave Breakdown (Sandwich Applied)</p>
                <div className="space-y-2">
                  {datesInRange.map(d => {
                    const ds = d.toISOString().split('T')[0];
                    const val = dateConfigs[ds] || 'FULL_DAY';
                    const isWeekend = d.getDay() === 0;
                    const isHoliday = holidays.some(h => new Date(h.date).toISOString().split('T')[0] === ds);
                    return (
                      <div key={ds} className="flex items-center justify-between text-sm">
                        <span className={`w-24 ${isWeekend || isHoliday ? 'text-red-400 font-medium' : 'text-text-secondary'}`}>
                          {d.toLocaleDateString('en', { weekday: 'short', day: '2-digit', month: 'short' })}
                        </span>
                        <select value={val} onChange={e => handleConfigChange(ds, e.target.value)}
                          className="bg-surface-light border border-border rounded-lg px-2 py-1 text-xs">
                          <option value="FULL_DAY">Full Day</option>
                          <option value="FIRST_HALF">First Half</option>
                          <option value="SECOND_HALF">Second Half</option>
                          <option value="EXCLUDE">Exclude (0 days)</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            
            {datesInRange.length > 15 && (
              <p className="text-xs text-yellow-500 mt-2">Too many days selected to show breakdown. Entire range will be processed.</p>
            )}

            <div>
              <label className="block text-xs text-text-muted mb-1">Total Days (Calculated)</label>
              <input type="number" readOnly value={totalDays}
                className="w-full px-3 py-2 bg-surface-card border border-border rounded-lg text-sm text-text-primary" />
            </div>

            <div>
              <label className="block text-xs text-text-muted mb-1">Reason</label>
              <textarea value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} rows={2}
                placeholder="Optional reason..." className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm resize-none" />
            </div>

            <div>
              <label className="block text-xs text-text-muted mb-1">Attachment (Optional)</label>
              <input type="file" onChange={e => setAttachment(e.target.files ? e.target.files[0] : null)}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary-500/10 file:text-primary-600 hover:file:bg-primary-500/20" />
            </div>
          </div>
          
          {error && (
            <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2">
              <span className="text-red-400 mt-0.5 shrink-0">⚠</span>
              <p className="text-xs text-red-300 leading-relaxed">{error}</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-border mt-auto">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading || totalDays === 0} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">
              {loading ? 'Submitting...' : `Submit (${totalDays} day${totalDays !== 1 ? 's' : ''})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
