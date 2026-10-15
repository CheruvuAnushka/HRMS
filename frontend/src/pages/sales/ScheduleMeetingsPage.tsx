import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft,
  RotateCcw,
  MapPin,
  Phone,
  Filter, 
  Plus, 
  Trash2, 
  Users, 
  CheckSquare, 
  Square,
  Building2,
  AlertTriangle
} from 'lucide-react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';

interface DealerUserSummary {
  id: string;
  firstName: string;
  lastName: string;
  crmRole?: string;
}

interface Dealer {
  id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  area?: string;
  district: string;
  state: string;
  category?: string;
  gmId?: string;
  gm?: DealerUserSummary;
  rmId?: string;
  rm?: DealerUserSummary;
  smId?: string;
  sm?: DealerUserSummary;
  asmId?: string;
  asm?: DealerUserSummary;
  assignedToId?: string;
  assignedTo?: DealerUserSummary;
}

interface MeetingConflictItem {
  dealerId: string;
  dealerName: string;
  existingMeetingId: string;
  scheduledDate: string;
  scheduledTime: string;
  assignedToId?: string;
  assignedToName: string;
  assignedToRole?: string;
  scheduledByName: string;
  dealerGm?: string;
  dealerExecutive?: string;
  hasBothGmAndExecutive?: boolean;
  warningMessage: string;
}

interface GeoHierarchy {
  state: string;
  districts: {
    district: string;
    areas: string[];
  }[];
}

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-xl px-3 py-2 text-xs text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';
const LABEL_CLS = 'block text-xs font-semibold text-text-secondary mb-1.5';

