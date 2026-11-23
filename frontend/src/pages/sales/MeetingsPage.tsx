import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Phone,
  CheckCircle2,
  FileText,
  Navigation,
  ExternalLink,
  Plus,
  CalendarCheck,
  X,
  Bell,
  PhoneCall,
  ChevronRight,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Download
} from 'lucide-react';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { exportToExcelWithFilterHeader } from '../../utils/export';

interface Meeting {
  id: string;
  scheduledDate: string;
  scheduledTime?: string;
  agenda?: string;
  remarks?: string;
  status: 'SCHEDULED' | 'COMPLETED' | 'RESCHEDULED' | 'CANCELLED';
  completedAt?: string;
  completionLatitude?: number;
  completionLongitude?: number;
  completionAccuracy?: number;
  googleMapsLink?: string;
  meetingNotes?: string;
  outcome?: string;
  followUpDate?: string;
  followUpType?: string;
  followUpNotes?: string;
  followUpCompleted?: boolean;
  dealer: {
    id: string;
    name: string;
    contactPerson?: string;
    phone: string;
    altPhone?: string;
    address?: string;
    state: string;
    district: string;
    area?: string;
    pincode?: string;
    category?: string;
  };
  assignedTo: { id: string; firstName: string; lastName: string; email: string };
  scheduledBy: { id: string; firstName: string; lastName: string };
}

