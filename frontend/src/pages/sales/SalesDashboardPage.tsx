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
  UserCheck
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import StatusCard, { type SubLink } from '../../components/dashboard/StatusCard';

export default function SalesDashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [recentLeads, setRecentLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsRes, leadsRes] = await Promise.all([
        api.get('/sales/dashboard/stats'),
        api.get('/sales/leads')
      ]);
      setStats(statsRes.data);
      setRecentLeads(leadsRes.data.slice(0, 5));
    } catch (error) {
      console.error('Failed to fetch sales dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-gray-200 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-44 bg-white rounded-xl border border-gray-200" />
          ))}
        </div>
      </div>
    );
  }

  const leads = stats?.leads || {};
  const followUps = stats?.followUps || {};
  const meetings = stats?.meetings || {};
  const quotations = stats?.quotations || {};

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
    { label: "Today's Follow-ups", count: followUps.today || 0, color: 'indigo', onClick: () => navigate('/sales/activities') },
    { label: 'This Week Follow-ups', count: followUps.thisWeek || 0, color: 'blue', onClick: () => navigate('/sales/activities') },
    { label: 'Overdue Follow-ups', count: followUps.overdue || 0, color: 'red', onClick: () => navigate('/sales/activities') },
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

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Sales Dashboard</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/sales/items')}
            className="inline-flex items-center px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors shadow-xs gap-1.5"
          >
            <Package className="h-3.5 w-3.5 text-slate-500" />
            Items Catalog
          </button>
          <button
            onClick={() => navigate('/sales/leads')}
            className="inline-flex items-center px-3.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Manage Leads
          </button>
        </div>
      </div>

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
                {leads.urgent} Urgent Lead{leads.urgent > 1 ? 's' : ''} Require Attention!
              </h4>
              <p className="text-xs text-purple-700 mt-0.5">
                Click here to view all high-priority open leads in your CRM.
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-purple-600" />
        </div>
      )}

      {/* 4 StatusCards Grid (Matching HRMS Dashboard Style) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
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

      {/* Dynamic Pipeline Stages Funnel & Breakdown */}
      {stats?.pipelineFunnel && stats.pipelineFunnel.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                Live Pipeline Funnel & Stage Breakdown
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time deals and pipeline value categorized across your configured stages
              </p>
            </div>
            <Link
              to="/sales/settings"
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1 self-start sm:self-auto"
            >
              Configure Stages <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Flow cards grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {stats.pipelineFunnel.map((stage: any) => {
              const color = stage.colorCode || '#3b82f6';
              return (
                <div
                  key={stage.id}
                  onClick={() => navigate(`/sales/leads?stageId=${stage.id}`)}
                  className="group relative p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
                  style={{ borderTop: `4px solid ${color}` }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-xs font-bold text-slate-800 truncate" title={stage.name}>
                        {stage.name}
                      </span>
                    </div>
                    <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider mb-2 ${
                      stage.stageType === 'WON' ? 'bg-emerald-50 text-emerald-700' :
                      stage.stageType === 'LOST' ? 'bg-rose-50 text-rose-700' :
                      stage.stageType === 'NEW' ? 'bg-sky-50 text-sky-700' :
                      'bg-slate-100 text-slate-600'
                    }`}>
                      {stage.stageType === 'WON' ? 'Won ✓' : stage.stageType === 'LOST' ? 'Lost ✗' : stage.stageType === 'NEW' ? 'New' : 'In Progress'}
                    </span>
                  </div>

                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <div className="flex items-baseline justify-between">
                      <span className="text-lg font-black text-slate-900">{stage.count}</span>
                      <span className="text-[11px] text-slate-400 font-medium">deals</span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 truncate mt-0.5" title={`₹${Number(stage.totalValue || 0).toLocaleString('en-IN')}`}>
                      ₹{Number(stage.totalValue || 0).toLocaleString('en-IN')}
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
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-600" />
              Recent Sales Leads
            </h3>
            <Link to="/sales/leads" className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              View All <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentLeads.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-sm">
              No leads added yet. Click "Manage Leads" to add your first lead.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentLeads.map((lead) => (
                <div 
                  key={lead.id} 
                  onClick={() => navigate(`/sales/leads/${lead.id}`)}
                  className="py-3.5 flex items-center justify-between hover:bg-gray-50 px-3 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900 text-sm">{lead.title}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase ${
                        lead.status === 'WON' ? 'bg-green-100 text-green-700' :
                        lead.status === 'LOST' ? 'bg-red-100 text-red-700' :
                        lead.status === 'ON_HOLD' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-blue-100 text-blue-700'
                      }`}>
                        {lead.status}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 flex items-center gap-3">
                      <span>Client: {lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName}` : 'N/A'}</span>
                      {lead.assignedTo && (
                        <span className="flex items-center gap-1 text-gray-600">
                          <UserCheck className="h-3 w-3 text-gray-400" />
                          {lead.assignedTo.firstName} {lead.assignedTo.lastName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-bold text-gray-900 text-sm">
                      {lead.budgetOffered ? `₹${lead.budgetOffered.toLocaleString('en-IN')}` : 'Quote Pending'}
                    </div>
                    <div className="text-[11px] text-gray-400">
                      {new Date(lead.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links & Info Panel */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-4">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-indigo-600" />
            Quick CRM Links
          </h3>

          <div className="space-y-2.5">
            <button
              onClick={() => navigate('/sales/items')}
              className="w-full p-3 bg-gray-50 hover:bg-blue-50 border border-gray-200 hover:border-blue-200 rounded-xl text-left transition-colors flex items-center justify-between group"
            >
              <div>
                <div className="text-xs font-bold text-gray-800 group-hover:text-blue-700">Product & Items Catalog</div>
                <div className="text-[11px] text-gray-500">Manage rates, UOM, and GST breakdown</div>
              </div>
              <Package className="h-5 w-5 text-gray-400 group-hover:text-blue-600" />
            </button>

            <button
              onClick={() => navigate('/sales/quotations')}
              className="w-full p-3 bg-gray-50 hover:bg-purple-50 border border-gray-200 hover:border-purple-200 rounded-xl text-left transition-colors flex items-center justify-between group"
            >
              <div>
                <div className="text-xs font-bold text-gray-800 group-hover:text-purple-700">Quotations & Proposals</div>
                <div className="text-[11px] text-gray-500">Draft, send, and track client quotations</div>
              </div>
              <FileText className="h-5 w-5 text-gray-400 group-hover:text-purple-600" />
            </button>

            <button
              onClick={() => navigate('/sales/settings')}
              className="w-full p-3 bg-gray-50 hover:bg-green-50 border border-gray-200 hover:border-green-200 rounded-xl text-left transition-colors flex items-center justify-between group"
            >
              <div>
                <div className="text-xs font-bold text-gray-800 group-hover:text-green-700">Sales Team & User Access</div>
                <div className="text-[11px] text-gray-500">Assign HRMS portal users to Sales module</div>
              </div>
              <Users className="h-5 w-5 text-gray-400 group-hover:text-green-600" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
