/**
 * Utility to get a YYYY-MM-DD string formatted in the user's local timezone.
 * Avoids the UTC offset bug where new Date().toISOString().split('T')[0]
 * returns yesterday's date in Indian Standard Time (UTC+5:30) between midnight and 5:30 AM.
 */
export const getLocalDateStr = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Returns timezone-safe start and end date strings ('YYYY-MM-01' and 'YYYY-MM-DD') for a month ('YYYY-MM').
 * Avoids the UTC offset bug where new Date(year, m, 0).toISOString().split('T')[0]
 * shifts backwards by 5:30 hours in IST and cuts off the last day of the month.
 */
export const getMonthDateRange = (monthStr?: string): { startDate: string; endDate: string } => {
  let year: number;
  let month: number;
  if (monthStr && monthStr.includes('-')) {
    const [y, m] = monthStr.split('-');
    year = Number(y) || new Date().getFullYear();
    month = Number(m) || (new Date().getMonth() + 1);
  } else {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
  }
  const lastDay = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${dd}`,
  };
};

/**
 * Format a date string (YYYY-MM-DD or ISO) into human-readable Indian format: "22 Sep 2026"
 */
export const formatDisplayDate = (dateStr?: string | Date | null): string => {
  if (!dateStr) return '—';
  if (typeof dateStr === 'string') {
    const isPureDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) || dateStr.endsWith('T00:00:00.000Z') || dateStr.endsWith('T00:00:00Z');
    if (isPureDate) {
      const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${d} ${months[m - 1]} ${y}`;
      }
    }
  }
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Format time in 12-hour AM/PM format in user's local timezone: e.g. "10:30 AM"
 */
export const formatDisplayTime = (timeInput?: string | Date | null): string => {
  if (!timeInput) return '—';
  if (timeInput instanceof Date) {
    if (isNaN(timeInput.getTime())) return '—';
    return timeInput.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  const str = String(timeInput).trim();
  if (/^\d{1,2}:\d{2}(\s*[AaPp][Mm])$/.test(str)) {
    return str;
  }
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)) {
    const [hh, mm] = str.split(':').map(Number);
    const period = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 || 12;
    return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${period}`;
  }
  const d = new Date(str);
  if (isNaN(d.getTime())) return str;
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

/**
 * Format full date & time in user's local timezone: e.g. "29 Sep 2026, 09:25 AM"
 */
export const formatDisplayDateTime = (dateTimeInput?: string | Date | null): string => {
  if (!dateTimeInput) return '—';
  const d = typeof dateTimeInput === 'string' ? new Date(dateTimeInput) : dateTimeInput;
  if (isNaN(d.getTime())) return String(dateTimeInput);
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
};

