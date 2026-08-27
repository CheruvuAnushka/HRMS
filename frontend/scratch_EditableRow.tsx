import { useState } from 'react';
import { Edit3, Check, X, MapPin } from 'lucide-react';
import api from '../../services/api';

const statusColors: Record<string, string> = {
  PRESENT: 'bg-green-500/20 text-green-400 border-green-500/30',
  ABSENT: 'bg-red-500/20 text-red-400 border-red-500/30',
  HALF_DAY: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  ON_LEAVE: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  HOLIDAY: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
};

export function EditableAttendanceRow({ att, employeeId, isSuperAdmin, onUpdated, onClick }: any) {
  const [isEditing, setIsEditing] = useState(false);
  const [status, setStatus] = useState(att.status || 'PRESENT');
  
  const formatTimeForInput = (isoString: string) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const [checkInTime, setCheckInTime] = useState(formatTimeForInput(att.checkInTime));
  const [checkOutTime, setCheckOutTime] = useState(formatTimeForInput(att.checkOutTime));
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setSaving(true);
    try {
      const payload = {
        employeeId,
        records: [{
          date: att.date.split('T')[0],
          status,
          checkInTime: checkInTime || undefined,
          checkOutTime: checkOutTime || undefined,
          remarks: '' // Backend will append "[Admin]: Updated manually..."
        }]
      };
      await api.put('/manual-update', payload);
      setIsEditing(false);
      onUpdated();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update attendance');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(false);
    setStatus(att.status || 'PRESENT');
    setCheckInTime(formatTimeForInput(att.checkInTime));
    setCheckOutTime(formatTimeForInput(att.checkOutTime));
  };

  if (isEditing) {
    return (
      <tr className="border-b border-border bg-surface-hover transition-colors">
        <td className="px-4 py-3 text-sm text-text-primary whitespace-nowrap">
          {new Date(att.date).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}
        </td>
        <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
          {new Date(att.date).toLocaleDateString('en', { weekday: 'short' })}
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <select 
            value={status} 
            onChange={e => setStatus(e.target.value)}
            onClick={e => e.stopPropagation()}
            className="px-2 py-1 bg-surface border border-border rounded text-sm text-text-primary outline-none"
          >
            <option value="PRESENT">PRESENT</option>
            <option value="ABSENT">ABSENT</option>
            <option value="HALF_DAY">HALF_DAY</option>
            <option value="ON_LEAVE">ON_LEAVE</option>
            <option value="HOLIDAY">HOLIDAY</option>
            <option value="WEEK_OFF">WEEK_OFF</option>
            <option value="NOT_CHECKED_IN">NOT_CHECKED_IN</option>
            <option value="LATE">LATE</option>
          </select>
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <input 
            type="time" 
            value={checkInTime} 
            onChange={e => setCheckInTime(e.target.value)}
            onClick={e => e.stopPropagation()}
            className="px-2 py-1 bg-surface border border-border rounded text-sm text-text-primary outline-none w-24"
          />
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <input 
            type="time" 
            value={checkOutTime} 
            onChange={e => setCheckOutTime(e.target.value)}
            onClick={e => e.stopPropagation()}
            className="px-2 py-1 bg-surface border border-border rounded text-sm text-text-primary outline-none w-24"
          />
        </td>
        <td colSpan={3} className="px-4 py-3 text-xs text-text-muted">
          Manual Override
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-right">
          <div className="flex items-center justify-end gap-2">
            <button 
              onClick={handleSave} 
              disabled={saving}
              className="p-1 rounded bg-green-500/20 text-green-400 hover:bg-green-500/30 transition-colors"
            >
              <Check size={16} />
            </button>
            <button 
              onClick={handleCancel} 
              disabled={saving}
              className="p-1 rounded bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr
      onClick={onClick}
      className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer group"
    >
      <td className="px-4 py-3 text-sm text-text-primary whitespace-nowrap">
        {new Date(att.date).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}
      </td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
        {new Date(att.date).toLocaleDateString('en', { weekday: 'short' })}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        <div className="flex flex-col items-start gap-1">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColors[att.status] || 'bg-surface text-text-muted border-border'}`}>
            {att.status?.replace('_', ' ')}
          </span>
          {att.isManual && (
            <span className="text-[10px] bg-primary-500/10 text-primary-400 px-1.5 rounded" title="Manually Edited / System Override">
              Manual / System
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
        {att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }) : '—'}
      </td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
        {att.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }) : '—'}
      </td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
        {att.workingHours ? `${att.workingHours}h` : att.totalTimerSec ? `${(att.totalTimerSec / 3600).toFixed(1)}h` : '—'}
      </td>
      <td className="px-4 py-3 text-sm whitespace-nowrap">
        {att.lateMinutes && att.lateMinutes > 0 ? (
          <span className="text-yellow-400">{att.lateMinutes}m late</span>
        ) : (
          <span className="text-green-400 text-xs">On time</span>
        )}
      </td>
      <td className="px-4 py-3 text-sm whitespace-nowrap">
        {att.checkInLat && att.checkInLng ? (
          <span className="flex items-center gap-1 text-primary-400 text-xs">
            <MapPin size={12} /> GPS
          </span>
        ) : (
          <span className="text-text-muted text-xs">—</span>
        )}
      </td>
      <td className="px-4 py-3 text-xs text-text-secondary max-w-[200px] truncate" title={att.remarks}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">{att.remarks || '—'}</span>
          {isSuperAdmin && (
            <button 
              onClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
              className="p-1 rounded bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0"
              title="Manual Override"
            >
              <Edit3 size={14} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
