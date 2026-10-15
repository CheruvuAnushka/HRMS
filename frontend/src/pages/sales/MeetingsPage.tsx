import React, { useState, useEffect } from 'react';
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
  ChevronRight
} from 'lucide-react';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';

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

export default function MeetingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawView = searchParams.get('view') || 'today';
  const initialView = rawView === 'follow_ups' ? 'followup' : rawView;
  const initialDate = searchParams.get('date') || '';

  const [view, setView] = useState<string>(initialView);
  const [dateFilter, setDateFilter] = useState<string>(initialDate);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const currentStatus = searchParams.get('status') || '';
  const currentUserId = searchParams.get('userId') || searchParams.get('assignedToId') || '';
  const currentState = searchParams.get('state') || '';
  const currentDistrict = searchParams.get('district') || '';

  // Active meeting for check-in completion modal
  const [activeMeetingForDone, setActiveMeetingForDone] = useState<Meeting | null>(null);
  const [activeMeetingForReschedule, setActiveMeetingForReschedule] = useState<Meeting | null>(null);

  const fetchMeetings = async () => {
    setLoading(true);
    try {
      const params: any = { view, all: 'true', limit: 10000 };
      if (dateFilter) params.date = dateFilter;
      if (currentStatus) params.status = currentStatus;
      if (currentUserId) params.assignedToId = currentUserId;
      if (currentState) params.state = currentState;
      if (currentDistrict) params.district = currentDistrict;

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
    setDateFilter(searchParams.get('date') || '');
  }, [searchParams]);

  useEffect(() => {
    fetchMeetings();
  }, [view, dateFilter, currentStatus, currentUserId, currentState, currentDistrict]);

  // Derived date info & counts using local timezone
  const todayStr = getLocalDateStr();
  const isToday = !dateFilter || dateFilter === todayStr;
  const formattedDate = dateFilter
    ? new Date(dateFilter).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : 'Today';

  const totalVisits = meetings.length;
  const completedVisits = meetings.filter((m) => m.status === 'COMPLETED').length;
  const remainingVisits = meetings.filter((m) => m.status === 'SCHEDULED').length;
  const followUpVisits = meetings.filter((m) => m.followUpDate && !m.followUpCompleted).length;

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

        <button
          onClick={() => navigate('/sales/meetings/schedule')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-xl transition-colors shadow-xs cursor-pointer"
        >
          <Plus size={15} />
          <span>Schedule New Visits</span>
        </button>
      </div>

      {/* Active Drilldown Filters Banner */}
      {(currentState || currentDistrict || currentStatus || currentUserId) && (
        <div className="flex flex-wrap items-center gap-2 p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900 shadow-2xs">
          <span className="font-bold">Active Filters:</span>
          {currentState && (
            <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-700 font-medium">
              State: {currentState}
            </span>
          )}
          {currentDistrict && (
            <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-700 font-medium">
              District: {currentDistrict}
            </span>
          )}
          {currentStatus && (
            <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-700 font-medium">
              Status: {currentStatus}
            </span>
          )}
          {currentUserId && (
            <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-indigo-200 text-indigo-700 font-medium">
              Staff Filtered
            </span>
          )}
          <button
            onClick={() => setSearchParams({ view: 'all' })}
            className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
          >
            <X size={14} /> Clear Drilldown Filters
          </button>
        </div>
      )}

      {/* Navigation Tabs & Date Filter */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          {/* Tab Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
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
                onClick={() => {
                  setView(tab.key);
                  if (tab.key === 'all') {
                    setDateFilter('');
                    setSearchParams({ view: 'all' });
                  } else if (tab.key === 'today' && !dateFilter) {
                    setSearchParams({ view: 'today' });
                  } else {
                    const nextParams: any = { view: tab.key };
                    if (dateFilter) nextParams.date = dateFilter;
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

          {/* Quick Date Selector */}
          <div className="flex items-center gap-2">
            {!isToday && (
              <button
                onClick={() => {
                  setDateFilter('');
                  setSearchParams({ view: 'today' });
                  setView('today');
                }}
                className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 transition-colors cursor-pointer"
                title="Jump back to today"
              >
                Today
              </button>
            )}

            <div className="relative">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setDateFilter(val);
                  if (val) {
                    const nextView = view === 'all' ? 'today' : view;
                    setView(nextView);
                    setSearchParams({ view: nextView, date: val });
                  } else {
                    setSearchParams({ view });
                  }
                }}
                className="px-3 py-1.5 pl-8 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
              <Calendar size={13} className="absolute left-2.5 top-2 text-text-muted pointer-events-none" />
            </div>

            {dateFilter && (
              <button
                onClick={() => {
                  setDateFilter('');
                  setSearchParams({ view });
                }}
                className="text-xs text-text-muted hover:text-text-primary px-2 py-1 cursor-pointer"
                title="Clear date filter"
              >
                Clear
              </button>
            )}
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

      {/* Meetings List */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" />
          <p className="text-xs text-text-muted">Loading field meetings...</p>
        </div>
      ) : meetings.length === 0 ? (
        <div className="py-20 text-center bg-surface-card border border-border rounded-2xl p-8 space-y-3">
          <CalendarCheck size={36} className="mx-auto text-text-muted" />
          <h3 className="text-sm font-bold text-text-primary">No Scheduled Visits</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            There are no dealer meetings scheduled in this view. Browse dealers to schedule new route stops.
          </p>
          <button
            onClick={() => navigate('/sales/dealers')}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold"
          >
            Browse Dealers
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {meetings.map((m) => {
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
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="POSITIVE">Positive / High Interest</option>
              <option value="INTERESTED">Interested in Pricing</option>
              <option value="FOLLOW_UP_NEEDED">Follow-up Call Required</option>
              <option value="NOT_INTERESTED">Not Interested</option>
              <option value="ORDER_CLOSED">Deal / Order Finalized</option>
            </select>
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
                  <select
                    value={followUpType}
                    onChange={(e) => setFollowUpType(e.target.value)}
                    className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary font-medium"
                  >
                    <option value="MEETING">Physical Visit / Meeting (Creates Scheduled Follow-up Visit)</option>
                    <option value="CALL">Phone Call Reminder (Creates In-App Notification Reminder)</option>
                    <option value="SAMPLE_DELIVERY">Sample / Catalog Delivery</option>
                  </select>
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