export default function ScheduleMeetingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const todayStr = getLocalDateStr();

  // All dealers & selection state
  const [allDealers, setAllDealers] = useState<Dealer[]>([]);
  const [selectedDealers, setSelectedDealers] = useState<Dealer[]>([]);
  const [loadingDealers, setLoadingDealers] = useState(true);

  // Geo filtering for dealer selector drawer/panel
  const [geoHierarchy, setGeoHierarchy] = useState<GeoHierarchy[]>([]);
  const [filterState, setFilterState] = useState('');
  const [filterDistrict, setFilterDistrict] = useState('');
  const [filterArea, setFilterArea] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDealerSelector, setShowDealerSelector] = useState(false);

  // Global Route baseline controls
  const [scheduledDate, setScheduledDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('10:00 AM');
  const [timeGapMinutes, setTimeGapMinutes] = useState<number>(45);
  const [agenda, setAgenda] = useState('Product introduction, solar catalog review, and quotation discussion');
  const [remarks, setRemarks] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [teamUsers, setTeamUsers] = useState<any[]>([]);

  // Per-dealer custom overrides
  const [dealerTimings, setDealerTimings] = useState<Record<string, string>>({});
  const [dealerDates, setDealerDates] = useState<Record<string, string>>({});
  const [dealerRemarks, setDealerRemarks] = useState<Record<string, string>>({});

  // Conflict warning states
  const [conflicts, setConflicts] = useState<MeetingConflictItem[]>([]);
  const [warningsModal, setWarningsModal] = useState<string[] | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Check for existing meeting conflicts whenever selected dealers or dates change
  useEffect(() => {
    if (selectedDealers.length === 0) {
      setConflicts([]);
      return;
    }

    let isMounted = true;
    const checkConflicts = async () => {
      try {
        const res = await api.post('/sales/meetings/check-conflicts', {
          dealerIds: selectedDealers.map((d) => d.id),
          scheduledDate,
          dates: dealerDates
        });
        if (isMounted) {
          setConflicts(res.data?.conflicts || []);
        }
      } catch (err) {
        console.error('Failed to check meeting conflicts:', err);
      }
    };

    const timer = setTimeout(checkConflicts, 300);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [selectedDealers, scheduledDate, dealerDates]);

  const conflictsByDealer = useMemo(() => {
    const map: Record<string, MeetingConflictItem> = {};
    for (const c of conflicts) {
      map[c.dealerId] = c;
    }
    return map;
  }, [conflicts]);

  // Initial load
  useEffect(() => {
    const initData = async () => {
      setLoadingDealers(true);
      try {
        const [dealersRes, geoRes, teamRes] = await Promise.all([
          api.get('/sales/dealers', { params: { all: 'true', limit: 10000 } }),
          api.get('/sales/dealers/geo-hierarchy').catch(() => ({ data: [] })),
          api.get('/sales/dealers/assignable-users').catch(() => api.get('/sales/team/users').catch(() => ({ data: { users: [] } }))),
        ]);

        const dList: Dealer[] = dealersRes.data?.dealers || [];
        setAllDealers(dList);
        setGeoHierarchy(geoRes.data || []);

        const users = teamRes.data?.users || teamRes.data?.teamUsers || teamRes.data?.allUsers || [];
        setTeamUsers(users);
        if (users.length > 0) {
          // Default to self if present, otherwise first user
          const selfUser = users.find((u: any) => u.isSelf);
          setAssignedToId(selfUser ? selfUser.id : users[0].id);
        }

        // Check if dealers were passed via navigation state or URL query
        const stateDealers: Dealer[] = location.state?.dealers;
        const queryDealerIds = searchParams.get('dealerIds')?.split(',').filter(Boolean) || [];
        const singleDealerId = searchParams.get('dealerId');
        if (singleDealerId && !queryDealerIds.includes(singleDealerId)) {
          queryDealerIds.push(singleDealerId);
        }

        if (stateDealers && stateDealers.length > 0) {
          setSelectedDealers(stateDealers);
        } else if (queryDealerIds.length > 0) {
          const matched = dList.filter((d) => queryDealerIds.includes(d.id));
          setSelectedDealers(matched);
        } else {
          // If no pre-selection, open selector panel so user can choose
          setShowDealerSelector(true);
        }
      } catch (err: any) {
        console.error('Failed to load scheduling data', err);
        setError('Failed to load dealer records.');
      } finally {
        setLoadingDealers(false);
      }
    };

    initData();
  }, [location.state, searchParams]);

  // Timing helper functions
  const parseTimeToMinutes = (timeStr: string) => {
    const clean = (timeStr || '').trim().toUpperCase();
    const isPM = clean.includes('PM');
    const isAM = clean.includes('AM');
    const match = clean.match(/(\d+):(\d+)/);
    if (!match) return 10 * 60;
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  const formatMinutesToTime = (totalMinutes: number) => {
    const wrapped = totalMinutes % (24 * 60);
    const hours24 = Math.floor(wrapped / 60);
    const mins = wrapped % 60;
    const isPM = hours24 >= 12;
    let hours12 = hours24 % 12;
    if (hours12 === 0) hours12 = 12;
    const minsStr = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hours12}:${minsStr} ${isPM ? 'PM' : 'AM'}`;
  };

  const startMinutes = parseTimeToMinutes(startTime);

  const getAutoCalculatedTime = (index: number) => {
    return timeGapMinutes > 0
      ? formatMinutesToTime(startMinutes + index * timeGapMinutes)
      : startTime;
  };

  const getEffectiveTime = (dealerId: string, index: number) => {
    if (dealerTimings[dealerId] !== undefined) {
      return dealerTimings[dealerId];
    }
    return getAutoCalculatedTime(index);
  };

  const handleResetAllOverrides = () => {
    setDealerTimings({});
    setDealerDates({});
    setDealerRemarks({});
  };

  const handleRemoveDealer = (dealerId: string) => {
    setSelectedDealers((prev) => prev.filter((d) => d.id !== dealerId));
    setDealerTimings((prev) => {
      const copy = { ...prev };
      delete copy[dealerId];
      return copy;
    });
    setDealerDates((prev) => {
      const copy = { ...prev };
      delete copy[dealerId];
      return copy;
    });
    setDealerRemarks((prev) => {
      const copy = { ...prev };
      delete copy[dealerId];
      return copy;
    });
  };

  // Filter available dealers for selector panel
  const availableDistricts = useMemo(() => {
    if (!filterState) {
      const set = new Set<string>();
      geoHierarchy.forEach((s) => s.districts.forEach((d) => set.add(d.district)));
      return Array.from(set).sort();
    }
    const stateObj = geoHierarchy.find((s) => s.state.toLowerCase() === filterState.toLowerCase());
    return (stateObj?.districts || []).map((d) => d.district).sort();
  }, [geoHierarchy, filterState]);

  const availableAreas = useMemo(() => {
    if (!filterDistrict) return [];
    for (const s of geoHierarchy) {
      const d = s.districts.find((item) => item.district.toLowerCase() === filterDistrict.toLowerCase());
      if (d) return d.areas.sort();
    }
    return [];
  }, [geoHierarchy, filterDistrict]);

  const filteredDealersToPick = useMemo(() => {
    return allDealers.filter((d) => {
      const matchState = !filterState || d.state.toLowerCase() === filterState.toLowerCase();
      const matchDistrict = !filterDistrict || d.district.toLowerCase() === filterDistrict.toLowerCase();
      const matchArea = !filterArea || (d.area && d.area.toLowerCase() === filterArea.toLowerCase());
      const matchSearch = !searchQuery || 
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.phone.includes(searchQuery) ||
        (d.contactPerson && d.contactPerson.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchState && matchDistrict && matchArea && matchSearch;
    });
  }, [allDealers, filterState, filterDistrict, filterArea, searchQuery]);

  const isDealerSelected = (id: string) => selectedDealers.some((d) => d.id === id);

  const toggleDealerInSelection = (dealer: Dealer) => {
    if (isDealerSelected(dealer.id)) {
      handleRemoveDealer(dealer.id);
    } else {
      setSelectedDealers((prev) => [...prev, dealer]);
    }
  };

  const selectAllFiltered = () => {
    const newItems = filteredDealersToPick.filter((d) => !isDealerSelected(d.id));
    setSelectedDealers((prev) => [...prev, ...newItems]);
  };

  const deselectAllFiltered = () => {
    const idsToRemove = new Set(filteredDealersToPick.map((d) => d.id));
    setSelectedDealers((prev) => prev.filter((d) => !idsToRemove.has(d.id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDealers.length === 0) {
      setError('Please select at least one dealer to schedule meetings.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const timingsPayload: Record<string, string> = {};
      const datesPayload: Record<string, string> = {};
      const remarksPayload: Record<string, string> = {};

      selectedDealers.forEach((d, idx) => {
        timingsPayload[d.id] = getEffectiveTime(d.id, idx);
        if (dealerDates[d.id]) {
          datesPayload[d.id] = dealerDates[d.id];
        }
        if (dealerRemarks[d.id]) {
          remarksPayload[d.id] = dealerRemarks[d.id];
        }
      });

      const res = await api.post('/sales/meetings/batch-schedule', {
        dealerIds: selectedDealers.map((d) => d.id),
        scheduledDate,
        startTime,
        timeGapMinutes: Number(timeGapMinutes),
        timings: timingsPayload,
        dates: datesPayload,
        dealerRemarks: remarksPayload,
        agenda,
        remarks,
        assignedToId: assignedToId || undefined,
      });

      if (res.data?.warnings && res.data.warnings.length > 0) {
        setWarningsModal(res.data.warnings);
        return;
      }

      navigate(`/sales/meetings?date=${scheduledDate}&view=today`);
    } catch (err: any) {
      console.error('Batch schedule error', err);
      setError(err?.response?.data?.message || err.message || 'Failed to schedule meetings');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDealers) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3">
        <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-text-secondary">Loading dealer network & route planner...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-24 animate-in fade-in duration-200">
      
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-text-muted mb-1.5">
            <Link to="/sales/meetings" className="hover:text-primary-600 transition-colors flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Field Meetings</span>
            </Link>
            <span>/</span>
            <span className="text-text-primary">Schedule Visits</span>
            <span className="px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 text-[11px] font-bold">
              {selectedDealers.length} Selected
            </span>
          </div>
          <h1 className="text-2xl font-black text-text-primary tracking-tight flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-primary-600" />
            <span>Field Route Planner & Meeting Scheduler</span>
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Plan multi-stop dealer routes with automated timing intervals, or customize per-dealer schedules and instructions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/sales/meetings')}
            className="px-4 py-2 border border-border bg-surface hover:bg-surface-hover text-text-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Back to Meetings
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || selectedDealers.length === 0}
            className="flex items-center gap-2 px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold shadow-sm hover:shadow-md transition-all cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Scheduling...' : `Schedule ${selectedDealers.length} Visits`}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      {/* Section 1: Global Route Timing & Assignment */}
      <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50/60 dark:bg-slate-800/40 border-b border-border flex items-center justify-between">
          <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary-600" />
            1. General Route Parameters & Baseline Schedule
          </span>
          <span className="text-xs text-text-muted">
            Auto-staggers visits by time interval across selected dealers
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 lg:grid-cols-3 md:grid-cols-2 gap-4">
          <div>
            <label className={LABEL_CLS}>Route Date *</label>
            <input
              type="date"
              required
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>Start Time (First Visit) *</label>
            <input
              type="text"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              placeholder="e.g. 10:00 AM"
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>Time Gap Between Visits</label>
            <select
              value={timeGapMinutes}
              onChange={(e) => setTimeGapMinutes(Number(e.target.value))}
              className={INPUT_CLS}
            >
              <option value="0">No Gap (Same Start Time)</option>
              <option value="30">30 Minutes</option>
              <option value="45">45 Minutes (Recommended)</option>
              <option value="60">1 Hour</option>
              <option value="90">1.5 Hours</option>
              <option value="120">2 Hours</option>
            </select>
          </div>

          <div>
            <label className={LABEL_CLS}>Assigned Sales Executive</label>
            <SearchableEmployeeSelect
              employees={teamUsers.map((u: any) => ({ ...u, employeeCode: u.email }))}
              value={assignedToId}
              onChange={setAssignedToId}
              placeholder="Assign to Myself / Default"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>Default Agenda</label>
            <input
              type="text"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Meeting agenda"
              className={INPUT_CLS}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={LABEL_CLS}>General Route Instructions</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Instructions for executive (e.g., carry product samples, discuss credit terms)"
              className={INPUT_CLS}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Selected Dealers Route Schedule */}
      <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50/60 dark:bg-slate-800/40 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" />
              2. Dealer Visit Schedule ({selectedDealers.length} in Route)
            </span>
            {selectedDealers.length > 0 && (
              <button
                type="button"
                onClick={handleResetAllOverrides}
                className="text-[11px] text-text-muted hover:text-text-primary flex items-center gap-1 cursor-pointer"
                title="Reset all dealers to auto-staggered timings"
              >
                <RotateCcw size={12} />
                <span>Reset to Auto</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowDealerSelector(!showDealerSelector)}
            className="flex items-center gap-1.5 px-3 py-1 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 hover:bg-primary-100 text-primary-700 dark:text-primary-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showDealerSelector ? 'Hide Dealer Selector' : '+ Add More Dealers to Route'}</span>
          </button>
        </div>

        {/* Optional Dealer Selector Drawer / Panel */}
        {showDealerSelector && (
          <div className="p-5 bg-slate-100/60 dark:bg-slate-800/60 border-b border-border space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-primary-500" />
                Select Dealers from Geographic Registry
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="text-xs text-primary-600 font-semibold hover:underline cursor-pointer"
                >
                  Select All ({filteredDealersToPick.length})
                </button>
                <span className="text-text-muted">|</span>
                <button
                  type="button"
                  onClick={deselectAllFiltered}
                  className="text-xs text-text-muted hover:text-text-primary cursor-pointer"
                >
                  Deselect Visible
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className={LABEL_CLS}>State</label>
                <select
                  value={filterState}
                  onChange={(e) => {
                    setFilterState(e.target.value);
                    setFilterDistrict('');
                    setFilterArea('');
                  }}
                  className={INPUT_CLS}
                >
                  <option value="">All States</option>
                  {geoHierarchy.map((s) => (
                    <option key={s.state} value={s.state}>{s.state}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className={LABEL_CLS}>District</label>
                <select
                  value={filterDistrict}
                  onChange={(e) => {
                    setFilterDistrict(e.target.value);
                    setFilterArea('');
                  }}
                  className={INPUT_CLS}
                >
                  <option value="">All Districts</option>
                  {availableDistricts.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className={LABEL_CLS}>Area / Tehsil</label>
                <select
                  value={filterArea}
                  onChange={(e) => setFilterArea(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="">All Areas</option>
                  {availableAreas.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className={LABEL_CLS}>Search Dealer</label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Firm name, phone..."
                  className={INPUT_CLS}
                />
              </div>
            </div>

            {/* Quick Dealer Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {filteredDealersToPick.map((d) => {
                const selected = isDealerSelected(d.id);
                return (
                  <div
                    key={d.id}
                    onClick={() => toggleDealerInSelection(d)}
                    className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      selected
                        ? 'bg-primary-50 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 text-text-primary'
                        : 'bg-surface border-border hover:border-primary-400 text-text-secondary'
                    }`}
                  >
                    <div className="truncate">
                      <p className="font-semibold text-text-primary truncate">{d.name}</p>
                      <p className="text-[11px] text-text-muted truncate">
                        {d.area ? `${d.area}, ` : ''}{d.district} ({d.state})
                      </p>
                    </div>
                    {selected ? (
                      <CheckSquare className="w-4 h-4 text-primary-600 flex-shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-text-muted flex-shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected Route Table */}
        {selectedDealers.length === 0 ? (
          <div className="py-16 text-center text-xs text-text-muted space-y-3">
            <Users className="w-8 h-8 text-text-muted mx-auto opacity-40" />
            <p className="font-medium text-sm text-text-secondary">No dealers added to this route yet.</p>
            <p>Click "+ Add More Dealers to Route" above or select dealers from the Dealers page.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-slate-100/50 dark:bg-slate-800/50 text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                  <th className="py-3 px-4 w-10 text-center">Stop</th>
                  <th className="py-3 px-4 min-w-[220px]">Dealer / Firm</th>
                  <th className="py-3 px-4 w-36">Date</th>
                  <th className="py-3 px-4 w-36">Visit Time</th>
                  <th className="py-3 px-4 min-w-[200px]">Specific Instructions</th>
                  <th className="py-3 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {selectedDealers.map((d, idx) => {
                  const effectiveTime = getEffectiveTime(d.id, idx);
                  const isOverridden = dealerTimings[d.id] !== undefined;
                  const dealerDate = dealerDates[d.id] || scheduledDate;

                  return (
                    <tr key={d.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 text-center font-mono font-bold text-primary-600">
                        #{idx + 1}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-text-primary text-sm">{d.name}</div>
                        <div className="text-[11px] text-text-muted flex items-center gap-1.5 mt-0.5">
                          <MapPin size={11} className="text-primary-500" />
                          <span>{d.area ? `${d.area}, ` : ''}{d.district}</span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <Phone size={11} className="text-emerald-500" />
                          <span>{d.phone}</span>
                        </div>

                        {/* Hierarchy tags if present */}
                        {(d.gm || d.rm || d.sm || d.asm || d.assignedTo) && (
                          <div className="flex items-center gap-1 flex-wrap mt-1 text-[10px]">
                            {d.gm && (
                              <span className="px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-medium">
                                GM: {d.gm.firstName} {d.gm.lastName}
                              </span>
                            )}
                            {d.assignedTo && (!d.gm || d.assignedTo.id !== d.gm.id) && (
                              <span className="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-semibold">
                                Rep: {d.assignedTo.firstName} {d.assignedTo.lastName}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Prior Meeting Conflict Warning */}
                        {conflictsByDealer[d.id] && (
                          <div className="mt-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5 shadow-2xs animate-in fade-in">
                            <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <span className="font-bold text-amber-800 dark:text-amber-300">Prior Visit Scheduled:</span>
                              <p className="leading-snug">{conflictsByDealer[d.id].warningMessage.replace(/^Warning:\s*/i, '')}</p>
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <input
                          type="date"
                          value={dealerDate}
                          onChange={(e) => setDealerDates({ ...dealerDates, [d.id]: e.target.value })}
                          className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                        />
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={effectiveTime}
                            onChange={(e) => setDealerTimings({ ...dealerTimings, [d.id]: e.target.value })}
                            placeholder="e.g. 11:30 AM"
                            className={`w-full bg-surface border rounded-lg px-2.5 py-1.5 text-xs font-semibold font-mono ${
                              isOverridden 
                                ? 'border-amber-400 bg-amber-50/30 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300' 
                                : 'border-border text-text-primary'
                            }`}
                          />
                          {isOverridden && (
                            <button
                              type="button"
                              onClick={() => {
                                setDealerTimings((prev) => {
                                  const copy = { ...prev };
                                  delete copy[d.id];
                                  return copy;
                                });
                              }}
                              className="text-[10px] text-amber-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                              <RotateCcw size={10} />
                              <span>Reset to {getAutoCalculatedTime(idx)}</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <input
                          type="text"
                          value={dealerRemarks[d.id] || ''}
                          onChange={(e) => setDealerRemarks({ ...dealerRemarks, [d.id]: e.target.value })}
                          placeholder={remarks ? `Inherits: ${remarks}` : 'Custom objective for this dealer...'}
                          className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                        />
                      </td>

                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveDealer(d.id)}
                          className="p-1.5 text-text-muted hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
                          title="Remove stop"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Existing Meeting Conflicts Summary Banner */}
      {conflicts.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-amber-900 dark:text-amber-200">
              Scheduling Warning: {conflicts.length} Prior Visit(s) Scheduled on Target Date
            </h4>
            <p className="text-[11px] leading-relaxed">
              One or more dealers on this route already have a meeting scheduled on this exact date (e.g. between General Manager and Field Executive). Please verify the details highlighted in the table above before confirming.
            </p>
          </div>
        </div>
      )}

      {/* Floating Bottom Bar */}
      <div className="sticky bottom-4 z-20 p-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-border shadow-xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-xs">
          <div className="font-semibold text-text-primary">
            Route Summary:
          </div>
          <div className="text-text-secondary">
            <span className="font-bold text-text-primary">{selectedDealers.length}</span> Dealer Stops on{' '}
            <span className="font-bold text-text-primary">{scheduledDate}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/sales/meetings')}
            className="px-4 py-2 border border-border bg-surface hover:bg-surface-hover text-text-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || selectedDealers.length === 0}
            className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Scheduling Route...' : `Confirm & Schedule (${selectedDealers.length})`}</span>
          </button>
        </div>
      </div>

      {/* Warnings Acknowledgment Modal */}
      {warningsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle size={20} />
              <h3 className="font-bold text-base text-text-primary">Scheduled with Prior Visit Warnings</h3>
            </div>
            <p className="text-xs text-text-muted">
              The visits have been recorded, but the following dealers already have meetings booked on this exact date:
            </p>
            <div className="max-h-60 overflow-y-auto space-y-2 p-3 bg-amber-50/60 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200">
              {warningsModal.map((w, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <span className="font-bold text-amber-700 dark:text-amber-400">•</span>
                  <span>{w.replace(/^Warning:\s*/i, '')}</span>
                </div>
              ))}
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setWarningsModal(null);
                  navigate(`/sales/meetings?date=${scheduledDate}&view=today`);
                }}
                className="px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Acknowledge & View Meetings
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
