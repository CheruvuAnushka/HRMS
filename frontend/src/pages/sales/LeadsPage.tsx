import React, { useState, useEffect } from 'react';
import { Plus, Search, Target, Calendar, DollarSign, User as UserIcon, ChevronRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';
const LABEL_CLS = 'block text-sm font-medium text-text-secondary mb-1';

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'bg-blue-50 text-blue-700 border-blue-200',
  WON: 'bg-green-50 text-green-700 border-green-200',
  LOST: 'bg-red-50 text-red-700 border-red-200',
  ON_HOLD: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  DISQUALIFIED: 'bg-gray-100 text-gray-700 border-gray-200',
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: 'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700',
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [priorityFilter, setPriorityFilter] = useState(searchParams.get('priority') || '');
  const [stageFilter, setStageFilter] = useState(searchParams.get('stageId') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const s = searchParams.get('status');
    const p = searchParams.get('priority');
    const stg = searchParams.get('stageId');
    if (s !== null) setStatusFilter(s);
    if (p !== null) setPriorityFilter(p);
    if (stg !== null) setStageFilter(stg);
  }, [searchParams]);

  const [formData, setFormData] = useState({
    title: '',
    contactId: '',
    source: 'REFERRAL',
    priority: 'MEDIUM',
    requiredCapacity: '',
    budgetOffered: '',
    kNumber: '',
    discom: '',
    connectionType: '',
    stageId: '',
  });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [leadsRes, contactsRes, configRes] = await Promise.all([
        api.get('/sales/leads'),
        api.get('/sales/contacts'),
        api.get('/sales/config'),
      ]);
      setLeads(leadsRes.data);
      setContacts(contactsRes.data);
      setConfig(configRes.data);
    } catch (err) {
      console.error('Error fetching leads data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.contactId) { setError('Please select a contact.'); return; }
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        ...formData,
        requiredCapacity: formData.requiredCapacity ? parseFloat(formData.requiredCapacity) : null,
        budgetOffered: formData.budgetOffered ? parseFloat(formData.budgetOffered) : null,
        stageId: formData.stageId || config?.pipelineStages?.[0]?.id || null,
      };
      await api.post('/sales/leads', payload);
      setShowModal(false);
      setFormData({ title: '', contactId: '', source: 'REFERRAL', priority: 'MEDIUM', requiredCapacity: '', budgetOffered: '', kNumber: '', discom: '', connectionType: '', stageId: '' });
      fetchData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to create lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredLeads = leads.filter(l => {
    const matchesSearch = l.title.toLowerCase().includes(search.toLowerCase()) ||
      (l.contact?.firstName && `${l.contact.firstName} ${l.contact.lastName}`.toLowerCase().includes(search.toLowerCase()));
    const matchesStatus = !statusFilter || l.status === statusFilter;
    const matchesPriority = !priorityFilter || l.priority === priorityFilter;
    const matchesStage = !stageFilter || l.stageId === stageFilter;
    return matchesSearch && matchesStatus && matchesPriority && matchesStage;
  });

  const handleStageChange = async (leadId: string, newStageId: string) => {
    const selectedStage = config?.pipelineStages?.find((st: any) => st.id === newStageId);
    let inferredStatus: string | undefined;
    if (selectedStage) {
      if (selectedStage.stageType === 'WON') inferredStatus = 'WON';
      else if (selectedStage.stageType === 'LOST') inferredStatus = 'LOST';
      else inferredStatus = 'OPEN';
    }

    // Optimistic update
    setLeads(prev => prev.map(l => l.id === leadId ? {
      ...l,
      stageId: newStageId,
      stage: selectedStage || l.stage,
      status: inferredStatus || l.status
    } : l));

    try {
      await api.put(`/sales/leads/${leadId}/stage`, { stageId: newStageId });
    } catch (err) {
      console.error('Stage update failed:', err);
      fetchData();
    }
  };

  const handleStatusChange = async (leadId: string, newStatus: string) => {
    // Optimistic update
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
    try {
      await api.put(`/sales/leads/${leadId}`, { status: newStatus });
      // Re-fetch to get any updated stage sync from backend
      fetchData();
    } catch (err) {
      console.error('Status update failed:', err);
      // Revert
      fetchData();
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Leads & Opportunities</h1>
        </div>
        <button
          onClick={() => { setShowModal(true); setError(''); }}
          className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 font-semibold text-xs transition-colors shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          New Lead
        </button>
      </div>

      {/* Filters */}
      <div className="bg-surface-card rounded-xl border border-border shadow-sm">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input
              type="text"
              placeholder="Search leads or contacts..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <select
            value={stageFilter}
            onChange={e => setStageFilter(e.target.value)}
            className={INPUT_CLS + ' sm:w-48'}
          >
            <option value="">All Pipeline Stages</option>
            {config?.pipelineStages?.map((s: any) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.stageType === 'WON' ? '(Won)' : s.stageType === 'LOST' ? '(Lost)' : ''}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className={INPUT_CLS + ' sm:w-36'}
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="WON">Won</option>
            <option value="LOST">Lost</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="DISQUALIFIED">Disqualified</option>
          </select>
          <select
            value={priorityFilter}
            onChange={e => setPriorityFilter(e.target.value)}
            className={INPUT_CLS + ' sm:w-36'}
          >
            <option value="">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>
          {(search || stageFilter || statusFilter || priorityFilter) && (
            <button
              onClick={() => { setSearch(''); setStageFilter(''); setStatusFilter(''); setPriorityFilter(''); }}
              className="text-xs text-slate-500 hover:text-slate-800 underline self-center whitespace-nowrap px-2 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Active Filter Chips & Live Result Count */}
        {(stageFilter || statusFilter || priorityFilter || search) && (
          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-500">Filtered by:</span>
              {stageFilter && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100/80 text-blue-800 font-medium">
                  Stage: {config?.pipelineStages?.find((s: any) => s.id === stageFilter)?.name || 'Selected'}
                  <button onClick={() => setStageFilter('')} className="hover:text-blue-950 font-bold ml-0.5 cursor-pointer">×</button>
                </span>
              )}
              {statusFilter && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100/80 text-emerald-800 font-medium">
                  Status: {statusFilter}
                  <button onClick={() => setStatusFilter('')} className="hover:text-emerald-950 font-bold ml-0.5 cursor-pointer">×</button>
                </span>
              )}
              {priorityFilter && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100/80 text-purple-800 font-medium">
                  Priority: {priorityFilter}
                  <button onClick={() => setPriorityFilter('')} className="hover:text-purple-950 font-bold ml-0.5 cursor-pointer">×</button>
                </span>
              )}
              {search && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 font-medium">
                  Search: "{search}"
                  <button onClick={() => setSearch('')} className="hover:text-black font-bold ml-0.5 cursor-pointer">×</button>
                </span>
              )}
            </div>
            <div className="text-slate-500 font-medium">
              Showing <span className="font-bold text-slate-900">{filteredLeads.length}</span> of {leads.length} leads
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-text-muted">Loading leads...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-surface-lighter">
                <tr>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Lead</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Contact</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Stage & Status</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Solar Details</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Assigned To</th>
                  <th className="px-6 py-3.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredLeads.map(lead => (
                  <tr key={lead.id} className="hover:bg-surface-hover transition-colors group">
                    <td className="px-6 py-4">
                      <Link to={`/sales/leads/${lead.id}`} className="font-medium text-primary-600 hover:text-primary-700 text-sm">
                        {lead.title}
                      </Link>
                      <div className="flex items-center gap-1 mt-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${PRIORITY_COLORS[lead.priority] || 'bg-gray-100 text-gray-600'}`}>
                          {lead.priority}
                        </span>
                        <span className="text-xs text-text-muted flex items-center gap-1 ml-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(lead.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-text-primary">
                        {lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName}` : <span className="text-text-muted italic">No contact</span>}
                      </div>
                      {lead.contact?.companyName && (
                        <div className="text-xs text-text-muted mt-0.5">{lead.contact.companyName}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1.5">
                        {/* Interactive Stage Selector */}
                        <div className="relative inline-block">
                          <select
                            value={lead.stageId || ''}
                            onClick={e => e.stopPropagation()}
                            onChange={e => { e.stopPropagation(); handleStageChange(lead.id, e.target.value); }}
                            className="text-xs font-medium rounded-md px-2.5 py-1 pr-6 cursor-pointer focus:outline-none transition-all shadow-xs border"
                            style={{
                              backgroundColor: lead.stage?.colorCode ? `${lead.stage.colorCode}15` : '#f1f5f9',
                              color: lead.stage?.colorCode || '#334155',
                              borderColor: lead.stage?.colorCode ? `${lead.stage.colorCode}40` : '#cbd5e1'
                            }}
                          >
                            <option value="" disabled>Select Stage</option>
                            {config?.pipelineStages?.map((st: any) => (
                              <option key={st.id} value={st.id} className="bg-white text-slate-800">
                                {st.name} {st.stageType === 'WON' ? '✓ (Won)' : st.stageType === 'LOST' ? '✗ (Lost)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Inline status changer */}
                        <div className="flex items-center gap-1">
                          <select
                            value={lead.status}
                            onClick={e => e.stopPropagation()}
                            onChange={e => { e.stopPropagation(); handleStatusChange(lead.id, e.target.value); }}
                            className={`text-[11px] font-semibold rounded px-2 py-0.5 cursor-pointer focus:outline-none border
                              ${STATUS_COLORS[lead.status] || 'bg-gray-50 text-gray-700 border-gray-200'}`}
                          >
                            <option value="OPEN">Open</option>
                            <option value="WON">Won ✓</option>
                            <option value="LOST">Lost ✗</option>
                            <option value="ON_HOLD">On Hold</option>
                          </select>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {lead.requiredCapacity && (
                        <div className="text-sm text-text-primary font-medium">{lead.requiredCapacity} kW</div>
                      )}
                      {lead.budgetOffered && (
                        <div className="text-sm text-text-secondary flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          ₹{Number(lead.budgetOffered).toLocaleString('en-IN')}
                        </div>
                      )}
                      {!lead.requiredCapacity && !lead.budgetOffered && <span className="text-text-muted text-sm">—</span>}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                        <div className="w-6 h-6 rounded-full bg-primary-100 flex items-center justify-center">
                          <UserIcon className="w-3.5 h-3.5 text-primary-600" />
                        </div>
                        {lead.assignedTo ? `${lead.assignedTo.firstName} ${lead.assignedTo.lastName}` : <span className="text-text-muted italic">Unassigned</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link to={`/sales/leads/${lead.id}`} className="text-text-muted hover:text-primary-600 transition-colors">
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
                {filteredLeads.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <Target className="w-12 h-12 text-text-muted mx-auto mb-3 opacity-50" />
                      <p className="text-text-primary font-medium">No leads found</p>
                      <p className="text-text-muted text-sm mt-1">
                        {search || statusFilter ? 'Try adjusting your filters.' : 'Create a new lead to start tracking your sales pipeline.'}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Lead Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create New Lead" maxWidth="max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="bg-danger-50 border border-red-200 text-danger-600 rounded-lg px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {contacts.length === 0 && (
            <div className="bg-warning-50 border border-yellow-200 rounded-lg px-4 py-3 text-sm text-yellow-800">
              ⚠️ No contacts found. <Link to="/sales/contacts" className="font-medium underline">Add a contact first</Link> before creating a lead.
            </div>
          )}

          <div>
            <label className={LABEL_CLS}>Lead Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. 50kW Commercial Rooftop – ABC Industries"
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Client / Contact *</label>
              <select
                required
                value={formData.contactId}
                onChange={e => setFormData({ ...formData, contactId: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="">Select a contact</option>
                {contacts.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.firstName} {c.lastName}{c.companyName ? ` (${c.companyName})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Pipeline Stage</label>
              <select
                value={formData.stageId}
                onChange={e => setFormData({ ...formData, stageId: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="">Default (first stage)</option>
                {config?.pipelineStages?.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.stageType === 'WON' ? '(Won)' : s.stageType === 'LOST' ? '(Lost)' : s.stageType === 'NEW' ? '(New)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Solar Requirements</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLS}>Required Capacity (kW)</label>
                <input type="number" step="0.1" placeholder="e.g. 50" value={formData.requiredCapacity}
                  onChange={e => setFormData({ ...formData, requiredCapacity: e.target.value })}
                  className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Estimated Budget (₹)</label>
                <input type="number" placeholder="e.g. 1500000" value={formData.budgetOffered}
                  onChange={e => setFormData({ ...formData, budgetOffered: e.target.value })}
                  className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>K-Number</label>
                <input type="text" placeholder="Consumer K-Number" value={formData.kNumber}
                  onChange={e => setFormData({ ...formData, kNumber: e.target.value })}
                  className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>DISCOM</label>
                <input type="text" placeholder="e.g. UPPCL, MSEDCL" value={formData.discom}
                  onChange={e => setFormData({ ...formData, discom: e.target.value })}
                  className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Connection Type</label>
                <select value={formData.connectionType}
                  onChange={e => setFormData({ ...formData, connectionType: e.target.value })}
                  className={INPUT_CLS}>
                  <option value="">Select type</option>
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="AGRICULTURAL">Agricultural</option>
                </select>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Lead Info</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLS}>Lead Source</label>
                <select value={formData.source}
                  onChange={e => setFormData({ ...formData, source: e.target.value })}
                  className={INPUT_CLS}>
                  <option value="REFERRAL">Referral</option>
                  <option value="ONLINE">Online / Website</option>
                  <option value="WALK_IN">Walk In</option>
                  <option value="COLD_CALL">Cold Call</option>
                  <option value="SOCIAL_MEDIA">Social Media</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>Priority</label>
                <select value={formData.priority}
                  onChange={e => setFormData({ ...formData, priority: e.target.value })}
                  className={INPUT_CLS}>
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary bg-surface-card hover:bg-surface-lighter transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors disabled:opacity-60 shadow-sm">
              {submitting ? 'Creating...' : 'Create Lead'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
