import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  Target, 
  Calendar, 
  DollarSign, 
  User as UserIcon, 
  ChevronRight, 
  MapPin, 
  Navigation, 
  Building2, 
  Check, 
  ExternalLink,
  Phone,
  Mail,
  AlertCircle,
  Download
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { exportToCSV } from '../../utils/export';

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

  // Mode and Sync State for Lead Creation Modal
  const [contactMode, setContactMode] = useState<'NEW' | 'EXISTING'>('NEW');
  const [isSameClientAndFirm, setIsSameClientAndFirm] = useState(false);
  const [isSameAddress, setIsSameAddress] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [gpsSuccessMsg, setGpsSuccessMsg] = useState('');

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
    // Client & Firm
    clientName: '',
    firmName: '',
    phone: '',
    email: '',
    gstNumber: '',
    // Addresses
    billingAddress: '',
    deliveryAddress: '',
    // Site GPS Location
    siteLatitude: '' as string | number,
    siteLongitude: '' as string | number,
    siteLocationAccuracy: '' as string | number,
    // Solar & Lead Requirements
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
      setLeads(leadsRes.data || []);
      setContacts(contactsRes.data || []);
      setConfig(configRes.data);
      if (contactsRes.data?.length === 0) {
        setContactMode('NEW');
      }
    } catch (err) {
      console.error('Error fetching leads data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setCapturingGps(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);
        setFormData(prev => ({
          ...prev,
          siteLatitude: lat,
          siteLongitude: lng,
          siteLocationAccuracy: acc
        }));
        setCapturingGps(false);
        setGpsSuccessMsg(`Captured: ${lat}, ${lng} (±${acc}m)`);
        setTimeout(() => setGpsSuccessMsg(''), 4000);
      },
      (err) => {
        setCapturingGps(false);
        setError(`Failed to capture location: ${err.message}. Please verify browser location permissions.`);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSelectContact = (cId: string) => {
    const c = contacts.find(item => item.id === cId);
    if (c) {
      const clientFullName = `${c.firstName} ${c.lastName || ''}`.trim();
      setFormData(prev => ({
        ...prev,
        contactId: c.id,
        clientName: clientFullName,
        firmName: c.companyName || '',
        phone: c.phone || '',
        email: c.email || '',
        gstNumber: c.gstin || '',
        billingAddress: c.address || '',
        deliveryAddress: prev.deliveryAddress || c.address || '',
        title: prev.title || (c.companyName ? `Solar Project - ${c.companyName}` : `Solar Project - ${clientFullName}`),
      }));
    } else {
      setFormData(prev => ({ ...prev, contactId: cId }));
    }
  };

  const handleClientNameChange = (val: string) => {
    setFormData(prev => ({
      ...prev,
      clientName: val,
      firmName: isSameClientAndFirm ? val : prev.firmName,
      title: !prev.title || prev.title.startsWith('Solar Project -') ? `Solar Project - ${val}` : prev.title
    }));
  };

  const handleFirmNameChange = (val: string) => {
    setFormData(prev => ({
      ...prev,
      firmName: val,
      clientName: isSameClientAndFirm ? val : prev.clientName,
      title: !prev.title || prev.title.startsWith('Solar Project -') ? `Solar Project - ${val}` : prev.title
    }));
  };

  const handleSameClientAndFirmToggle = (checked: boolean) => {
    setIsSameClientAndFirm(checked);
    if (checked) {
      const target = formData.firmName || formData.clientName;
      setFormData(prev => ({
        ...prev,
        clientName: target,
        firmName: target
      }));
    }
  };

  const handleBillingAddressChange = (val: string) => {
    setFormData(prev => ({
      ...prev,
      billingAddress: val,
      deliveryAddress: isSameAddress ? val : prev.deliveryAddress
    }));
  };

  const handleSameAddressToggle = (checked: boolean) => {
    setIsSameAddress(checked);
    if (checked) {
      setFormData(prev => ({
        ...prev,
        deliveryAddress: prev.billingAddress
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Fallback auto-generated title if left blank
    const effectiveTitle = formData.title.trim() || 
      `Solar Project - ${formData.clientName.trim() || formData.firmName.trim() || 'New Lead'}`;

    setSubmitting(true);
    setError('');

    try {
      const payload: any = {
        title: effectiveTitle,
        contactId: contactMode === 'EXISTING' && formData.contactId ? formData.contactId : undefined,
        clientName: formData.clientName.trim() || undefined,
        firmName: formData.firmName.trim() || undefined,
        phone: formData.phone.trim() || undefined,
        email: formData.email.trim() || undefined,
        gstNumber: formData.gstNumber.trim() ? formData.gstNumber.trim().toUpperCase() : undefined,
        billingAddress: formData.billingAddress.trim() || undefined,
        deliveryAddress: formData.deliveryAddress.trim() || undefined,
        siteLatitude: formData.siteLatitude ? parseFloat(String(formData.siteLatitude)) : null,
        siteLongitude: formData.siteLongitude ? parseFloat(String(formData.siteLongitude)) : null,
        siteLocationAccuracy: formData.siteLocationAccuracy ? parseFloat(String(formData.siteLocationAccuracy)) : null,
        source: formData.source,
        priority: formData.priority,
        requiredCapacity: formData.requiredCapacity ? parseFloat(formData.requiredCapacity) : null,
        budgetOffered: formData.budgetOffered ? parseFloat(formData.budgetOffered) : null,
        kNumber: formData.kNumber.trim() || null,
        discom: formData.discom.trim() || null,
        connectionType: formData.connectionType || null,
        stageId: formData.stageId || config?.pipelineStages?.[0]?.id || null,
      };

      await api.post('/sales/leads', payload);
      setShowModal(false);
      // Reset form
      setFormData({
        title: '',
        contactId: '',
        clientName: '',
        firmName: '',
        phone: '',
        email: '',
        gstNumber: '',
        billingAddress: '',
        deliveryAddress: '',
        siteLatitude: '',
        siteLongitude: '',
        siteLocationAccuracy: '',
        source: 'REFERRAL',
        priority: 'MEDIUM',
        requiredCapacity: '',
        budgetOffered: '',
        kNumber: '',
        discom: '',
        connectionType: '',
        stageId: '',
      });
      setIsSameClientAndFirm(false);
      setIsSameAddress(false);
      fetchData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to create lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredLeads = leads.filter(l => {
    const searchLower = search.toLowerCase();
    const matchesSearch = 
      l.title.toLowerCase().includes(searchLower) ||
      (l.clientName && l.clientName.toLowerCase().includes(searchLower)) ||
      (l.firmName && l.firmName.toLowerCase().includes(searchLower)) ||
      (l.gstNumber && l.gstNumber.toLowerCase().includes(searchLower)) ||
      (l.contact?.firstName && `${l.contact.firstName} ${l.contact.lastName || ''}`.toLowerCase().includes(searchLower)) ||
      (l.contact?.companyName && l.contact.companyName.toLowerCase().includes(searchLower)) ||
      (l.contact?.phone && l.contact.phone.includes(search));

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
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
    try {
      await api.put(`/sales/leads/${leadId}`, { status: newStatus });
      fetchData();
    } catch (err) {
      console.error('Status update failed:', err);
      fetchData();
    }
  };

  const handleExportLeads = () => {
    if (!filteredLeads.length) return;
    const exportData = filteredLeads.map((l: any) => ({
      'Lead Title': l.title || '',
      'Client Name': l.clientName || `${l.contact?.firstName || ''} ${l.contact?.lastName || ''}`.trim(),
      'Firm Name': l.firmName || l.contact?.companyName || '',
      'Phone': l.contact?.phone || '',
      'Email': l.contact?.email || '',
      'GSTIN': l.gstNumber || l.contact?.gstin || '',
      'Status': l.status || '',
      'Pipeline Stage': l.stage?.name || '',
      'Priority': l.priority || '',
      'Required Capacity (kW)': l.requiredCapacity || '',
      'Budget Offered (INR)': l.budgetOffered || '',
      'K-Number': l.kNumber || '',
      'DISCOM': l.discom || '',
      'City / District': l.city || '',
      'Delivery / Site Address': l.deliveryAddress || l.siteLocation || '',
      'Billing Address': l.billingAddress || '',
      'Site Latitude': l.siteLatitude || '',
      'Site Longitude': l.siteLongitude || '',
      'Assigned Executive': l.assignedTo ? `${l.assignedTo.firstName || ''} ${l.assignedTo.lastName || ''}`.trim() : 'Unassigned',
      'Created Date': l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : '',
    }));
    exportToCSV(exportData, `Leads_Export_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Leads & Opportunities</h1>
          <p className="text-xs text-slate-500 mt-0.5">Manage deals, clients, solar project specs & site locations</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportLeads}
            disabled={filteredLeads.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Export filtered leads to CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export CSV
          </button>
          <button
            onClick={() => { setShowModal(true); setError(''); }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 font-semibold text-xs transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Lead
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-surface-card rounded-xl border border-border shadow-sm">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input
              type="text"
              placeholder="Search leads, clients, firms, or GST..."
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
                  <button onClick={() => setSearch('')} className="hover:text-slate-950 font-bold ml-0.5 cursor-pointer">×</button>
                </span>
              )}
            </div>
            <span className="text-slate-500 font-medium">
              Showing {filteredLeads.length} of {leads.length} leads
            </span>
          </div>
        )}

        {/* Leads Table */}
        {loading ? (
          <div className="p-8 text-center text-text-muted">Loading leads...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-surface-hover/50">
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Lead / Project</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Client & Firm</th>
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
                        {lead.clientName || (lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName || ''}`.trim() : <span className="text-text-muted italic">No client name</span>)}
                      </div>

                      {(lead.firmName || lead.contact?.companyName) && (
                        <div className="text-xs text-text-muted mt-0.5 flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span>{lead.firmName || lead.contact?.companyName}</span>
                        </div>
                      )}

                      {lead.gstNumber && (
                        <div className="inline-block px-1.5 py-0.2 mt-1 rounded text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          GST: {lead.gstNumber}
                        </div>
                      )}

                      {lead.siteLatitude && lead.siteLongitude && (
                        <div className="text-[10px] text-emerald-700 flex items-center gap-0.5 mt-1 font-medium">
                          <MapPin className="w-3 h-3 text-emerald-600" />
                          <span>Site GPS Pinned</span>
                        </div>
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

      {/* Modernized New Lead Modal with Inline Contact Creation, GST, Addresses & GPS */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create New Lead & Opportunity" maxWidth="max-w-3xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-lg px-4 py-3 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Client & Firm Info (Inline or Select) */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
              <div>
                <p className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-slate-600" />
                  Client & Firm Details
                </p>
                <p className="text-[11px] text-slate-500">Enter client information directly or link an existing contact</p>
              </div>

              {/* Mode Toggle */}
              <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setContactMode('NEW')}
                  className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer ${
                    contactMode === 'NEW'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  + New Client / Inline
                </button>
                <button
                  type="button"
                  onClick={() => setContactMode('EXISTING')}
                  className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer ${
                    contactMode === 'EXISTING'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pick Existing ({contacts.length})
                </button>
              </div>
            </div>

            {/* If picking existing contact */}
            {contactMode === 'EXISTING' && (
              <div>
                <label className={LABEL_CLS}>Select Existing Contact</label>
                {contacts.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                    No contacts saved yet. Switch to <strong>New Client / Inline</strong> above to create one automatically with this lead.
                  </p>
                ) : (
                  <select
                    value={formData.contactId}
                    onChange={e => handleSelectContact(e.target.value)}
                    className={INPUT_CLS}
                  >
                    <option value="">-- Choose a contact --</option>
                    {contacts.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.firstName} {c.lastName || ''} {c.companyName ? `(${c.companyName})` : ''} — {c.phone}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Client & Firm Name with Same Checkbox */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={LABEL_CLS}>Client Name (Individual)</label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Kumar"
                  value={formData.clientName}
                  onChange={e => handleClientNameChange(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Firm / Company Name</label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Enterprises Pvt Ltd"
                  value={formData.firmName}
                  onChange={e => handleFirmNameChange(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            {/* Checkbox: Client Name same as Firm Name */}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="sameClientFirm"
                checked={isSameClientAndFirm}
                onChange={e => handleSameClientAndFirmToggle(e.target.checked)}
                className="w-4 h-4 rounded text-slate-900 focus:ring-slate-500 border-slate-300 cursor-pointer"
              />
              <label htmlFor="sameClientFirm" className="text-xs font-medium text-slate-700 cursor-pointer select-none">
                Client name is same as firm name
              </label>
            </div>

            {/* Phone, Email & GSTIN */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLS}>Phone Number</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    placeholder="9876543210"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className={`${INPUT_CLS} pl-9`}
                  />
                </div>
              </div>

              <div>
                <label className={LABEL_CLS}>Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    placeholder="client@example.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className={`${INPUT_CLS} pl-9`}
                  />
                </div>
              </div>

              <div>
                <label className={LABEL_CLS}>Client GST Number (GSTIN)</label>
                <input
                  type="text"
                  placeholder="08AAAAA0000A1Z5"
                  value={formData.gstNumber}
                  onChange={e => setFormData({ ...formData, gstNumber: e.target.value.toUpperCase() })}
                  className={`${INPUT_CLS} uppercase font-mono`}
                />
              </div>
            </div>
          </div>

          {/* Section 2: Addresses & Site Geolocation */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3.5">
            <p className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200/80 pb-2">
              <MapPin className="w-4 h-4 text-slate-600" />
              Addresses & Site Geolocation
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={LABEL_CLS}>Billing Address</label>
                <textarea
                  rows={2}
                  placeholder="Office / Registered billing address..."
                  value={formData.billingAddress}
                  onChange={e => handleBillingAddressChange(e.target.value)}
                  className={`${INPUT_CLS} resize-none`}
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Delivery / Site Installation Address</label>
                <textarea
                  rows={2}
                  placeholder="Exact solar plant site installation address..."
                  value={formData.deliveryAddress}
                  onChange={e => setFormData({ ...formData, deliveryAddress: e.target.value })}
                  disabled={isSameAddress}
                  className={`${INPUT_CLS} resize-none ${isSameAddress ? 'bg-slate-100 text-slate-500' : ''}`}
                />
              </div>
            </div>

            {/* Checkbox: Delivery Address is same as Billing Address */}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="sameAddress"
                checked={isSameAddress}
                onChange={e => handleSameAddressToggle(e.target.checked)}
                className="w-4 h-4 rounded text-slate-900 focus:ring-slate-500 border-slate-300 cursor-pointer"
              />
              <label htmlFor="sameAddress" className="text-xs font-medium text-slate-700 cursor-pointer select-none">
                Delivery / Site address is same as billing address
              </label>
            </div>

            {/* GPS Site Coordinates Capture */}
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-blue-600" />
                    Exact Site Location (GPS Coordinates)
                  </span>
                  <p className="text-[11px] text-slate-500">Capture exact latitude and longitude while present at the client's site</p>
                </div>

                <button
                  type="button"
                  onClick={handleCaptureGps}
                  disabled={capturingGps}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <MapPin className={`w-3.5 h-3.5 ${capturingGps ? 'animate-bounce text-blue-600' : ''}`} />
                  {capturingGps ? 'Fetching GPS...' : '📍 Capture Current Site GPS'}
                </button>
              </div>

              {gpsSuccessMsg && (
                <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  {gpsSuccessMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 26.912433"
                    value={formData.siteLatitude}
                    onChange={e => setFormData({ ...formData, siteLatitude: e.target.value })}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 75.787271"
                    value={formData.siteLongitude}
                    onChange={e => setFormData({ ...formData, siteLongitude: e.target.value })}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Accuracy / Map Preview</label>
                  <div className="flex items-center gap-2 h-8">
                    {formData.siteLatitude && formData.siteLongitude ? (
                      <a
                        href={`https://maps.google.com/?q=${formData.siteLatitude},${formData.siteLongitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Google Maps
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">No GPS set</span>
                    )}
                    {formData.siteLocationAccuracy ? (
                      <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        ±{formData.siteLocationAccuracy}m
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Project Title & Pipeline Stage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Lead / Project Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. 50kW Commercial Rooftop Solar"
                value={formData.title}
                onChange={e => setFormData({ ...formData, title: e.target.value })}
                className={INPUT_CLS}
              />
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

          {/* Section 4: Solar Requirements */}
          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Solar Technical Requirements</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              <div>
                <label className={LABEL_CLS}>Required Capacity (kW)</label>
                <input 
                  type="number" 
                  step="0.1" 
                  placeholder="e.g. 50" 
                  value={formData.requiredCapacity}
                  onChange={e => setFormData({ ...formData, requiredCapacity: e.target.value })}
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Estimated Budget (₹)</label>
                <input 
                  type="number" 
                  placeholder="e.g. 1500000" 
                  value={formData.budgetOffered}
                  onChange={e => setFormData({ ...formData, budgetOffered: e.target.value })}
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Connection Type</label>
                <select 
                  value={formData.connectionType}
                  onChange={e => setFormData({ ...formData, connectionType: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="">Select type</option>
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="AGRICULTURAL">Agricultural</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>K-Number</label>
                <input 
                  type="text" 
                  placeholder="Consumer K-Number" 
                  value={formData.kNumber}
                  onChange={e => setFormData({ ...formData, kNumber: e.target.value })}
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>DISCOM</label>
                <input 
                  type="text" 
                  placeholder="e.g. UPPCL, JVVNL" 
                  value={formData.discom}
                  onChange={e => setFormData({ ...formData, discom: e.target.value })}
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Priority</label>
                <select 
                  value={formData.priority}
                  onChange={e => setFormData({ ...formData, priority: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <button 
              type="button" 
              onClick={() => setShowModal(false)}
              className="px-4 py-2 border border-border rounded-lg text-sm font-medium text-text-secondary bg-surface-card hover:bg-surface-lighter transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              disabled={submitting}
              className="px-5 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold hover:bg-slate-800 transition-colors disabled:opacity-60 shadow-sm cursor-pointer"
            >
              {submitting ? 'Creating Lead...' : 'Create Lead'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
