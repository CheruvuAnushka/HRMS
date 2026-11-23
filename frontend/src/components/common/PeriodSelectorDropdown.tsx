import { useState, useEffect, useRef, useMemo } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';

export interface PeriodValue {
  timeframe?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
}

interface PeriodSelectorDropdownProps {
  timeframe?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  onChange: (val: PeriodValue) => void;
  onClear: () => void;
  labelPrefix?: string;
}

export default function PeriodSelectorDropdown({
  timeframe = '',
  date = '',
  startDate = '',
  endDate = '',
  onChange,
  onClear,
  labelPrefix = 'Period'
}: PeriodSelectorDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const activeLabel = useMemo(() => {
    if (timeframe === 'today') return 'Today';
    if (timeframe === 'week' || timeframe === '7day') return 'This Week';
    if (timeframe === 'month') return 'This Month';
    if (date) return `Date: ${date}`;
    if (startDate && endDate) return `${startDate} → ${endDate}`;
    return 'All Time';
  }, [timeframe, date, startDate, endDate]);

  const isCustomActive = Boolean(timeframe || date || (startDate && endDate));

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          isCustomActive
            ? 'bg-primary-50 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300 shadow-2xs'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
        }`}
      >
        <Calendar size={13} className={isCustomActive ? 'text-primary-600 dark:text-primary-400' : 'text-text-muted'} />
        <span>{labelPrefix}: {activeLabel}</span>
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-xl z-50 p-4 space-y-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-bold text-text-primary">
            <span>Filter by Date Range</span>
            {isCustomActive && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setIsOpen(false);
                }}
                className="text-[11px] text-primary-600 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'all', label: 'All Time', action: () => onChange({}) },
              { id: 'today', label: 'Today', action: () => onChange({ timeframe: 'today' }) },
              { id: 'week', label: 'This Week', action: () => onChange({ timeframe: 'week' }) },
              { id: 'month', label: 'This Month', action: () => onChange({ timeframe: 'month' }) }
            ].map((p) => {
              const active = p.id === 'all' ? !isCustomActive : timeframe === p.id && !date && !startDate;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    p.action();
                    setIsOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary-600 text-white font-semibold'
                      : 'hover:bg-surface-hover text-text-primary'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="block text-[11px] font-semibold text-text-secondary">Single Date</label>
            <input
              type="date"
              value={date || ''}
              onChange={(e) => {
                if (e.target.value) {
                  onChange({ date: e.target.value });
                  setIsOpen(false);
                }
              }}
              className="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary focus:ring-1 focus:ring-primary-500"
            />
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="block text-[11px] font-semibold text-text-secondary">Custom Range</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={startDate || ''}
                placeholder="Start"
                onChange={(e) => onChange({ startDate: e.target.value, endDate })}
                className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
              />
              <input
                type="date"
                value={endDate || ''}
                placeholder="End"
                onChange={(e) => onChange({ startDate, endDate: e.target.value })}
                className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
              />
            </div>
            {startDate && endDate && (
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full mt-1 px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              >
                Apply Range
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
