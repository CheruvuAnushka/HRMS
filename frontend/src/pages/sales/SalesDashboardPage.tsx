import { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Users, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  PhoneCall, 
  FileText, 
  CreditCard, 
  ArrowUpRight, 
  MapPin, 
  RefreshCw, 
  ChevronRight,
  UserCheck,
  CalendarDays,
  Filter,
  X,
  Trophy,
  Search,
  CheckCircle,
  Building2,
  ChevronDown,
  ExternalLink,
  Phone,
  ArrowLeft,
  Layers,
  Sparkles
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { getLocalDateStr } from '../../utils/date';
import { INDIAN_STATES, getDistrictsForState } from '../../utils/indiaGeo';
import SearchableDropdown from '../../components/common/SearchableDropdown';

// Executive Color palette helper for dynamic CRM roles in hierarchy
const ROLE_COLOR_PALETTES = [
  // GM - Subtle Slate / Indigo
  { bg: 'bg-slate-100', text: 'text-slate-800', border: 'border border-slate-300', pillBg: 'bg-slate-200', pillText: 'text-slate-900' },
  // RM - Subtle Violet
  { bg: 'bg-violet-50', text: 'text-violet-800', border: 'border border-violet-200', pillBg: 'bg-violet-200/70', pillText: 'text-violet-900' },
  // SM - Subtle Teal
  { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border border-teal-200', pillBg: 'bg-teal-200/70', pillText: 'text-teal-900' },
  // Coordinator - Subtle Amber
  { bg: 'bg-amber-50', text: 'text-amber-900', border: 'border border-amber-200', pillBg: 'bg-amber-200/70', pillText: 'text-amber-900' },
  // ASM - Subtle Sky
  { bg: 'bg-sky-50', text: 'text-sky-800', border: 'border border-sky-200', pillBg: 'bg-sky-200/70', pillText: 'text-sky-900' },
  // Executive - Subtle Neutral Zinc
  { bg: 'bg-zinc-100', text: 'text-zinc-800', border: 'border border-zinc-200', pillBg: 'bg-zinc-200', pillText: 'text-zinc-900' },
  // Fallbacks
  { bg: 'bg-slate-50', text: 'text-slate-800', border: 'border border-slate-200', pillBg: 'bg-slate-200/80', pillText: 'text-slate-900' },
  { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border border-emerald-200', pillBg: 'bg-emerald-200/70', pillText: 'text-emerald-900' }
];

const getRoleColors = (index: number, code?: string) => {
  const upper = (code || '').toUpperCase();
  if (upper === 'GM') return ROLE_COLOR_PALETTES[0];
  if (upper === 'RM') return ROLE_COLOR_PALETTES[1];
  if (upper === 'SM') return ROLE_COLOR_PALETTES[2];
  if (upper === 'COORDINATOR') return ROLE_COLOR_PALETTES[3];
  if (upper === 'ASM') return ROLE_COLOR_PALETTES[4];
  if (upper === 'EXECUTIVE') return ROLE_COLOR_PALETTES[5];
  return ROLE_COLOR_PALETTES[index % ROLE_COLOR_PALETTES.length];
};

// Helper to group Table 1 dealer districts by configured CRM Zones
function groupDealerDistrictsByZones(state: string, districts: any[], zonesList: any[], crmRoles: any[] = []) {
  const stateZones = (zonesList || []).filter(
    (z) => z.state.toLowerCase() === state.toLowerCase() && z.isActive !== false
  );

  if (stateZones.length === 0) {
    return null; // Fallback to flat district rows
  }

  const assignedDistrictNames = new Set<string>();
  const groups: Array<{
    zoneId: string;
    zoneName: string;
    isCustomZone: boolean;
    districts: any[];
    totalDealers: number;
    periodDealersAdded: number;
    unassigned: number;
    allDealers: any[];
    unassignedDealers: any[];
    roleBreakdowns: Record<string, { count: number; names: string[]; breakdown: any[] }>;
    gm: { count: number; names: string[]; breakdown: any[] };
    rm: { count: number; names: string[]; breakdown: any[] };
    sm: { count: number; names: string[]; breakdown: any[] };
    coordinator: { count: number; names: string[]; breakdown: any[] };
    asm: { count: number; names: string[]; breakdown: any[] };
    executive: { count: number; names: string[]; breakdown: any[] };
  }> = [];

  for (const zone of stateZones) {
    const zoneDistricts = districts.filter((d) =>
      (zone.districts || []).some((zd: string) => zd.toLowerCase() === (d.district || '').toLowerCase())
    );
    zoneDistricts.forEach((d) => assignedDistrictNames.add((d.district || '').toLowerCase()));

    const mergeDealerRoles = (roleKey: string) => {
      const personMap = new Map<string, { userId?: string; name: string; count: number; dealers: any[] }>();
      for (const d of zoneDistricts) {
        const roleObj = d.roleBreakdowns?.[roleKey] || d[roleKey.toLowerCase()] || d[roleKey];
        if (roleObj && Array.isArray(roleObj.breakdown)) {
          for (const item of roleObj.breakdown) {
            const id = item.userId || item.name;
            const existing = personMap.get(id);
            if (existing) {
              existing.count += (item.count || 0);
              existing.dealers = existing.dealers.concat(item.dealers || []);
            } else {
              personMap.set(id, {
                userId: item.userId,
                name: item.name,
                count: item.count || 0,
                dealers: [...(item.dealers || [])]
              });
            }
          }
        }
      }
      const breakdown = Array.from(personMap.values());
      const names = breakdown.map((p) => p.name);
      const count = breakdown.reduce((sum, p) => sum + p.count, 0);
      return { count, names, breakdown };
    };

    const roleBreakdowns: Record<string, { count: number; names: string[]; breakdown: any[] }> = {};
    for (const r of crmRoles) {
      roleBreakdowns[r.code] = mergeDealerRoles(r.code);
    }

    groups.push({
      zoneId: zone.id,
      zoneName: zone.name,
      isCustomZone: true,
      districts: zoneDistricts,
      totalDealers: zoneDistricts.reduce((sum, d) => sum + (d.totalDealers || 0), 0),
      periodDealersAdded: zoneDistricts.reduce((sum, d) => sum + (d.periodDealersAdded || 0), 0),
      unassigned: zoneDistricts.reduce((sum, d) => sum + (d.unassigned || 0), 0),
      allDealers: zoneDistricts.flatMap((d) => d.allDealers || []),
      unassignedDealers: zoneDistricts.flatMap((d) => d.unassignedDealers || []),
      roleBreakdowns,
      gm: roleBreakdowns['GM'] || mergeDealerRoles('gm'),
      rm: roleBreakdowns['RM'] || mergeDealerRoles('rm'),
      sm: roleBreakdowns['SM'] || mergeDealerRoles('sm'),
      coordinator: roleBreakdowns['COORDINATOR'] || mergeDealerRoles('coordinator'),
      asm: roleBreakdowns['ASM'] || mergeDealerRoles('asm'),
      executive: roleBreakdowns['EXECUTIVE'] || mergeDealerRoles('executive')
    });
  }

  // Any districts in this state not assigned to a zone
  const unzoned = districts.filter((d) => !assignedDistrictNames.has((d.district || '').toLowerCase()));
  if (unzoned.length > 0) {
    const mergeDealerRoles = (roleKey: string) => {
      const personMap = new Map<string, { userId?: string; name: string; count: number; dealers: any[] }>();
      for (const d of unzoned) {
        const roleObj = d.roleBreakdowns?.[roleKey] || d[roleKey.toLowerCase()] || d[roleKey];
        if (roleObj && Array.isArray(roleObj.breakdown)) {
          for (const item of roleObj.breakdown) {
            const id = item.userId || item.name;
            const existing = personMap.get(id);
            if (existing) {
              existing.count += (item.count || 0);
              existing.dealers = existing.dealers.concat(item.dealers || []);
            } else {
              personMap.set(id, {
                userId: item.userId,
                name: item.name,
                count: item.count || 0,
                dealers: [...(item.dealers || [])]
              });
            }
          }
        }
      }
      const breakdown = Array.from(personMap.values());
      const names = breakdown.map((p) => p.name);
      const count = breakdown.reduce((sum, p) => sum + p.count, 0);
      return { count, names, breakdown };
    };

    const roleBreakdowns: Record<string, { count: number; names: string[]; breakdown: any[] }> = {};
    for (const r of crmRoles) {
      roleBreakdowns[r.code] = mergeDealerRoles(r.code);
    }

    groups.push({
      zoneId: `unzoned-${state}`,
      zoneName: 'Other / General Districts',
      isCustomZone: false,
      districts: unzoned,
      totalDealers: unzoned.reduce((sum, d) => sum + (d.totalDealers || 0), 0),
      periodDealersAdded: unzoned.reduce((sum, d) => sum + (d.periodDealersAdded || 0), 0),
      unassigned: unzoned.reduce((sum, d) => sum + (d.unassigned || 0), 0),
      allDealers: unzoned.flatMap((d) => d.allDealers || []),
      unassignedDealers: unzoned.flatMap((d) => d.unassignedDealers || []),
      roleBreakdowns,
      gm: roleBreakdowns['GM'] || mergeDealerRoles('gm'),
      rm: roleBreakdowns['RM'] || mergeDealerRoles('rm'),
      sm: roleBreakdowns['SM'] || mergeDealerRoles('sm'),
      coordinator: roleBreakdowns['COORDINATOR'] || mergeDealerRoles('coordinator'),
      asm: roleBreakdowns['ASM'] || mergeDealerRoles('asm'),
      executive: roleBreakdowns['EXECUTIVE'] || mergeDealerRoles('executive')
    });
  }

  return groups;
}

// Helper to group Table 2 visits districts by configured CRM Zones
function groupVisitDistrictsByZones(state: string, districts: any[], zonesList: any[], crmRoles: any[] = []) {
  const stateZones = (zonesList || []).filter(
    (z) => z.state.toLowerCase() === state.toLowerCase() && z.isActive !== false
  );

  if (stateZones.length === 0) {
    return null; // Fallback to flat district rows
  }

  const assignedDistrictNames = new Set<string>();
  const groups: Array<{
    zoneId: string;
    zoneName: string;
    isCustomZone: boolean;
    districts: any[];
    total: number;
    completed: number;
    scheduled: number;
    followUps: number;
    allVisits: any[];
    completedVisits: any[];
    scheduledVisits: any[];
    followUpVisits: any[];
    roleBreakdowns: Record<string, { count: number; names: string[]; breakdown: any[] }>;
    gm: { count: number; names: string[]; breakdown: any[] };
    rm: { count: number; names: string[]; breakdown: any[] };
    sm: { count: number; names: string[]; breakdown: any[] };
    coordinator: { count: number; names: string[]; breakdown: any[] };
    asm: { count: number; names: string[]; breakdown: any[] };
    executive: { count: number; names: string[]; breakdown: any[] };
  }> = [];

  for (const zone of stateZones) {
    const zoneDistricts = districts.filter((d) =>
      (zone.districts || []).some((zd: string) => zd.toLowerCase() === (d.district || '').toLowerCase())
    );
    zoneDistricts.forEach((d) => assignedDistrictNames.add((d.district || '').toLowerCase()));

    const mergeVisitRoles = (roleKey: string) => {
      const personMap = new Map<string, { userId?: string; name: string; count: number; completedCount: number; visits: any[] }>();
      for (const d of zoneDistricts) {
        const roleObj = d.roleBreakdowns?.[roleKey] || d[roleKey.toLowerCase()] || d[roleKey];
        if (roleObj && Array.isArray(roleObj.breakdown)) {
          for (const item of roleObj.breakdown) {
            const id = item.userId || item.name;
            const existing = personMap.get(id);
            if (existing) {
              existing.count += (item.count || 0);
              existing.completedCount += (item.completedCount || 0);
              existing.visits = existing.visits.concat(item.visits || []);
            } else {
              personMap.set(id, {
                userId: item.userId,
                name: item.name,
                count: item.count || 0,
                completedCount: item.completedCount || 0,
                visits: [...(item.visits || [])]
              });
            }
          }
        }
      }
      const breakdown = Array.from(personMap.values());
      const names = breakdown.map((p) => p.name);
      const count = breakdown.reduce((sum, p) => sum + p.count, 0);
      return { count, names, breakdown };
    };

    const total = zoneDistricts.reduce((sum, d) => sum + (d.total || 0), 0);
    const completed = zoneDistricts.reduce((sum, d) => sum + (d.completed || 0), 0);
    const scheduled = zoneDistricts.reduce((sum, d) => sum + (d.scheduled || 0), 0);
    const followUps = zoneDistricts.reduce((sum, d) => sum + (d.followUps || 0), 0);

    const roleBreakdowns: Record<string, { count: number; names: string[]; breakdown: any[] }> = {};
    for (const r of crmRoles) {
      roleBreakdowns[r.code] = mergeVisitRoles(r.code);
    }

    groups.push({
      zoneId: zone.id,
      zoneName: zone.name,
      isCustomZone: true,
      districts: zoneDistricts,
      total,
      completed,
      scheduled,
      followUps,
      allVisits: zoneDistricts.flatMap((d) => d.allVisits || []),
      completedVisits: zoneDistricts.flatMap((d) => d.completedVisits || []),
      scheduledVisits: zoneDistricts.flatMap((d) => d.scheduledVisits || []),
      followUpVisits: zoneDistricts.flatMap((d) => d.followUpVisits || []),
      roleBreakdowns,
      gm: roleBreakdowns['GM'] || mergeVisitRoles('gm'),
      rm: roleBreakdowns['RM'] || mergeVisitRoles('rm'),
      sm: roleBreakdowns['SM'] || mergeVisitRoles('sm'),
      coordinator: roleBreakdowns['COORDINATOR'] || mergeVisitRoles('coordinator'),
      asm: roleBreakdowns['ASM'] || mergeVisitRoles('asm'),
      executive: roleBreakdowns['EXECUTIVE'] || mergeVisitRoles('executive')
    });
  }

  const unzoned = districts.filter((d) => !assignedDistrictNames.has((d.district || '').toLowerCase()));
  if (unzoned.length > 0) {
    const mergeVisitRoles = (roleKey: string) => {
      const personMap = new Map<string, { userId?: string; name: string; count: number; completedCount: number; visits: any[] }>();
      for (const d of unzoned) {
        const roleObj = d.roleBreakdowns?.[roleKey] || d[roleKey.toLowerCase()] || d[roleKey];
        if (roleObj && Array.isArray(roleObj.breakdown)) {
          for (const item of roleObj.breakdown) {
            const id = item.userId || item.name;
            const existing = personMap.get(id);
            if (existing) {
              existing.count += (item.count || 0);
              existing.completedCount += (item.completedCount || 0);
              existing.visits = existing.visits.concat(item.visits || []);
            } else {
              personMap.set(id, {
                userId: item.userId,
                name: item.name,
                count: item.count || 0,
                completedCount: item.completedCount || 0,
                visits: [...(item.visits || [])]
              });
            }
          }
        }
      }
      const breakdown = Array.from(personMap.values());
      const names = breakdown.map((p) => p.name);
      const count = breakdown.reduce((sum, p) => sum + p.count, 0);
      return { count, names, breakdown };
    };

    const total = unzoned.reduce((sum, d) => sum + (d.total || 0), 0);
    const completed = unzoned.reduce((sum, d) => sum + (d.completed || 0), 0);
    const scheduled = unzoned.reduce((sum, d) => sum + (d.scheduled || 0), 0);
    const followUps = unzoned.reduce((sum, d) => sum + (d.followUps || 0), 0);

    const roleBreakdowns: Record<string, { count: number; names: string[]; breakdown: any[] }> = {};
    for (const r of crmRoles) {
      roleBreakdowns[r.code] = mergeVisitRoles(r.code);
    }

    groups.push({
      zoneId: `unzoned-${state}`,
      zoneName: 'Other / General Districts',
      isCustomZone: false,
      districts: unzoned,
      total,
      completed,
      scheduled,
      followUps,
      allVisits: unzoned.flatMap((d) => d.allVisits || []),
      completedVisits: unzoned.flatMap((d) => d.completedVisits || []),
      scheduledVisits: unzoned.flatMap((d) => d.scheduledVisits || []),
      followUpVisits: unzoned.flatMap((d) => d.followUpVisits || []),
      roleBreakdowns,
      gm: roleBreakdowns['GM'] || mergeVisitRoles('gm'),
      rm: roleBreakdowns['RM'] || mergeVisitRoles('rm'),
      sm: roleBreakdowns['SM'] || mergeVisitRoles('sm'),
      coordinator: roleBreakdowns['COORDINATOR'] || mergeVisitRoles('coordinator'),
      asm: roleBreakdowns['ASM'] || mergeVisitRoles('asm'),
      executive: roleBreakdowns['EXECUTIVE'] || mergeVisitRoles('executive')
    });
  }

  return groups;
}

// ─── COMPACT "+N MORE" STAFF POPOVER FOR HIERARCHY CELLS ───
function StaffMorePopover({
  roleLabel,
  locationLabel,
  type,
  items,
  badgeClasses,
  onSelect
}: {
  roleLabel: string;
  locationLabel: string;
  type: 'dealers' | 'visits';
  items: any[];
  badgeClasses: { bg: string; text: string; border: string; pillBg: string; pillText: string };
  onSelect: (item: any) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative inline-block" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-colors cursor-pointer shadow-2xs"
        title={`View ${items.length} more ${roleLabel} staff in ${locationLabel}`}
      >
        <span>+{items.length} more</span>
        <ChevronDown className={`w-2.5 h-2.5 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-64 bg-white rounded-xl shadow-xl border border-slate-200 p-2.5 animate-in fade-in zoom-in-95 duration-100 text-left">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
            <span className="text-[11px] font-bold text-slate-800">
              {roleLabel} ({items.length} more)
            </span>
            <span className="text-[10px] text-slate-400 truncate max-w-[120px]">{locationLabel}</span>
          </div>
          <div className="max-h-48 overflow-y-auto space-y-1 pr-0.5">
            {items.map((person: any) => (
              <button
                key={person.userId || person.name}
                type="button"
                onClick={() => {
                  onSelect(person);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer text-left ${badgeClasses.text}`}
              >
                <span className="truncate pr-2">{person.name}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${badgeClasses.pillBg} ${badgeClasses.pillText} flex-shrink-0`}>
                  {type === 'dealers' ? person.count : `${person.count} (${person.completedCount || 0} done)`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PERIOD SELECTOR DROPDOWN (REPLACES LINEAR BUTTON JUNGLE) ───
function PeriodSelectorDropdown({
  timeframe,
  setTimeframe,
  selectedDate,
  setSelectedDate,
  selectedMonth,
  setSelectedMonth,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  timeframeLabel
}: {
  timeframe: 'today' | 'week' | 'month' | 'select_month' | 'date' | 'custom';
  setTimeframe: (val: any) => void;
  selectedDate: string;
  setSelectedDate: (val: string) => void;
  selectedMonth: string;
  setSelectedMonth: (val: string) => void;
  startDate: string;
  setStartDate: (val: string) => void;
  endDate: string;
  setEndDate: (val: string) => void;
  timeframeLabel: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Element | null;
      // If click was inside a portaled SearchableDropdown menu (rendered via createPortal to body), ignore
      if (target && (target.closest('.fixed') || target.closest('[data-portal]'))) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 shadow-2xs transition-all cursor-pointer group"
      >
        <Calendar className="w-3.5 h-3.5 text-primary-600 group-hover:scale-110 transition-transform" />
        <span>Period: <span className="text-primary-700">{timeframeLabel}</span></span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 z-40 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 space-y-3 animate-in fade-in zoom-in-95 duration-100 text-left">
          <div className="pb-2 border-b border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Quick Presets
            </span>
            <div className="grid grid-cols-3 gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => {
                  setTimeframe('today');
                  setIsOpen(false);
                }}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  timeframe === 'today'
                    ? 'bg-primary-600 text-white font-bold shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeframe('week');
                  setIsOpen(false);
                }}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  timeframe === 'week'
                    ? 'bg-primary-600 text-white font-bold shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeframe('month');
                  setIsOpen(false);
                }}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  timeframe === 'month'
                    ? 'bg-primary-600 text-white font-bold shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                This Month
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Specific Date / Range
            </span>

            {/* Select Month */}
            <div className={`p-2 rounded-xl border transition-all ${timeframe === 'select_month' ? 'border-primary-500 bg-primary-50/30' : 'border-slate-200 bg-slate-50/50'}`}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-800 cursor-pointer" onClick={() => setTimeframe('select_month')}>
                  By Month
                </label>
                {timeframe === 'select_month' && <span className="text-[10px] font-bold text-primary-600">Active</span>}
              </div>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setTimeframe('select_month');
                }}
                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-primary-500 font-semibold"
              />
            </div>

            {/* Specific Date */}
            <div className={`p-2 rounded-xl border transition-all ${timeframe === 'date' ? 'border-primary-500 bg-primary-50/30' : 'border-slate-200 bg-slate-50/50'}`}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-800 cursor-pointer" onClick={() => setTimeframe('date')}>
                  Single Date
                </label>
                {timeframe === 'date' && <span className="text-[10px] font-bold text-primary-600">Active</span>}
              </div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setTimeframe('date');
                }}
                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-primary-500 font-semibold"
              />
            </div>

            {/* Custom Range */}
            <div className={`p-2 rounded-xl border transition-all ${timeframe === 'custom' ? 'border-primary-500 bg-primary-50/30' : 'border-slate-200 bg-slate-50/50'}`}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-800 cursor-pointer" onClick={() => setTimeframe('custom')}>
                  Custom Date Range
                </label>
                {timeframe === 'custom' && <span className="text-[10px] font-bold text-primary-600">Active</span>}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="text-[10px] text-slate-500 font-medium block mb-0.5">Start</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setTimeframe('custom');
                    }}
                    className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-primary-500 font-semibold"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-medium block mb-0.5">End</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setTimeframe('custom');
                    }}
                    className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-primary-500 font-semibold"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── TERRITORY & STAFF FILTERS DROPDOWN (REPLACES INLINE STRIP) ───
function TerritoryFilterDropdown({
  selectedEmployeeId,
  setSelectedEmployeeId,
  selectedState,
  setSelectedState,
  selectedZone,
  setSelectedZone,
  selectedDistrict,
  setSelectedDistrict,
  pincode,
  setPincode,
  teamUsers,
  zones,
  availableDistricts,
  hasActiveFilters,
  activeFilterCount,
  clearFilters
}: {
  selectedEmployeeId: string;
  setSelectedEmployeeId: (val: string) => void;
  selectedState: string;
  setSelectedState: (val: string) => void;
  selectedZone: string;
  setSelectedZone: (val: string) => void;
  selectedDistrict: string;
  setSelectedDistrict: (val: string) => void;
  pincode: string;
  setPincode: (val: string) => void;
  teamUsers: any[];
  zones: any[];
  availableDistricts: string[];
  hasActiveFilters: boolean | string;
  activeFilterCount: number;
  clearFilters: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Element | null;
      // If click was inside a portaled SearchableDropdown menu (rendered via createPortal to body), ignore
      if (target && (target.closest('.fixed') || target.closest('[data-portal]'))) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold shadow-2xs transition-all cursor-pointer ${
          hasActiveFilters
            ? 'bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Filter className={`w-3.5 h-3.5 ${hasActiveFilters ? 'text-indigo-600' : 'text-slate-500'}`} />
        <span>Filters</span>
        {activeFilterCount > 0 && (
          <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
            {activeFilterCount}
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 z-40 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 space-y-3.5 animate-in fade-in zoom-in-95 duration-100 text-left">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h4 className="text-xs font-bold text-slate-900">Territory & Staff Filters</h4>
              <p className="text-[10px] text-slate-500">Drill down into specific personnel or geography</p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-800 transition-colors"
              >
                Reset All
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {/* Particular Employee */}
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Sales Representative / Leader
              </label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All Employees / Roles' },
                  ...teamUsers.map((u) => ({
                    value: u.id,
                    label: `${u.firstName} ${u.lastName}${u.crmRole ? ` [${u.crmRole}]` : ''}`.trim()
                  }))
                ]}
                value={selectedEmployeeId}
                onChange={setSelectedEmployeeId}
                placeholder="All Employees / Roles"
                allowClear={true}
                buttonClassName="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium flex items-center justify-between"
              />
            </div>

            {/* State */}
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                State
              </label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All States' },
                  ...INDIAN_STATES.map((s) => ({ value: s.name, label: s.name }))
                ]}
                value={selectedState}
                onChange={(val) => {
                  setSelectedState(val);
                  setSelectedZone('');
                  setSelectedDistrict('');
                }}
                placeholder="All States"
                allowClear={true}
                buttonClassName="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium flex items-center justify-between"
              />
            </div>

            {/* Zone (if state selected) */}
            {selectedState && (
              <div>
                <label className="text-[11px] font-bold text-indigo-900 block mb-1">
                  CRM Zone
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Zones' },
                    ...zones
                      .filter((z) => z.state.toLowerCase() === selectedState.toLowerCase() && z.isActive !== false)
                      .map((z) => ({ value: z.id, label: z.name }))
                  ]}
                  value={selectedZone}
                  onChange={(val) => {
                    setSelectedZone(val);
                    setSelectedDistrict('');
                  }}
                  placeholder="All Zones"
                  allowClear={true}
                  buttonClassName="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg text-xs text-indigo-900 bg-indigo-50/50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium flex items-center justify-between"
                />
              </div>
            )}

            {/* District */}
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                District
              </label>
              <SearchableDropdown
                options={[
                  { value: '', label: selectedState ? 'All Districts' : 'Pick a State first' },
                  ...availableDistricts.map((d: string) => ({ value: d, label: d }))
                ]}
                value={selectedDistrict}
                onChange={setSelectedDistrict}
                placeholder={selectedState ? 'All Districts' : 'Pick a State first'}
                disabled={!selectedState}
                allowClear={true}
                buttonClassName="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 hover:bg-white focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium flex items-center justify-between"
              />
            </div>

            {/* Pincode */}
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Pincode
              </label>
              <input
                type="text"
                placeholder="6-digit Pincode"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 font-medium"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-medium">
              {activeFilterCount} filter{activeFilterCount === 1 ? '' : 's'} applied
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors"
            >
              Apply & Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SYNCHRONIZED FULL-PAGE SKELETON LOADER ───
function DashboardSkeleton() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto py-2 animate-pulse">
      {/* Top Header Skeleton */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-2">
            <div className="h-6 w-64 bg-slate-200 rounded-lg" />
            <div className="h-3.5 w-96 bg-slate-100 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-36 bg-slate-200 rounded-xl" />
            <div className="h-9 w-28 bg-slate-200 rounded-xl" />
            <div className="h-9 w-9 bg-slate-100 rounded-xl" />
          </div>
        </div>
      </div>

      {/* KPI Cards Skeleton (6 cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="bg-white p-4 rounded-2xl border border-slate-200 h-32 flex flex-col justify-between">
            <div className="flex justify-between items-center">
              <div className="h-3.5 w-24 bg-slate-200 rounded" />
              <div className="w-8 h-8 rounded-xl bg-slate-100" />
            </div>
            <div className="space-y-1.5">
              <div className="h-7 w-20 bg-slate-200 rounded" />
              <div className="h-3 w-16 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
        {/* Financial performance card skeleton */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 h-32 col-span-1 sm:col-span-2 md:col-span-3 xl:col-span-3 flex flex-col justify-between">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100">
            <div className="h-4 w-48 bg-slate-200 rounded" />
            <div className="h-3 w-28 bg-slate-100 rounded" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {[1, 2, 3, 4].map((j) => (
              <div key={j} className="h-14 bg-slate-50 rounded-xl p-2 space-y-1.5">
                <div className="h-2.5 w-16 bg-slate-200 rounded" />
                <div className="h-4 w-20 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Table 1 Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex justify-between items-center pb-4 border-b border-slate-100">
          <div className="space-y-1.5">
            <div className="h-5 w-72 bg-slate-200 rounded" />
            <div className="h-3 w-96 bg-slate-100 rounded" />
          </div>
          <div className="h-8 w-44 bg-slate-100 rounded-lg" />
        </div>
        <div className="space-y-3 pt-2">
          <div className="h-8 bg-slate-100 rounded-lg w-full" />
          {[1, 2, 3, 4, 5, 6].map((k) => (
            <div key={k} className="h-12 bg-slate-50 rounded-lg flex items-center justify-between px-4 gap-4">
              <div className="h-4 w-28 bg-slate-200 rounded" />
              <div className="h-5 w-12 bg-slate-200 rounded" />
              <div className="h-4 w-12 bg-slate-200 rounded" />
              <div className="h-6 w-32 bg-slate-200 rounded" />
              <div className="h-6 w-32 bg-slate-200 rounded" />
              <div className="h-6 w-32 bg-slate-200 rounded" />
              <div className="h-5 w-12 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function SalesDashboardPage() {
  const navigate = useNavigate();

  // Timeframe filter state
  const [timeframe, setTimeframe] = useState<'today' | 'week' | 'month' | 'select_month' | 'date' | 'custom'>('today');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateStr());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );
  const [startDate, setStartDate] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = useState<string>(getLocalDateStr());

  // Drilldown Filter state
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedZone, setSelectedZone] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');

  // Zone Management state & collapse trackers
  const [zones, setZones] = useState<any[]>([]);
  const [table1ExpandedZones, setTable1ExpandedZones] = useState<Record<string, boolean>>({});
  const [table2ExpandedZones, setTable2ExpandedZones] = useState<Record<string, boolean>>({});

  // Table 1 drilldown & inline expansion state
  const [table1StateFilter, setTable1StateFilter] = useState<string>('');
  const [table1ExpandedStates, setTable1ExpandedStates] = useState<Record<string, boolean>>({});
  const [table1DistrictSearch, setTable1DistrictSearch] = useState<string>('');

  // Table 2 drilldown & inline expansion state
  const [table2StateFilter, setTable2StateFilter] = useState<string>('');
  const [table2ExpandedStates, setTable2ExpandedStates] = useState<Record<string, boolean>>({});
  const [table2DistrictSearch, setTable2DistrictSearch] = useState<string>('');

  // Transparency Drawer State
  const [transparencyDrawer, setTransparencyDrawer] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    type: 'dealers' | 'visits';
    items: any[];
  }>({
    isOpen: false,
    title: '',
    subtitle: '',
    type: 'dealers',
    items: []
  });
  const [drawerSearch, setDrawerSearch] = useState<string>('');

  // Table 3 Scoreboard filter & tab state
  const [scoreboardTab, setScoreboardTab] = useState<'overall' | 'visits' | 'quotations' | 'dealers'>('overall');
  const [scoreboardRoleFilter, setScoreboardRoleFilter] = useState<string>('ALL');
  const [scoreboardSearch, setScoreboardSearch] = useState<string>('');

  // Table 1 & Table 2 uniform compact staff mode (+N more popover)
  const [compactStaffView, setCompactStaffView] = useState<boolean>(true);

  // Team users for dropdown
  const [teamUsers, setTeamUsers] = useState<any[]>([]);

  // Dynamic CRM Roles loaded from tenant database hierarchy
  const [crmRoles, setCrmRoles] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<any>(null);

  // Fetch CRM Roles on mount
  useEffect(() => {
    api.get('/sales/roles')
      .then(res => {
        const list = Array.isArray(res.data) ? res.data : [];
        if (list.length > 0) {
          setCrmRoles(list.filter((r: any) => r.isActive !== false));
        }
      })
      .catch(err => console.error('Failed to load CRM roles:', err));
  }, []);

  // Fetch sales team users for drilldown dropdown
  useEffect(() => {
    api.get('/sales/team/users')
      .then(res => {
        const list = Array.isArray(res.data) ? res.data : (res.data?.teamUsers || []);
        setTeamUsers(list);
      })
      .catch(err => console.error('Failed to load team users:', err));
  }, []);

  // Fetch CRM Zones for zone-wise aggregation & drilldown
  useEffect(() => {
    api.get('/sales/zones')
      .then(res => {
        setZones(Array.isArray(res.data) ? res.data : []);
      })
      .catch(err => console.error('Failed to load CRM zones:', err));
  }, []);

  const fetchDashboardStats = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params: any = { timeframe };
      if (timeframe === 'date') params.date = selectedDate;
      if (timeframe === 'select_month') params.month = selectedMonth;
      if (timeframe === 'custom') {
        params.startDate = startDate;
        params.endDate = endDate;
      }

      if (selectedEmployeeId) params.employeeId = selectedEmployeeId;
      if (selectedState) params.state = selectedState;
      if (selectedZone) params.zoneId = selectedZone;
      if (selectedDistrict) params.district = selectedDistrict;
      if (pincode) params.pincode = pincode.trim();

      const res = await api.get('/sales/dashboard/dealer-stats', { params });
      setData(res.data);
      if (res.data?.crmRoles && Array.isArray(res.data.crmRoles) && res.data.crmRoles.length > 0) {
        setCrmRoles(res.data.crmRoles.filter((r: any) => r.isActive !== false));
      }
    } catch (err) {
      console.error('Failed to load dealer CRM dashboard stats:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const { user, isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : Boolean(isSuperAdmin);

  // Resolved CRM Roles sorted strictly by hierarchy level asc
  const effectiveRoles = useMemo(() => {
    if (crmRoles && crmRoles.length > 0) {
      return [...crmRoles].sort((a, b) => (a.level || 0) - (b.level || 0));
    }
    return [
      { code: 'GM', name: 'General Manager', level: 1 },
      { code: 'RM', name: 'Regional Manager', level: 2 },
      { code: 'COORDINATOR', name: 'Sales Coordinator', level: 3 },
      { code: 'SM', name: 'Sales Manager', level: 4 },
      { code: 'ASM', name: 'Area Sales Manager', level: 5 },
      { code: 'EXECUTIVE', name: 'Sales Executive', level: 6 }
    ];
  }, [crmRoles]);

  const lowestLevel = useMemo(() => {
    return effectiveRoles.length > 0 ? Math.max(...effectiveRoles.map((r) => r.level)) : 6;
  }, [effectiveRoles]);

  const viewerLevel = useMemo(() => {
    if (isAdmin) return 0;
    const roleCode = (user?.crmRole || '').toUpperCase();
    const matched = effectiveRoles.find((r) => r.code.toUpperCase() === roleCode);
    if (matched) return matched.level;
    return lowestLevel;
  }, [user, isAdmin, effectiveRoles, lowestLevel]);

  const isLowestLevelUser = !isAdmin && viewerLevel >= lowestLevel;

  // Top-to-bottom visibility:
  // Managers only see roles strictly BELOW them (level > viewerLevel).
  // Lowest person (Executive) sees NO hierarchy breakdown columns in overview tables!
  const visibleHierarchyRoles = useMemo(() => {
    if (isLowestLevelUser) return [];
    return effectiveRoles.filter((r) => r.level > viewerLevel);
  }, [effectiveRoles, viewerLevel, isLowestLevelUser]);

  useEffect(() => {
    fetchDashboardStats();
  }, [timeframe, selectedDate, selectedMonth, startDate, endDate, selectedEmployeeId, selectedState, selectedZone, selectedDistrict, pincode]);

  const clearFilters = () => {
    setSelectedEmployeeId('');
    setSelectedState('');
    setSelectedZone('');
    setSelectedDistrict('');
    setPincode('');
    setTimeframe('today');
  };

  const hasActiveFilters = Boolean(selectedEmployeeId || selectedState || selectedZone || selectedDistrict || pincode);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedEmployeeId) count++;
    if (selectedState) count++;
    if (selectedZone) count++;
    if (selectedDistrict) count++;
    if (pincode) count++;
    return count;
  }, [selectedEmployeeId, selectedState, selectedZone, selectedDistrict, pincode]);

  const availableDistricts = useMemo(() => {
    if (!selectedState) return [];
    if (selectedZone) {
      const z = zones.find((item) => item.id === selectedZone);
      if (z && z.districts && z.districts.length > 0) {
        return z.districts;
      }
    }
    return getDistrictsForState(selectedState);
  }, [selectedState, selectedZone, zones]);

  const getTimeframeLabel = () => {
    if (timeframe === 'today') return 'Today';
    if (timeframe === 'week') return 'This Week';
    if (timeframe === 'month') return 'This Month';
    if (timeframe === 'select_month') return selectedMonth;
    if (timeframe === 'date') return selectedDate;
    if (timeframe === 'custom') return `${startDate} to ${endDate}`;
    return 'Selected Period';
  };
  const timeframeLabel = getTimeframeLabel();

  const overview = data?.overview || {
    periodDealersAdded: 0,
    totalDealers: 0,
    meetingsScheduled: 0,
    totalMeetingsAllTime: 0,
    meetingsDone: 0,
    totalCompletedAllTime: 0,
    meetingsRemaining: 0,
    totalPendingAllTime: 0,
    pendingFollowUps: 0,
    quotationsCount: 0,
    quotationsValue: 0,
    quotationsAcceptedCount: 0,
    quotationsAcceptedValue: 0,
    paymentsCollected: 0,
    amountPendingFromAccepted: 0,
    totalQuotationsCount: 0,
    totalQuotationsValue: 0,
    totalQuotationsAcceptedCount: 0,
    totalQuotationsAcceptedValue: 0,
    totalPaymentsCollected: 0,
    totalAmountPendingFromAccepted: 0
  };

  const stateWiseDealerTable: any[] = data?.stateWiseDealerTable || [];
  const stateWiseDealerSummary = data?.stateWiseDealerSummary || {
    totalDealers: 0,
    totalGm: 0,
    totalRm: 0,
    totalSm: 0,
    totalAsm: 0,
    totalExecutive: 0,
    totalUnassigned: 0
  };

  const stateWiseVisitsTable: any[] = data?.stateWiseVisitsTable || [];
  const stateWiseVisitsSummary = stateWiseVisitsTable.reduce(
    (acc, st) => {
      acc.total += st.total || 0;
      acc.completed += st.completed || 0;
      acc.scheduled += st.scheduled || 0;
      acc.followUps += st.followUps || 0;
      return acc;
    },
    { total: 0, completed: 0, scheduled: 0, followUps: 0 }
  );
  const topStaffLeaderboard: any[] = data?.topStaffLeaderboard || [];
  const todaysMeetingsList: any[] = data?.todaysMeetingsList || [];
  const pendingFollowUpsList: any[] = data?.pendingFollowUpsList || [];

  // Computed scoreboard list for Table 3 with dynamic tab sorting, role filter, and text search
  const filteredScoreboardList = useMemo(() => {
    let list = [...topStaffLeaderboard];

    // Filter by Role
    if (scoreboardRoleFilter !== 'ALL') {
      list = list.filter((m) => (m.crmRole || 'EXECUTIVE').toUpperCase() === scoreboardRoleFilter.toUpperCase());
    }

    // Filter by Search term
    if (scoreboardSearch.trim()) {
      const term = scoreboardSearch.trim().toLowerCase();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(term) ||
          (m.email && m.email.toLowerCase().includes(term))
      );
    }

    // Sort based on active scoreboard tab
    if (scoreboardTab === 'visits') {
      list.sort(
        (a, b) =>
          (b.visitsDone || 0) - (a.visitsDone || 0) ||
          (b.visitsScheduled || 0) - (a.visitsScheduled || 0) ||
          (b.quotationsAcceptedCount || 0) - (a.quotationsAcceptedCount || 0)
      );
    } else if (scoreboardTab === 'quotations') {
      list.sort(
        (a, b) =>
          (b.quotationsAcceptedCount || 0) - (a.quotationsAcceptedCount || 0) ||
          (b.quotationsAcceptedValue || 0) - (a.quotationsAcceptedValue || 0) ||
          (b.quotationsValue || 0) - (a.quotationsValue || 0)
      );
    } else if (scoreboardTab === 'dealers') {
      list.sort(
        (a, b) =>
          (b.dealersAddedCount || 0) - (a.dealersAddedCount || 0) ||
          (b.dealersAssignedCount || 0) - (a.dealersAssignedCount || 0) ||
          (b.visitsDone || 0) - (a.visitsDone || 0)
      );
    } else {
      // overall
      list.sort(
        (a, b) =>
          (b.visitsDone || 0) - (a.visitsDone || 0) ||
          (b.quotationsAcceptedValue || 0) - (a.quotationsAcceptedValue || 0) ||
          (b.dealersAddedCount || 0) - (a.dealersAddedCount || 0) ||
          (b.quotationsValue || 0) - (a.quotationsValue || 0)
      );
    }

    return list;
  }, [topStaffLeaderboard, scoreboardTab, scoreboardRoleFilter, scoreboardSearch]);

  // Filtered items inside the Transparency Drawer
  const filteredDrawerItems = useMemo(() => {
    if (!drawerSearch.trim()) return transparencyDrawer.items;
    const q = drawerSearch.toLowerCase();
    if (transparencyDrawer.type === 'dealers') {
      return transparencyDrawer.items.filter((d: any) =>
        (d.name && d.name.toLowerCase().includes(q)) ||
        (d.phone && d.phone.toLowerCase().includes(q)) ||
        (d.district && d.district.toLowerCase().includes(q)) ||
        (d.contactPerson && d.contactPerson.toLowerCase().includes(q)) ||
        (d.city && d.city.toLowerCase().includes(q))
      );
    } else {
      return transparencyDrawer.items.filter((v: any) =>
        (v.dealerName && v.dealerName.toLowerCase().includes(q)) ||
        (v.visitorName && v.visitorName.toLowerCase().includes(q)) ||
        (v.purpose && v.purpose.toLowerCase().includes(q)) ||
        (v.district && v.district.toLowerCase().includes(q)) ||
        (v.notes && v.notes.toLowerCase().includes(q))
      );
    }
  }, [transparencyDrawer.items, drawerSearch, transparencyDrawer.type]);

  // Helper to render role partition chips for Dealer breakdown
  const renderDealerRoleChips = (
    roleData: { count: number; names: string[]; breakdown: any[] } | undefined,
    roleLabel: string,
    locationLabel: string,
    badgeClasses: { bg: string; text: string; border: string; pillBg: string; pillText: string }
  ) => {
    if (!roleData || !roleData.breakdown || roleData.breakdown.length === 0) {
      return <span className="text-slate-300 text-[11px] font-medium">—</span>;
    }

    const items = roleData.breakdown;
    const isExpanded = !compactStaffView || items.length <= 2;
    const visibleItems = isExpanded ? items : items.slice(0, 2);
    const hiddenItems = isExpanded ? [] : items.slice(2);

    return (
      <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
        {visibleItems.map((person: any) => (
          <button
            key={person.userId || person.name}
            type="button"
            onClick={() => {
              setTransparencyDrawer({
                isOpen: true,
                title: `${person.name} (${roleLabel})`,
                subtitle: `${person.count} Dealers assigned in ${locationLabel}`,
                type: 'dealers',
                items: person.dealers || []
              });
              setDrawerSearch('');
            }}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium ${badgeClasses.bg} ${badgeClasses.text} ${badgeClasses.border} hover:brightness-95 transition-all shadow-2xs cursor-pointer group`}
            title={`Click to inspect all ${person.count} dealers under ${person.name}`}
          >
            <span className="truncate max-w-[80px]">{person.name}</span>
            <span className={`px-1 py-0.2 rounded text-[10px] font-bold ${badgeClasses.pillBg} ${badgeClasses.pillText}`}>
              {person.count}
            </span>
          </button>
        ))}

        {hiddenItems.length > 0 && (
          <StaffMorePopover
            roleLabel={roleLabel}
            locationLabel={locationLabel}
            type="dealers"
            items={hiddenItems}
            badgeClasses={badgeClasses}
            onSelect={(person) => {
              setTransparencyDrawer({
                isOpen: true,
                title: `${person.name} (${roleLabel})`,
                subtitle: `${person.count} Dealers assigned in ${locationLabel}`,
                type: 'dealers',
                items: person.dealers || []
              });
              setDrawerSearch('');
            }}
          />
        )}
      </div>
    );
  };

  // Helper to render role partition chips for Visit progress
  const renderVisitRoleChips = (
    roleData: { count: number; names: string[]; breakdown: any[] } | undefined,
    roleLabel: string,
    locationLabel: string,
    badgeClasses: { bg: string; text: string; border: string; pillBg: string; pillText: string }
  ) => {
    if (!roleData || !roleData.breakdown || roleData.breakdown.length === 0) {
      return <span className="text-slate-300 text-[11px] font-medium">—</span>;
    }

    const items = roleData.breakdown;
    const isExpanded = !compactStaffView || items.length <= 2;
    const visibleItems = isExpanded ? items : items.slice(0, 2);
    const hiddenItems = isExpanded ? [] : items.slice(2);

    return (
      <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
        {visibleItems.map((person: any) => (
          <button
            key={person.userId || person.name}
            type="button"
            onClick={() => {
              setTransparencyDrawer({
                isOpen: true,
                title: `${person.name} (${roleLabel})`,
                subtitle: `${person.count} Visits (${person.completedCount || 0} completed) in ${locationLabel}`,
                type: 'visits',
                items: person.visits || []
              });
              setDrawerSearch('');
            }}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium ${badgeClasses.bg} ${badgeClasses.text} ${badgeClasses.border} hover:brightness-95 transition-all shadow-2xs cursor-pointer group`}
            title={`${person.name}: ${person.count} visits (${person.completedCount || 0} completed)`}
          >
            <span className="truncate max-w-[80px]">{person.name}</span>
            <span className={`px-1 py-0.2 rounded text-[10px] font-bold ${badgeClasses.pillBg} ${badgeClasses.pillText}`}>
              {person.count}
            </span>
          </button>
        ))}

        {hiddenItems.length > 0 && (
          <StaffMorePopover
            roleLabel={roleLabel}
            locationLabel={locationLabel}
            type="visits"
            items={hiddenItems}
            badgeClasses={badgeClasses}
            onSelect={(person) => {
              setTransparencyDrawer({
                isOpen: true,
                title: `${person.name} (${roleLabel})`,
                subtitle: `${person.count} Visits (${person.completedCount || 0} completed) in ${locationLabel}`,
                type: 'visits',
                items: person.visits || []
              });
              setDrawerSearch('');
            }}
          />
        )}
      </div>
    );
  };

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto py-2">
      {/* ─── Top Executive Command & Filter Bar ─── */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">Sales & Field CRM Overview</h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                <Sparkles className="w-3 h-3 text-indigo-500" />
                5-Tier Territory & Field Ops
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Live executive intelligence across State GM, Region RM, SM, Coordinator, ASM & Executive coverage
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Executive Period Selector Dropdown */}
            <PeriodSelectorDropdown
              timeframe={timeframe}
              setTimeframe={setTimeframe}
              selectedDate={selectedDate}
              setSelectedDate={setSelectedDate}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              startDate={startDate}
              setStartDate={setStartDate}
              endDate={endDate}
              setEndDate={setEndDate}
              timeframeLabel={timeframeLabel}
            />

            {/* Executive Territory & Staff Filters Dropdown */}
            <TerritoryFilterDropdown
              selectedEmployeeId={selectedEmployeeId}
              setSelectedEmployeeId={setSelectedEmployeeId}
              selectedState={selectedState}
              setSelectedState={setSelectedState}
              selectedZone={selectedZone}
              setSelectedZone={setSelectedZone}
              selectedDistrict={selectedDistrict}
              setSelectedDistrict={setSelectedDistrict}
              pincode={pincode}
              setPincode={setPincode}
              teamUsers={teamUsers}
              zones={zones}
              availableDistricts={availableDistricts}
              hasActiveFilters={hasActiveFilters}
              activeFilterCount={activeFilterCount}
              clearFilters={clearFilters}
            />

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => fetchDashboardStats(true)}
              disabled={refreshing}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              title="Refresh dashboard stats"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-primary-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* ─── Active Filter Dismissible Tag Pills ─── */}
        {activeFilterCount > 0 && (
          <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 flex-wrap text-xs">
            <span className="text-[11px] font-bold text-slate-400 mr-1">Active Filters:</span>
            {selectedEmployeeId && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                <span>Rep: {teamUsers.find((u) => u.id === selectedEmployeeId)?.firstName || 'Staff'}</span>
                <button
                  type="button"
                  onClick={() => setSelectedEmployeeId('')}
                  className="hover:text-indigo-950 p-0.5 cursor-pointer"
                  title="Remove staff filter"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {selectedState && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span>State: {selectedState}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedState('');
                    setSelectedZone('');
                    setSelectedDistrict('');
                  }}
                  className="hover:text-emerald-950 p-0.5 cursor-pointer"
                  title="Remove state filter"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {selectedZone && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                <span>Zone: {zones.find((z) => z.id === selectedZone)?.name || 'Zone'}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedZone('');
                    setSelectedDistrict('');
                  }}
                  className="hover:text-purple-950 p-0.5 cursor-pointer"
                  title="Remove zone filter"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {selectedDistrict && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                <span>District: {selectedDistrict}</span>
                <button
                  type="button"
                  onClick={() => setSelectedDistrict('')}
                  className="hover:text-teal-950 p-0.5 cursor-pointer"
                  title="Remove district filter"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {pincode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                <span>Pin: {pincode}</span>
                <button
                  type="button"
                  onClick={() => setPincode('')}
                  className="hover:text-amber-950 p-0.5 cursor-pointer"
                  title="Remove pincode filter"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="text-[11px] font-bold text-rose-600 hover:text-rose-800 ml-1.5 underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* ─── Primary Interactive KPI Cards (Individual Clickable Counters: Period vs Total Network) ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* 1. Dealer Network Card */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition-all flex flex-col justify-between overflow-hidden">
          {/* Top Counter: Added in Period */}
          <Link
            to={`/sales/dealers?${new URLSearchParams({
              timeframe,
              ...(timeframe === 'date' && selectedDate ? { date: selectedDate } : {}),
              ...(timeframe === 'select_month' && selectedMonth ? { month: selectedMonth } : {}),
              ...(timeframe === 'custom' && startDate ? { startDate, endDate } : {}),
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedZone ? { zoneId: selectedZone } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { assignedToId: selectedEmployeeId } : {}),
              ...(pincode ? { pincode } : {}),
            }).toString()}`}
            className="p-4 hover:bg-blue-50/50 transition-colors block group cursor-pointer"
            title={`View only dealers added ${timeframeLabel}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 group-hover:text-blue-600 transition-colors">
                Dealer Network
              </span>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-slate-900 group-hover:text-blue-600 transition-colors">
                  {loading ? '—' : `+${(overview.periodDealersAdded || 0).toLocaleString('en-IN')}`}
                </span>
                <span className="text-[11px] font-bold text-blue-600 ml-1.5">
                  Added {timeframeLabel}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-blue-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Open <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </Link>

          {/* Bottom Counter: Total Network All-Time */}
          <Link
            to={`/sales/dealers?${new URLSearchParams({
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedZone ? { zoneId: selectedZone } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { assignedToId: selectedEmployeeId } : {}),
              ...(pincode ? { pincode } : {}),
            }).toString()}`}
            className="px-4 py-2.5 bg-slate-50/70 hover:bg-blue-100/60 border-t border-slate-100 flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="View entire dealer network (all dealers)"
          >
            <span className="text-slate-500 font-medium group-hover:text-blue-900">Total Network:</span>
            <span className="font-extrabold text-slate-800 group-hover:text-blue-700 flex items-center gap-1">
              {loading ? '—' : overview.totalDealers.toLocaleString('en-IN')} dealers
              <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </Link>
        </div>

        {/* 2. Scheduled Visits Card */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 hover:shadow-md transition-all flex flex-col justify-between overflow-hidden">
          {/* Top Counter: In Period */}
          <Link
            to={`/sales/meetings?${new URLSearchParams({
              status: 'SCHEDULED',
              timeframe,
              ...(timeframe === 'today' ? { view: 'today' } : { view: 'all' }),
              ...(timeframe === 'date' && selectedDate ? { date: selectedDate } : {}),
              ...(timeframe === 'select_month' && selectedMonth ? { month: selectedMonth } : {}),
              ...(timeframe === 'custom' && startDate ? { startDate, endDate } : {}),
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
            }).toString()}`}
            className="p-4 hover:bg-indigo-50/50 transition-colors block group cursor-pointer"
            title={`View scheduled visits for ${timeframeLabel}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 group-hover:text-indigo-600 transition-colors">
                Scheduled Visits
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-slate-900 group-hover:text-indigo-600 transition-colors">
                  {loading ? '—' : overview.meetingsScheduled.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] font-bold text-indigo-600 ml-1.5">
                  In {timeframeLabel}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-indigo-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Open <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </Link>

          {/* Bottom Counter: All-Time Scheduled */}
          <Link
            to={`/sales/meetings?${new URLSearchParams({
              status: 'SCHEDULED',
              view: 'all',
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
            }).toString()}`}
            className="px-4 py-2.5 bg-slate-50/70 hover:bg-indigo-100/60 border-t border-slate-100 flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="View all scheduled visits all-time"
          >
            <span className="text-slate-500 font-medium group-hover:text-indigo-900">Total All-Time:</span>
            <span className="font-extrabold text-slate-800 group-hover:text-indigo-700 flex items-center gap-1">
              {loading ? '—' : (overview.totalMeetingsAllTime || overview.meetingsScheduled).toLocaleString('en-IN')} visits
              <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </Link>
        </div>

        {/* 3. Visits Completed Card */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all flex flex-col justify-between overflow-hidden">
          {/* Top Counter: In Period */}
          <Link
            to={`/sales/meetings?${new URLSearchParams({
              status: 'COMPLETED',
              timeframe,
              ...(timeframe === 'today' ? { view: 'today' } : { view: 'all' }),
              ...(timeframe === 'date' && selectedDate ? { date: selectedDate } : {}),
              ...(timeframe === 'select_month' && selectedMonth ? { month: selectedMonth } : {}),
              ...(timeframe === 'custom' && startDate ? { startDate, endDate } : {}),
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
            }).toString()}`}
            className="p-4 hover:bg-emerald-50/50 transition-colors block group cursor-pointer"
            title={`View visits completed in ${timeframeLabel}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 group-hover:text-emerald-600 transition-colors">
                Visits Completed
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-emerald-700">
                  {loading ? '—' : overview.meetingsDone.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] font-bold text-emerald-600 ml-1.5">
                  In {timeframeLabel}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-emerald-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Open <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </Link>

          {/* Bottom Counter: All-Time Completed */}
          <Link
            to={`/sales/meetings?${new URLSearchParams({
              status: 'COMPLETED',
              view: 'all',
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
            }).toString()}`}
            className="px-4 py-2.5 bg-slate-50/70 hover:bg-emerald-100/60 border-t border-slate-100 flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="View all completed visits all-time"
          >
            <span className="text-slate-500 font-medium group-hover:text-emerald-900">Total Completed:</span>
            <span className="font-extrabold text-emerald-700 flex items-center gap-1">
              {loading ? '—' : (overview.totalCompletedAllTime || overview.meetingsDone).toLocaleString('en-IN')} verified
              <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </Link>
        </div>

        {/* 4. Visits Remaining Card */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all flex flex-col justify-between overflow-hidden">
          {/* Top Counter: In Period */}
          <Link
            to={`/sales/meetings?${new URLSearchParams({
              status: 'SCHEDULED',
              timeframe,
              ...(timeframe === 'today' ? { view: 'today' } : { view: 'all' }),
              ...(timeframe === 'date' && selectedDate ? { date: selectedDate } : {}),
              ...(timeframe === 'select_month' && selectedMonth ? { month: selectedMonth } : {}),
              ...(timeframe === 'custom' && startDate ? { startDate, endDate } : {}),
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
            }).toString()}`}
            className="p-4 hover:bg-amber-50/50 transition-colors block group cursor-pointer"
            title={`View remaining visits in ${timeframeLabel}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 group-hover:text-amber-600 transition-colors">
                Visits Remaining
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-amber-700">
                  {loading ? '—' : overview.meetingsRemaining.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] font-bold text-amber-600 ml-1.5">
                  In {timeframeLabel}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-amber-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Open <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </Link>

          {/* Bottom Counter: All-Time Remaining */}
          <Link
            to={`/sales/meetings?${new URLSearchParams({
              status: 'SCHEDULED',
              view: 'all',
              ...(selectedState ? { state: selectedState } : {}),
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
              ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
            }).toString()}`}
            className="px-4 py-2.5 bg-slate-50/70 hover:bg-amber-100/60 border-t border-slate-100 flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="View all remaining visits all-time"
          >
            <span className="text-slate-500 font-medium group-hover:text-amber-900">Total Pending:</span>
            <span className="font-extrabold text-amber-700 flex items-center gap-1">
              {loading ? '—' : (overview.totalPendingAllTime || overview.meetingsRemaining).toLocaleString('en-IN')} remaining
              <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </Link>
        </div>

        {/* 5. Pending Follow-ups */}
        <Link
          to={`/sales/meetings?${new URLSearchParams({
            view: 'follow_ups',
            ...(selectedState ? { state: selectedState } : {}),
            ...(selectedDistrict ? { district: selectedDistrict } : {}),
            ...(selectedEmployeeId ? { userId: selectedEmployeeId } : {}),
          }).toString()}`}
          className="group p-4 bg-white rounded-2xl border border-slate-200 hover:border-purple-400 hover:shadow-md transition-all relative overflow-hidden flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 group-hover:text-purple-600 transition-colors">
                Pending Follow-ups
              </span>
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <PhoneCall className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <span className="text-2xl font-black text-purple-700">
                {loading ? '—' : overview.pendingFollowUps.toLocaleString('en-IN')}
              </span>
              <span className="text-[11px] font-semibold text-purple-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Action <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <span className="text-purple-600/80 font-medium">Due callback reminders</span>
            <span className="font-extrabold text-purple-700">Click to view</span>
          </div>
        </Link>

        {/* 6. MERGED FINANCIAL PERFORMANCE CARD (Quotations Made, Accepted, Received & Pending) */}
        <div className="bg-white rounded-2xl border border-slate-200 hover:border-teal-400 hover:shadow-md transition-all p-4.5 col-span-1 sm:col-span-2 md:col-span-3 xl:col-span-3 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    Financial Performance & Collections
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Quotations, Approvals & Cash Inflow overview for {timeframeLabel}
                  </p>
                </div>
              </div>
              <Link
                to="/sales/quotations"
                className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-0.5 hover:underline"
              >
                Quotations Ledger <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>

            {/* 4 Interactive Key Financial Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3">
              {/* Metric 1: Quotations Made */}
              <Link
                to="/sales/quotations"
                className="p-3 rounded-xl bg-slate-50/70 hover:bg-teal-50/70 border border-slate-100 hover:border-teal-200 transition-all group block cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 group-hover:text-teal-700">
                  <span className="font-semibold">Quotations Made</span>
                  <FileText className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600" />
                </div>
                <div className="mt-1.5">
                  <div className="text-lg font-black text-slate-900 group-hover:text-teal-700">
                    ₹{loading ? '—' : Number(overview.quotationsValue).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10.5px] font-medium text-slate-500">
                    {loading ? '—' : (overview.quotationsCount || 0).toLocaleString('en-IN')} quotes issued
                  </div>
                </div>
              </Link>

              {/* Metric 2: Quotations Accepted */}
              <Link
                to="/sales/quotations?status=ACCEPTED"
                className="p-3 rounded-xl bg-slate-50/70 hover:bg-blue-50/70 border border-slate-100 hover:border-blue-200 transition-all group block cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 group-hover:text-blue-700">
                  <span className="font-semibold">Quotations Accepted</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
                </div>
                <div className="mt-1.5">
                  <div className="text-lg font-black text-blue-700">
                    ₹{loading ? '—' : Number(overview.quotationsAcceptedValue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10.5px] font-medium text-slate-500">
                    {loading ? '—' : (overview.quotationsAcceptedCount || 0).toLocaleString('en-IN')} approved deals
                  </div>
                </div>
              </Link>

              {/* Metric 3: Amounts Received */}
              <Link
                to="/sales/quotations"
                className="p-3 rounded-xl bg-slate-50/70 hover:bg-emerald-50/70 border border-slate-100 hover:border-emerald-200 transition-all group block cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 group-hover:text-emerald-700">
                  <span className="font-semibold">Amounts Received</span>
                  <CreditCard className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600" />
                </div>
                <div className="mt-1.5">
                  <div className="text-lg font-black text-emerald-700">
                    ₹{loading ? '—' : Number(overview.paymentsCollected || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10.5px] font-medium text-emerald-600">
                    Collected in {timeframeLabel}
                  </div>
                </div>
              </Link>

              {/* Metric 4: Amounts Pending (from Accepted) */}
              <Link
                to="/sales/quotations?status=ACCEPTED"
                className="p-3 rounded-xl bg-slate-50/70 hover:bg-rose-50/70 border border-slate-100 hover:border-rose-200 transition-all group block cursor-pointer"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500 group-hover:text-rose-700">
                  <span className="font-semibold">Amounts Pending</span>
                  <Clock className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-600" />
                </div>
                <div className="mt-1.5">
                  <div className="text-lg font-black text-rose-700">
                    ₹{loading ? '—' : Number(overview.amountPendingFromAccepted || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </div>
                  <div className="text-[10.5px] font-medium text-rose-600">
                    Pending from accepted
                  </div>
                </div>
              </Link>
            </div>
          </div>

          {/* Bottom All-Time Summary Row */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="font-bold text-slate-500">All-Time Totals:</span>
            <div className="flex flex-wrap items-center gap-3">
              <span>Made: <strong className="text-slate-800">₹{loading ? '—' : Number(overview.totalQuotationsValue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong> ({(overview.totalQuotationsCount || 0)})</span>
              <span className="text-slate-300">•</span>
              <span>Accepted: <strong className="text-blue-700">₹{loading ? '—' : Number(overview.totalQuotationsAcceptedValue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong> ({(overview.totalQuotationsAcceptedCount || 0)})</span>
              <span className="text-slate-300">•</span>
              <span>Collected: <strong className="text-emerald-700">₹{loading ? '—' : Number(overview.totalPaymentsCollected || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong></span>
              <span className="text-slate-300">•</span>
              <span>Pending: <strong className="text-rose-700">₹{loading ? '—' : Number(overview.totalAmountPendingFromAccepted || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── TABLE 1: State & District Dealer & Sales Hierarchy Breakdown ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">Table 1: State & District-wise Dealer & Hierarchy Breakdown</h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Live Transparency Network
              </span>
              {table1StateFilter && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  State: {table1StateFilter}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Partition breakdown showing exact dealers per person across GM, RM, SM, Coordinator, ASM, and Executive. Click any person or count to view dealers list.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Staff Density Toggle */}
            <button
              type="button"
              onClick={() => setCompactStaffView(!compactStaffView)}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title={compactStaffView ? 'Click to show all staff chips inline' : 'Click for compact uniform rows'}
            >
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>{compactStaffView ? 'Expand Staff' : 'Compact Staff'}</span>
            </button>

            {/* State Selection Dropdown to transform table into district-wise view */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600">State View:</span>
              <select
                value={table1StateFilter}
                onChange={(e) => {
                  setTable1StateFilter(e.target.value);
                  setTable1DistrictSearch('');
                }}
                className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">All States (High-Level Overview)</option>
                {stateWiseDealerTable.map((s: any) => (
                  <option key={s.state} value={s.state}>
                    {s.state} ({s.totalDealers} dealers, {s.districts?.length || 0} districts)
                  </option>
                ))}
              </select>
            </div>

            {table1StateFilter && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter districts..."
                  value={table1DistrictSearch}
                  onChange={(e) => setTable1DistrictSearch(e.target.value)}
                  className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 w-36"
                />
              </div>
            )}

            {table1StateFilter ? (
              <button
                type="button"
                onClick={() => {
                  setTable1StateFilter('');
                  setTable1DistrictSearch('');
                }}
                className="px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All States
              </button>
            ) : (
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                {stateWiseDealerTable.length} States with Dealers
              </span>
            )}
          </div>
        </div>

        {/* Info banner when single state is selected */}
        {table1StateFilter && (
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-indigo-600 flex-shrink-0" />
              <span className="text-slate-700">
                Viewing district-level distribution for <strong className="text-indigo-950 font-bold">{table1StateFilter}</strong>. Click any individual staff chip or dealer count to inspect their assigned dealers.
              </span>
            </div>
            <button
              onClick={() => {
                const sObj = stateWiseDealerTable.find(s => s.state === table1StateFilter);
                if (sObj) {
                  setTransparencyDrawer({
                    isOpen: true,
                    title: `All Dealers: ${table1StateFilter}`,
                    subtitle: `${sObj.totalDealers} total network dealers across ${table1StateFilter}`,
                    type: 'dealers',
                    items: sObj.allDealers || []
                  });
                  setDrawerSearch('');
                }
              }}
              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 shadow-2xs hover:bg-indigo-50 transition-colors flex items-center gap-1 flex-shrink-0 cursor-pointer"
            >
              <span>View All {table1StateFilter} Dealers</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">{table1StateFilter ? 'Zone / District' : 'State / Zone / District'}</th>
                <th className="py-3 px-3 text-center">Total Network</th>
                <th className="py-3 px-3 text-center">Added ({timeframeLabel})</th>
                {visibleHierarchyRoles.map((role) => (
                  <th key={role.code} className="py-3 px-3">{role.name} ({role.code})</th>
                ))}
                <th className="py-3 px-3 text-center">Unassigned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table1StateFilter ? (
                // ─── DISTRICT-WISE VIEW FOR SELECTED STATE (ORGANIZED BY CRM ZONES) ───
                (() => {
                  const sObj = stateWiseDealerTable.find(s => s.state === table1StateFilter);
                  let districts: any[] = sObj?.districts || [];
                  if (table1DistrictSearch.trim()) {
                    districts = districts.filter(d => d.district.toLowerCase().includes(table1DistrictSearch.trim().toLowerCase()));
                  }
                  if (districts.length === 0) {
                    return (
                      <tr>
                        <td colSpan={visibleHierarchyRoles.length + 4} className="py-8 text-center text-slate-400 text-xs">
                          No district records matching "{table1DistrictSearch}" in {table1StateFilter}.
                        </td>
                      </tr>
                    );
                  }

                  const zoneGroups = groupDealerDistrictsByZones(table1StateFilter, districts, zones, visibleHierarchyRoles);

                  if (!zoneGroups) {
                    return districts.map((d: any) => (
                      <tr key={d.district} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                            <span>{d.district}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTransparencyDrawer({
                                isOpen: true,
                                title: `Dealers in ${d.district}, ${table1StateFilter}`,
                                subtitle: `${d.totalDealers} network dealers in this district`,
                                type: 'dealers',
                                items: d.allDealers || []
                              });
                              setDrawerSearch('');
                            }}
                            className="font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors inline-block cursor-pointer"
                            title={`Click to view all ${d.totalDealers} dealers in ${d.district}`}
                          >
                            {d.totalDealers}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className={`font-bold px-2 py-0.5 rounded-lg text-[11px] inline-block ${
                            d.periodDealersAdded > 0
                              ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                              : 'text-slate-400'
                          }`}>
                            {d.periodDealersAdded > 0 ? `+${d.periodDealersAdded}` : '0'}
                          </span>
                        </td>
                        {visibleHierarchyRoles.map((role, idx) => {
                          const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                          const colors = getRoleColors(idx, role.code);
                          return (
                            <td key={role.code} className="py-3 px-3">
                              {renderDealerRoleChips(roleData, role.code, `${d.district}, ${table1StateFilter}`, colors)}
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-center">
                          {d.unassigned > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Unassigned Dealers: ${d.district}`,
                                  subtitle: `${d.unassigned} dealers needing hierarchy assignment in ${d.district}`,
                                  type: 'dealers',
                                  items: d.unassignedDealers || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                              title={`Click to view ${d.unassigned} unassigned dealers in ${d.district}`}
                            >
                              {d.unassigned}
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">0</span>
                          )}
                        </td>
                      </tr>
                    ));
                  }

                  return zoneGroups.map((grp) => {
                    const isZoneOpen = table1ExpandedZones[grp.zoneId] !== false;
                    return (
                      <div key={grp.zoneId} className="contents">
                        {/* Zone Header Row */}
                        <tr className="bg-indigo-50/40 hover:bg-indigo-50/70 border-y border-indigo-100 font-semibold transition-colors">
                          <td className="py-2.5 px-4 font-bold text-slate-900">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setTable1ExpandedZones(prev => ({ ...prev, [grp.zoneId]: prev[grp.zoneId] === false ? true : false }))}
                                className="p-1 rounded hover:bg-indigo-100 text-indigo-700 transition-colors cursor-pointer"
                                title="Toggle zone districts"
                              >
                                {isZoneOpen ? <ChevronDown className="w-3.5 h-3.5 text-indigo-600" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              </button>
                              <Layers className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                              <span className="text-indigo-950 font-bold">{grp.zoneName}</span>
                              <span className="text-[10px] font-semibold text-indigo-600 bg-white border border-indigo-200 px-1.5 py-0.5 rounded-full">
                                {grp.districts.length} {grp.districts.length === 1 ? 'district' : 'districts'}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Zone: ${grp.zoneName} (${table1StateFilter})`,
                                  subtitle: `${grp.totalDealers} network dealers in this zone`,
                                  type: 'dealers',
                                  items: grp.allDealers || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors inline-block cursor-pointer"
                            >
                              {grp.totalDealers}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`font-bold px-2 py-0.5 rounded-lg text-[11px] inline-block ${
                              grp.periodDealersAdded > 0 ? 'text-emerald-700 bg-emerald-50 border border-emerald-200' : 'text-slate-400'
                            }`}>
                              {grp.periodDealersAdded > 0 ? `+${grp.periodDealersAdded}` : '0'}
                            </span>
                          </td>
                          {visibleHierarchyRoles.map((role, idx) => {
                            const roleData = grp.roleBreakdowns?.[role.code] || (grp as any)[role.code.toLowerCase()] || (grp as any)[role.code];
                            const colors = getRoleColors(idx, role.code);
                            return (
                              <td key={role.code} className="py-2.5 px-3">
                                {renderDealerRoleChips(roleData, role.code, `${grp.zoneName}, ${table1StateFilter}`, colors)}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-3 text-center">
                            {grp.unassigned > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setTransparencyDrawer({
                                    isOpen: true,
                                    title: `Unassigned Dealers: ${grp.zoneName}`,
                                    subtitle: `${grp.unassigned} unassigned dealers in this zone`,
                                    type: 'dealers',
                                    items: grp.unassignedDealers || []
                                  });
                                  setDrawerSearch('');
                                }}
                                className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                              >
                                {grp.unassigned}
                              </button>
                            ) : (
                              <span className="text-slate-400 text-[11px]">0</span>
                            )}
                          </td>
                        </tr>

                        {/* Indented Districts under this Zone */}
                        {isZoneOpen && grp.districts.map((d: any) => (
                          <tr key={`${grp.zoneId}-${d.district}`} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 pl-8 pr-4 font-bold text-slate-800">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span className="text-indigo-400 text-xs font-mono">↳</span>
                                <MapPin className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                                <span>{d.district}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setTransparencyDrawer({
                                    isOpen: true,
                                    title: `Dealers in ${d.district}, ${table1StateFilter}`,
                                    subtitle: `${d.totalDealers} network dealers in this district`,
                                    type: 'dealers',
                                    items: d.allDealers || []
                                  });
                                  setDrawerSearch('');
                                }}
                                className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors inline-block cursor-pointer text-xs"
                              >
                                {d.totalDealers}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span className={`font-bold px-2 py-0.5 rounded-lg text-[11px] inline-block ${
                                d.periodDealersAdded > 0 ? 'text-emerald-700 bg-emerald-50 border border-emerald-200' : 'text-slate-400'
                              }`}>
                                {d.periodDealersAdded > 0 ? `+${d.periodDealersAdded}` : '0'}
                              </span>
                            </td>
                            {visibleHierarchyRoles.map((role, idx) => {
                              const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                              const colors = getRoleColors(idx, role.code);
                              return (
                                <td key={role.code} className="py-2.5 px-3">
                                  {renderDealerRoleChips(roleData, role.code, `${d.district}, ${table1StateFilter}`, colors)}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-center">
                              {d.unassigned > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransparencyDrawer({
                                      isOpen: true,
                                      title: `Unassigned Dealers: ${d.district}`,
                                      subtitle: `${d.unassigned} dealers needing hierarchy assignment in ${d.district}`,
                                      type: 'dealers',
                                      items: d.unassignedDealers || []
                                    });
                                    setDrawerSearch('');
                                  }}
                                  className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                                >
                                  {d.unassigned}
                                </button>
                              ) : (
                                <span className="text-slate-400 text-[11px]">0</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </div>
                    );
                  });
                })()
              ) : stateWiseDealerTable.length === 0 ? (
                <tr>
                  <td colSpan={visibleHierarchyRoles.length + 4} className="py-8 text-center text-slate-400 text-xs">
                    No dealer territory data matching selected filters.
                  </td>
                </tr>
              ) : (
                // ─── ALL STATES VIEW (WITH INLINE DISTRICT EXPANSION) ───
                stateWiseDealerTable.map((row) => {
                  const isExpanded = Boolean(table1ExpandedStates[row.state]);
                  return (
                    <div key={row.state} className="contents">
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        {/* State Name + Toggle & Drilldown Buttons */}
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            {row.districts && row.districts.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setTable1ExpandedStates(prev => ({ ...prev, [row.state]: !prev[row.state] }))}
                                className="p-1 rounded hover:bg-slate-200/70 text-slate-500 transition-colors cursor-pointer"
                                title={isExpanded ? 'Collapse districts' : 'Expand districts inline'}
                              >
                                {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-indigo-600" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setTable1StateFilter(row.state)}
                              className="text-left hover:text-indigo-600 hover:underline flex items-center gap-1.5 font-bold cursor-pointer"
                              title={`Click to open district-wise view for ${row.state}`}
                            >
                              <MapPin className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                              <span>{row.state}</span>
                              <span className="text-[10px] text-indigo-600 font-semibold bg-indigo-50 px-1 rounded ml-0.5">
                                ↗ Districts
                              </span>
                            </button>
                          </div>
                        </td>

                        {/* Total Dealers (Clickable to drawer) */}
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTransparencyDrawer({
                                isOpen: true,
                                title: `Dealers in ${row.state}`,
                                subtitle: `${row.totalDealers} total network dealers in ${row.state}`,
                                type: 'dealers',
                                items: row.allDealers || []
                              });
                              setDrawerSearch('');
                            }}
                            className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors inline-block cursor-pointer"
                            title={`Click to inspect all ${row.totalDealers} dealers in ${row.state}`}
                          >
                            {row.totalDealers}
                          </button>
                        </td>

                        {/* Added in Period */}
                        <td className="py-3 px-3 text-center">
                          <span className={`font-bold px-2 py-0.5 rounded-lg text-[11px] inline-block ${
                            row.periodDealersAdded > 0
                              ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                              : 'text-slate-400'
                          }`}>
                            {row.periodDealersAdded > 0 ? `+${row.periodDealersAdded}` : '0'}
                          </span>
                        </td>

                        {/* Dynamic CRM Hierarchy Role Partition Chips */}
                        {visibleHierarchyRoles.map((role, idx) => {
                          const roleData = row.roleBreakdowns?.[role.code] || (row as any)[role.code.toLowerCase()] || (row as any)[role.code];
                          const colors = getRoleColors(idx, role.code);
                          return (
                            <td key={role.code} className="py-3 px-3">
                              {renderDealerRoleChips(roleData, role.code, row.state, colors)}
                            </td>
                          );
                        })}

                        {/* Unassigned Dealers (Clickable to drawer) */}
                        <td className="py-3 px-3 text-center">
                          {row.unassigned > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Unassigned Dealers: ${row.state}`,
                                  subtitle: `${row.unassigned} unassigned dealers in ${row.state}`,
                                  type: 'dealers',
                                  items: row.unassignedDealers || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[11px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                              title={`Click to view ${row.unassigned} unassigned dealers in ${row.state}`}
                            >
                              {row.unassigned}
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">0</span>
                          )}
                        </td>
                      </tr>

                      {/* Inline Expanded Districts for this State (Grouped by CRM Zones if configured) */}
                      {isExpanded && row.districts && (() => {
                        const zoneGroups = groupDealerDistrictsByZones(row.state, row.districts, zones, visibleHierarchyRoles);
                        if (!zoneGroups) {
                          return row.districts.map((d: any) => (
                            <tr key={`${row.state}-${d.district}`} className="bg-slate-50/50 hover:bg-slate-100/60 transition-colors">
                              <td className="py-2.5 pl-10 pr-4 font-medium text-slate-800">
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="text-indigo-400 text-xs font-mono">↳</span>
                                  <span className="font-semibold">{d.district}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransparencyDrawer({
                                      isOpen: true,
                                      title: `Dealers in ${d.district}, ${row.state}`,
                                      subtitle: `${d.totalDealers} network dealers in this district`,
                                      type: 'dealers',
                                      items: d.allDealers || []
                                    });
                                    setDrawerSearch('');
                                  }}
                                  className="font-bold text-blue-700 bg-blue-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-blue-100 transition-colors inline-block cursor-pointer"
                                >
                                  {d.totalDealers}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-center text-[11px] text-slate-500 font-medium">
                                {d.periodDealersAdded > 0 ? `+${d.periodDealersAdded}` : '0'}
                              </td>
                              {visibleHierarchyRoles.map((role, idx) => {
                                const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                                const colors = getRoleColors(idx, role.code);
                                return (
                                  <td key={role.code} className="py-2.5 px-3">
                                    {renderDealerRoleChips(roleData, role.code, `${d.district}, ${row.state}`, colors)}
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-3 text-center">
                                {d.unassigned > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Unassigned Dealers: ${d.district}`,
                                        subtitle: `${d.unassigned} unassigned dealers in ${d.district}`,
                                        type: 'dealers',
                                        items: d.unassignedDealers || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded text-[10px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {d.unassigned}
                                  </button>
                                ) : (
                                  <span className="text-slate-400 text-[10px]">0</span>
                                )}
                              </td>
                            </tr>
                          ));
                        }

                        return zoneGroups.map((grp) => {
                          const isZoneOpen = table1ExpandedZones[`${row.state}-${grp.zoneId}`] !== false;
                          return (
                            <div key={`${row.state}-${grp.zoneId}`} className="contents">
                              {/* Inline Zone Header Row */}
                              <tr className="bg-indigo-50/30 hover:bg-indigo-50/60 border-y border-indigo-100/60 transition-colors">
                                <td className="py-2 pl-8 pr-4 font-bold text-slate-900">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => setTable1ExpandedZones(prev => ({ ...prev, [`${row.state}-${grp.zoneId}`]: prev[`${row.state}-${grp.zoneId}`] === false ? true : false }))}
                                      className="p-0.5 rounded hover:bg-indigo-100 text-indigo-700 transition-colors cursor-pointer"
                                      title="Toggle zone districts"
                                    >
                                      {isZoneOpen ? <ChevronDown className="w-3 h-3 text-indigo-600" /> : <ChevronRight className="w-3 h-3" />}
                                    </button>
                                    <Layers className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                                    <span className="text-indigo-950 font-bold">{grp.zoneName}</span>
                                    <span className="text-[10px] text-indigo-600 bg-white border border-indigo-200 px-1 rounded">
                                      {grp.districts.length} districts
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Zone: ${grp.zoneName} (${row.state})`,
                                        subtitle: `${grp.totalDealers} network dealers in this zone`,
                                        type: 'dealers',
                                        items: grp.allDealers || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-blue-700 bg-blue-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-blue-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {grp.totalDealers}
                                  </button>
                                </td>
                                <td className="py-2 px-3 text-center text-[11px] text-slate-500 font-medium">
                                  {grp.periodDealersAdded > 0 ? `+${grp.periodDealersAdded}` : '0'}
                                </td>
                                {visibleHierarchyRoles.map((role, idx) => {
                                  const roleData = grp.roleBreakdowns?.[role.code] || (grp as any)[role.code.toLowerCase()] || (grp as any)[role.code];
                                  const colors = getRoleColors(idx, role.code);
                                  return (
                                    <td key={role.code} className="py-2 px-3">
                                      {renderDealerRoleChips(roleData, role.code, `${grp.zoneName}, ${row.state}`, colors)}
                                    </td>
                                  );
                                })}
                                <td className="py-2 px-3 text-center">
                                  {grp.unassigned > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTransparencyDrawer({
                                          isOpen: true,
                                          title: `Unassigned Dealers: ${grp.zoneName}`,
                                          subtitle: `${grp.unassigned} unassigned dealers in ${grp.zoneName}`,
                                          type: 'dealers',
                                          items: grp.unassignedDealers || []
                                        });
                                        setDrawerSearch('');
                                      }}
                                      className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded text-[10px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                                    >
                                      {grp.unassigned}
                                    </button>
                                  ) : (
                                    <span className="text-slate-400 text-[10px]">0</span>
                                  )}
                                </td>
                              </tr>

                              {/* Nested District Rows under Zone */}
                              {isZoneOpen && grp.districts.map((d: any) => (
                                <tr key={`${row.state}-${grp.zoneId}-${d.district}`} className="bg-slate-50/50 hover:bg-slate-100/60 transition-colors">
                                  <td className="py-2 pl-14 pr-4 font-medium text-slate-800">
                                    <div className="flex items-center gap-1.5 text-xs">
                                      <span className="text-indigo-400 text-xs font-mono">↳</span>
                                      <span className="font-semibold">{d.district}</span>
                                    </div>
                                  </td>
                                  <td className="py-2 px-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTransparencyDrawer({
                                          isOpen: true,
                                          title: `Dealers in ${d.district}, ${row.state}`,
                                          subtitle: `${d.totalDealers} network dealers in this district`,
                                          type: 'dealers',
                                          items: d.allDealers || []
                                        });
                                        setDrawerSearch('');
                                      }}
                                      className="font-bold text-blue-700 bg-blue-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-blue-100 transition-colors inline-block cursor-pointer"
                                    >
                                      {d.totalDealers}
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-3 text-center text-[11px] text-slate-500 font-medium">
                                    {d.periodDealersAdded > 0 ? `+${d.periodDealersAdded}` : '0'}
                                  </td>
                                  {visibleHierarchyRoles.map((role, idx) => {
                                    const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                                    const colors = getRoleColors(idx, role.code);
                                    return (
                                      <td key={role.code} className="py-2 px-3">
                                        {renderDealerRoleChips(roleData, role.code, `${d.district}, ${row.state}`, colors)}
                                      </td>
                                    );
                                  })}
                                  <td className="py-2 px-3 text-center">
                                    {d.unassigned > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTransparencyDrawer({
                                            isOpen: true,
                                            title: `Unassigned Dealers: ${d.district}`,
                                            subtitle: `${d.unassigned} unassigned dealers in ${d.district}`,
                                            type: 'dealers',
                                            items: d.unassignedDealers || []
                                          });
                                          setDrawerSearch('');
                                        }}
                                        className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded text-[10px] hover:bg-rose-100 transition-colors inline-block cursor-pointer"
                                      >
                                        {d.unassigned}
                                      </button>
                                    ) : (
                                      <span className="text-slate-400 text-[10px]">0</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  );
                })
              )}
            </tbody>

            {/* Bottom Summary Row Matching 6-tier sales hierarchy */}
            {stateWiseDealerTable.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 text-xs">
                <tr>
                  <td className="py-3 px-4">
                    {table1StateFilter ? `TOTAL (${table1StateFilter})` : 'TOTAL ALL STATES'}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const allDealersList = table1StateFilter
                          ? (stateWiseDealerTable.find(s => s.state === table1StateFilter)?.allDealers || [])
                          : stateWiseDealerTable.flatMap(s => s.allDealers || []);
                        setTransparencyDrawer({
                          isOpen: true,
                          title: table1StateFilter ? `All Dealers: ${table1StateFilter}` : 'All Network Dealers',
                          subtitle: `${allDealersList.length} total active and unassigned network dealers`,
                          type: 'dealers',
                          items: allDealersList
                        });
                        setDrawerSearch('');
                      }}
                      className="text-blue-800 hover:underline font-extrabold cursor-pointer"
                    >
                      {table1StateFilter
                        ? (stateWiseDealerTable.find(s => s.state === table1StateFilter)?.totalDealers || 0)
                        : stateWiseDealerSummary.totalDealers}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-center text-emerald-800">
                    +{table1StateFilter
                      ? (stateWiseDealerTable.find(s => s.state === table1StateFilter)?.periodDealersAdded || 0)
                      : (stateWiseDealerSummary.totalPeriodDealersAdded || 0)}
                  </td>
                  {visibleHierarchyRoles.map((role) => {
                    const count = table1StateFilter
                      ? (stateWiseDealerTable.find(s => s.state === table1StateFilter)?.roleBreakdowns?.[role.code]?.count ?? (stateWiseDealerTable.find(s => s.state === table1StateFilter) as any)?.[role.code.toLowerCase()]?.count ?? 0)
                      : (stateWiseDealerSummary?.roleTotals?.[role.code] ?? (stateWiseDealerSummary as any)?.[`total${role.code.charAt(0).toUpperCase()}${role.code.slice(1).toLowerCase()}`] ?? 0);
                    return (
                      <td key={role.code} className="py-3 px-3 text-center">
                        <span className="font-extrabold text-slate-800">
                          {count} {role.code}
                        </span>
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const unassignedList = table1StateFilter
                          ? (stateWiseDealerTable.find(s => s.state === table1StateFilter)?.unassignedDealers || [])
                          : stateWiseDealerTable.flatMap(s => s.unassignedDealers || []);
                        setTransparencyDrawer({
                          isOpen: true,
                          title: table1StateFilter ? `Unassigned: ${table1StateFilter}` : 'All Unassigned Dealers',
                          subtitle: `${unassignedList.length} dealers with no active sales executive assignment`,
                          type: 'dealers',
                          items: unassignedList
                        });
                        setDrawerSearch('');
                      }}
                      className="text-rose-700 hover:underline font-extrabold cursor-pointer"
                      title="Inspect all unassigned dealers"
                    >
                      {table1StateFilter
                        ? (stateWiseDealerTable.find(s => s.state === table1StateFilter)?.unassigned || 0)
                        : stateWiseDealerSummary.totalUnassigned}
                    </button>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ─── TABLE 2: State & District Field Visits & Progress Breakdown ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">Table 2: State & District Field Visits & Meeting Progress</h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {timeframe === 'today' ? 'Today' : timeframe === 'week' ? 'This Week (Mon–Sun)' : timeframe === 'month' ? 'This Month' : 'Filtered Period'}
              </span>
              {table2StateFilter && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  State: {table2StateFilter}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Scheduled client visits, verified completions, outstanding visits, and role partitions. Click any count or staff chip to inspect visit logs.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Staff Density Toggle */}
            <button
              type="button"
              onClick={() => setCompactStaffView(!compactStaffView)}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title={compactStaffView ? 'Click to show all staff chips inline' : 'Click for compact uniform rows'}
            >
              <Layers className="w-3.5 h-3.5 text-slate-500" />
              <span>{compactStaffView ? 'Expand Staff' : 'Compact Staff'}</span>
            </button>

            {/* State Selection Dropdown to transform Table 2 into district-wise visits view */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600">State View:</span>
              <select
                value={table2StateFilter}
                onChange={(e) => {
                  setTable2StateFilter(e.target.value);
                  setTable2DistrictSearch('');
                }}
                className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">All States (High-Level Visits)</option>
                {stateWiseVisitsTable.map((s: any) => (
                  <option key={s.state} value={s.state}>
                    {s.state} ({s.total} visits, {s.districts?.length || 0} districts)
                  </option>
                ))}
              </select>
            </div>

            {table2StateFilter && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter districts..."
                  value={table2DistrictSearch}
                  onChange={(e) => setTable2DistrictSearch(e.target.value)}
                  className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500 w-36"
                />
              </div>
            )}

            {table2StateFilter ? (
              <button
                type="button"
                onClick={() => {
                  setTable2StateFilter('');
                  setTable2DistrictSearch('');
                }}
                className="px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All States
              </button>
            ) : (
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                {stateWiseVisitsTable.length} States with Visits
              </span>
            )}
          </div>
        </div>

        {/* Info banner when single state is selected for Table 2 */}
        {table2StateFilter && (
          <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-3 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="text-slate-700">
                Viewing district-level field visits for <strong className="text-emerald-950 font-bold">{table2StateFilter}</strong>. Click any individual visit count or staff pill to inspect meeting notes & outcomes.
              </span>
            </div>
            <button
              onClick={() => {
                const sObj = stateWiseVisitsTable.find(s => s.state === table2StateFilter);
                if (sObj) {
                  setTransparencyDrawer({
                    isOpen: true,
                    title: `All Visits: ${table2StateFilter}`,
                    subtitle: `${sObj.total} scheduled visits across ${table2StateFilter}`,
                    type: 'visits',
                    items: sObj.allVisits || []
                  });
                  setDrawerSearch('');
                }
              }}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 shadow-2xs hover:bg-emerald-50 transition-colors flex items-center gap-1 flex-shrink-0 cursor-pointer"
            >
              <span>View All {table2StateFilter} Visits</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">{table2StateFilter ? 'Zone / District' : 'State / Zone / District'}</th>
                <th className="py-3 px-3 text-center">Total Scheduled</th>
                <th className="py-3 px-3 text-center">Visits Completed</th>
                <th className="py-3 px-3 text-center">Remaining</th>
                <th className="py-3 px-3 text-center">Follow-ups Due</th>
                <th className="py-3 px-4 text-center">Completion Rate (%)</th>
                {visibleHierarchyRoles.map((role) => (
                  <th key={role.code} className="py-3 px-3">{role.name} ({role.code})</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {table2StateFilter ? (
                // ─── DISTRICT-WISE VISITS VIEW FOR SELECTED STATE (ORGANIZED BY CRM ZONES) ───
                (() => {
                  const sObj = stateWiseVisitsTable.find(s => s.state === table2StateFilter);
                  let districts: any[] = sObj?.districts || [];
                  if (table2DistrictSearch.trim()) {
                    districts = districts.filter(d => d.district.toLowerCase().includes(table2DistrictSearch.trim().toLowerCase()));
                  }
                  if (districts.length === 0) {
                    return (
                      <tr>
                        <td colSpan={visibleHierarchyRoles.length + 6} className="py-8 text-center text-slate-400 text-xs">
                          No visit records matching "{table2DistrictSearch}" in {table2StateFilter}.
                        </td>
                      </tr>
                    );
                  }

                  const zoneGroups = groupVisitDistrictsByZones(table2StateFilter, districts, zones, visibleHierarchyRoles);

                  if (!zoneGroups) {
                    return districts.map((d: any) => {
                      const rate = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
                      return (
                        <tr key={d.district} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                              <span>{d.district}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Total Visits: ${d.district}, ${table2StateFilter}`,
                                  subtitle: `${d.total} field visits scheduled in this district`,
                                  type: 'visits',
                                  items: d.allVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 hover:bg-indigo-100 transition-colors inline-block cursor-pointer"
                            >
                              {d.total}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Completed Visits: ${d.district}, ${table2StateFilter}`,
                                  subtitle: `${d.completed} completed & verified field visits`,
                                  type: 'visits',
                                  items: d.completedVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors inline-block cursor-pointer"
                            >
                              {d.completed}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Pending Visits: ${d.district}, ${table2StateFilter}`,
                                  subtitle: `${d.scheduled} pending visits scheduled`,
                                  type: 'visits',
                                  items: d.scheduledVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 hover:bg-amber-100 transition-colors inline-block cursor-pointer"
                            >
                              {d.scheduled}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Follow-ups: ${d.district}, ${table2StateFilter}`,
                                  subtitle: `${d.followUps} pending follow-up meetings due`,
                                  type: 'visits',
                                  items: d.followUpVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 hover:bg-purple-100 transition-colors inline-block cursor-pointer"
                            >
                              {d.followUps}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <div className="w-16 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    rate >= 80 ? 'bg-emerald-500' : rate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                  }`}
                                  style={{ width: `${rate}%` }}
                                />
                              </div>
                              <span className="font-bold text-[11px] text-slate-700">{rate}%</span>
                            </div>
                          </td>
                          {visibleHierarchyRoles.map((role, idx) => {
                            const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                            const colors = getRoleColors(idx, role.code);
                            return (
                              <td key={role.code} className="py-3 px-3">
                                {renderVisitRoleChips(roleData, role.code, `${d.district}, ${table2StateFilter}`, colors)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    });
                  }

                  return zoneGroups.map((grp) => {
                    const isZoneOpen = table2ExpandedZones[grp.zoneId] !== false;
                    const zRate = grp.total > 0 ? Math.round((grp.completed / grp.total) * 100) : 0;
                    return (
                      <div key={grp.zoneId} className="contents">
                        {/* Zone Header Row */}
                        <tr className="bg-emerald-50/40 hover:bg-emerald-50/70 border-y border-emerald-100 font-semibold transition-colors">
                          <td className="py-2.5 px-4 font-bold text-slate-900">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setTable2ExpandedZones(prev => ({ ...prev, [grp.zoneId]: prev[grp.zoneId] === false ? true : false }))}
                                className="p-1 rounded hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer"
                                title="Toggle zone districts"
                              >
                                {isZoneOpen ? <ChevronDown className="w-3.5 h-3.5 text-emerald-600" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              </button>
                              <Layers className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                              <span className="text-emerald-950 font-bold">{grp.zoneName}</span>
                              <span className="text-[10px] font-semibold text-emerald-700 bg-white border border-emerald-200 px-1.5 py-0.5 rounded-full">
                                {grp.districts.length} {grp.districts.length === 1 ? 'district' : 'districts'}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Total Visits: Zone ${grp.zoneName} (${table2StateFilter})`,
                                  subtitle: `${grp.total} field visits in this zone`,
                                  type: 'visits',
                                  items: grp.allVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 hover:bg-indigo-100 transition-colors inline-block cursor-pointer text-xs"
                            >
                              {grp.total}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Completed Visits: Zone ${grp.zoneName} (${table2StateFilter})`,
                                  subtitle: `${grp.completed} completed visits`,
                                  type: 'visits',
                                  items: grp.completedVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors inline-block cursor-pointer text-xs"
                            >
                              {grp.completed}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Pending Visits: Zone ${grp.zoneName} (${table2StateFilter})`,
                                  subtitle: `${grp.scheduled} pending visits scheduled`,
                                  type: 'visits',
                                  items: grp.scheduledVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 hover:bg-amber-100 transition-colors inline-block cursor-pointer text-xs"
                            >
                              {grp.scheduled}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTransparencyDrawer({
                                  isOpen: true,
                                  title: `Follow-ups: Zone ${grp.zoneName} (${table2StateFilter})`,
                                  subtitle: `${grp.followUps} pending follow-up meetings`,
                                  type: 'visits',
                                  items: grp.followUpVisits || []
                                });
                                setDrawerSearch('');
                              }}
                              className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 hover:bg-purple-100 transition-colors inline-block cursor-pointer text-xs"
                            >
                              {grp.followUps}
                            </button>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <div className="w-16 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    zRate >= 80 ? 'bg-emerald-500' : zRate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                  }`}
                                  style={{ width: `${zRate}%` }}
                                />
                              </div>
                              <span className="font-bold text-[10px] text-slate-700">{zRate}%</span>
                            </div>
                          </td>
                          {visibleHierarchyRoles.map((role, idx) => {
                            const roleData = grp.roleBreakdowns?.[role.code] || (grp as any)[role.code.toLowerCase()] || (grp as any)[role.code];
                            const colors = getRoleColors(idx, role.code);
                            return (
                              <td key={role.code} className="py-2.5 px-3">
                                {renderVisitRoleChips(roleData, role.code, `${grp.zoneName}, ${table2StateFilter}`, colors)}
                              </td>
                            );
                          })}
                        </tr>

                        {/* Indented Districts under Zone */}
                        {isZoneOpen && grp.districts.map((d: any) => {
                          const rate = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
                          return (
                            <tr key={`${grp.zoneId}-${d.district}`} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2.5 pl-8 pr-4 font-bold text-slate-800">
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="text-emerald-400 text-xs font-mono">↳</span>
                                  <MapPin className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                                  <span>{d.district}</span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransparencyDrawer({
                                      isOpen: true,
                                      title: `Total Visits: ${d.district}, ${table2StateFilter}`,
                                      subtitle: `${d.total} field visits scheduled in this district`,
                                      type: 'visits',
                                      items: d.allVisits || []
                                    });
                                    setDrawerSearch('');
                                  }}
                                  className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 hover:bg-indigo-100 transition-colors inline-block cursor-pointer text-xs"
                                >
                                  {d.total}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransparencyDrawer({
                                      isOpen: true,
                                      title: `Completed Visits: ${d.district}, ${table2StateFilter}`,
                                      subtitle: `${d.completed} completed & verified field visits`,
                                      type: 'visits',
                                      items: d.completedVisits || []
                                    });
                                    setDrawerSearch('');
                                  }}
                                  className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors inline-block cursor-pointer text-xs"
                                >
                                  {d.completed}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransparencyDrawer({
                                      isOpen: true,
                                      title: `Pending Visits: ${d.district}, ${table2StateFilter}`,
                                      subtitle: `${d.scheduled} pending visits scheduled`,
                                      type: 'visits',
                                      items: d.scheduledVisits || []
                                    });
                                    setDrawerSearch('');
                                  }}
                                  className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 hover:bg-amber-100 transition-colors inline-block cursor-pointer text-xs"
                                >
                                  {d.scheduled}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransparencyDrawer({
                                      isOpen: true,
                                      title: `Follow-ups: ${d.district}, ${table2StateFilter}`,
                                      subtitle: `${d.followUps} pending follow-up meetings due`,
                                      type: 'visits',
                                      items: d.followUpVisits || []
                                    });
                                    setDrawerSearch('');
                                  }}
                                  className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 hover:bg-purple-100 transition-colors inline-block cursor-pointer text-xs"
                                >
                                  {d.followUps}
                                </button>
                              </td>
                              <td className="py-2.5 px-4 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  <div className="w-16 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        rate >= 80 ? 'bg-emerald-500' : rate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                      }`}
                                      style={{ width: `${rate}%` }}
                                    />
                                  </div>
                                  <span className="font-bold text-[11px] text-slate-700">{rate}%</span>
                                </div>
                              </td>
                              {visibleHierarchyRoles.map((role, idx) => {
                                const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                                const colors = getRoleColors(idx, role.code);
                                return (
                                  <td key={role.code} className="py-2.5 px-3">
                                    {renderVisitRoleChips(roleData, role.code, `${d.district}, ${table2StateFilter}`, colors)}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </div>
                    );
                  });
                })()
              ) : stateWiseVisitsTable.length === 0 ? (
                <tr>
                  <td colSpan={visibleHierarchyRoles.length + 6} className="py-8 text-center text-slate-400 text-xs">
                    No field visit activity recorded for this period & filters.
                  </td>
                </tr>
              ) : (
                // ─── ALL STATES VISITS VIEW (WITH INLINE DISTRICT EXPANSION) ───
                stateWiseVisitsTable.map((st) => {
                  const rate = st.total > 0 ? Math.round((st.completed / st.total) * 100) : 0;
                  const isExpanded = Boolean(table2ExpandedStates[st.state]);
                  return (
                    <div key={st.state} className="contents">
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            {st.districts && st.districts.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setTable2ExpandedStates(prev => ({ ...prev, [st.state]: !prev[st.state] }))}
                                className="p-1 rounded hover:bg-slate-200/70 text-slate-500 transition-colors cursor-pointer"
                                title={isExpanded ? 'Collapse districts' : 'Expand districts inline'}
                              >
                                {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-emerald-600" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setTable2StateFilter(st.state)}
                              className="text-left hover:text-emerald-600 hover:underline flex items-center gap-1.5 font-bold cursor-pointer"
                              title={`Click to open district-wise visits for ${st.state}`}
                            >
                              <MapPin className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                              <span>{st.state}</span>
                              <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-1 rounded ml-0.5">
                                ↗ Districts
                              </span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTransparencyDrawer({
                                isOpen: true,
                                title: `Total Visits: ${st.state}`,
                                subtitle: `${st.total} field visits recorded across ${st.state}`,
                                type: 'visits',
                                items: st.allVisits || []
                              });
                              setDrawerSearch('');
                            }}
                            className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 hover:bg-indigo-100 transition-colors inline-block cursor-pointer"
                          >
                            {st.total}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTransparencyDrawer({
                                isOpen: true,
                                title: `Completed Visits: ${st.state}`,
                                subtitle: `${st.completed} verified field visits in ${st.state}`,
                                type: 'visits',
                                items: st.completedVisits || []
                              });
                              setDrawerSearch('');
                            }}
                            className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100 transition-colors inline-block cursor-pointer"
                          >
                            {st.completed}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTransparencyDrawer({
                                isOpen: true,
                                title: `Scheduled Visits: ${st.state}`,
                                subtitle: `${st.scheduled} pending visits scheduled in ${st.state}`,
                                type: 'visits',
                                items: st.scheduledVisits || []
                              });
                              setDrawerSearch('');
                            }}
                            className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 hover:bg-amber-100 transition-colors inline-block cursor-pointer"
                          >
                            {st.scheduled}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setTransparencyDrawer({
                                isOpen: true,
                                title: `Follow-ups Due: ${st.state}`,
                                subtitle: `${st.followUps} pending follow-up meetings due in ${st.state}`,
                                type: 'visits',
                                items: st.followUpVisits || []
                              });
                              setDrawerSearch('');
                            }}
                            className="font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 hover:bg-purple-100 transition-colors inline-block cursor-pointer"
                          >
                            {st.followUps}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-20 bg-slate-200 rounded-full h-2 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  rate >= 80 ? 'bg-emerald-500' : rate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                            <span className="font-bold text-[11px] text-slate-700">{rate}%</span>
                          </div>
                        </td>
                        {visibleHierarchyRoles.map((role, idx) => {
                          const roleData = st.roleBreakdowns?.[role.code] || (st as any)[role.code.toLowerCase()] || (st as any)[role.code];
                          const colors = getRoleColors(idx, role.code);
                          return (
                            <td key={role.code} className="py-3 px-3">
                              {renderVisitRoleChips(roleData, role.code, st.state, colors)}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Inline Expanded Districts for Table 2 (Grouped by CRM Zones if configured) */}
                      {isExpanded && st.districts && (() => {
                        const zoneGroups = groupVisitDistrictsByZones(st.state, st.districts, zones, visibleHierarchyRoles);
                        if (!zoneGroups) {
                          return st.districts.map((d: any) => {
                            const dRate = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
                            return (
                              <tr key={`${st.state}-${d.district}`} className="bg-slate-50/50 hover:bg-slate-100/60 transition-colors">
                                <td className="py-2.5 pl-10 pr-4 font-medium text-slate-800">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <span className="text-emerald-400 text-xs font-mono">↳</span>
                                    <span className="font-semibold">{d.district}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Visits in ${d.district}, ${st.state}`,
                                        subtitle: `${d.total} field visits in this district`,
                                        type: 'visits',
                                        items: d.allVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-indigo-700 bg-indigo-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-indigo-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {d.total}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Completed Visits: ${d.district}, ${st.state}`,
                                        subtitle: `${d.completed} completed visits`,
                                        type: 'visits',
                                        items: d.completedVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-emerald-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {d.completed}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Scheduled Visits: ${d.district}, ${st.state}`,
                                        subtitle: `${d.scheduled} scheduled visits`,
                                        type: 'visits',
                                        items: d.scheduledVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-amber-700 bg-amber-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-amber-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {d.scheduled}
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Follow-ups: ${d.district}, ${st.state}`,
                                        subtitle: `${d.followUps} follow-ups`,
                                        type: 'visits',
                                        items: d.followUpVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-purple-700 bg-purple-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-purple-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {d.followUps}
                                  </button>
                                </td>
                                <td className="py-2.5 px-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <div className="w-12 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          dRate >= 80 ? 'bg-emerald-500' : dRate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                        }`}
                                        style={{ width: `${dRate}%` }}
                                      />
                                    </div>
                                    <span className="font-bold text-[10px] text-slate-700">{dRate}%</span>
                                  </div>
                                </td>
                                {visibleHierarchyRoles.map((role, idx) => {
                                  const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                                  const colors = getRoleColors(idx, role.code);
                                  return (
                                    <td key={role.code} className="py-2.5 px-3">
                                      {renderVisitRoleChips(roleData, role.code, `${d.district}, ${st.state}`, colors)}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          });
                        }

                        return zoneGroups.map((grp) => {
                          const isZoneOpen = table2ExpandedZones[`${st.state}-${grp.zoneId}`] !== false;
                          const zRate = grp.total > 0 ? Math.round((grp.completed / grp.total) * 100) : 0;
                          return (
                            <div key={`${st.state}-${grp.zoneId}`} className="contents">
                              {/* Inline Zone Header Row */}
                              <tr className="bg-emerald-50/30 hover:bg-emerald-50/60 border-y border-emerald-100/60 transition-colors">
                                <td className="py-2 pl-8 pr-4 font-bold text-slate-900">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => setTable2ExpandedZones(prev => ({ ...prev, [`${st.state}-${grp.zoneId}`]: prev[`${st.state}-${grp.zoneId}`] === false ? true : false }))}
                                      className="p-0.5 rounded hover:bg-emerald-100 text-emerald-700 transition-colors cursor-pointer"
                                      title="Toggle zone districts"
                                    >
                                      {isZoneOpen ? <ChevronDown className="w-3 h-3 text-emerald-600" /> : <ChevronRight className="w-3 h-3" />}
                                    </button>
                                    <Layers className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                                    <span className="text-emerald-950 font-bold">{grp.zoneName}</span>
                                    <span className="text-[10px] text-emerald-700 bg-white border border-emerald-200 px-1 rounded">
                                      {grp.districts.length} districts
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Total Visits: Zone ${grp.zoneName} (${st.state})`,
                                        subtitle: `${grp.total} field visits in this zone`,
                                        type: 'visits',
                                        items: grp.allVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-indigo-700 bg-indigo-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-indigo-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {grp.total}
                                  </button>
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Completed Visits: Zone ${grp.zoneName} (${st.state})`,
                                        subtitle: `${grp.completed} completed visits`,
                                        type: 'visits',
                                        items: grp.completedVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-emerald-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {grp.completed}
                                  </button>
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Scheduled Visits: Zone ${grp.zoneName} (${st.state})`,
                                        subtitle: `${grp.scheduled} scheduled visits`,
                                        type: 'visits',
                                        items: grp.scheduledVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-amber-700 bg-amber-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-amber-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {grp.scheduled}
                                  </button>
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTransparencyDrawer({
                                        isOpen: true,
                                        title: `Follow-ups: Zone ${grp.zoneName} (${st.state})`,
                                        subtitle: `${grp.followUps} follow-ups`,
                                        type: 'visits',
                                        items: grp.followUpVisits || []
                                      });
                                      setDrawerSearch('');
                                    }}
                                    className="font-bold text-purple-700 bg-purple-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-purple-100 transition-colors inline-block cursor-pointer"
                                  >
                                    {grp.followUps}
                                  </button>
                                </td>
                                <td className="py-2 px-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <div className="w-12 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          zRate >= 80 ? 'bg-emerald-500' : zRate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                        }`}
                                        style={{ width: `${zRate}%` }}
                                      />
                                    </div>
                                    <span className="font-bold text-[10px] text-slate-700">{zRate}%</span>
                                  </div>
                                </td>
                                {visibleHierarchyRoles.map((role, idx) => {
                                  const roleData = grp.roleBreakdowns?.[role.code] || (grp as any)[role.code.toLowerCase()] || (grp as any)[role.code];
                                  const colors = getRoleColors(idx, role.code);
                                  return (
                                    <td key={role.code} className="py-2 px-3">
                                      {renderVisitRoleChips(roleData, role.code, `${grp.zoneName}, ${st.state}`, colors)}
                                    </td>
                                  );
                                })}
                              </tr>

                              {/* Nested District Rows under Zone */}
                              {isZoneOpen && grp.districts.map((d: any) => {
                                const dRate = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
                                return (
                                  <tr key={`${st.state}-${grp.zoneId}-${d.district}`} className="bg-slate-50/50 hover:bg-slate-100/60 transition-colors">
                                    <td className="py-2 pl-14 pr-4 font-medium text-slate-800">
                                      <div className="flex items-center gap-1.5 text-xs">
                                        <span className="text-emerald-400 text-xs font-mono">↳</span>
                                        <span className="font-semibold">{d.district}</span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTransparencyDrawer({
                                            isOpen: true,
                                            title: `Visits in ${d.district}, ${st.state}`,
                                            subtitle: `${d.total} field visits in this district`,
                                            type: 'visits',
                                            items: d.allVisits || []
                                          });
                                          setDrawerSearch('');
                                        }}
                                        className="font-bold text-indigo-700 bg-indigo-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-indigo-100 transition-colors inline-block cursor-pointer"
                                      >
                                        {d.total}
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTransparencyDrawer({
                                            isOpen: true,
                                            title: `Completed Visits: ${d.district}, ${st.state}`,
                                            subtitle: `${d.completed} completed visits`,
                                            type: 'visits',
                                            items: d.completedVisits || []
                                          });
                                          setDrawerSearch('');
                                        }}
                                        className="font-bold text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-emerald-100 transition-colors inline-block cursor-pointer"
                                      >
                                        {d.completed}
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTransparencyDrawer({
                                            isOpen: true,
                                            title: `Scheduled Visits: ${d.district}, ${st.state}`,
                                            subtitle: `${d.scheduled} scheduled visits`,
                                            type: 'visits',
                                            items: d.scheduledVisits || []
                                          });
                                          setDrawerSearch('');
                                        }}
                                        className="font-bold text-amber-700 bg-amber-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-amber-100 transition-colors inline-block cursor-pointer"
                                      >
                                        {d.scheduled}
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-center">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTransparencyDrawer({
                                            isOpen: true,
                                            title: `Follow-ups: ${d.district}, ${st.state}`,
                                            subtitle: `${d.followUps} follow-ups`,
                                            type: 'visits',
                                            items: d.followUpVisits || []
                                          });
                                          setDrawerSearch('');
                                        }}
                                        className="font-bold text-purple-700 bg-purple-50/80 px-2 py-0.5 rounded text-[11px] hover:bg-purple-100 transition-colors inline-block cursor-pointer"
                                      >
                                        {d.followUps}
                                      </button>
                                    </td>
                                    <td className="py-2 px-4 text-center">
                                      <div className="flex items-center justify-center gap-1.5">
                                        <div className="w-12 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                          <div
                                            className={`h-full rounded-full ${
                                              dRate >= 80 ? 'bg-emerald-500' : dRate >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                            }`}
                                            style={{ width: `${dRate}%` }}
                                          />
                                        </div>
                                        <span className="font-bold text-[10px] text-slate-700">{dRate}%</span>
                                      </div>
                                    </td>
                                    {visibleHierarchyRoles.map((role, idx) => {
                                      const roleData = d.roleBreakdowns?.[role.code] || (d as any)[role.code.toLowerCase()] || (d as any)[role.code];
                                      const colors = getRoleColors(idx, role.code);
                                      return (
                                        <td key={role.code} className="py-2 px-3">
                                          {renderVisitRoleChips(roleData, role.code, `${d.district}, ${st.state}`, colors)}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  );
                })
              )}
            </tbody>

            {/* Table 2 Summary Row */}
            {stateWiseVisitsTable.length > 0 && (
              <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900 text-xs">
                <tr>
                  <td className="py-3 px-4">
                    {table2StateFilter ? `TOTAL (${table2StateFilter})` : 'TOTAL ALL STATES'}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const allVisits = table2StateFilter
                          ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.allVisits || [])
                          : stateWiseVisitsTable.flatMap(s => s.allVisits || []);
                        setTransparencyDrawer({
                          isOpen: true,
                          title: table2StateFilter ? `All Visits: ${table2StateFilter}` : 'All Field Visits',
                          subtitle: `${allVisits.length} total scheduled & recorded visits`,
                          type: 'visits',
                          items: allVisits
                        });
                        setDrawerSearch('');
                      }}
                      className="text-indigo-800 hover:underline font-extrabold cursor-pointer"
                    >
                      {table2StateFilter
                        ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.total || 0)
                        : stateWiseVisitsSummary.total}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const completedVisits = table2StateFilter
                          ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.completedVisits || [])
                          : stateWiseVisitsTable.flatMap(s => s.completedVisits || []);
                        setTransparencyDrawer({
                          isOpen: true,
                          title: table2StateFilter ? `Completed Visits: ${table2StateFilter}` : 'All Completed Visits',
                          subtitle: `${completedVisits.length} verified visits completed`,
                          type: 'visits',
                          items: completedVisits
                        });
                        setDrawerSearch('');
                      }}
                      className="text-emerald-800 hover:underline font-extrabold cursor-pointer"
                    >
                      {table2StateFilter
                        ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.completed || 0)
                        : stateWiseVisitsSummary.completed}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const scheduledVisits = table2StateFilter
                          ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.scheduledVisits || [])
                          : stateWiseVisitsTable.flatMap(s => s.scheduledVisits || []);
                        setTransparencyDrawer({
                          isOpen: true,
                          title: table2StateFilter ? `Scheduled Visits: ${table2StateFilter}` : 'All Scheduled Visits',
                          subtitle: `${scheduledVisits.length} visits pending execution`,
                          type: 'visits',
                          items: scheduledVisits
                        });
                        setDrawerSearch('');
                      }}
                      className="text-amber-800 hover:underline font-extrabold cursor-pointer"
                    >
                      {table2StateFilter
                        ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.scheduled || 0)
                        : stateWiseVisitsSummary.scheduled}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const followUpVisits = table2StateFilter
                          ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.followUpVisits || [])
                          : stateWiseVisitsTable.flatMap(s => s.followUpVisits || []);
                        setTransparencyDrawer({
                          isOpen: true,
                          title: table2StateFilter ? `Follow-ups: ${table2StateFilter}` : 'All Follow-ups Due',
                          subtitle: `${followUpVisits.length} follow-up visits pending`,
                          type: 'visits',
                          items: followUpVisits
                        });
                        setDrawerSearch('');
                      }}
                      className="text-purple-800 hover:underline font-extrabold cursor-pointer"
                    >
                      {table2StateFilter
                        ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.followUps || 0)
                        : stateWiseVisitsSummary.followUps}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-center text-slate-700 font-extrabold">
                    {table2StateFilter
                      ? (() => {
                          const sObj = stateWiseVisitsTable.find(s => s.state === table2StateFilter);
                          return sObj && sObj.total > 0 ? Math.round((sObj.completed / sObj.total) * 100) : 0;
                        })()
                      : (stateWiseVisitsSummary.total > 0
                        ? Math.round((stateWiseVisitsSummary.completed / stateWiseVisitsSummary.total) * 100)
                        : 0)}%
                  </td>
                  {visibleHierarchyRoles.map((role) => {
                    const count = table2StateFilter
                      ? (stateWiseVisitsTable.find(s => s.state === table2StateFilter)?.roleBreakdowns?.[role.code]?.count ?? (stateWiseVisitsTable.find(s => s.state === table2StateFilter) as any)?.[role.code.toLowerCase()]?.count ?? 0)
                      : (stateWiseVisitsSummary?.roleTotals?.[role.code] ?? (stateWiseVisitsSummary as any)?.[`total${role.code.charAt(0).toUpperCase()}${role.code.slice(1).toLowerCase()}`] ?? 0);
                    return (
                      <td key={role.code} className="py-3 px-3 text-center">
                        <span className="font-extrabold text-slate-800">
                          {count} {role.code}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ─── TABLE 3: Sales Staff Performance Scoreboard (Switchable: Visits, Quotes Accepted, Dealers, Overall) ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        {/* Top Header & Tab Switcher Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600">
                <Trophy className="w-4 h-4" />
              </div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">Table 3: Sales Staff Performance Scoreboard</h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Multi-Metric Scoreboard
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Switch scoreboard view to evaluate performance by verified visits, accepted commercial deals, dealer additions, or overall ranking
            </p>
          </div>

          {/* View Switcher Pills */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setScoreboardTab('overall')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scoreboardTab === 'overall'
                  ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              Overall Scoreboard
            </button>
            <button
              type="button"
              onClick={() => setScoreboardTab('visits')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scoreboardTab === 'visits'
                  ? 'bg-white text-emerald-700 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-600" />
              By Visits
            </button>
            <button
              type="button"
              onClick={() => setScoreboardTab('quotations')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scoreboardTab === 'quotations'
                  ? 'bg-white text-teal-700 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-teal-600" />
              By Quotations Accepted
            </button>
            <button
              type="button"
              onClick={() => setScoreboardTab('dealers')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scoreboardTab === 'dealers'
                  ? 'bg-white text-blue-700 shadow-xs border border-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              By Dealers
            </button>
          </div>
        </div>

        {/* Filter Bar: CRM Role Filter & Staff Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          {/* Role Filter Pills */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Role:
            </span>
            <button
              type="button"
              onClick={() => setScoreboardRoleFilter('ALL')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                scoreboardRoleFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Roles
            </button>
            {visibleHierarchyRoles.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => setScoreboardRoleFilter(r.code)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  scoreboardRoleFilter === r.code
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {r.name} ({r.code})
              </button>
            ))}
          </div>

          {/* Quick Search Box */}
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search staff name or email..."
                value={scoreboardSearch}
                onChange={(e) => setScoreboardSearch(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 focus:bg-white transition-all placeholder:text-slate-400"
              />
              {scoreboardSearch && (
                <button
                  type="button"
                  onClick={() => setScoreboardSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200/60 whitespace-nowrap">
              {filteredScoreboardList.length} Staff
            </span>
          </div>
        </div>

        {/* Dynamic Scoreboard Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
              {scoreboardTab === 'visits' && (
                <tr>
                  <th className="py-3 px-3 text-center">Rank</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-3 text-center">CRM Role</th>
                  <th className="py-3 px-3 text-center bg-emerald-50 text-emerald-800">Visits Done</th>
                  <th className="py-3 px-3 text-center">Total Scheduled</th>
                  <th className="py-3 px-3 text-center">Remaining</th>
                  <th className="py-3 px-3 text-center">Completion Rate</th>
                  <th className="py-3 px-3 text-center">Orders Closed</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              )}

              {scoreboardTab === 'quotations' && (
                <tr>
                  <th className="py-3 px-3 text-center">Rank</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-3 text-center">CRM Role</th>
                  <th className="py-3 px-3 text-center bg-teal-50 text-teal-800">Quotes Accepted</th>
                  <th className="py-3 px-3 text-center bg-teal-50 text-teal-800">Accepted Value (₹)</th>
                  <th className="py-3 px-3 text-center">Quotes Issued</th>
                  <th className="py-3 px-3 text-center">Total Value (₹)</th>
                  <th className="py-3 px-3 text-center">Conversion %</th>
                  <th className="py-3 px-3 text-center">Payments Collected</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              )}

              {scoreboardTab === 'dealers' && (
                <tr>
                  <th className="py-3 px-3 text-center">Rank</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-3 text-center">CRM Role</th>
                  <th className="py-3 px-3 text-center bg-blue-50 text-blue-800">Dealers Added (Period)</th>
                  <th className="py-3 px-3 text-center">Active Dealers Managed</th>
                  <th className="py-3 px-3 text-center">Visits Completed</th>
                  <th className="py-3 px-3 text-center">Quotes Accepted</th>
                  <th className="py-3 px-3 text-center">Accepted Value (₹)</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              )}

              {scoreboardTab === 'overall' && (
                <tr>
                  <th className="py-3 px-3 text-center">Rank</th>
                  <th className="py-3 px-4">Sales Representative</th>
                  <th className="py-3 px-3 text-center">CRM Role</th>
                  <th className="py-3 px-3 text-center">Visits (Done / All)</th>
                  <th className="py-3 px-3 text-center">Quotes Accepted</th>
                  <th className="py-3 px-3 text-center">Accepted Value (₹)</th>
                  <th className="py-3 px-3 text-center">Dealers Added</th>
                  <th className="py-3 px-3 text-center">Dealers Managed</th>
                  <th className="py-3 px-3 text-center">Payments Collected</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              )}
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredScoreboardList.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400 text-xs">
                    No sales staff records found matching your filters for this period.
                  </td>
                </tr>
              ) : (
                filteredScoreboardList.map((member, idx) => {
                  const rankIcon = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  const rankBadgeClass =
                    idx === 0
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : idx === 1
                      ? 'bg-slate-200 text-slate-800 border border-slate-300'
                      : idx === 2
                      ? 'bg-orange-100 text-orange-900 border border-orange-300'
                      : 'text-slate-600';

                  return (
                    <tr key={member.userId} className="hover:bg-slate-50/80 transition-colors">
                      {/* Rank */}
                      <td className="py-3 px-3 text-center font-black">
                        <span className={`inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-lg text-xs font-black ${rankBadgeClass}`}>
                          {rankIcon}
                        </span>
                      </td>

                      {/* Rep Name & Email */}
                      <td className="py-3 px-4">
                        <Link
                          to={`/sales/meetings?userId=${member.userId}&view=all`}
                          className="text-left font-bold text-slate-900 hover:text-indigo-600 hover:underline block leading-tight"
                          title="View all visits by this rep"
                        >
                          {member.name}
                        </Link>
                        <span className="text-[10px] text-slate-400 block truncate max-w-44">{member.email}</span>
                      </td>

                      {/* Role Badge */}
                      <td className="py-3 px-3 text-center">
                        <Link
                          to="/sales/team"
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-block ${
                            member.crmRole === 'GM'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : member.crmRole === 'RM'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : member.crmRole === 'SM'
                              ? 'bg-teal-50 text-teal-700 border-teal-200'
                              : member.crmRole === 'ASM'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {member.crmRole || 'EXECUTIVE'}
                        </Link>
                      </td>

                      {/* ─── BY VISITS VIEW ─── */}
                      {scoreboardTab === 'visits' && (
                        <>
                          <td className="py-3 px-3 text-center bg-emerald-50/40">
                            <Link
                              to={`/sales/meetings?userId=${member.userId}&view=all&status=COMPLETED`}
                              className="font-black text-sm text-emerald-700 hover:underline inline-flex items-center gap-1"
                              title="View completed visits"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              {member.visitsDone || 0}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-700">
                            {member.visitsScheduled || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-amber-700">
                            {member.visitsRemaining || Math.max(0, (member.visitsScheduled || 0) - (member.visitsDone || 0))}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                              (member.visitsCompletionRate || 0) >= 80
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : (member.visitsCompletionRate || 0) >= 50
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}>
                              {member.visitsCompletionRate || 0}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="font-extrabold text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                              {member.ordersClosedCount || 0}
                            </span>
                          </td>
                        </>
                      )}

                      {/* ─── BY QUOTATIONS ACCEPTED VIEW ─── */}
                      {scoreboardTab === 'quotations' && (
                        <>
                          <td className="py-3 px-3 text-center bg-teal-50/40">
                            <Link
                              to={`/sales/quotations?userId=${member.userId}&status=ACCEPTED`}
                              className="font-black text-sm text-teal-800 hover:underline inline-flex items-center gap-1"
                              title="View accepted quotes"
                            >
                              <CheckCircle className="w-3.5 h-3.5 text-teal-600" />
                              {member.quotationsAcceptedCount || 0}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-emerald-700">
                            ₹{((member.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-700">
                            {member.quotationsCount || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-slate-600">
                            ₹{((member.quotationsValue || 0) / 100000).toFixed(2)}L
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                              (member.quotationsConversionRate || 0) >= 40
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : (member.quotationsConversionRate || 0) >= 20
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}>
                              {member.quotationsConversionRate || 0}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-900">
                            ₹{((member.paymentsCollected || 0) / 100000).toFixed(2)}L
                          </td>
                        </>
                      )}

                      {/* ─── BY DEALERS VIEW ─── */}
                      {scoreboardTab === 'dealers' && (
                        <>
                          <td className="py-3 px-3 text-center bg-blue-50/40">
                            <span className="font-black text-sm text-blue-700 bg-blue-100/70 px-2.5 py-0.5 rounded-full border border-blue-200">
                              +{member.dealersAddedCount || 0}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <Link
                              to={`/sales/dealers?assignedToId=${member.userId}`}
                              className="font-bold text-slate-800 hover:text-indigo-600 hover:underline"
                              title="View assigned dealers"
                            >
                              {member.dealersAssignedCount || 0} dealers
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-emerald-700">
                            {member.visitsDone || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-teal-700">
                            {member.quotationsAcceptedCount || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-900">
                            ₹{((member.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                          </td>
                        </>
                      )}

                      {/* ─── OVERALL SCOREBOARD VIEW ─── */}
                      {scoreboardTab === 'overall' && (
                        <>
                          <td className="py-3 px-3 text-center">
                            <Link
                              to={`/sales/meetings?userId=${member.userId}&view=all&status=COMPLETED`}
                              className="font-bold text-emerald-700 hover:underline"
                              title="View completed visits"
                            >
                              {member.visitsDone || 0}
                            </Link>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className="text-slate-500">{member.visitsScheduled || 0}</span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <Link
                              to={`/sales/quotations?userId=${member.userId}&status=ACCEPTED`}
                              className="font-bold text-teal-700 hover:underline"
                            >
                              {member.quotationsAcceptedCount || 0}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-center font-black text-emerald-700">
                            ₹{((member.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-blue-700">
                            +{member.dealersAddedCount || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-slate-600">
                            {member.dealersAssignedCount || 0}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-900">
                            ₹{((member.paymentsCollected || 0) / 100000).toFixed(2)}L
                          </td>
                        </>
                      )}

                      {/* Actions Column */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Link
                            to={`/sales/meetings?userId=${member.userId}&view=all`}
                            className="p-1 rounded hover:bg-slate-200/80 text-slate-500 hover:text-indigo-600 transition-colors"
                            title="View Meetings"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to={`/sales/quotations?userId=${member.userId}`}
                            className="p-1 rounded hover:bg-slate-200/80 text-slate-500 hover:text-teal-600 transition-colors"
                            title="View Quotations"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to={`/sales/dealers?assignedToId=${member.userId}`}
                            className="p-1 rounded hover:bg-slate-200/80 text-slate-500 hover:text-blue-600 transition-colors"
                            title="View Dealers"
                          >
                            <Building2 className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Two-Column Section: Today's Visits & Due Follow-ups ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Visits Schedule Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <CalendarDays className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Visits Schedule Overview</h3>
                <p className="text-[11px] text-slate-500">Staggered field meetings for the day</p>
              </div>
            </div>
            <Link
              to="/sales/meetings?view=today"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              Open Schedule <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto max-h-80 space-y-2.5 pr-1">
            {todaysMeetingsList.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No meetings scheduled for this period.
              </div>
            ) : (
              todaysMeetingsList.map((m: any) => (
                <div
                  key={m.id}
                  onClick={() => navigate(`/sales/meetings?view=today`)}
                  className="p-3 rounded-xl border border-slate-100 hover:border-slate-300 hover:bg-slate-50/70 transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {m.dealer?.name || 'Unknown Dealer'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          m.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {m.dealer?.area ? `${m.dealer.area}, ` : ''}{m.dealer?.district || '—'}
                      </span>
                      {m.assignedTo && (
                        <span className="flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-slate-400" />
                          {m.assignedTo.firstName} {m.assignedTo.lastName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="text-xs font-bold font-mono text-slate-700 block">
                      {m.scheduledTime || '—'}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {m.scheduledDate ? new Date(m.scheduledDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Due Follow-ups Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pending Follow-up Reminders</h3>
                <p className="text-[11px] text-slate-500">Dealers requiring prompt callbacks or revisits</p>
              </div>
            </div>
            <Link
              to="/sales/meetings?view=follow_ups"
              className="text-xs font-bold text-purple-600 hover:text-purple-800 flex items-center gap-1"
            >
              View All <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-3 flex-1 overflow-y-auto max-h-80 space-y-2.5 pr-1">
            {pendingFollowUpsList.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No pending follow-ups currently due.
              </div>
            ) : (
              pendingFollowUpsList.map((m: any) => (
                <div
                  key={m.id}
                  onClick={() => navigate('/sales/meetings?view=follow_ups')}
                  className="p-3 rounded-xl border border-purple-100 bg-purple-50/20 hover:border-purple-200 hover:bg-purple-50/50 transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {m.dealer?.name || 'Dealer'}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200">
                        Follow-up Due
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-1 italic">
                      "{m.followUpNotes || 'Scheduled discussion callback'}"
                    </p>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="text-xs font-bold text-purple-800 block">
                      {m.followUpDate ? new Date(m.followUpDate).toLocaleDateString('en-IN') : 'Due'}
                    </span>
                    {m.dealer?.phone && (
                      <a
                        href={`tel:${m.dealer.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[10px] font-bold text-primary-600 hover:underline mt-0.5 block"
                      >
                        {m.dealer.phone}
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ─── Transparency Slide-over Drawer ─── */}
      {transparencyDrawer.isOpen && (
        <div 
          className="fixed inset-0 z-50 overflow-hidden bg-slate-900/50 backdrop-blur-xs flex justify-end transition-opacity"
          onClick={() => setTransparencyDrawer(prev => ({ ...prev, isOpen: false }))}
        >
          <div 
            className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col transform transition-transform"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-50/90 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                    transparencyDrawer.type === 'dealers' ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {transparencyDrawer.type === 'dealers' ? 'Dealers Network' : 'Field Visits'}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {transparencyDrawer.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {transparencyDrawer.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTransparencyDrawer(prev => ({ ...prev, isOpen: false }))}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                title="Close Drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Search Filter in Drawer */}
            <div className="p-3 border-b border-slate-100 bg-white">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={transparencyDrawer.type === 'dealers' ? 'Search dealers by name, phone, district...' : 'Search visits by dealer, visitor, purpose...'}
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
                {drawerSearch && (
                  <button
                    onClick={() => setDrawerSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Drawer Body List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {filteredDrawerItems.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No {transparencyDrawer.type} found matching your search.
                </div>
              ) : transparencyDrawer.type === 'dealers' ? (
                filteredDrawerItems.map((d: any) => (
                  <div
                    key={d.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-200 hover:shadow-xs transition-all space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">{d.name}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            {d.category || 'TIER_1'}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            d.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {d.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-1 flex-wrap">
                          {d.contactPerson && <span>Contact: <strong className="text-slate-700">{d.contactPerson}</strong></span>}
                          {d.district && <span>• District: <strong className="text-slate-700">{d.district}</strong></span>}
                          {d.state && <span>• State: <strong className="text-slate-700">{d.state}</strong></span>}
                          {d.area && <span>• Area: <strong className="text-slate-700">{d.area}</strong></span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {d.phone && (
                          <a
                            href={`tel:${d.phone}`}
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors flex items-center gap-1 text-xs font-bold"
                            title={`Call ${d.phone}`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>{d.phone}</span>
                          </a>
                        )}
                        <Link
                          to={`/sales/dealers/${d.id}`}
                          className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors text-xs font-bold"
                          title="View Dealer Details"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>

                    {/* Complete Upline Reporting Chain Tags */}
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap text-[10px]">
                      <span className="font-semibold text-slate-400">Hierarchy:</span>
                      {d.gm ? (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold" title="General Manager">
                          GM: {d.gm.name || `${d.gm.firstName} ${d.gm.lastName}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-200">GM: —</span>
                      )}
                      {d.rm ? (
                        <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 font-bold" title="Regional Manager">
                          RM: {d.rm.name || `${d.rm.firstName} ${d.rm.lastName}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-200">RM: —</span>
                      )}
                      {d.sm ? (
                        <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 font-bold" title="Sales Manager">
                          SM: {d.sm.name || `${d.sm.firstName} ${d.sm.lastName}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-200">SM: —</span>
                      )}
                      {d.coordinator ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold" title="Sales Coordinator">
                          Coord: {d.coordinator.name || `${d.coordinator.firstName} ${d.coordinator.lastName}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-200">Coord: —</span>
                      )}
                      {d.asm ? (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-bold" title="Area Sales Manager">
                          ASM: {d.asm.name || `${d.asm.firstName} ${d.asm.lastName}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-400 border border-slate-200">ASM: —</span>
                      )}
                      {d.assignedTo ? (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-bold" title="Field Executive">
                          Exec: {d.assignedTo.name || `${d.assignedTo.firstName} ${d.assignedTo.lastName}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">Unassigned</span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                filteredDrawerItems.map((v: any) => (
                  <div
                    key={v.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-200 hover:shadow-xs transition-all space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">{v.dealerName}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            v.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : v.status === 'SCHEDULED'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {v.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-1 flex-wrap">
                          <span>Date: <strong className="text-slate-700">{v.scheduledDate ? new Date(v.scheduledDate).toLocaleDateString('en-IN') : '—'}</strong></span>
                          {v.scheduledTime && <span>Time: <strong className="text-slate-700">{v.scheduledTime}</strong></span>}
                          {v.district && <span>• {v.district}, {v.state}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {v.dealerPhone && (
                          <a
                            href={`tel:${v.dealerPhone}`}
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors flex items-center gap-1 text-xs font-bold"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>{v.dealerPhone}</span>
                          </a>
                        )}
                        <Link
                          to="/sales/meetings?view=all"
                          className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs flex-wrap gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-400">Visitor:</span>
                        <strong className="text-slate-800">{v.visitorName}</strong>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {v.visitorRole}
                        </span>
                      </div>
                      {v.purpose && (
                        <span className="text-slate-500 italic text-[11px]">
                          Purpose: {v.purpose}
                        </span>
                      )}
                    </div>

                    {v.notes && (
                      <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg italic">
                        "{v.notes}"
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Showing {filteredDrawerItems.length} of {transparencyDrawer.items.length} records</span>
              <button
                type="button"
                onClick={() => setTransparencyDrawer(prev => ({ ...prev, isOpen: false }))}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
