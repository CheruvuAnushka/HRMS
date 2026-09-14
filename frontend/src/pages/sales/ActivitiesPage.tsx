import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  Phone, 
  Users, 
  MapPin, 
  Plus, 
  Search, 
  Clock, 
  ExternalLink, 
  RefreshCw, 
  Trash2, 
  FileText,
  Video,
  ChevronRight,
  AlertCircle,
  Download
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { exportToCSV } from '../../utils/export';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';
const LABEL_CLS = 'block text-sm font-medium text-text-secondary mb-1';

const ACTIVITY_TYPE_CONFIG: Record<string, { label: string; icon: any; color: string; badge: string }> = {
  CALL: { label: 'Call', icon: Phone, color: 'text-sky-600 bg-sky-50 border-sky-200', badge: 'bg-sky-100 text-sky-800' },
  FOLLOW_UP_CALL: { label: 'Follow-up Call', icon: Phone, color: 'text-sky-600 bg-sky-50 border-sky-200', badge: 'bg-sky-100 text-sky-800' },
  FOLLOW_UP: { label: 'Follow-up', icon: Clock, color: 'text-amber-600 bg-amber-50 border-amber-200', badge: 'bg-amber-100 text-amber-800' },
  MEETING: { label: 'In-person Meeting', icon: Users, color: 'text-emerald-600 bg-emerald-50 border-emerald-200', badge: 'bg-emerald-100 text-emerald-800' },
  VIRTUAL_MEETING: { label: 'Virtual Meeting', icon: Video, color: 'text-indigo-600 bg-indigo-50 border-indigo-200', badge: 'bg-indigo-100 text-indigo-800' },
  SITE_VISIT: { label: 'Site Visit', icon: MapPin, color: 'text-purple-600 bg-purple-50 border-purple-200', badge: 'bg-purple-100 text-purple-800' },
  NOTE: { label: 'Note / Update', icon: FileText, color: 'text-slate-600 bg-slate-100 border-slate-200', badge: 'bg-slate-100 text-slate-800' },
  OTHER: { label: 'System / Other', icon: Activity, color: 'text-blue-600 bg-blue-50 border-blue-200', badge: 'bg-blue-100 text-blue-800' },
};

