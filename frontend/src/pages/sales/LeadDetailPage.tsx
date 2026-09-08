import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Phone, Mail, MapPin, Zap, IndianRupee,
  Plus, CheckCircle, PhoneCall, Video, Users, Mail as MailIcon,
  ClipboardList, Clock, Edit, FileText, TrendingUp, Tag,
  ThumbsUp, ThumbsDown, Minus, Bell, Trash2, X
} from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';
const LABEL_CLS = 'block text-sm font-medium text-text-secondary mb-1';

const ACTIVITY_ICONS: Record<string, { icon: any; color: string; bg: string }> = {
  PHONE_CALL:       { icon: PhoneCall,     color: 'text-blue-600',   bg: 'bg-blue-100' },
  VIRTUAL_MEETING:  { icon: Video,         color: 'text-purple-600', bg: 'bg-purple-100' },
  PHYSICAL_MEETING: { icon: Users,         color: 'text-green-600',  bg: 'bg-green-100' },
  EMAIL:            { icon: MailIcon,      color: 'text-yellow-600', bg: 'bg-yellow-100' },
  SITE_SURVEY:      { icon: ClipboardList, color: 'text-indigo-600', bg: 'bg-indigo-100' },
  FOLLOW_UP_CALL:   { icon: Bell,          color: 'text-orange-600', bg: 'bg-orange-100' },
  PROPOSAL_SENT:    { icon: FileText,      color: 'text-teal-600',   bg: 'bg-teal-100' },
  NEGOTIATION:      { icon: TrendingUp,    color: 'text-red-600',    bg: 'bg-red-100' },
  OTHER:            { icon: Clock,         color: 'text-gray-600',   bg: 'bg-gray-100' },
};

const OUTCOME_BADGES: Record<string, { label: string; cls: string; icon: any }> = {
  POSITIVE:    { label: 'Positive',    cls: 'bg-green-100 text-green-700',   icon: ThumbsUp },
  NEUTRAL:     { label: 'Neutral',     cls: 'bg-gray-100 text-gray-600',     icon: Minus },
  NEGATIVE:    { label: 'Negative',    cls: 'bg-red-100 text-red-700',       icon: ThumbsDown },
  NO_RESPONSE: { label: 'No Response', cls: 'bg-gray-100 text-gray-500',     icon: Minus },
  RESCHEDULED: { label: 'Rescheduled', cls: 'bg-yellow-100 text-yellow-700', icon: Clock },
};

const STATUS_CLS: Record<string, string> = {
  OPEN:    'bg-blue-100 text-blue-700 border-blue-200',
  WON:     'bg-green-100 text-green-700 border-green-200',
  LOST:    'bg-red-100 text-red-700 border-red-200',
  ON_HOLD: 'bg-yellow-100 text-yellow-700 border-yellow-200',
};