function PeriodSelectorDropdown({
  timeframe,
  date,
  startDate,
  endDate,
  onChange,
  onClear
}: {
  timeframe: string;
  date: string;
  startDate: string;
  endDate: string;
  onChange: (val: { timeframe?: string; date?: string; startDate?: string; endDate?: string }) => void;
  onClear: () => void;
}) {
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
    return 'All Dates';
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
        <span>Period: {activeLabel}</span>
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-xl z-50 p-4 space-y-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-bold text-text-primary">
            <span>Filter by Visit Date</span>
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
              { id: 'all', label: 'All Dates', action: () => onChange({}) },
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

function MeetingFilterDropdown({
  activeCount,
  dealerId,
  onDealerChange,
  dealersList,
  assignedToId,
  onAssignedToChange,
  scheduledById,
  onScheduledByChange,
  dealerAssigneeId,
  onDealerAssigneeChange,
  status,
  onStatusChange,
  state,
  onStateChange,
  district,
  onDistrictChange,
  salesTeamUsers,
  allPortalUsers,
  availableStates,
  availableDistricts,
  onClearAll
}: {
  activeCount: number;
  dealerId?: string;
  onDealerChange?: (val: string) => void;
  dealersList?: any[];
  assignedToId: string;
  onAssignedToChange: (val: string) => void;
  scheduledById: string;
  onScheduledByChange: (val: string) => void;
  dealerAssigneeId: string;
  onDealerAssigneeChange: (val: string) => void;
  status: string;
  onStatusChange: (val: string) => void;
  state: string;
  onStateChange: (val: string) => void;
  district: string;
  onDistrictChange: (val: string) => void;
  salesTeamUsers: any[];
  allPortalUsers: any[];
  availableStates: string[];
  availableDistricts: string[];
  onClearAll: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('.fixed') || target.closest('[data-portal]'))) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          activeCount > 0
            ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
        }`}
      >
        <SlidersHorizontal size={13} className={activeCount > 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-text-muted'} />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
            {activeCount}
          </span>
        )}
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[380px] max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-2xl z-50 p-4 space-y-3.5 animate-in fade-in zoom-in-95 duration-100 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-text-primary">Visit Filters</span>
              {activeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                  {activeCount} active
                </span>
              )}
            </div>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          {dealersList && onDealerChange && (
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                Filter by Specific Dealer / Partner
              </label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All Dealers / Partners' },
                  ...dealersList.map((d) => ({
                    value: d.id,
                    label: `${d.name} (${d._count?.meetings ?? 0} visits)${d.city || d.district ? ` · ${d.city || d.district}` : ''}`
                  }))
                ]}
                value={dealerId || ''}
                onChange={onDealerChange}
                placeholder="Search or Select Dealer..."
                allowClear={true}
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Field Sales Rep (Conducting Visit)
            </label>
            <SearchableDropdown
              options={[
                { value: '', label: 'All Representatives' },
                ...salesTeamUsers.map((u) => ({
                  value: u.id,
                  label: `${u.firstName} ${u.lastName} (${u.crmRole || 'Sales Rep'})`
                }))
              ]}
              value={assignedToId}
              onChange={onAssignedToChange}
              placeholder="All Representatives"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Scheduled By / Created By User
            </label>
            <SearchableDropdown
              options={[
                { value: '', label: 'Any Scheduler' },
                ...allPortalUsers.map((u) => ({
                  value: u.id,
                  label: `${u.firstName} ${u.lastName}`
                }))
              ]}
              value={scheduledById}
              onChange={onScheduledByChange}
              placeholder="Any Scheduler"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Dealer's Manager (Upline Assignee)
            </label>
            <SearchableDropdown
              options={[
                { value: '', label: 'Any Manager' },
                ...salesTeamUsers.map((u) => ({
                  value: u.id,
                  label: `${u.firstName} ${u.lastName} (${u.crmRole || 'Manager'})`
                }))
              ]}
              value={dealerAssigneeId}
              onChange={onDealerAssigneeChange}
              placeholder="Any Manager"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">State</label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All States' },
                  ...availableStates.map((s) => ({ value: s, label: s }))
                ]}
                value={state}
                onChange={(val) => {
                  onStateChange(val);
                  onDistrictChange('');
                }}
                placeholder="All States"
                allowClear={true}
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">District</label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All Districts' },
                  ...availableDistricts.map((d) => ({ value: d, label: d }))
                ]}
                value={district}
                onChange={onDistrictChange}
                placeholder="All Districts"
                allowClear={true}
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">Visit Status</label>
            <SearchableDropdown
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'SCHEDULED', label: 'Pending / Scheduled' },
                { value: 'COMPLETED', label: 'Completed Check-in' },
                { value: 'RESCHEDULED', label: 'Rescheduled' },
                { value: 'CANCELLED', label: 'Cancelled' }
              ]}
              value={status}
              onChange={onStatusChange}
              placeholder="All Statuses"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div className="pt-2 border-t border-border flex justify-end">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-4 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MeetingListSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="bg-surface-card border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 flex-1">
              <div className="w-16 h-16 rounded-xl bg-slate-200 dark:bg-slate-700" />
              <div className="space-y-2 flex-1">
                <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
                <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/2" />
                <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/4" />
              </div>
            </div>
            <div className="h-8 w-24 bg-slate-200 dark:bg-slate-700 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function MeetingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawView = searchParams.get('view') || 'today';
  const initialView = rawView === 'follow_ups' ? 'followup' : rawView;

  const [view, setView] = useState<string>(initialView);
  const [dateFilter, setDateFilter] = useState<string>(searchParams.get('date') || '');
  const [timeframeFilter, setTimeframeFilter] = useState<string>(searchParams.get('timeframe') || '');
  const [startDateFilter, setStartDateFilter] = useState<string>(searchParams.get('startDate') || '');
  const [endDateFilter, setEndDateFilter] = useState<string>(searchParams.get('endDate') || '');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || '');
  const [assignedToId, setAssignedToId] = useState<string>(searchParams.get('assignedToId') || searchParams.get('userId') || '');
  const [scheduledById, setScheduledById] = useState<string>(searchParams.get('scheduledById') || searchParams.get('createdById') || '');
  const [dealerAssigneeId, setDealerAssigneeId] = useState<string>(searchParams.get('dealerAssigneeId') || '');
  const [selectedDealerId, setSelectedDealerId] = useState<string>(searchParams.get('dealerId') || '');
  const [stateFilter, setStateFilter] = useState<string>(searchParams.get('state') || '');
  const [districtFilter, setDistrictFilter] = useState<string>(searchParams.get('district') || '');

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const [salesTeamUsers, setSalesTeamUsers] = useState<any[]>([]);
  const [allPortalUsers, setAllPortalUsers] = useState<any[]>([]);
  const [dealersList, setDealersList] = useState<any[]>([]);

  // Active meeting for check-in completion modal
  const [activeMeetingForDone, setActiveMeetingForDone] = useState<Meeting | null>(null);
  const [activeMeetingForReschedule, setActiveMeetingForReschedule] = useState<Meeting | null>(null);

  // Load team, portal users, and dealers for filters
  useEffect(() => {
    api.get('/sales/team/users')
      .then((res) => {
        if (res.data?.teamUsers && Array.isArray(res.data.teamUsers)) {
          setSalesTeamUsers(res.data.teamUsers);
        }
        if (res.data?.allUsers && Array.isArray(res.data.allUsers)) {
          setAllPortalUsers(res.data.allUsers);
        }
      })
      .catch((err) => console.error('Failed to load team users for visit filters:', err));

    api.get('/sales/dealers', { params: { all: 'true', limit: 10000 } })
      .then((res) => {
        const list = res.data?.dealers || (Array.isArray(res.data) ? res.data : []);
        setDealersList(list);
      })
      .catch((err) => console.error('Failed to load dealers for visits filter:', err));
  }, []);

  const fetchMeetings = async () => {
    setLoading(true);
    try {
      const params: any = { view, all: 'true', limit: 10000 };
      if (dateFilter) params.date = dateFilter;
      if (timeframeFilter) params.timeframe = timeframeFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;
      if (statusFilter) params.status = statusFilter;
      if (assignedToId) params.assignedToId = assignedToId;
      if (scheduledById) params.scheduledById = scheduledById;
      if (dealerAssigneeId) params.dealerAssigneeId = dealerAssigneeId;
      if (selectedDealerId) params.dealerId = selectedDealerId;
      if (stateFilter) params.state = stateFilter;
      if (districtFilter) params.district = districtFilter;

      const res = await api.get('/sales/meetings', { params });
      setMeetings(res.data?.meetings || []);
    } catch (err) {
      console.error('Failed to fetch meetings', err);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkFollowUpDone = async (meetingId: string) => {
    try {
      await api.put(`/sales/meetings/${meetingId}/follow-up-done`);
      fetchMeetings();
    } catch (err) {
      console.error('Failed to mark follow-up as done', err);
    }
  };

  useEffect(() => {
    const nextRawView = searchParams.get('view') || 'today';
    setView(nextRawView === 'follow_ups' ? 'followup' : nextRawView);
    if (searchParams.has('date')) setDateFilter(searchParams.get('date') || '');
    if (searchParams.has('timeframe')) setTimeframeFilter(searchParams.get('timeframe') || '');
    if (searchParams.has('startDate')) setStartDateFilter(searchParams.get('startDate') || '');
    if (searchParams.has('endDate')) setEndDateFilter(searchParams.get('endDate') || '');
    if (searchParams.has('status')) setStatusFilter(searchParams.get('status') || '');
    if (searchParams.has('userId') || searchParams.has('assignedToId')) {
      setAssignedToId(searchParams.get('assignedToId') || searchParams.get('userId') || '');
    }
    if (searchParams.has('scheduledById') || searchParams.has('createdById')) {
      setScheduledById(searchParams.get('scheduledById') || searchParams.get('createdById') || '');
    }
    if (searchParams.has('dealerAssigneeId')) {
      setDealerAssigneeId(searchParams.get('dealerAssigneeId') || '');
    }
    if (searchParams.has('dealerId')) {
      setSelectedDealerId(searchParams.get('dealerId') || '');
    }
    if (searchParams.has('state')) setStateFilter(searchParams.get('state') || '');
    if (searchParams.has('district')) setDistrictFilter(searchParams.get('district') || '');
  }, [searchParams]);

  useEffect(() => {
    fetchMeetings();
  }, [
    view,
    dateFilter,
    timeframeFilter,
    startDateFilter,
    endDateFilter,
    statusFilter,
    assignedToId,
    scheduledById,
    dealerAssigneeId,
    selectedDealerId,
    stateFilter,
    districtFilter
  ]);

  const selectedDealerObj = useMemo(() => {
    if (!selectedDealerId) return null;
    return dealersList.find((d) => d.id === selectedDealerId) || null;
  }, [dealersList, selectedDealerId]);

  // Available states & districts extracted from meetings
  const availableStates = useMemo(() => {
    const set = new Set<string>();
    meetings.forEach((m) => {
      if (m.dealer?.state) set.add(m.dealer.state);
    });
    return Array.from(set).sort();
  }, [meetings]);

  const availableDistricts = useMemo(() => {
    const set = new Set<string>();
    meetings.forEach((m) => {
      if (!stateFilter || m.dealer?.state?.toLowerCase() === stateFilter.toLowerCase()) {
        if (m.dealer?.district) set.add(m.dealer.district);
      }
    });
    return Array.from(set).sort();
  }, [meetings, stateFilter]);

  // Client-side search filtering across dealer details and notes
  const filteredMeetings = useMemo(() => {
    if (!searchQuery.trim()) return meetings;
    const q = searchQuery.toLowerCase().trim();
    return meetings.filter((m) => {
      const dName = (m.dealer?.name || '').toLowerCase();
      const dPhone = (m.dealer?.phone || '').toLowerCase();
      const dContact = (m.dealer?.contactPerson || '').toLowerCase();
      const dArea = (m.dealer?.area || '').toLowerCase();
      const dDistrict = (m.dealer?.district || '').toLowerCase();
      const dState = (m.dealer?.state || '').toLowerCase();
      const rep = `${m.assignedTo?.firstName || ''} ${m.assignedTo?.lastName || ''}`.toLowerCase();
      const scheduler = `${m.scheduledBy?.firstName || ''} ${m.scheduledBy?.lastName || ''}`.toLowerCase();
      const agenda = (m.agenda || '').toLowerCase();
      const notes = (m.meetingNotes || '').toLowerCase();
      return (
        dName.includes(q) ||
        dPhone.includes(q) ||
        dContact.includes(q) ||
        dArea.includes(q) ||
        dDistrict.includes(q) ||
        dState.includes(q) ||
        rep.includes(q) ||
        scheduler.includes(q) ||
        agenda.includes(q) ||
        notes.includes(q)
      );
    });
  }, [meetings, searchQuery]);

  // Derived date info & counts using local timezone
  const todayStr = getLocalDateStr();
  const isToday = !dateFilter || dateFilter === todayStr;
  const formattedDate = dateFilter
    ? new Date(dateFilter).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : 'Today';

  const totalVisits = filteredMeetings.length;
  const completedVisits = filteredMeetings.filter((m) => m.status === 'COMPLETED').length;
  const remainingVisits = filteredMeetings.filter((m) => m.status === 'SCHEDULED').length;
  const followUpVisits = filteredMeetings.filter((m) => m.followUpDate && !m.followUpCompleted).length;

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedDealerId) count++;
    if (assignedToId) count++;
    if (scheduledById) count++;
    if (dealerAssigneeId) count++;
    if (stateFilter) count++;
    if (districtFilter) count++;
    if (statusFilter) count++;
    return count;
  }, [selectedDealerId, assignedToId, scheduledById, dealerAssigneeId, stateFilter, districtFilter, statusFilter]);

  const hasAnyFilterActive = Boolean(
    activeFilterCount > 0 ||
    timeframeFilter ||
    dateFilter ||
    (startDateFilter && endDateFilter) ||
    searchQuery
  );

  const handleClearAllFilters = () => {
    setSearchQuery('');
    setSelectedDealerId('');
    setAssignedToId('');
    setScheduledById('');
    setDealerAssigneeId('');
    setStateFilter('');
    setDistrictFilter('');
    setStatusFilter('');
    setTimeframeFilter('');
    setDateFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setSearchParams({ view });
  };

  const getAssignedToName = (id: string) => {
    const u = salesTeamUsers.find((x) => x.id === id);
    return u ? `${u.firstName} ${u.lastName}` : 'Selected Rep';
  };

  const getScheduledByName = (id: string) => {
    const u = allPortalUsers.find((x) => x.id === id) || salesTeamUsers.find((x) => x.id === id);
    return u ? `${u.firstName} ${u.lastName}` : 'Selected Scheduler';
  };

  const getDealerAssigneeName = (id: string) => {
    const u = salesTeamUsers.find((x) => x.id === id);
    return u ? `${u.firstName} ${u.lastName}` : 'Selected Manager';
  };

  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const handleExportExcel = () => {
    if (!filteredMeetings.length) return;
    setIsExportingExcel(true);
    try {
      const exportData = filteredMeetings.map((m) => {
        const dateStr = m.scheduledDate ? new Date(m.scheduledDate).toLocaleDateString('en-IN') : '';
        const repName = m.assignedTo ? `${m.assignedTo.firstName || ''} ${m.assignedTo.lastName || ''}`.trim() : '';
        const schedulerName = m.scheduledBy ? `${m.scheduledBy.firstName || ''} ${m.scheduledBy.lastName || ''}`.trim() : '';
        const gpsVerified = m.completionLatitude && m.completionLongitude ? `Yes (${m.completionLatitude.toFixed(4)}, ${m.completionLongitude.toFixed(4)})` : 'No';

        return {
          'Visit Date': dateStr,
          'Scheduled Time': m.scheduledTime || 'TBD',
          'Dealer / Partner Firm': m.dealer?.name || '',
          'Contact Person': m.dealer?.contactPerson || '',
          'Primary Phone': m.dealer?.phone || '',
          'Dealer Category': m.dealer?.category || '',
          'State': m.dealer?.state || '',
          'District': m.dealer?.district || '',
          'Area / Tehsil': m.dealer?.area || '',
          'Address': m.dealer?.address || '',
          'Field Sales Rep': repName,
          'Scheduled By': schedulerName,
          'Visit Status': m.status || '',
          'GPS Verified Check-in': gpsVerified,
          'Completed At': m.completedAt ? new Date(m.completedAt).toLocaleString('en-IN') : '',
          'Agenda': m.agenda || '',
          'Instructions': m.remarks || '',
          'Visit Notes': m.meetingNotes || '',
          'Outcome': m.outcome || '',
          'Follow-up Date': m.followUpDate ? new Date(m.followUpDate).toLocaleDateString('en-IN') : '',
          'Follow-up Type': m.followUpType || '',
          'Follow-up Done': m.followUpCompleted ? 'Yes' : m.followUpDate ? 'Pending' : '',
        };
      });

      exportToExcelWithFilterHeader(
        exportData,
        `Field_Visits_Export_${new Date().toISOString().slice(0, 10)}`,
        {
          title: 'Field Meetings & Visits Report',
          filters: {
            'View Tab': view === 'today' ? "Today's Visits" : view === 'remaining' ? 'Remaining' : view === 'done' ? 'Completed' : view === 'followup' ? 'Follow-ups' : 'All Dates',
            'Selected Dealer': selectedDealerObj ? `${selectedDealerObj.name} (${selectedDealerObj.phone || ''})` : undefined,
            'Search': searchQuery || undefined,
            'Period': timeframeFilter || (startDateFilter && endDateFilter ? `${startDateFilter} to ${endDateFilter}` : dateFilter || undefined),
            'Field Sales Rep': assignedToId ? getAssignedToName(assignedToId) : undefined,
            'Scheduled By': scheduledById ? getScheduledByName(scheduledById) : undefined,
            'Dealer Manager': dealerAssigneeId ? getDealerAssigneeName(dealerAssigneeId) : undefined,
            'State': stateFilter || undefined,
            'District': districtFilter || undefined,
            'Visit Status': statusFilter || undefined,
          }
        },
        'Visits'
      );
    } catch (err) {
      console.error('Failed to export meetings to excel', err);
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Field Meetings & Visits</h1>
          <p className="text-xs text-text-secondary mt-1">
            Track daily dealer field visits, record verified GPS check-ins, log notes, and trigger quotations
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExportingExcel || filteredMeetings.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-border rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
            title="Export filtered visits to Excel (.xlsx)"
          >
            <Download size={14} className={isExportingExcel ? 'animate-bounce text-primary-500' : 'text-text-muted'} />
            <span>{isExportingExcel ? 'Exporting...' : 'Export Excel'}</span>
          </button>
          <button
            onClick={() => navigate('/sales/meetings/schedule')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-xl transition-colors shadow-xs cursor-pointer"
          >
            <Plus size={15} />
            <span>Schedule New Visits</span>
          </button>
        </div>
      </div>

      {/* Modern Unified Command Bar & Filters */}
      <div className="space-y-3">
        {/* Row 1: Tabs + Search + Period + Filters */}
        <div className="bg-surface-card border border-border rounded-2xl p-3 sm:p-4 shadow-2xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            
            {/* Tab Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {[
                { 
                  key: 'today', 
                  label: isToday ? "Today's Visits" : `Visits (${formattedDate})` 
                },
                { 
                  key: 'remaining', 
                  label: isToday ? 'Remaining Today' : `Remaining (${formattedDate})` 
                },
                { 
                  key: 'done', 
                  label: isToday ? 'Completed' : `Completed (${formattedDate})` 
                },
                { 
                  key: 'followup', 
                  label: 'Follow-ups' 
                },
                { 
                  key: 'all', 
                  label: 'All Dates' 
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setView(tab.key);
                    if (tab.key === 'all') {
                      setDateFilter('');
                      setTimeframeFilter('');
                      setSearchParams({ view: 'all' });
                    } else if (tab.key === 'today' && !dateFilter) {
                      setSearchParams({ view: 'today' });
                    } else {
                      const nextParams: any = { view: tab.key };
                      if (dateFilter) nextParams.date = dateFilter;
                      if (timeframeFilter) nextParams.timeframe = timeframeFilter;
                      setSearchParams(nextParams);
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    view === tab.key
                      ? 'bg-primary-600 text-white shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Controls: Search, Period dropdown, Filter popover */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-60 min-w-[180px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search visits, dealers, notes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary text-xs cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>

              <PeriodSelectorDropdown
                timeframe={timeframeFilter}
                date={dateFilter}
                startDate={startDateFilter}
                endDate={endDateFilter}
                onChange={({ timeframe, date, startDate, endDate }) => {
                  setTimeframeFilter(timeframe || '');
                  setDateFilter(date || '');
                  setStartDateFilter(startDate || '');
                  setEndDateFilter(endDate || '');
                  const next: any = { view };
                  if (timeframe) next.timeframe = timeframe;
                  if (date) next.date = date;
                  if (startDate) next.startDate = startDate;
                  if (endDate) next.endDate = endDate;
                  if (selectedDealerId) next.dealerId = selectedDealerId;
                  setSearchParams(next);
                }}
                onClear={() => {
                  setTimeframeFilter('');
                  setDateFilter('');
                  setStartDateFilter('');
                  setEndDateFilter('');
                  const next: any = { view };
                  if (selectedDealerId) next.dealerId = selectedDealerId;
                  setSearchParams(next);
                }}
              />

              {/* Dealer Filter Dropdown */}
              <div className="w-56 sm:w-64 min-w-[200px]">
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Dealers (No Filter)' },
                    ...dealersList.map((d) => ({
                      value: d.id,
                      label: `${d.name} (${d._count?.meetings ?? 0} visits)`
                    }))
                  ]}
                  value={selectedDealerId}
                  onChange={(val) => {
                    setSelectedDealerId(val);
                    const next: any = { view: val && view === 'today' ? 'all' : view };
                    if (val) next.dealerId = val;
                    if (dateFilter) next.date = dateFilter;
                    if (timeframeFilter) next.timeframe = timeframeFilter;
                    if (assignedToId) next.assignedToId = assignedToId;
                    setSearchParams(next);
                    if (val && view === 'today') setView('all');
                  }}
                  placeholder="Filter by Dealer..."
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <MeetingFilterDropdown
                activeCount={activeFilterCount}
                dealerId={selectedDealerId}
                onDealerChange={(val) => {
                  setSelectedDealerId(val);
                  const next: any = { view: val && view === 'today' ? 'all' : view };
                  if (val) next.dealerId = val;
                  if (dateFilter) next.date = dateFilter;
                  if (timeframeFilter) next.timeframe = timeframeFilter;
                  setSearchParams(next);
                  if (val && view === 'today') setView('all');
                }}
                dealersList={dealersList}
                assignedToId={assignedToId}
                onAssignedToChange={(val) => {
                  setAssignedToId(val);
                  const next: any = { view };
                  if (val) next.assignedToId = val;
                  setSearchParams(next);
                }}
                scheduledById={scheduledById}
                onScheduledByChange={(val) => {
                  setScheduledById(val);
                  const next: any = { view };
                  if (val) next.scheduledById = val;
                  setSearchParams(next);
                }}
                dealerAssigneeId={dealerAssigneeId}
                onDealerAssigneeChange={(val) => {
                  setDealerAssigneeId(val);
                  const next: any = { view };
                  if (val) next.dealerAssigneeId = val;
                  setSearchParams(next);
                }}
                status={statusFilter}
                onStatusChange={(val) => {
                  setStatusFilter(val);
                  const next: any = { view };
                  if (val) next.status = val;
                  setSearchParams(next);
                }}
                state={stateFilter}
                onStateChange={(val) => {
                  setStateFilter(val);
                  const next: any = { view };
                  if (val) next.state = val;
                  setSearchParams(next);
                }}
                district={districtFilter}
                onDistrictChange={(val) => {
                  setDistrictFilter(val);
                  const next: any = { view };
                  if (val) next.district = val;
                  setSearchParams(next);
                }}
                salesTeamUsers={salesTeamUsers}
                allPortalUsers={allPortalUsers}
                availableStates={availableStates}
                availableDistricts={availableDistricts}
                onClearAll={handleClearAllFilters}
              />
            </div>

          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-border">
              <div className="text-[11px] text-text-muted">
                {isToday ? "Total Today's Visits" : `Total Visits (${formattedDate})`}
              </div>
              <div className="text-xl font-bold text-text-primary mt-0.5">{totalVisits}</div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40">
              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                {isToday ? 'Remaining Today' : `Remaining (${formattedDate})`}
              </div>
              <div className="text-xl font-bold text-amber-900 dark:text-amber-100 mt-0.5">{remainingVisits}</div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                {isToday ? 'Completed Today' : `Completed (${formattedDate})`}
              </div>
              <div className="text-xl font-bold text-emerald-900 dark:text-emerald-100 mt-0.5">{completedVisits}</div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/40">
              <div className="text-[11px] text-blue-700 dark:text-blue-300">Pending Follow-ups</div>
              <div className="text-xl font-bold text-blue-900 dark:text-blue-100 mt-0.5">{followUpVisits}</div>
            </div>
          </div>
        </div>

        {/* Dismissible Active Filter Badges */}
        {hasAnyFilterActive && (
          <div className="flex flex-wrap items-center gap-1.5 py-1 animate-in fade-in duration-150">
            <span className="text-[11px] font-bold text-text-muted mr-1">Active:</span>

            {selectedDealerObj && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <span>Dealer: {selectedDealerObj.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDealerId('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-indigo-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {searchQuery && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                <span>Search: "{searchQuery}"</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="hover:text-primary-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {(timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                <Calendar size={11} />
                <span>
                  {timeframeFilter === 'today' ? 'Today' : timeframeFilter === 'week' ? 'This Week' : timeframeFilter === 'month' ? 'This Month' : dateFilter ? `Date: ${dateFilter}` : `${startDateFilter} → ${endDateFilter}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTimeframeFilter('');
                    setDateFilter('');
                    setStartDateFilter('');
                    setEndDateFilter('');
                    setSearchParams({ view });
                  }}
                  className="hover:text-primary-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {assignedToId && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <span>Rep: {getAssignedToName(assignedToId)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAssignedToId('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-indigo-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {scheduledById && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                <span>Scheduled By: {getScheduledByName(scheduledById)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setScheduledById('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-violet-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {dealerAssigneeId && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                <span>Dealer Manager: {getDealerAssigneeName(dealerAssigneeId)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setDealerAssigneeId('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-teal-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {stateFilter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                <span>State: {stateFilter}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStateFilter('');
                    setDistrictFilter('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-blue-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {districtFilter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                <span>District: {districtFilter}</span>
                <button
                  type="button"
                  onClick={() => {
                    setDistrictFilter('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-cyan-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {statusFilter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <span>Status: {statusFilter}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('');
                    const next: any = { view };
                    setSearchParams(next);
                  }}
                  className="hover:text-amber-900 dark:hover:text-white cursor-pointer ml-0.5"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline ml-1 cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Active Dealer Visits Banner & Summary */}
      {selectedDealerObj && (
        <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs animate-in fade-in duration-100">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-lg flex-shrink-0">
              🤝
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-text-primary">
                  {selectedDealerObj.name}
                </h3>
                {selectedDealerObj.category && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    {selectedDealerObj.category}
                  </span>
                )}
              </div>
              <div className="text-xs text-text-muted mt-0.5 flex items-center gap-3 flex-wrap">
                <span>📍 {selectedDealerObj.city ? `${selectedDealerObj.city}, ` : ''}{selectedDealerObj.state}</span>
                {selectedDealerObj.phone && <span>📞 {selectedDealerObj.phone}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <div className="bg-surface-card px-3.5 py-1.5 rounded-xl border border-border text-center">
              <span className="text-[10px] font-bold text-emerald-600 uppercase block">Visits Done</span>
              <span className="text-base font-black text-emerald-600">{completedVisits}</span>
            </div>
            <div className="bg-surface-card px-3.5 py-1.5 rounded-xl border border-border text-center">
              <span className="text-[10px] font-bold text-blue-600 uppercase block">Scheduled</span>
              <span className="text-base font-black text-blue-600">{remainingVisits}</span>
            </div>
            <div className="bg-surface-card px-3.5 py-1.5 rounded-xl border border-border text-center">
              <span className="text-[10px] font-bold text-text-muted uppercase block">Total Visits</span>
              <span className="text-base font-black text-text-primary">{filteredMeetings.length}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigate(`/sales/dealers/${selectedDealerObj.id}`)}
                className="px-3 py-1.5 bg-surface hover:bg-surface-hover text-text-primary border border-border rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Dealer Details</span>
                <ExternalLink size={11} />
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate(`/sales/meetings/schedule?dealerIds=${selectedDealerObj.id}`, {
                    state: { dealers: [selectedDealerObj] }
                  })
                }
                className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Plus size={11} />
                <span>Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDealerId('');
                  const next: any = { view };
                  setSearchParams(next);
                }}
                className="p-1.5 hover:bg-rose-50 text-text-muted hover:text-rose-600 rounded-xl border border-border transition-colors cursor-pointer"
                title="Clear dealer filter"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Meetings List */}
      {loading ? (
        <MeetingListSkeleton />
      ) : filteredMeetings.length === 0 ? (
        <div className="py-20 text-center bg-surface-card border border-border rounded-2xl p-8 space-y-3">
          <CalendarCheck size={36} className="mx-auto text-text-muted" />
          <h3 className="text-sm font-bold text-text-primary">No Scheduled Visits</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            {hasAnyFilterActive
              ? 'No visits matched your current filters. Try resetting the filters.'
              : 'There are no dealer meetings scheduled in this view. Browse dealers to schedule new route stops.'}
          </p>
          {hasAnyFilterActive ? (
            <button
              onClick={handleClearAllFilters}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          ) : (
            <button
              onClick={() => navigate('/sales/dealers')}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Browse Dealers
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMeetings.map((m) => {
            const isDone = m.status === 'COMPLETED';
            return (
              <div
                key={m.id}
                className="bg-surface-card border border-border rounded-2xl p-5 hover:border-primary-500/40 transition-all shadow-2xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  
                  {/* Left: Time badge & Dealer Details */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-border min-w-[72px] text-center flex-shrink-0">
                      <Clock size={16} className="text-primary-500 mb-1" />
                      <span className="font-mono font-bold text-xs text-text-primary">
                        {m.scheduledTime || 'TBD'}
                      </span>
                      <span className="text-[10px] text-text-muted mt-0.5">
                        {new Date(m.scheduledDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-base text-text-primary">{m.dealer.name}</h3>
                        {m.dealer.category && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-text-secondary border border-border">
                            {m.dealer.category}
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isDone
                              ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                          }`}
                        >
                          {isDone ? '✓ Completed' : 'Pending Visit'}
                        </span>
                      </div>

                      <div className="text-xs text-text-secondary flex items-center gap-3 flex-wrap">
                        {m.dealer.contactPerson && (
                          <span className="font-medium text-text-primary">{m.dealer.contactPerson}</span>
                        )}
                        <a
                          href={`tel:${m.dealer.phone}`}
                          className="inline-flex items-center gap-1 font-semibold text-primary-600 dark:text-primary-400 hover:underline"
                        >
                          <Phone size={12} />
                          <span>{m.dealer.phone}</span>
                        </a>
                        <span className="text-text-muted">
                          Rep: {m.assignedTo.firstName} {m.assignedTo.lastName}
                        </span>
                      </div>

                      <div className="text-xs text-text-muted flex items-center gap-1.5 pt-0.5">
                        <MapPin size={12} className="flex-shrink-0" />
                        <span>
                          {m.dealer.area ? `${m.dealer.area}, ` : ''}{m.dealer.district}, {m.dealer.state}
                        </span>
                        {m.dealer.address && <span className="truncate max-w-sm"> · {m.dealer.address}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-2 sm:self-start flex-wrap pl-16 sm:pl-0">
                    {view === 'followup' && m.followUpDate && !m.followUpCompleted && (
                      <>
                        {m.followUpType === 'MEETING' ? (
                          <button
                            onClick={() => {
                              const fStr = m.followUpDate ? getLocalDateStr(new Date(m.followUpDate)) : '';
                              if (fStr) {
                                setDateFilter(fStr);
                                setView('today');
                                setSearchParams({ view: 'today', date: fStr });
                              }
                            }}
                            className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <CalendarCheck size={13} />
                            <span>View Follow-up Visit</span>
                          </button>
                        ) : (
                          <a
                            href={`tel:${m.dealer.phone}`}
                            className="px-3.5 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
                          >
                            <PhoneCall size={13} />
                            <span>Call Dealer</span>
                          </a>
                        )}

                        <button
                          onClick={() => handleMarkFollowUpDone(m.id)}
                          className="px-3 py-1.5 bg-surface border border-border hover:bg-surface-hover text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                          title="Mark reminder completed"
                        >
                          <CheckCircle2 size={13} />
                          <span>Done</span>
                        </button>
                      </>
                    )}

                    {!isDone ? (
                      <>
                        <button
                          onClick={() => setActiveMeetingForDone(m)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 size={14} />
                          <span>Check-In & Mark Done</span>
                        </button>
                        <button
                          onClick={() => setActiveMeetingForReschedule(m)}
                          className="px-3 py-2 bg-surface border border-border hover:bg-surface-hover text-text-secondary rounded-xl text-xs font-medium transition-colors cursor-pointer"
                        >
                          Reschedule
                        </button>
                        <button
                          onClick={() => navigate(`/sales/quotations/new?dealerId=${m.dealer.id}`)}
                          className="px-3 py-2 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 hover:bg-primary-100 dark:hover:bg-primary-900/40 text-primary-700 dark:text-primary-300 rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                          title="Generate quotation for this dealer"
                        >
                          <FileText size={13} />
                          <span>+ Create Quotation</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => navigate(`/sales/quotations/new?dealerId=${m.dealer.id}`)}
                          className="px-3.5 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                          title="Generate quotation for this dealer"
                        >
                          <FileText size={13} />
                          <span>+ Create Quotation</span>
                        </button>
                      </>
                    )}
                  </div>

                </div>

                {/* Remarks & Notes Box */}
                {(m.remarks || m.agenda || m.meetingNotes) && (
                  <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-border text-xs space-y-1.5">
                    {m.agenda && (
                      <div>
                        <span className="font-semibold text-text-primary">Agenda: </span>
                        <span className="text-text-secondary">{m.agenda}</span>
                      </div>
                    )}
                    {m.remarks && (
                      <div>
                        <span className="font-semibold text-text-primary">Instructions: </span>
                        <span className="text-text-secondary">{m.remarks}</span>
                      </div>
                    )}
                    {m.meetingNotes && (
                      <div className="pt-1 border-t border-border">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">Visit Notes: </span>
                        <span className="text-text-primary">{m.meetingNotes}</span>
                        {m.outcome && (
                          <span className="ml-2 font-semibold text-[10px] px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-text-primary">
                            Outcome: {m.outcome}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* GPS Verification Badge when Completed */}
                {isDone && (
                  <div className="flex items-center justify-between pt-2 border-t border-border text-[11px] text-text-muted flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      {m.completionLatitude && m.completionLongitude ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                          <Navigation size={11} />
                          <span>GPS Verified ({m.completionLatitude.toFixed(4)}, {m.completionLongitude.toFixed(4)})</span>
                          {m.completionAccuracy && <span>±{Math.round(m.completionAccuracy)}m</span>}
                        </span>
                      ) : m.googleMapsLink ? (
                        <a
                          href={m.googleMapsLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary-600 hover:underline"
                        >
                          <ExternalLink size={11} />
                          <span>View Google Map Link</span>
                        </a>
                      ) : (
                        <span>Verified by Rep</span>
                      )}
                      {m.completedAt && (
                        <span>at {new Date(m.completedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                      )}
                    </div>

                    {m.followUpDate && (
                      <div className="inline-flex items-center gap-2 flex-wrap">
                        {m.followUpType === 'MEETING' ? (
                          <button
                            type="button"
                            onClick={() => {
                              const fStr = m.followUpDate ? getLocalDateStr(new Date(m.followUpDate)) : '';
                              if (fStr) {
                                setDateFilter(fStr);
                                setView('today');
                                setSearchParams({ view: 'today', date: fStr });
                              }
                            }}
                            className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 px-2.5 py-1 rounded-md border border-purple-200 dark:border-purple-800 font-semibold text-[11px] cursor-pointer transition-colors"
                            title="Jump to scheduled follow-up meeting"
                          >
                            <CalendarCheck size={12} />
                            <span>Follow-up Meeting: {new Date(m.followUpDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                            <ChevronRight size={12} />
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-md border border-blue-200 dark:border-blue-800 font-semibold text-[11px]">
                            <PhoneCall size={12} />
                            <span>Call Reminder: {new Date(m.followUpDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                            {m.dealer.phone && (
                              <a href={`tel:${m.dealer.phone}`} className="ml-1 text-primary-600 hover:underline">
                                ({m.dealer.phone})
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}

      {/* Complete & Check-in Modal */}
      {activeMeetingForDone && (
        <CompleteMeetingModal
          meeting={activeMeetingForDone}
          onClose={() => setActiveMeetingForDone(null)}
          onSuccess={() => {
            setActiveMeetingForDone(null);
            fetchMeetings();
          }}
        />
      )}

      {/* Reschedule Modal */}
      {activeMeetingForReschedule && (
        <RescheduleModal
          meeting={activeMeetingForReschedule}
          onClose={() => setActiveMeetingForReschedule(null)}
          onSuccess={() => {
            setActiveMeetingForReschedule(null);
            fetchMeetings();
          }}
        />
      )}



    </div>
  );
}

// ─── CHECK-IN & MARK DONE MODAL ────────────────────────────
function CompleteMeetingModal({
  meeting,
  onClose,
  onSuccess
}: {
  meeting: Meeting;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [meetingNotes, setMeetingNotes] = useState('');
  const [outcome, setOutcome] = useState('POSITIVE');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [accuracy, setAccuracy] = useState<number | undefined>(undefined);
  const [googleMapsLink, setGoogleMapsLink] = useState('');
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsCaptured, setGpsCaptured] = useState(false);
  const [gpsError, setGpsError] = useState('');

  // Follow-up
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpTime, setFollowUpTime] = useState('10:00 AM');
  const [followUpType, setFollowUpType] = useState('MEETING');
  const [followUpNotes, setFollowUpNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Capture GPS
  const handleCaptureGps = () => {
    setCapturingGps(true);
    setGpsError('');

    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      setCapturingGps(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        setAccuracy(pos.coords.accuracy);
        setGpsCaptured(true);
        setCapturingGps(false);
      },
      (err) => {
        setGpsError(`Could not capture location: ${err.message}. You can paste a Google Maps link below.`);
        setCapturingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await api.put(`/sales/meetings/${meeting.id}/complete`, {
        meetingNotes,
        outcome,
        latitude,
        longitude,
        accuracy,
        googleMapsLink,
        followUpDate: scheduleFollowUp ? followUpDate : undefined,
        followUpTime: scheduleFollowUp ? followUpTime : undefined,
        followUpType: scheduleFollowUp ? followUpType : undefined,
        followUpNotes: scheduleFollowUp ? followUpNotes : undefined
      });

      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to complete meeting');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-lg w-full animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-text-primary">Complete Dealer Visit</h3>
            <p className="text-xs text-text-secondary">{meeting.dealer.name} ({meeting.dealer.area || meeting.dealer.district})</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg">{error}</div>}

          {/* GPS Verification Section */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-border rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                <Navigation size={13} className="text-primary-500" />
                <span>Field Location Check-in</span>
              </span>
              {gpsCaptured && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  ✓ Location Captured
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleCaptureGps}
              disabled={capturingGps}
              className="w-full py-2 px-3 bg-white dark:bg-slate-900 border border-border hover:bg-surface-hover text-text-primary rounded-lg text-xs font-semibold shadow-2xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {capturingGps ? (
                <>Capturing Device GPS...</>
              ) : gpsCaptured ? (
                <>Update GPS ({latitude?.toFixed(4)}, {longitude?.toFixed(4)}) ±{Math.round(accuracy || 0)}m</>
              ) : (
                <>Capture Current GPS Location</>
              )}
            </button>

            {gpsError && <p className="text-[11px] text-amber-600">{gpsError}</p>}

            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">
                Or Paste Google Maps Link
              </label>
              <input
                type="url"
                value={googleMapsLink}
                onChange={(e) => setGoogleMapsLink(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Outcome & Notes */}
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Meeting Outcome</label>
            <SearchableDropdown
              options={[
                { value: 'POSITIVE', label: 'Positive / High Interest' },
                { value: 'INTERESTED', label: 'Interested in Pricing' },
                { value: 'FOLLOW_UP_NEEDED', label: 'Follow-up Call Required' },
                { value: 'NOT_INTERESTED', label: 'Not Interested' },
                { value: 'ORDER_CLOSED', label: 'Deal / Order Finalized' }
              ]}
              value={outcome}
              onChange={setOutcome}
              placeholder="Select Outcome"
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Discussion Notes *</label>
            <textarea
              required
              value={meetingNotes}
              onChange={(e) => setMeetingNotes(e.target.value)}
              rows={3}
              placeholder="What was discussed? Inventory requirements, pricing, competitor notes..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            />
          </div>

          {/* Follow-up Section */}
          <div className="pt-2 border-t border-border space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleFollowUp}
                onChange={(e) => setScheduleFollowUp(e.target.checked)}
                className="w-4 h-4 text-primary-600 rounded border-border"
              />
              <span className="text-xs font-bold text-text-primary">Schedule a Follow-Up Reminder</span>
            </label>

            {scheduleFollowUp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-border animate-in fade-in">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">Follow-Up Date *</label>
                  <input
                    type="date"
                    required
                    min={getLocalDateStr()}
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">Follow-Up Time</label>
                  <input
                    type="text"
                    value={followUpTime}
                    onChange={(e) => setFollowUpTime(e.target.value)}
                    placeholder="10:00 AM"
                    className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">Follow-Up Type</label>
                  <SearchableDropdown
                    options={[
                      { value: 'MEETING', label: 'Physical Visit / Meeting (Creates Scheduled Follow-up Visit)' },
                      { value: 'CALL', label: 'Phone Call Reminder (Creates In-App Notification Reminder)' },
                      { value: 'SAMPLE_DELIVERY', label: 'Sample / Catalog Delivery' }
                    ]}
                    value={followUpType}
                    onChange={setFollowUpType}
                    placeholder="Select Follow-Up Type"
                    buttonClassName="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                  />
                </div>
                
                {followUpType === 'MEETING' ? (
                  <div className="sm:col-span-2 text-[11px] bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 p-2.5 rounded-lg border border-purple-200 dark:border-purple-800/50 flex items-center gap-2">
                    <CalendarCheck size={14} className="flex-shrink-0 text-purple-600" />
                    <span>A new scheduled visit will be automatically created on {followUpDate || 'the selected date'} at {followUpTime} for this dealer.</span>
                  </div>
                ) : (
                  <div className="sm:col-span-2 text-[11px] bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 p-2.5 rounded-lg border border-blue-200 dark:border-blue-800/50 flex items-center gap-2">
                    <Bell size={14} className="flex-shrink-0 text-blue-600" />
                    <span>A call reminder notification will be dispatched for this dealer on {followUpDate || 'the selected date'} at {followUpTime}.</span>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">Reminder Notes / Agenda</label>
                  <input
                    type="text"
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="e.g. Call for final quotation approval and payment terms"
                    className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-xl">Cancel</button>
            <button type="submit" disabled={loading} className="px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl disabled:opacity-50">
              {loading ? 'Submitting...' : 'Mark Visit Complete'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── RESCHEDULE MODAL ──────────────────────────────────────
function RescheduleModal({ meeting, onClose, onSuccess }: { meeting: Meeting; onClose: () => void; onSuccess: () => void }) {
  const [scheduledDate, setScheduledDate] = useState(meeting.scheduledDate.split('T')[0]);
  const [scheduledTime, setScheduledTime] = useState(meeting.scheduledTime || '10:00 AM');
  const [remarks, setRemarks] = useState(meeting.remarks || '');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.put(`/sales/meetings/${meeting.id}/reschedule`, {
        scheduledDate,
        scheduledTime,
        remarks
      });
      onSuccess();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-sm w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h3 className="font-bold text-sm text-text-primary">Reschedule Visit</h3>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary"><X size={16} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">New Date</label>
            <input type="date" required value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">New Time</label>
            <input type="text" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Reason / Remarks</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Dealer requested later visit"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs text-text-secondary border border-border rounded-lg">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-1.5 text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-lg">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}
