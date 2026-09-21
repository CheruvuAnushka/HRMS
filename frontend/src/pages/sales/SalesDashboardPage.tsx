import { useState, useEffect } from 'react';
import { 
  Target, 
  Calendar, 
  FileText, 
  Package, 
  Users, 
  AlertCircle, 
  Plus, 
  ChevronRight, 
  Clock, 
  TrendingUp, 
  UserCheck,
  Video,
  MapPin,
  Phone,
  ExternalLink,
  Filter,
  CheckCircle2,
  ArrowUpRight,
  Award,
  Compass
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import StatusCard, { type SubLink } from '../../components/dashboard/StatusCard';
import { useAuthStore } from '../../stores/authStore';

export default function SalesDashboardPage() {
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuthStore();
  const hasSuperAdmin = isSuperAdmin();

  // Primary view tab: 'overview' | 'team' (Admin only)
  const [activeTab, setActiveTab] = useState<'overview' | 'team'>('overview');

  // Overview states
  const [stats, setStats] = useState<any>(null);
  const [recentLeads, setRecentLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [followUpTab, setFollowUpTab] = useState<'today' | 'pending' | 'upcoming'>('today');

  // Team performance states (Admin only)
  const [teamData, setTeamData] = useState<any>(null);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [teamTimeframe, setTeamTimeframe] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [selectedRepId, setSelectedRepId] = useState<string>('ALL');

  useEffect(() => {
    fetchDashboardData();
    if (hasSuperAdmin) {
      fetchTeamPerformance('month');
    }
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsRes, leadsRes] = await Promise.all([
        api.get('/sales/dashboard/stats'),
        api.get('/sales/leads')
      ]);
      setStats(statsRes.data);
      setRecentLeads(leadsRes.data.slice(0, 6));
    } catch (error) {
      console.error('Failed to fetch sales dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTeamPerformance = async (timeframe: string) => {
    setLoadingTeam(true);
    try {
      const res = await api.get(`/sales/dashboard/team-performance?timeframe=${timeframe}`);
      setTeamData(res.data);
    } catch (error) {
      console.error('Failed to fetch team performance:', error);
    } finally {
      setLoadingTeam(false);
    }
  };

  const handleTimeframeChange = (tf: 'today' | 'week' | 'month' | 'all') => {
    setTeamTimeframe(tf);
    fetchTeamPerformance(tf);
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse p-4">
        <div className="h-8 w-48 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-44 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  const leads = stats?.leads || {};
  const followUps = stats?.followUps || {};
  const meetings = stats?.meetings || {};
  const quotations = stats?.quotations || {};

  // Follow-up active list
  const activeFollowUpsList: any[] = 
    followUpTab === 'today' ? (followUps.todaysList || []) :
    followUpTab === 'pending' ? (followUps.pendingList || []) :
    (followUps.upcomingList || []);

  // SubLinks for StatusCards
  const leadSubLinks: SubLink[] = [
    { label: 'Active Open Leads', count: leads.open || 0, color: 'blue', onClick: () => navigate('/sales/leads?status=OPEN') },
    { label: 'Won Deals', count: leads.won || 0, color: 'green', onClick: () => navigate('/sales/leads?status=WON') },
    { label: 'Lost Deals', count: leads.lost || 0, color: 'red', onClick: () => navigate('/sales/leads?status=LOST') },
    { label: 'On Hold', count: leads.onHold || 0, color: 'yellow', onClick: () => navigate('/sales/leads?status=ON_HOLD') },
    { label: 'Disqualified', count: leads.disqualified || 0, color: 'gray', onClick: () => navigate('/sales/leads?status=DISQUALIFIED') },
    { label: 'Urgent Priority', count: leads.urgent || 0, color: 'purple', onClick: () => navigate('/sales/leads?priority=URGENT&status=OPEN') },
  ];

  const followUpSubLinks: SubLink[] = [
    { label: "Today's Follow-ups", count: followUps.today || 0, color: 'indigo', onClick: () => setFollowUpTab('today') },
    { label: 'This Week Follow-ups', count: followUps.thisWeek || 0, color: 'blue', onClick: () => setFollowUpTab('upcoming') },
    { label: 'Overdue Follow-ups', count: followUps.overdue || 0, color: 'red', onClick: () => setFollowUpTab('pending') },
    { label: "Today's Meetings", count: meetings.today || 0, color: 'green', onClick: () => navigate('/sales/activities') },
  ];

  const quotationSubLinks: SubLink[] = [
    { label: 'Draft Proposals', count: quotations.draft || 0, color: 'yellow', onClick: () => navigate('/sales/quotations?status=DRAFT') },
    { label: 'Sent / Viewed', count: quotations.sent || 0, color: 'blue', onClick: () => navigate('/sales/quotations?status=SENT') },
    { label: 'Accepted Deals', count: quotations.accepted || 0, color: 'green', onClick: () => navigate('/sales/quotations?status=ACCEPTED') },
    { label: 'Rejected Quotes', count: quotations.rejected || 0, color: 'red', onClick: () => navigate('/sales/quotations?status=REJECTED') },
  ];

  const catalogSubLinks: SubLink[] = [
    { label: 'Items & Products Catalog', count: 'UOM / GST', color: 'green', onClick: () => navigate('/sales/items') },
    { label: 'Sales Team Permissions', count: 'Settings', color: 'purple', onClick: () => navigate('/sales/settings') },
  ];

  // Filtered field visits for Admin tracker
  const filteredFieldVisits = (teamData?.fieldVisits || []).filter((v: any) => {
    if (selectedRepId === 'ALL') return true;
    return v.rep?.id === selectedRepId;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Compass className="w-5 h-5 text-primary-600" />
            Sales CRM Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeTab === 'overview' 
              ? 'Real-time sales pipeline, action items, and follow-up activities' 
              : 'Sales team scorecard, meeting tracker, and field visit logs ("Where Did They Go")'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Admin Tab Switcher */}
          {hasSuperAdmin && (
            <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeTab === 'overview'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('team');
                  if (!teamData) fetchTeamPerformance(teamTimeframe);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeTab === 'team'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>Team & Field Tracker (Admin)</span>
              </button>
            </div>
          )}

          <button
            onClick={() => navigate('/sales/leads')}
            className="inline-flex items-center px-3.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Manage Leads
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          TAB 1: CRM OVERVIEW (All Sales Users + Super Admin)
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Urgent Leads Alert */}
          {leads.urgent > 0 && (
            <div 
              onClick={() => navigate('/sales/leads?priority=URGENT&status=OPEN')}
              className="bg-purple-50 border border-purple-200 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-purple-100/70 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-600 text-white rounded-lg">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-purple-900">
                    {leads.urgent} Urgent Lead{leads.urgent > 1 ? 's' : ''} Require Immediate Attention!
                  </h4>
                  <p className="text-xs text-purple-700 mt-0.5">
                    Click here to view high-priority deals requiring urgent follow-up.
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-purple-600" />
            </div>
          )}

          {/* 4 StatusCards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatusCard
              title="Total Leads"
              count={leads.total || 0}
              color="blue"
              icon={Target}
              onClick={() => navigate('/sales/leads')}
              subLinks={leadSubLinks}
            />

            <StatusCard
              title="Follow-ups & Meetings"
              count={(followUps.today || 0) + (meetings.today || 0)}
              color="indigo"
              icon={Calendar}
              onClick={() => navigate('/sales/activities')}
              subLinks={followUpSubLinks}
            />

            <StatusCard
              title="Quotations & Proposals"
              count={quotations.total || 0}
              color="purple"
              icon={FileText}
              onClick={() => navigate('/sales/quotations')}
              subLinks={quotationSubLinks}
            />

            <StatusCard
              title="Sales Config & Access"
              count="Catalog"
              color="green"
              icon={Package}
              onClick={() => navigate('/sales/items')}
              subLinks={catalogSubLinks}
            />
          </div>

          {/* ─── Follow-up Tasks & Action Center ─── */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-indigo-600" />
                  Follow-up Action Center
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scheduled calls, client visits, and reminders. Click any item to directly open the lead.
                </p>
              </div>

              {/* Follow-up Segmented Filter Pills */}
              <div className="flex items-center gap-1.5 p-1 bg-white rounded-lg border border-slate-200 shadow-2xs self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setFollowUpTab('today')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                    followUpTab === 'today'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span>Today's</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${followUpTab === 'today' ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {followUps.today || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFollowUpTab('pending')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                    followUpTab === 'pending'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span>Pending / Overdue</span>
                  {(followUps.overdue || 0) > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${followUpTab === 'pending' ? 'bg-rose-700 text-white' : 'bg-rose-100 text-rose-700'}`}>
                      {followUps.overdue}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setFollowUpTab('upcoming')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                    followUpTab === 'upcoming'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span>Upcoming (7 Days)</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${followUpTab === 'upcoming' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {followUps.upcomingList?.length || 0}
                  </span>
                </button>
              </div>
            </div>

            {/* List Content */}
            <div className="p-4 sm:p-5">
              {activeFollowUpsList.length === 0 ? (
                <div className="py-12 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                  <p className="text-sm font-bold text-slate-800">
                    {followUpTab === 'today' ? "No follow-ups scheduled for today!" :
                     followUpTab === 'pending' ? "No overdue follow-ups! You're completely caught up." :
                     "No upcoming follow-ups scheduled in the next 7 days."}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Keep your pipeline active by scheduling site surveys, reminder calls, and client meetings on active leads.
                  </p>
                  <button
                    onClick={() => navigate('/sales/leads')}
                    className="mt-4 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                  >
                    View All Leads
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeFollowUpsList.map((f: any) => {
                    const isOverdue = f.nextFollowUp && new Date(f.nextFollowUp) < new Date();
                    return (
                      <div
                        key={f.id}
                        onClick={() => navigate(`/sales/leads/${f.leadId}`)}
                        className="p-4 rounded-xl border border-slate-200 bg-white hover:border-indigo-400 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                      >
                        <div>
                          {/* Top Row: Time, Type badge, Status */}
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              followUpTab === 'pending' || (isOverdue && followUpTab === 'today')
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            }`}>
                              <Clock className="w-3 h-3" />
                              {new Date(f.nextFollowUp).toLocaleDateString('en-IN', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                f.status === 'WON' ? 'bg-emerald-100 text-emerald-800' :
                                f.status === 'LOST' ? 'bg-rose-100 text-rose-800' :
                                'bg-blue-100 text-blue-800'
                              }`}>
                                {f.status}
                              </span>
                              {f.priority === 'URGENT' && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-700">
                                  URGENT
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Lead Title & Client */}
                          <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors flex items-center justify-between">
                            <span className="truncate">{f.leadTitle}</span>
                            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0" />
                          </h4>

                          <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>👤 {f.clientName}</span>
                            {f.firmName && <span className="text-slate-400">• {f.firmName}</span>}
                          </div>

                          {/* Subject / Purpose */}
                          <div className="mt-2.5 p-2 bg-slate-50 rounded-lg border border-slate-100 text-xs text-slate-700">
                            <p className="font-medium truncate">
                              🎯 {f.subject || f.type.replace(/_/g, ' ')}
                            </p>
                            {f.description && (
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                {f.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Footer info & quick actions */}
                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500 flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                            {f.performedBy}
                          </span>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {f.phone && (
                              <a
                                href={`tel:${f.phone}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-md font-semibold text-[11px] transition-colors"
                                title={`Call ${f.phone}`}
                              >
                                <Phone className="w-3 h-3" />
                                Call
                              </a>
                            )}
                            <button
                              onClick={() => navigate(`/sales/leads/${f.leadId}`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-semibold text-[11px] transition-colors"
                            >
                              Open Lead →
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Deals by Status Breakdown */}
          {stats?.dealBreakdown && stats.dealBreakdown.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-blue-600" />
                    Deal Status & Sales Pipeline
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time deals and sales revenue categorized across deal lifecycle statuses
                  </p>
                </div>
                <Link
                  to="/sales/leads"
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1 self-start sm:self-auto"
                >
                  View All Leads <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Status cards grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {stats.dealBreakdown.map((item: any) => {
                  const statusConfigs: Record<string, { label: string; color: string; bg: string; border: string }> = {
                    OPEN: { label: 'Open Deals', color: 'text-blue-700', bg: 'bg-blue-50', border: '#3b82f6' },
                    WON: { label: 'Won Deals', color: 'text-emerald-700', bg: 'bg-emerald-50', border: '#10b981' },
                    LOST: { label: 'Lost Deals', color: 'text-rose-700', bg: 'bg-rose-50', border: '#ef4444' },
                    ON_HOLD: { label: 'On Hold', color: 'text-amber-700', bg: 'bg-amber-50', border: '#f59e0b' },
                    DISQUALIFIED: { label: 'Disqualified', color: 'text-slate-700', bg: 'bg-slate-100', border: '#64748b' }
                  };
                  const cfg = statusConfigs[item.status] || { label: item.status, color: 'text-slate-700', bg: 'bg-slate-50', border: '#94a3b8' };
                  return (
                    <div
                      key={item.status}
                      onClick={() => navigate(`/sales/leads?status=${item.status}`)}
                      className="group relative p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
                      style={{ borderTop: `4px solid ${cfg.border}` }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {cfg.label}
                          </span>
                        </div>
                        <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider mb-2 ${cfg.bg} ${cfg.color}`}>
                          {item.status}
                        </span>
                      </div>

                      <div className="mt-2 pt-2 border-t border-slate-100">
                        <div className="flex items-baseline justify-between">
                          <span className="text-lg font-black text-slate-900">{item.count}</span>
                          <span className="text-[11px] text-slate-400 font-medium">deals</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600 truncate mt-0.5" title={`₹${Number(item.totalValue || 0).toLocaleString('en-IN')}`}>
                          ₹{Number(item.totalValue || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recent Leads & Quick Navigation */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Leads Table */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  Recent Sales Leads
                </h3>
                <Link to="/sales/leads" className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1">
                  View All <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {recentLeads.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-sm">
                  No leads added yet. Click "Manage Leads" to add your first lead.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentLeads.map((lead) => (
                    <div 
                      key={lead.id} 
                      onClick={() => navigate(`/sales/leads/${lead.id}`)}
                      className="py-3.5 flex items-center justify-between hover:bg-slate-50 px-3 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 text-sm">{lead.title}</span>
                          <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase ${
                            lead.status === 'WON' ? 'bg-green-100 text-green-700' :
                            lead.status === 'LOST' ? 'bg-red-100 text-red-700' :
                            lead.status === 'ON_HOLD' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-blue-100 text-blue-700'
                          }`}>
                            {lead.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-3">
                          <span>Client: {lead.clientName || (lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName}` : 'N/A')}</span>
                          {lead.assignedTo && (
                            <span className="flex items-center gap-1 text-slate-600">
                              <UserCheck className="h-3 w-3 text-slate-400" />
                              {lead.assignedTo.firstName} {lead.assignedTo.lastName}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-bold text-slate-900 text-sm">
                          {lead.budgetOffered ? `₹${lead.budgetOffered.toLocaleString('en-IN')}` : 'Quote Pending'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(lead.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Links & Info Panel */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-indigo-600" />
                Quick CRM Links
              </h3>

              <div className="space-y-2.5">
                <button
                  onClick={() => navigate('/sales/items')}
                  className="w-full p-3 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-xl text-left transition-colors flex items-center justify-between group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700">Product & Items Catalog</div>
                    <div className="text-[11px] text-slate-500">Manage rates, UOM, and GST breakdown</div>
                  </div>
                  <Package className="h-5 w-5 text-slate-400 group-hover:text-blue-600" />
                </button>

                <button
                  onClick={() => navigate('/sales/quotations')}
                  className="w-full p-3 bg-slate-50 hover:bg-purple-50 border border-slate-200 hover:border-purple-200 rounded-xl text-left transition-colors flex items-center justify-between group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800 group-hover:text-purple-700">Quotations & Proposals</div>
                    <div className="text-[11px] text-slate-500">Draft, send, and track client quotations</div>
                  </div>
                  <FileText className="h-5 w-5 text-slate-400 group-hover:text-purple-600" />
                </button>

                <button
                  onClick={() => navigate('/sales/settings')}
                  className="w-full p-3 bg-slate-50 hover:bg-green-50 border border-slate-200 hover:border-green-200 rounded-xl text-left transition-colors flex items-center justify-between group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800 group-hover:text-green-700">Sales Team & User Access</div>
                    <div className="text-[11px] text-slate-500">Assign HRMS portal users to Sales module</div>
                  </div>
                  <Users className="h-5 w-5 text-slate-400 group-hover:text-green-600" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 2: USER-BASED ADMIN DASHBOARD (Team & Field Tracker)
          ───────────────────────────────────────────────────────────── */}
      {activeTab === 'team' && hasSuperAdmin && (
        <div className="space-y-6">
          {/* Timeframe & Rep Filter Controls */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Timeframe:</span>
              <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                {(['today', 'week', 'month', 'all'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => handleTimeframeChange(tf)}
                    className={`px-3 py-1 rounded text-xs font-medium capitalize transition-all ${
                      teamTimeframe === tf ? 'bg-white text-blue-700 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tf === 'all' ? 'All Time' : tf === 'week' ? 'This Week' : tf === 'month' ? 'This Month' : 'Today'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <label className="text-xs font-semibold text-slate-600">Filter Representative:</label>
              <select
                value={selectedRepId}
                onChange={(e) => setSelectedRepId(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="ALL">All Sales Representatives ({teamData?.repScorecards?.length || 0})</option>
                {(teamData?.repScorecards || []).map((r: any) => (
                  <option key={r.user.id} value={r.user.id}>
                    {r.user.name} ({r.leads.won} Won / {r.leads.total} Leads)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Admin KPI Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500">Sales Representatives</span>
              <p className="text-2xl font-black text-slate-900 mt-1">{teamData?.totals?.totalReps || 0}</p>
              <span className="text-[11px] text-slate-400">Authorized in Sales CRM</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500">Total Leads Handled</span>
              <p className="text-2xl font-black text-blue-600 mt-1">{teamData?.totals?.totalLeads || 0}</p>
              <span className="text-[11px] text-slate-400">Across selected timeframe</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500">Physical On-Site Meetings</span>
              <p className="text-2xl font-black text-emerald-600 mt-1">{teamData?.totals?.totalPhysicalMeetings || 0}</p>
              <span className="text-[11px] text-slate-400">Client venues & on-site</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500">Site Surveys / Audits</span>
              <p className="text-2xl font-black text-purple-600 mt-1">{teamData?.totals?.totalSiteSurveys || 0}</p>
              <span className="text-[11px] text-slate-400">Rooftop / Plant inspections</span>
            </div>
          </div>

          {/* Rep Scorecard & Leaderboard */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  Sales Representative Performance Scorecard
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Detailed deal volume, conversion rate, meetings breakdown, and quotations per rep
                </p>
              </div>
            </div>

            {loadingTeam ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading representative metrics...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-left">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3.5">Representative</th>
                      <th className="px-4 py-3.5">Leads (Won / Total)</th>
                      <th className="px-4 py-3.5">Conversion %</th>
                      <th className="px-4 py-3.5">Meetings (Virtual vs Physical)</th>
                      <th className="px-4 py-3.5">Surveys & Calls</th>
                      <th className="px-4 py-3.5">Pipeline Value</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {(teamData?.repScorecards || []).map((r: any) => (
                      <tr key={r.user.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs flex-shrink-0">
                              {r.user.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900">{r.user.name}</div>
                              <div className="text-xs text-slate-500">{r.user.designation}</div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{r.leads.total}</span>
                            <span className="text-xs text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                              {r.leads.won} Won
                            </span>
                            <span className="text-xs text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                              {r.leads.open} Open
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800 text-xs">{r.leads.conversionRate}%</span>
                            <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-emerald-500 rounded-full" 
                                style={{ width: `${Math.min(r.leads.conversionRate, 100)}%` }} 
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                              <Video className="w-3 h-3" /> {r.meetings.virtual} Online
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                              <MapPin className="w-3 h-3" /> {r.meetings.physical} On-Site
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <div>📍 {r.siteSurveys} Site Surveys</div>
                          <div className="text-slate-400">📞 {r.calls} Calls</div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900 text-xs">
                            ₹{Number(r.leads.totalValue || 0).toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {r.quotationsCount} quotes drafted
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedRepId(r.user.id)}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            View Visits →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ─── "Where Did They Go" (Field Movement & Visit Tracker) ─── */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-rose-600" />
                  "Where Did They Go" — Field Visits & Movement Logs
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track client locations, GPS coordinates, and on-site physical meetings logged by sales representatives
                </p>
              </div>

              {selectedRepId !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedRepId('ALL')}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2.5 py-1 bg-slate-100 rounded-md"
                >
                  Clear Rep Filter (Show All)
                </button>
              )}
            </div>

            {filteredFieldVisits.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm">
                <Compass className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-700">No field visits or physical meetings recorded yet.</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  When reps schedule physical meetings or log site surveys with GPS locations, they will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFieldVisits.map((visit: any) => (
                  <div 
                    key={visit.id} 
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                          {visit.type === 'PHYSICAL_MEETING' ? 'Physical Meeting 👥' : 'Site Survey 📍'}
                        </span>
                        <span className="text-xs font-bold text-slate-800">
                          {new Date(visit.date).toLocaleDateString('en-IN', {
                            weekday: 'short',
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                        <span className="text-xs text-slate-500">• Rep: <strong className="text-slate-800">{visit.rep.name}</strong></span>
                      </div>

                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Link 
                          to={`/sales/leads/${visit.leadId}`}
                          className="hover:text-blue-600 transition-colors flex items-center gap-1"
                        >
                          {visit.leadTitle}
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                        </Link>
                        <span className="text-xs font-normal text-slate-500">
                          (Client: {visit.clientName} {visit.firmName && `• ${visit.firmName}`})
                        </span>
                      </div>

                      {/* Location details */}
                      <div className="flex items-start gap-1.5 text-xs text-slate-700 bg-white p-2 rounded-lg border border-slate-200/80">
                        <MapPin className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <span className="font-semibold text-slate-800">Location Visited:</span> {visit.location}
                        </div>
                        {visit.meetingLink && visit.meetingLink.includes('maps') && (
                          <a
                            href={visit.meetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 ml-2"
                          >
                            Open in Google Maps <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {/* Notes / Agenda */}
                      {visit.subject && (
                        <p className="text-xs text-slate-600">
                          <strong>Agenda:</strong> {visit.subject}
                        </p>
                      )}
                      {visit.description && (
                        <p className="text-xs text-slate-500 italic">
                          "{visit.description}"
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right flex-shrink-0">
                      {visit.outcome && (
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          visit.outcome === 'POSITIVE' ? 'bg-emerald-100 text-emerald-700' :
                          visit.outcome === 'NEGATIVE' ? 'bg-rose-100 text-rose-700' :
                          'bg-slate-200 text-slate-700'
                        }`}>
                          {visit.outcome} Outcome
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