const EMPTY_LINE_ITEM = { description: '', hsnSacCode: '', quantity: 1, unit: 'Nos', unitRate: 0, discount: 0, taxPercentage: 18 };

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [lead, setLead] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Modal toggles
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);

  // Forms
  const [activityData, setActivityData] = useState({
    type: 'PHONE_CALL',
    date: new Date().toISOString().slice(0, 16),
    subject: '',
    description: '',
    outcome: 'NEUTRAL',
    nextFollowUp: '',
  });

  const [reminderData, setReminderData] = useState({
    reminderDate: '',
    reminderTime: '09:00',
    notes: '',
  });

  const [editData, setEditData] = useState<any>({});

  const [quotationData, setQuotationData] = useState({
    validUntil: '',
    clientNotes: '',
    termsConditions: 'Payment: 50% advance, 50% on completion.\nWarranty: As per manufacturer terms.\nInstallation: Included in quoted price.',
    internalNotes: '',
    templateId: '',
    lineItems: [{ ...EMPTY_LINE_ITEM }],
  });

  useEffect(() => { fetchData(); }, [id]);

  const fetchData = async () => {
    try {
      const [leadRes, configRes] = await Promise.all([
        api.get(`/sales/leads/${id}`),
        api.get('/sales/config'),
      ]);
      setLead(leadRes.data);
      setConfig(configRes.data);
    } catch (err) {
      console.error('Error fetching lead details:', err);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleStageChange = async (stageId: string) => {
    try {
      await api.put(`/sales/leads/${id}`, { stageId });
      fetchData();
    } catch (err) { console.error(err); }
  };

  // --- Log Activity ---
  const handleActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/sales/leads/${id}/activities`, {
        ...activityData,
        date: new Date(activityData.date).toISOString(),
        nextFollowUp: activityData.nextFollowUp ? new Date(activityData.nextFollowUp).toISOString() : undefined,
      });
      setShowActivityModal(false);
      setActivityData({ type: 'PHONE_CALL', date: new Date().toISOString().slice(0, 16), subject: '', description: '', outcome: 'NEUTRAL', nextFollowUp: '' });
      fetchData();
      showToast('Activity logged successfully!');
    } catch (err) { console.error(err); }
    finally { setSubmitting(false); }
  };

  // --- Set Reminder ---
  const handleReminderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const dateTime = new Date(`${reminderData.reminderDate}T${reminderData.reminderTime}`);
      await api.post(`/sales/leads/${id}/activities`, {
        type: 'FOLLOW_UP_CALL',
        date: dateTime.toISOString(),
        subject: `Reminder: ${reminderData.notes || 'Follow-up with client'}`,
        description: reminderData.notes,
        outcome: 'NEUTRAL',
        nextFollowUp: dateTime.toISOString(),
      });
      setShowReminderModal(false);
      setReminderData({ reminderDate: '', reminderTime: '09:00', notes: '' });
      fetchData();
      showToast('Reminder set successfully!');
    } catch (err) { console.error(err); }
    finally { setSubmitting(false); }
  };

  // --- Edit Lead ---
  const openEditModal = () => {
    setEditData({
      title: lead.title,
      description: lead.description || '',
      status: lead.status,
      priority: lead.priority,
      source: lead.source || 'REFERRAL',
      stageId: lead.stageId || '',
      requiredCapacity: lead.requiredCapacity || '',
      budgetOffered: lead.budgetOffered || '',
      kNumber: lead.kNumber || '',
      discom: lead.discom || '',
      connectionType: lead.connectionType || '',
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...editData,
        requiredCapacity: editData.requiredCapacity ? parseFloat(editData.requiredCapacity) : null,
        budgetOffered: editData.budgetOffered ? parseFloat(editData.budgetOffered) : null,
        stageId: editData.stageId || null,
      };
      await api.put(`/sales/leads/${id}`, payload);
      setShowEditModal(false);
      fetchData();
      showToast('Lead updated successfully!');
    } catch (err) { console.error(err); }
    finally { setSubmitting(false); }
  };

  // --- Create Quotation ---
  const openQuotationModal = () => {
    const defaultValidUntil = new Date();
    defaultValidUntil.setDate(defaultValidUntil.getDate() + 15);
    const defaultTemplate = config?.quotationTemplates?.[0];
    setQuotationData({
      validUntil: defaultValidUntil.toISOString().split('T')[0],
      clientNotes: '',
      termsConditions: 'Payment: 50% advance, 50% on completion.\nWarranty: As per manufacturer terms.\nInstallation: Included in quoted price.',
      internalNotes: '',
      templateId: defaultTemplate?.id || '',
      lineItems: [
        { description: 'Solar Panels', hsnSacCode: '85414011', quantity: 1, unit: 'Set', unitRate: lead?.budgetOffered || 0, discount: 0, taxPercentage: 5 },
        { ...EMPTY_LINE_ITEM, description: 'Installation & Wiring', unit: 'Job', taxPercentage: 18 },
      ],
    });
    setShowQuotationModal(true);
  };

  const addLineItem = () => setQuotationData(prev => ({
    ...prev, lineItems: [...prev.lineItems, { ...EMPTY_LINE_ITEM }]
  }));

  const removeLineItem = (i: number) => setQuotationData(prev => ({
    ...prev, lineItems: prev.lineItems.filter((_, idx) => idx !== i)
  }));

  const updateLineItem = (i: number, field: string, value: any) => {
    setQuotationData(prev => ({
      ...prev,
      lineItems: prev.lineItems.map((item, idx) => idx === i ? { ...item, [field]: value } : item)
    }));
  };

  const calcLineTotal = (item: any) => {
    const base = (item.quantity || 0) * (item.unitRate || 0);
    const afterDiscount = base - (item.discount || 0);
    return afterDiscount + afterDiscount * ((item.taxPercentage || 0) / 100);
  };

  const grandTotal = quotationData.lineItems.reduce((sum, item) => sum + calcLineTotal(item), 0);

  const handleQuotationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotationData.templateId) { showToast('Please select a quotation template in Settings first.'); return; }
    setSubmitting(true);
    try {
      const res = await api.post(`/sales/leads/${id}/quotations`, quotationData);
      setShowQuotationModal(false);
      fetchData();
      showToast(`Quotation ${res.data.quotationNumber} created!`);
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to create quotation.');
    } finally { setSubmitting(false); }
  };

  if (loading) return <div className="p-12 text-center text-text-muted">Loading lead details...</div>;
  if (!lead) return (
    <div className="p-12 text-center">
      <p className="text-text-primary font-medium">Lead not found</p>
      <Link to="/sales/leads" className="text-primary-600 text-sm mt-2 inline-block">← Back to Leads</Link>
    </div>
  );

  const currentStageIndex = config?.pipelineStages?.findIndex((s: any) => s.id === lead.stageId) ?? -1;

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 bg-green-600 text-white text-sm font-medium px-4 py-3 rounded-xl shadow-lg flex items-center gap-2">
          <CheckCircle className="w-4 h-4" /> {toastMsg}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link to="/sales/leads" className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-lighter transition-colors mt-0.5">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-text-primary">{lead.title}</h1>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_CLS[lead.status] || 'bg-gray-100 text-gray-700 border-gray-200'}`}>
                {lead.status.replace('_', ' ')}
              </span>
            </div>
            <p className="text-sm text-text-muted mt-1">
              {lead.contact?.companyName && <span>{lead.contact.companyName} &bull; </span>}
              Added {new Date(lead.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0">
          <button onClick={() => setShowReminderModal(true)}
            className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">
            <Bell className="w-4 h-4 text-orange-500" />
            Set Reminder
          </button>
          <button onClick={openEditModal}
            className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">
            <Edit className="w-4 h-4" />
            Edit Lead
          </button>
          <button onClick={openQuotationModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm">
            <FileText className="w-4 h-4" />
            Create Quotation
          </button>
        </div>
      </div>

      {/* Pipeline Stage Track */}
      {config?.pipelineStages?.length > 0 && (
        <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5">
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">Pipeline Stage</p>
          <div className="flex items-center w-full overflow-x-auto pb-1">
            {config.pipelineStages.map((stage: any, index: number) => {
              const isCurrent = lead.stageId === stage.id;
              const isCompleted = index < currentStageIndex;
              return (
                <React.Fragment key={stage.id}>
                  <button onClick={() => handleStageChange(stage.id)} title={stage.name}
                    className="flex flex-col items-center gap-1.5 group flex-shrink-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all
                        ${isCurrent ? 'ring-2 ring-offset-2 scale-110 shadow-md' : ''}
                        ${!isCurrent && !isCompleted ? 'border-border bg-surface text-text-muted group-hover:border-gray-400' : ''}
                      `}
                      style={{
                        backgroundColor: isCurrent || isCompleted ? stage.colorCode : undefined,
                        borderColor: isCurrent || isCompleted ? stage.colorCode : undefined,
                        color: isCurrent || isCompleted ? '#fff' : undefined,
                      }}
                    >
                      {isCompleted ? <CheckCircle className="w-4 h-4" /> : index + 1}
                    </div>
                    <span className={`text-xs font-medium whitespace-nowrap ${isCurrent ? 'text-text-primary' : 'text-text-muted'}`}>
                      {stage.name}
                    </span>
                  </button>
                  {index < config.pipelineStages.length - 1 && (
                    <div className="flex-1 h-0.5 mx-2 rounded-full min-w-[16px]"
                      style={{ backgroundColor: isCompleted ? stage.colorCode : 'var(--color-border)' }} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* Quotations list (if any) */}
      {lead.quotations?.length > 0 && (
        <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5">
          <h2 className="text-sm font-semibold text-text-primary uppercase tracking-wide mb-3">Quotations</h2>
          <div className="space-y-2">
            {lead.quotations.map((q: any) => (
              <div key={q.id} className="flex items-center justify-between p-3 bg-surface rounded-lg border border-border">
                <div>
                  <span className="text-sm font-medium text-text-primary">{q.quotationNumber}</span>
                  <span className="text-xs text-text-muted ml-3">Valid until {new Date(q.validUntil).toLocaleDateString('en-IN')}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-text-primary">₹{Number(q.grandTotal).toLocaleString('en-IN')}</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full
                    ${q.status === 'ACCEPTED' ? 'bg-green-100 text-green-700' :
                      q.status === 'SENT' ? 'bg-blue-100 text-blue-700' :
                      q.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                      'bg-gray-100 text-gray-600'}`}>
                    {q.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left: Info Cards */}
        <div className="space-y-4">
          {/* Contact */}
          <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5">
            <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">Contact</h2>
            {lead.contact ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                    <span className="text-sm font-bold text-primary-700">
                      {lead.contact.firstName?.[0]}{lead.contact.lastName?.[0]}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-text-primary">{lead.contact.firstName} {lead.contact.lastName}</p>
                    {lead.contact.companyName && <p className="text-xs text-text-muted">{lead.contact.companyName}</p>}
                  </div>
                </div>
                {lead.contact.phone && (
                  <a href={`tel:${lead.contact.phone}`} className="flex items-center gap-2 text-sm text-text-secondary hover:text-primary-600 transition-colors">
                    <Phone className="w-4 h-4 text-text-muted" /> {lead.contact.phone}
                  </a>
                )}
                {lead.contact.email && (
                  <a href={`mailto:${lead.contact.email}`} className="flex items-center gap-2 text-sm text-text-secondary hover:text-primary-600 transition-colors">
                    <Mail className="w-4 h-4 text-text-muted" /> {lead.contact.email}
                  </a>
                )}
                {lead.contact.address && (
                  <div className="flex items-center gap-2 text-sm text-text-secondary">
                    <MapPin className="w-4 h-4 text-text-muted" /> {lead.contact.address}
                  </div>
                )}
              </div>
            ) : <p className="text-sm text-text-muted italic">No contact linked</p>}
          </div>

          {/* Solar Requirements */}
          <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5">
            <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">Solar Requirements</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Capacity', value: lead.requiredCapacity ? `${lead.requiredCapacity} kW` : '—', icon: Zap },
                { label: 'Budget', value: lead.budgetOffered ? `₹${Number(lead.budgetOffered).toLocaleString('en-IN')}` : '—', icon: IndianRupee },
                { label: 'K-Number', value: lead.kNumber || '—', icon: Tag },
                { label: 'DISCOM', value: lead.discom || '—', icon: TrendingUp },
                { label: 'Connection', value: lead.connectionType?.replace(/_/g, ' ') || '—', icon: ClipboardList },
                { label: 'Source', value: lead.source?.replace(/_/g, ' ') || '—', icon: Users },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="bg-surface rounded-lg p-3">
                  <p className="text-xs text-text-muted font-medium flex items-center gap-1.5 mb-1">
                    <Icon className="w-3 h-3" /> {label}
                  </p>
                  <p className="text-sm font-semibold text-text-primary truncate">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {lead.assignedTo && (
            <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5">
              <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Assigned To</h2>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-surface-lighter border border-border flex items-center justify-center">
                  <span className="text-xs font-bold text-text-secondary">
                    {lead.assignedTo.firstName?.[0]}{lead.assignedTo.lastName?.[0]}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">{lead.assignedTo.firstName} {lead.assignedTo.lastName}</p>
                  <p className="text-xs text-text-muted">{lead.assignedTo.email}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Activities Timeline */}
        <div className="lg:col-span-2">
          <div className="bg-surface-card rounded-xl border border-border shadow-sm">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-text-primary">Activity & Follow-ups</h2>
                <p className="text-xs text-text-muted mt-0.5">{lead.activities?.length || 0} activities logged</p>
              </div>
              <button onClick={() => setShowActivityModal(true)}
                className="flex items-center gap-2 px-3 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm">
                <Plus className="w-4 h-4" /> Log Activity
              </button>
            </div>

            <div className="p-6">
              {!lead.activities || lead.activities.length === 0 ? (
                <div className="text-center py-12">
                  <Clock className="w-12 h-12 text-text-muted mx-auto mb-3 opacity-40" />
                  <p className="text-text-primary font-medium">No activities yet</p>
                  <p className="text-text-muted text-sm mt-1">Log your first call, meeting or follow-up above.</p>
                </div>
              ) : (
                <ol className="relative border-l-2 border-border ml-4 space-y-6">
                  {lead.activities.map((activity: any) => {
                    const actConfig = ACTIVITY_ICONS[activity.type] || ACTIVITY_ICONS['OTHER'];
                    const outcomeConfig = OUTCOME_BADGES[activity.outcome];
                    const Icon = actConfig.icon;
                    const isPastFollowUp = activity.nextFollowUp && new Date(activity.nextFollowUp) < new Date();
                    return (
                      <li key={activity.id} className="ml-6">
                        <span className={`absolute -left-4 flex items-center justify-center w-8 h-8 rounded-full ring-4 ring-surface-card ${actConfig.bg}`}>
                          <Icon className={`w-4 h-4 ${actConfig.color}`} />
                        </span>
                        <div className="bg-surface rounded-xl border border-border p-4">
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div>
                              <p className="text-sm font-semibold text-text-primary">{activity.subject}</p>
                              <p className="text-xs text-text-muted mt-0.5">
                                {activity.type.replace(/_/g, ' ')} &bull;&nbsp;
                                {new Date(activity.date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                {activity.performedBy && <span> &bull; {activity.performedBy.firstName} {activity.performedBy.lastName}</span>}
                              </p>
                            </div>
                            {outcomeConfig && (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${outcomeConfig.cls} flex-shrink-0`}>
                                {React.createElement(outcomeConfig.icon, { className: 'w-3 h-3' })}
                                {outcomeConfig.label}
                              </span>
                            )}
                          </div>
                          {activity.description && (
                            <p className="text-sm text-text-secondary mt-2 leading-relaxed">{activity.description}</p>
                          )}
                          {activity.nextFollowUp && (
                            <div className={`mt-3 flex items-center gap-1.5 text-xs rounded-lg px-3 py-1.5 w-fit
                              ${isPastFollowUp ? 'bg-red-50 text-red-700' : 'bg-yellow-50 text-yellow-700'}`}>
                              <Bell className="w-3.5 h-3.5" />
                              Follow-up: {new Date(activity.nextFollowUp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                              {isPastFollowUp && <span className="font-bold ml-1">· Overdue</span>}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Log Activity Modal ─── */}
      <Modal isOpen={showActivityModal} onClose={() => setShowActivityModal(false)} title="Log Follow-up Activity" maxWidth="max-w-lg">
        <form onSubmit={handleActivitySubmit} className="space-y-4">
          <div>
            <label className={LABEL_CLS}>Activity Type</label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {[
                { value: 'PHONE_CALL', label: 'Call', icon: PhoneCall },
                { value: 'VIRTUAL_MEETING', label: 'Virtual', icon: Video },
                { value: 'PHYSICAL_MEETING', label: 'Meeting', icon: Users },
                { value: 'EMAIL', label: 'Email', icon: MailIcon },
                { value: 'SITE_SURVEY', label: 'Survey', icon: ClipboardList },
              ].map(opt => {
                const isSelected = activityData.type === opt.value;
                const Icon = opt.icon;
                return (
                  <button key={opt.value} type="button" onClick={() => setActivityData({ ...activityData, type: opt.value })}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all text-xs font-medium
                      ${isSelected ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-border bg-surface text-text-secondary hover:border-gray-300'}`}>
                    <Icon className="w-5 h-5" /> {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Date & Time *</label>
              <input type="datetime-local" required value={activityData.date}
                onChange={e => setActivityData({ ...activityData, date: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Next Follow-up Date</label>
              <input type="date" value={activityData.nextFollowUp}
                onChange={e => setActivityData({ ...activityData, nextFollowUp: e.target.value })} className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Subject *</label>
            <input type="text" required placeholder="e.g. Discussed budget and rooftop feasibility"
              value={activityData.subject} onChange={e => setActivityData({ ...activityData, subject: e.target.value })} className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Notes / Description</label>
            <textarea rows={3} placeholder="Key discussion points, concerns, next steps..."
              value={activityData.description} onChange={e => setActivityData({ ...activityData, description: e.target.value })}
              className={INPUT_CLS + ' resize-none'} />
          </div>

          <div>
            <label className={LABEL_CLS}>Outcome</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { value: 'POSITIVE', label: 'Positive', cls: 'border-green-400 bg-green-50 text-green-700', icon: ThumbsUp },
                { value: 'NEUTRAL', label: 'Neutral', cls: 'border-gray-300 bg-gray-50 text-gray-600', icon: Minus },
                { value: 'NEGATIVE', label: 'Negative', cls: 'border-red-400 bg-red-50 text-red-700', icon: ThumbsDown },
                { value: 'RESCHEDULED', label: 'Rescheduled', cls: 'border-yellow-400 bg-yellow-50 text-yellow-700', icon: Clock },
              ].map(opt => {
                const isSelected = activityData.outcome === opt.value;
                const Icon = opt.icon;
                return (
                  <button key={opt.value} type="button" onClick={() => setActivityData({ ...activityData, outcome: opt.value })}
                    className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border-2 text-xs font-semibold transition-all
                      ${isSelected ? opt.cls + ' ring-1 ring-offset-1' : 'border-border bg-surface text-text-muted hover:border-gray-300'}`}>
                    <Icon className="w-3.5 h-3.5" /> {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowActivityModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">Cancel</button>
            <button type="submit" disabled={submitting}
              className="px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors disabled:opacity-60 shadow-sm">
              {submitting ? 'Saving...' : 'Log Activity'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Set Reminder Modal ─── */}
      <Modal isOpen={showReminderModal} onClose={() => setShowReminderModal(false)} title="Set Reminder" maxWidth="max-w-md">
        <form onSubmit={handleReminderSubmit} className="space-y-5">
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex items-start gap-3">
            <Bell className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-orange-800">Schedule a Follow-up Reminder</p>
              <p className="text-sm text-orange-700 mt-0.5">A follow-up activity will be logged on the set date and marked in the timeline.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Date *</label>
              <input type="date" required
                min={new Date().toISOString().split('T')[0]}
                value={reminderData.reminderDate}
                onChange={e => setReminderData({ ...reminderData, reminderDate: e.target.value })}
                className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Time *</label>
              <input type="time" required value={reminderData.reminderTime}
                onChange={e => setReminderData({ ...reminderData, reminderTime: e.target.value })}
                className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Reminder Note</label>
            <textarea rows={3} placeholder="What should you follow up about? e.g. Call client to confirm site survey date"
              value={reminderData.notes}
              onChange={e => setReminderData({ ...reminderData, notes: e.target.value })}
              className={INPUT_CLS + ' resize-none'} />
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setShowReminderModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">Cancel</button>
            <button type="submit" disabled={submitting}
              className="px-4 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 transition-colors disabled:opacity-60 shadow-sm flex items-center gap-2">
              <Bell className="w-4 h-4" /> {submitting ? 'Setting...' : 'Set Reminder'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Edit Lead Modal ─── */}
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Lead" maxWidth="max-w-2xl">
        <form onSubmit={handleEditSubmit} className="space-y-5">
          <div>
            <label className={LABEL_CLS}>Lead Title *</label>
            <input type="text" required value={editData.title || ''}
              onChange={e => setEditData({ ...editData, title: e.target.value })} className={INPUT_CLS} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Status</label>
              <select value={editData.status || ''} onChange={e => setEditData({ ...editData, status: e.target.value })} className={INPUT_CLS}>
                <option value="OPEN">Open</option>
                <option value="WON">Won</option>
                <option value="LOST">Lost</option>
                <option value="ON_HOLD">On Hold</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Priority</label>
              <select value={editData.priority || ''} onChange={e => setEditData({ ...editData, priority: e.target.value })} className={INPUT_CLS}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Pipeline Stage</label>
              <select value={editData.stageId || ''} onChange={e => setEditData({ ...editData, stageId: e.target.value })} className={INPUT_CLS}>
                <option value="">— Unstaged —</option>
                {config?.pipelineStages?.map((s: any) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Lead Source</label>
              <select value={editData.source || ''} onChange={e => setEditData({ ...editData, source: e.target.value })} className={INPUT_CLS}>
                <option value="REFERRAL">Referral</option>
                <option value="ONLINE">Online / Website</option>
                <option value="WALK_IN">Walk In</option>
                <option value="COLD_CALL">Cold Call</option>
                <option value="SOCIAL_MEDIA">Social Media</option>
              </select>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Solar Requirements</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLS}>Required Capacity (kW)</label>
                <input type="number" step="0.1" value={editData.requiredCapacity || ''}
                  onChange={e => setEditData({ ...editData, requiredCapacity: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Budget (₹)</label>
                <input type="number" value={editData.budgetOffered || ''}
                  onChange={e => setEditData({ ...editData, budgetOffered: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>K-Number</label>
                <input type="text" value={editData.kNumber || ''}
                  onChange={e => setEditData({ ...editData, kNumber: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>DISCOM</label>
                <input type="text" value={editData.discom || ''}
                  onChange={e => setEditData({ ...editData, discom: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Connection Type</label>
                <select value={editData.connectionType || ''}
                  onChange={e => setEditData({ ...editData, connectionType: e.target.value })} className={INPUT_CLS}>
                  <option value="">Select</option>
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="AGRICULTURAL">Agricultural</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Description / Notes</label>
            <textarea rows={2} value={editData.description || ''}
              onChange={e => setEditData({ ...editData, description: e.target.value })}
              className={INPUT_CLS + ' resize-none'} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowEditModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">Cancel</button>
            <button type="submit" disabled={submitting}
              className="px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors disabled:opacity-60 shadow-sm">
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Create Quotation Modal ─── */}
      <Modal isOpen={showQuotationModal} onClose={() => setShowQuotationModal(false)} title="Create Quotation" maxWidth="max-w-3xl">
        <form onSubmit={handleQuotationSubmit} className="space-y-5">
          {!config?.quotationTemplates?.length && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-800">
              ⚠️ No quotation templates found. Please go to <Link to="/sales/settings" className="font-semibold underline">Sales Settings</Link> and ensure templates are configured.
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Template *</label>
              <select required value={quotationData.templateId}
                onChange={e => setQuotationData({ ...quotationData, templateId: e.target.value })} className={INPUT_CLS}>
                <option value="">Select template</option>
                {config?.quotationTemplates?.map((t: any) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>Valid Until *</label>
              <input type="date" required value={quotationData.validUntil}
                onChange={e => setQuotationData({ ...quotationData, validUntil: e.target.value })} className={INPUT_CLS} />
            </div>
          </div>

          {/* Line Items */}
          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider">Line Items</p>
              <button type="button" onClick={addLineItem}
                className="flex items-center gap-1.5 text-sm text-primary-600 hover:text-primary-700 font-medium">
                <Plus className="w-4 h-4" /> Add Item
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="pb-2 text-left text-xs font-semibold text-text-muted">Description</th>
                    <th className="pb-2 text-right text-xs font-semibold text-text-muted w-16">Qty</th>
                    <th className="pb-2 text-right text-xs font-semibold text-text-muted w-28">Rate (₹)</th>
                    <th className="pb-2 text-right text-xs font-semibold text-text-muted w-20">GST %</th>
                    <th className="pb-2 text-right text-xs font-semibold text-text-muted w-28">Total (₹)</th>
                    <th className="pb-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {quotationData.lineItems.map((item, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-2">
                        <input type="text" required placeholder="e.g. Solar Panels (415W × 20)" value={item.description}
                          onChange={e => updateLineItem(i, 'description', e.target.value)}
                          className={INPUT_CLS + ' text-xs py-2'} />
                      </td>
                      <td className="py-2 px-1">
                        <input type="number" min="0.01" step="0.01" value={item.quantity}
                          onChange={e => updateLineItem(i, 'quantity', parseFloat(e.target.value))}
                          className={INPUT_CLS + ' text-xs py-2 text-right'} />
                      </td>
                      <td className="py-2 px-1">
                        <input type="number" min="0" step="1" value={item.unitRate}
                          onChange={e => updateLineItem(i, 'unitRate', parseFloat(e.target.value))}
                          className={INPUT_CLS + ' text-xs py-2 text-right'} />
                      </td>
                      <td className="py-2 px-1">
                        <select value={item.taxPercentage}
                          onChange={e => updateLineItem(i, 'taxPercentage', parseFloat(e.target.value))}
                          className={INPUT_CLS + ' text-xs py-2'}>
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </td>
                      <td className="py-2 pl-2 text-right font-semibold text-text-primary whitespace-nowrap">
                        ₹{calcLineTotal(item).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2 pl-1">
                        {quotationData.lineItems.length > 1 && (
                          <button type="button" onClick={() => removeLineItem(i)}
                            className="p-1 text-text-muted hover:text-red-500 transition-colors">
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end mt-3">
              <div className="bg-surface rounded-lg border border-border px-5 py-3 text-right">
                <p className="text-sm text-text-muted">Grand Total (incl. GST)</p>
                <p className="text-xl font-bold text-text-primary">₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-border pt-4">
            <div>
              <label className={LABEL_CLS}>Client Notes</label>
              <textarea rows={2} placeholder="Notes visible to the client..." value={quotationData.clientNotes}
                onChange={e => setQuotationData({ ...quotationData, clientNotes: e.target.value })}
                className={INPUT_CLS + ' resize-none text-xs'} />
            </div>
            <div>
              <label className={LABEL_CLS}>Terms & Conditions</label>
              <textarea rows={2} value={quotationData.termsConditions}
                onChange={e => setQuotationData({ ...quotationData, termsConditions: e.target.value })}
                className={INPUT_CLS + ' resize-none text-xs'} />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowQuotationModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">Cancel</button>
            <button type="submit" disabled={submitting}
              className="px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors disabled:opacity-60 shadow-sm flex items-center gap-2">
              <FileText className="w-4 h-4" />
              {submitting ? 'Creating...' : 'Create Quotation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
