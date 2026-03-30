import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Clock, MapPin, CheckCircle } from 'lucide-react';

export default function AttendancePage() {
  const [attendances, setAttendances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    const endDate = now.toISOString().split('T')[0];
    api.get('/attendance/my-attendance', { params: { startDate, endDate } })
      .then((res) => setAttendances(res.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleCheckIn = async () => {
    setCheckingIn(true);
    try {
      // Get location
      let latitude, longitude;
      try {
        const pos: GeolocationPosition = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
        );
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      } catch { /* Location not available */ }

      await api.post('/attendance/check-in', { latitude, longitude });
      alert('Checked in successfully!');
      window.location.reload();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Check-in failed');
    }
    setCheckingIn(false);
  };

  const handleCheckOut = async () => {
    try {
      let latitude, longitude;
      try {
        const pos: GeolocationPosition = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
        );
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      } catch {}

      await api.post('/attendance/check-out', { latitude, longitude });
      alert('Checked out successfully!');
      window.location.reload();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Check-out failed');
    }
  };

  const statusColors: Record<string, string> = {
    PRESENT: 'bg-accent-500/20 text-accent-500',
    ABSENT: 'bg-danger-500/20 text-danger-500',
    HALF_DAY: 'bg-warning-500/20 text-warning-500',
    ON_LEAVE: 'bg-primary-500/20 text-primary-400',
    HOLIDAY: 'bg-primary-400/20 text-primary-300',
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Attendance</h1>
          <p className="text-sm text-text-muted">Track your daily attendance</p>
        </div>
        <div className="flex gap-3">
          <button onClick={handleCheckIn} disabled={checkingIn}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-accent-500 to-accent-600 text-white rounded-lg text-sm font-medium hover:from-accent-500/90 hover:to-accent-600/90 transition-all shadow-lg shadow-accent-600/25 disabled:opacity-50">
            <Clock size={16} /> {checkingIn ? 'Checking in...' : 'Check In'}
          </button>
          <button onClick={handleCheckOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-border text-text-primary rounded-lg text-sm font-medium hover:bg-surface-hover transition-all">
            <CheckCircle size={16} /> Check Out
          </button>
        </div>
      </div>

      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              {['Date', 'Status', 'Check In', 'Check Out', 'Working Hours'].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-border">
                  {Array.from({ length: 5 }).map((_, j) => (
                    <td key={j} className="px-4 py-3"><div className="h-4 bg-surface-lighter rounded animate-pulse w-20" /></td>
                  ))}
                </tr>
              ))
            ) : attendances.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-text-muted">No attendance records this month</td></tr>
            ) : attendances.map((att) => (
              <tr key={att.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                <td className="px-4 py-3 text-sm text-text-primary">{new Date(att.date).toLocaleDateString()}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[att.status] || ''}`}>{att.status}</span>
                </td>
                <td className="px-4 py-3 text-sm text-text-secondary">{att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString() : '-'}</td>
                <td className="px-4 py-3 text-sm text-text-secondary">{att.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString() : '-'}</td>
                <td className="px-4 py-3 text-sm text-text-secondary">{att.workingHours ? `${att.workingHours}h` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
