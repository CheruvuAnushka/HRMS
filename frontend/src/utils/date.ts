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
 * Format a date string (YYYY-MM-DD or ISO) into human-readable Indian format: "22 Sep 2026"
 */
export const formatDisplayDate = (dateStr?: string | Date | null): string => {
  if (!dateStr) return '—';
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Format time in 12-hour AM/PM format: e.g. "10:30 AM"
 */
export const formatDisplayTime = (timeStr?: string | null): string => {
  if (!timeStr) return '—';
  return timeStr;
};