export default function ActivitiesPage() {
  const [activities, setActivities] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    leadId: '',
    type: 'FOLLOW_UP',
    subject: '',
    date: new Date().toISOString().slice(0, 16),
    description: '',
    outcome: 'NEUTRAL',
    location: '',
    meetingLink: '',
    nextFollowUp: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [actRes, leadsRes] = await Promise.all([
        api.get('/sales/activities'),
        api.get('/sales/leads'),
      ]);
      setActivities(actRes.data || []);
      setLeads(leadsRes.data || []);
      if (leadsRes.data?.length > 0 && !formData.leadId) {
        setFormData(prev => ({ ...prev, leadId: leadsRes.data[0].id }));
      }
    } catch (err) {
      console.error('Failed to fetch activities:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.leadId) {
      setError('Please select a lead.');
      return;
    }
    if (!formData.subject.trim()) {
      setError('Please enter an activity subject.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await api.post('/sales/activities', {
        ...formData,
        date: new Date(formData.date).toISOString(),
        nextFollowUp: formData.nextFollowUp ? new Date(formData.nextFollowUp).toISOString() : undefined,
        meetingLink: formData.meetingLink ? formData.meetingLink.trim() : undefined,
        location: formData.location ? formData.location.trim() : undefined,
      });

      setShowModal(false);
      setFormData({
        leadId: leads[0]?.id || '',
        type: 'FOLLOW_UP',
        subject: '',
        date: new Date().toISOString().slice(0, 16),
        description: '',
        outcome: 'NEUTRAL',
        location: '',
        meetingLink: '',
        nextFollowUp: '',
      });
      fetchData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to log activity.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this activity log?')) return;
    try {
      await api.delete(`/sales/activities/${id}`);
      setActivities(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      console.error('Failed to delete activity:', err);
    }
  };

  // KPIs
  const totalCount = activities.length;
  const siteVisitsCount = activities.filter(a => a.type === 'SITE_VISIT').length;
  const meetingsCount = activities.filter(a => a.type === 'MEETING' || a.type === 'VIRTUAL_MEETING').length;
  const callsCount = activities.filter(a => a.type === 'CALL' || a.type === 'FOLLOW_UP_CALL' || a.type === 'FOLLOW_UP').length;

  // Filtered List
  const filteredActivities = activities.filter(a => {
    const matchesSearch = 
      (a.subject && a.subject.toLowerCase().includes(search.toLowerCase())) ||
      (a.description && a.description.toLowerCase().includes(search.toLowerCase())) ||
      (a.lead?.title && a.lead.title.toLowerCase().includes(search.toLowerCase())) ||
      (a.lead?.clientName && a.lead.clientName.toLowerCase().includes(search.toLowerCase())) ||
      (a.lead?.firmName && a.lead.firmName.toLowerCase().includes(search.toLowerCase())) ||
      (a.lead?.contact?.firstName && `${a.lead.contact.firstName} ${a.lead.contact.lastName}`.toLowerCase().includes(search.toLowerCase()));

    const matchesType = typeFilter === 'ALL' || a.type === typeFilter;
    const matchesOutcome = outcomeFilter === 'ALL' || a.outcome === outcomeFilter;

    return matchesSearch && matchesType && matchesOutcome;
  });

  const handleExportActivities = () => {
    if (!filteredActivities.length) return;
    const exportData = filteredActivities.map((a: any) => ({
      'Activity Type': a.type || '',
      'Subject': a.subject || '',
      'Lead / Opportunity': a.lead?.title || '',
      'Client / Firm': a.lead?.firmName || a.lead?.clientName || (a.lead?.contact ? `${a.lead.contact.firstName || ''} ${a.lead.contact.lastName || ''}`.trim() : ''),
      'Date & Time': a.date ? new Date(a.date).toLocaleString('en-IN') : '',
      'Outcome': a.outcome || '',
      'Location / GPS': a.location || '',
      'Meeting Link': a.meetingLink || '',
      'Next Follow-up': a.nextFollowUp ? new Date(a.nextFollowUp).toLocaleString('en-IN') : '',
      'Logged By': a.user ? `${a.user.firstName || ''} ${a.user.lastName || ''}`.trim() : '',
      'Notes': a.description || '',
    }));
    exportToCSV(exportData, `Sales_Activities_Export_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Sales Activities & Logs</h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              {totalCount} Total
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time feed of client calls, field site visits, scheduled meetings, and follow-ups.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportActivities}
            disabled={filteredActivities.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Export filtered activities to CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export CSV
          </button>
          <button
            onClick={fetchData}
            title="Refresh activities"
            className="p-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => { setShowModal(true); setError(''); }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 font-semibold text-xs transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Activity
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-surface-card rounded-xl border border-border p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Total Activities</span>
            <Activity className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{totalCount}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Logged across all deals</p>
        </div>

        <div className="bg-surface-card rounded-xl border border-border p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Site Visits</span>
            <MapPin className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-bold text-purple-700 mt-1">{siteVisitsCount}</p>
          <p className="text-[11px] text-purple-500 mt-0.5">On-site inspections</p>
        </div>

        <div className="bg-surface-card rounded-xl border border-border p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Calls & Follow-ups</span>
            <Phone className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-bold text-sky-700 mt-1">{callsCount}</p>
          <p className="text-[11px] text-sky-500 mt-0.5">Direct client touchpoints</p>
        </div>

        <div className="bg-surface-card rounded-xl border border-border p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-muted">Meetings</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{meetingsCount}</p>
          <p className="text-[11px] text-emerald-500 mt-0.5">In-person & Virtual</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface-card rounded-xl border border-border shadow-xs p-3 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input
              type="text"
              placeholder="Search by subject, lead, client or notes..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={`${INPUT_CLS} pl-9`}
            />
          </div>

          <div className="flex gap-2">
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value)}
              className={`${INPUT_CLS} sm:w-44`}
            >
              <option value="ALL">All Activity Types</option>
              <option value="SITE_VISIT">Site Visits</option>
              <option value="CALL">Calls</option>
              <option value="FOLLOW_UP">Follow-ups</option>
              <option value="MEETING">Meetings (In-person)</option>
              <option value="VIRTUAL_MEETING">Virtual Meetings</option>
              <option value="NOTE">Notes & Updates</option>
              <option value="OTHER">System Notes</option>
            </select>

            <select
              value={outcomeFilter}
              onChange={e => setOutcomeFilter(e.target.value)}
              className={`${INPUT_CLS} sm:w-36`}
            >
              <option value="ALL">All Outcomes</option>
              <option value="POSITIVE">Positive</option>
              <option value="NEUTRAL">Neutral</option>
              <option value="NEGATIVE">Negative</option>
            </select>

            {(search || typeFilter !== 'ALL' || outcomeFilter !== 'ALL') && (
              <button
                onClick={() => { setSearch(''); setTypeFilter('ALL'); setOutcomeFilter('ALL'); }}
                className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Quick Type Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 text-xs">
          <span className="text-slate-400 text-[11px] font-semibold uppercase tracking-wider mr-1">Quick:</span>
          {[
            { key: 'ALL', label: 'All' },
            { key: 'SITE_VISIT', label: 'Site Visits 📍' },
            { key: 'CALL', label: 'Calls 📞' },
            { key: 'FOLLOW_UP', label: 'Follow-ups ⏰' },
            { key: 'MEETING', label: 'Meetings 👥' },
            { key: 'NOTE', label: 'Notes 📝' },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setTypeFilter(tab.key)}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-all cursor-pointer ${
                typeFilter === tab.key
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Activities Timeline / Feed */}
      {loading ? (
        <div className="bg-surface-card rounded-xl border border-border p-12 text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900"></div>
          <p className="mt-2 text-sm text-text-muted">Loading activities feed...</p>
        </div>
      ) : filteredActivities.length === 0 ? (
        <div className="bg-surface-card rounded-xl border border-border p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Activity className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">No activities found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {search || typeFilter !== 'ALL' || outcomeFilter !== 'ALL'
              ? 'Try clearing your search filters to view recorded interactions.'
              : 'Start logging client calls, site surveys, and reminders to keep your pipeline active.'}
          </p>
          <button
            onClick={() => { setShowModal(true); setError(''); }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 font-semibold text-xs shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log First Activity
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredActivities.map(activity => {
            const typeConf = ACTIVITY_TYPE_CONFIG[activity.type] || ACTIVITY_TYPE_CONFIG.OTHER;
            const Icon = typeConf.icon;
            const activityDate = new Date(activity.date);

            return (
              <div
                key={activity.id}
                className="bg-surface-card rounded-xl border border-border p-4 shadow-xs hover:border-slate-300 transition-all group"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  {/* Left Icon + Subject + Lead info */}
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className={`w-9 h-9 rounded-lg border flex items-center justify-center flex-shrink-0 mt-0.5 ${typeConf.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 break-words">
                          {activity.subject}
                        </span>

                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${typeConf.badge}`}>
                          {typeConf.label}
                        </span>

                        {activity.outcome && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              activity.outcome === 'POSITIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : activity.outcome === 'NEGATIVE'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {activity.outcome}
                          </span>
                        )}
                      </div>

                      {/* Lead / Client Details with direct clickable links */}
                      {activity.lead && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <Link
                            to={`/sales/leads/${activity.lead.id}`}
                            className="font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 group-hover:underline"
                          >
                            <span>Lead: {activity.lead.title}</span>
                            <ChevronRight className="w-3 h-3" />
                          </Link>

                          {(activity.lead.clientName || activity.lead.contact?.firstName) && (
                            <span className="text-slate-600 font-medium flex items-center gap-1">
                              <span>Client:</span>
                              <span className="text-slate-900">
                                {activity.lead.clientName || `${activity.lead.contact?.firstName} ${activity.lead.contact?.lastName || ''}`}
                              </span>
                            </span>
                          )}

                          {activity.lead.firmName && (
                            <span className="text-slate-500">
                              ({activity.lead.firmName})
                            </span>
                          )}

                          {activity.lead.contact?.phone && (
                            <a
                              href={`tel:${activity.lead.contact.phone}`}
                              className="text-slate-500 hover:text-slate-800 flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3 text-slate-400" />
                              {activity.lead.contact.phone}
                            </a>
                          )}

                          {activity.lead.stage && (
                            <span
                              className="px-1.5 py-0.2 rounded text-[10px] font-semibold border"
                              style={{
                                backgroundColor: activity.lead.stage.colorCode ? `${activity.lead.stage.colorCode}15` : '#f1f5f9',
                                borderColor: activity.lead.stage.colorCode || '#cbd5e1',
                                color: activity.lead.stage.colorCode || '#334155',
                              }}
                            >
                              {activity.lead.stage.name}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Description / Log body */}
                      {activity.description && (
                        <p className="text-xs text-slate-600 whitespace-pre-wrap bg-slate-50/70 p-2.5 rounded-lg border border-slate-200/60 mt-2">
                          {activity.description}
                        </p>
                      )}

                      {/* Metadata badges (Site GPS / Next follow-up / Location / Meeting Link) */}
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        {activity.location && (
                          <span className="inline-flex items-center gap-1 text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                            <MapPin className="w-3 h-3 text-slate-500" />
                            {activity.location}
                          </span>
                        )}

                        {activity.meetingLink && (
                          <a
                            href={activity.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 bg-blue-50 px-2 py-0.5 rounded-md font-medium"
                          >
                            <Video className="w-3 h-3" />
                            Join Video Link
                            <ExternalLink className="w-2.5 h-2.5 ml-0.5" />
                          </a>
                        )}

                        {activity.nextFollowUp && (
                          <span className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-medium">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Next Follow-up: {new Date(activity.nextFollowUp).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}

                        {activity.lead?.siteLatitude && activity.lead?.siteLongitude && activity.type === 'SITE_VISIT' && (
                          <a
                            href={`https://maps.google.com/?q=${activity.lead.siteLatitude},${activity.lead.siteLongitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-medium hover:bg-emerald-100"
                          >
                            <MapPin className="w-3 h-3 text-emerald-600" />
                            Site GPS: {activity.lead.siteLatitude.toFixed(4)}, {activity.lead.siteLongitude.toFixed(4)}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Timestamp, Rep & Delete Action */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 text-right flex-shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <div className="text-right">
                      <p className="text-xs font-semibold text-slate-800">
                        {activityDate.toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {activityDate.toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    {activity.performedBy && (
                      <span className="text-[11px] text-slate-500 font-medium">
                        By {activity.performedBy.firstName} {activity.performedBy.lastName || ''}
                      </span>
                    )}

                    <button
                      onClick={() => handleDelete(activity.id)}
                      title="Delete activity log"
                      className="text-slate-400 hover:text-rose-600 p-1 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Log Activity Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Log Sales Activity" maxWidth="max-w-xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-lg px-4 py-3 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className={LABEL_CLS}>Link to Lead / Deal *</label>
            <select
              required
              value={formData.leadId}
              onChange={e => setFormData({ ...formData, leadId: e.target.value })}
              className={INPUT_CLS}
            >
              <option value="">Select a lead</option>
              {leads.map(l => (
                <option key={l.id} value={l.id}>
                  {l.title} {l.clientName ? `— ${l.clientName}` : l.contact?.firstName ? `— ${l.contact.firstName} ${l.contact.lastName || ''}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Activity Type *</label>
              <select
                value={formData.type}
                onChange={e => setFormData({ ...formData, type: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="FOLLOW_UP">Follow-up Call / Task</option>
                <option value="CALL">Phone Call</option>
                <option value="SITE_VISIT">Site Visit / Survey</option>
                <option value="MEETING">In-person Meeting</option>
                <option value="VIRTUAL_MEETING">Virtual Meeting</option>
                <option value="NOTE">Note / General Update</option>
                <option value="OTHER">Other Interaction</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={formData.date}
                onChange={e => setFormData({ ...formData, date: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Subject / Interaction Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Discussed 50kW proposal & roof structural survey"
              value={formData.subject}
              onChange={e => setFormData({ ...formData, subject: e.target.value })}
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>Outcome</label>
              <select
                value={formData.outcome}
                onChange={e => setFormData({ ...formData, outcome: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="POSITIVE">Positive / Interested</option>
                <option value="NEUTRAL">Neutral / Ongoing discussion</option>
                <option value="NEGATIVE">Negative / Not interested</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Next Follow-up (Optional)</label>
              <input
                type="datetime-local"
                value={formData.nextFollowUp}
                onChange={e => setFormData({ ...formData, nextFollowUp: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>

          {(formData.type === 'SITE_VISIT' || formData.type === 'MEETING') && (
            <div>
              <label className={LABEL_CLS}>Location / Site Address</label>
              <input
                type="text"
                placeholder="e.g. Factory Plot #42, Sitapura Industrial Area, Jaipur"
                value={formData.location}
                onChange={e => setFormData({ ...formData, location: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          )}

          {formData.type === 'VIRTUAL_MEETING' && (
            <div>
              <label className={LABEL_CLS}>Meeting Link (Google Meet / Zoom)</label>
              <input
                type="url"
                placeholder="https://meet.google.com/..."
                value={formData.meetingLink}
                onChange={e => setFormData({ ...formData, meetingLink: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          )}

          <div>
            <label className={LABEL_CLS}>Meeting / Call Notes & Remarks</label>
            <textarea
              rows={3}
              placeholder="Record summary of client conversation, next steps, questions raised..."
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              className={`${INPUT_CLS} resize-none`}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60 shadow-xs cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Activity Log'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
