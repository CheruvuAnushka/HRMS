import React, { useState } from 'react';
import { Edit3, Check, X, Loader } from 'lucide-react';
import api from '../../services/api';
import { StatusBadge } from './AttendancePage';

export function EditableCompanyAttendanceRow({ att, isSuperAdmin, onUpdated, onClick, navigate }: any) {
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
        employeeId: att.employeeId || att.employee?.id,
        records: [{
          date: att.date.split('T')[0],
          status,
          checkInTime: checkInTime || undefined,
          checkOutTime: checkOutTime || undefined,
          remarks: '' // Backend adds "[Admin]: ..."
        }]
      };
      await api.put('/attendance/manual-update', payload);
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
        <td className="px-4 py-3 text-sm text-text-primary whitespace-nowrap">{new Date(att.date).toLocaleDateString()}</td>
        <td className="px-4 py-3 text-sm font-medium text-text-primary whitespace-nowrap">
          {att.employee?.firstName} {att.employee?.lastName}
        </td>
        <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.employee?.employeeCode}</td>
        <td className="px-4 py-3 whitespace-nowrap">
          <select 
            value={status} 
            onChange={e => setStatus(e.target.value)}
            onClick={e => e.stopPropagation()}
            className="px-2 py-1 bg-surface border border-border rounded text-sm text-text-primary outline-none"
            disabled={saving}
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
            disabled={saving}
          />
        </td>
        <td className="px-4 py-3 whitespace-nowrap">
          <input 
            type="time" 
            value={checkOutTime} 
            onChange={e => setCheckOutTime(e.target.value)}
            onClick={e => e.stopPropagation()}
            className="px-2 py-1 bg-surface border border-border rounded text-sm text-text-primary outline-none w-24"
            disabled={saving}
          />
        </td>
        <td colSpan={1} className="px-4 py-3 text-xs text-text-muted">
          Override
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-right">
          <div className="flex items-center justify-end gap-2">
            <button 
              onClick={handleSave} 
              disabled={saving}
              className="p-1 rounded bg-green-500/20 text-green-400 hover:bg-green-500/30 transition-colors"
            >
              {saving ? <Loader size={16} className="animate-spin" /> : <Check size={16} />}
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
    <tr key={att.id} onClick={onClick} className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer group">
      <td className="px-4 py-3 text-sm text-text-primary whitespace-nowrap">{new Date(att.date).toLocaleDateString()}</td>
      <td className="px-4 py-3 text-sm font-medium text-text-primary whitespace-nowrap">
        <span className="hover:text-primary-600 hover:underline cursor-pointer" onClick={(e) => {
          e.stopPropagation();
          if (att.employee?.id) {
            navigate(`/employees/${att.employee.id}`, { state: { tab: 'attendance_history' } });
          }
        }}>
          {att.employee?.firstName} {att.employee?.lastName}
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.employee?.employeeCode}</td>
      <td className="px-4 py-3 whitespace-nowrap">
        <div className="flex items-center gap-1">
          <StatusBadge status={att.status} />
          {att.isManual && <span className="text-[9px] bg-primary-500/10 text-primary-400 px-1 rounded">Manual</span>}
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
      <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.workingHours ? `${att.workingHours}h` : '—'}</td>
      <td className="px-4 py-3 whitespace-nowrap text-right">
        {isSuperAdmin ? (
          <button 
            onClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
            className="p-1 rounded bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors opacity-0 group-hover:opacity-100"
            title="Manual Override"
          >
            <Edit3 size={14} />
          </button>
        ) : <span className="text-transparent w-6 inline-block">-</span>}
      </td>
    </tr>
  );
}
