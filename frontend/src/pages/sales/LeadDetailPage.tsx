import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Phone, Mail, MapPin, Zap, IndianRupee,
  Plus, CheckCircle, PhoneCall, Video, Users, Mail as MailIcon,
  ClipboardList, Clock, Edit, FileText, TrendingUp, Tag,
  ThumbsUp, ThumbsDown, Minus, Bell, UserCheck, ExternalLink, Link2, X,
  Building2, Navigation, Trash2, StickyNote, Send, Package
} from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { useAuthStore } from '../../stores/authStore';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { 
  INDIAN_STATES, 
  isNorthernState, 
  getDistrictsForState, 
  normalizeStateName 
} from '../../utils/indiaGeo';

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
  SYSTEM_NOTE:      { icon: StickyNote,    color: 'text-amber-700',  bg: 'bg-amber-100' },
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

const EMPTY_LINE_ITEM = {
  productId: '',
  description: '',
  hsnSacCode: '',
  dueOn: new Date().toISOString().split('T')[0],
  quantity: 1,
  unit: 'Nos',
  unitRate: 0,
  discount: 0,
  discountPercentage: 0,
  taxPercentage: 18
};

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isSuperAdmin } = useAuthStore();
  const hasSuperAdmin = isSuperAdmin();

  const [lead, setLead] = useState<any>(null);
  const canEditLead = Boolean(
    hasSuperAdmin || 
    (lead && lead.assignedToId === user?.id) || 
    (lead && lead.createdById === user?.id && !lead.assignedToId)
  );
  const [config, setConfig] = useState<any>(null);
  const [teamUsers, setTeamUsers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Modal toggles
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Notes states
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [quickNoteText, setQuickNoteText] = useState('');
  const [modalNoteText, setModalNoteText] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);
  const [timelineFilter, setTimelineFilter] = useState<'ALL' | 'NOTES' | 'MEETINGS' | 'CALLS'>('ALL');

  // Meeting Mode
  const [meetingMode, setMeetingMode] = useState<'VIRTUAL' | 'PHYSICAL'>('VIRTUAL');
  const [capturingMeetingGps, setCapturingMeetingGps] = useState(false);

  // Forms
  const [activityData, setActivityData] = useState({
    type: 'PHONE_CALL',
    date: new Date().toISOString().slice(0, 16),
    subject: '',
    description: '',
    outcome: 'NEUTRAL',
    nextFollowUp: '',
    meetingLink: '',
  });

  const [meetingData, setMeetingData] = useState({
    subject: '',
    date: new Date().toISOString().slice(0, 16),
    location: 'Google Meet',
    meetingLink: '',
    description: '',
  });

  const [assigneeId, setAssigneeId] = useState<string>('');

  const [reminderData, setReminderData] = useState({
    reminderDate: '',
    reminderTime: '09:00',
    notes: '',
  });

  const [editData, setEditData] = useState<any>({});

  const [quotationData, setQuotationData] = useState({
    companyId: '',
    date: new Date().toISOString().split('T')[0],
    validUntil: '',
    voucherNumber: '',
    buyersOrderNo: '',
    paymentTerms: 'Payment: 50% advance, 50% on delivery',
    dispatchedThrough: 'By Road',
    destination: '',
    termsOfDelivery: 'Door Delivery',
    consigneeName: '',
    consigneeAddress: '',
    consigneeGst: '',
    consigneeState: 'Rajasthan',
    consigneeStateCode: '08',
    buyerName: '',
    buyerAddress: '',
    buyerGst: '',
    buyerState: 'Rajasthan',
    buyerStateCode: '08',
    clientNotes: '',
    termsConditions: '',
    internalNotes: '',
    templateId: '',
    lineItems: [{ ...EMPTY_LINE_ITEM }],
  });

  useEffect(() => { fetchData(); }, [id]);

  const fetchData = async () => {
    try {
      const [leadRes, configRes, teamRes, prodRes] = await Promise.all([
        api.get(`/sales/leads/${id}`),
        api.get('/sales/config'),
        api.get('/sales/team/users'),
        api.get('/sales/products').catch(() => ({ data: [] }))
      ]);
      setLead(leadRes.data);
      setConfig(configRes.data);
      setTeamUsers(teamRes.data.teamUsers || []);
      setProducts(prodRes.data || []);
      setAssigneeId(leadRes.data.assignedToId || '');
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

  const handleStatusChange = async (newStatus: string) => {
    try {
      await api.put(`/sales/leads/${id}`, { status: newStatus });
      fetchData();
      showToast(`Deal status updated to ${newStatus.replace('_', ' ')}!`);
    } catch (err: any) {
      console.error(err);
      showToast(err?.response?.data?.message || 'Failed to update deal status');
    }
  };

  // --- Assign Lead ---
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put(`/sales/leads/${id}/assign`, { assignedToId: assigneeId || null });
      setShowAssignModal(false);
      fetchData();
      showToast('Lead reassigned successfully!');
    } catch (err: any) {
      showToast('Failed to assign lead.');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Schedule Meeting ---
  const handleMeetingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let formattedLink = meetingData.meetingLink.trim();
      if (formattedLink && !formattedLink.startsWith('http://') && !formattedLink.startsWith('https://')) {
        formattedLink = `https://${formattedLink}`;
      }

      const isVirtual = meetingMode === 'VIRTUAL';

      await api.post(`/sales/leads/${id}/activities`, {
        type: isVirtual ? 'VIRTUAL_MEETING' : 'PHYSICAL_MEETING',
        date: new Date(meetingData.date).toISOString(),
        subject: meetingData.subject || (isVirtual ? 'Virtual Sales Meeting' : 'On-Site / Physical Meeting'),
        description: meetingData.description,
        location: isVirtual 
          ? (meetingData.location || 'Google Meet') 
          : (meetingData.location || lead?.billingAddress || lead?.deliveryAddress || 'Client Site'),
        meetingLink: formattedLink || undefined,
        outcome: 'NEUTRAL',
      });
      setShowMeetingModal(false);
      setMeetingData({ subject: '', date: new Date().toISOString().slice(0, 16), location: 'Google Meet', meetingLink: '', description: '' });
      fetchData();
      showToast(isVirtual ? 'Online meeting scheduled!' : 'Physical / On-site meeting scheduled!');
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to schedule meeting.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMeetingGpsCapture = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser');
      return;
    }
    setCapturingMeetingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;
        setMeetingData(prev => ({
          ...prev,
          location: prev.location ? `${prev.location} (📍 GPS: ${lat}, ${lng})` : `📍 GPS: ${lat}, ${lng}`,
          meetingLink: mapsUrl
        }));
        setCapturingMeetingGps(false);
        showToast(`Captured GPS: ${lat}, ${lng}`);
      },
      (err) => {
        setCapturingMeetingGps(false);
        showToast('GPS Error: ' + err.message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // --- Add Internal Note ---
  const handleAddNote = async (text: string, isFromModal = false) => {
    if (!text || !text.trim()) {
      showToast('Please enter note content');
      return;
    }
    setSubmittingNote(true);
    try {
      await api.post(`/sales/leads/${id}/notes`, { note: text.trim() });
      if (isFromModal) {
        setModalNoteText('');
        setShowNoteModal(false);
      } else {
        setQuickNoteText('');
      }
      showToast('Note added successfully');
      fetchData();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to add note');
    } finally {
      setSubmittingNote(false);
    }
  };

  // --- Delete Lead ---
  const handleDeleteLead = async () => {
    setDeleting(true);
    try {
      await api.delete(`/sales/leads/${id}`);
      showToast('Lead deleted successfully');
      setShowDeleteModal(false);
      navigate('/sales/leads');
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to delete lead');
    } finally {
      setDeleting(false);
    }
  };

  // --- Log Activity ---
  const handleActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let formattedLink = activityData.meetingLink.trim();
      if (formattedLink && !formattedLink.startsWith('http://') && !formattedLink.startsWith('https://')) {
        formattedLink = `https://${formattedLink}`;
      }

      await api.post(`/sales/leads/${id}/activities`, {
        ...activityData,
        date: new Date(activityData.date).toISOString(),
        nextFollowUp: activityData.nextFollowUp ? new Date(activityData.nextFollowUp).toISOString() : undefined,
        meetingLink: formattedLink || undefined,
      });
      setShowActivityModal(false);
      setActivityData({ type: 'PHONE_CALL', date: new Date().toISOString().slice(0, 16), subject: '', description: '', outcome: 'NEUTRAL', nextFollowUp: '', meetingLink: '' });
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

  const [capturingGps, setCapturingGps] = useState(false);

  // --- Quick Site GPS Update ---
  const handleQuickUpdateGps = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser');
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);
        try {
          await api.put(`/sales/leads/${id}`, {
            siteLatitude: lat,
            siteLongitude: lng,
            siteLocationAccuracy: acc
          });
          fetchData();
          showToast(`Site GPS pinned: ${lat}, ${lng} (±${acc}m)`);
        } catch (err) {
          showToast('Failed to save GPS coordinates.');
        } finally {
          setCapturingGps(false);
        }
      },
      (err) => {
        setCapturingGps(false);
        showToast('GPS Error: ' + err.message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // --- Edit Lead ---
  const openEditModal = () => {
    setEditData({
      title: lead.title,
      clientName: lead.clientName || '',
      firmName: lead.firmName || '',
      gstNumber: lead.gstNumber || '',
      billingAddress: lead.billingAddress || '',
      deliveryAddress: lead.deliveryAddress || '',
      siteLatitude: lead.siteLatitude || '',
      siteLongitude: lead.siteLongitude || '',
      description: lead.description || '',
      status: lead.status,
      priority: lead.priority,
      source: lead.source || 'REFERRAL',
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
        siteLatitude: editData.siteLatitude ? parseFloat(editData.siteLatitude) : null,
        siteLongitude: editData.siteLongitude ? parseFloat(editData.siteLongitude) : null,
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
    defaultValidUntil.setDate(defaultValidUntil.getDate() + (config?.defaultValidityDays || 15));
    const defaultTemplate = config?.quotationTemplates?.[0];

    const todayStr = new Date().toISOString().split('T')[0];
    const defaultVoucher = `SO/${new Date().getFullYear().toString().slice(-2)}-${(new Date().getFullYear()+1).toString().slice(-2)}/${config?.nextQuotationNumber || 1001}`;

    const clientFirm = lead?.firmName || lead?.clientName || (lead?.contact ? `${lead.contact.firstName || ''} ${lead.contact.lastName || ''}`.trim() : '');
    const billingAddr = lead?.billingAddress || lead?.contact?.address || '';
    const deliveryAddr = lead?.deliveryAddress || lead?.siteLocation || billingAddr;
    const gstNo = lead?.gstNumber || '';

    const issuingCompany = config?.userCompany || config?.companies?.[0];
    const defaultTerms = issuingCompany?.defaultTerms || config?.defaultTerms || '1. Payment: As per agreed terms.\n2. Goods once sold will not be taken back.\n3. Warranty: As per manufacturer warranty terms.\n4. All disputes subject to Jaipur jurisdiction.';

    setQuotationData({
      companyId: issuingCompany?.id || '',
      date: todayStr,
      validUntil: defaultValidUntil.toISOString().split('T')[0],
      voucherNumber: defaultVoucher,
      buyersOrderNo: defaultVoucher,
      paymentTerms: 'Payment: 50% advance, 50% on delivery',
      dispatchedThrough: 'By Road',
      destination: lead?.city || (lead?.billingAddress ? lead.billingAddress.split(',').pop()?.trim() : '') || '',
      termsOfDelivery: 'Door Delivery',
      consigneeName: clientFirm,
      consigneeAddress: deliveryAddr,
      consigneeGst: gstNo,
      consigneeState: 'Rajasthan',
      consigneeStateCode: '08',
      buyerName: clientFirm,
      buyerAddress: billingAddr,
      buyerGst: gstNo,
      buyerState: 'Rajasthan',
      buyerStateCode: '08',
      clientNotes: '',
      termsConditions: defaultTerms,
      internalNotes: '',
      templateId: defaultTemplate?.id || '',
      lineItems: [
        { 
          ...EMPTY_LINE_ITEM, 
          description: lead?.budgetOffered ? `Solar Installation Package (${lead.requiredCapacity || ''} kW)` : 'Solar Panels',
          unitRate: lead?.budgetOffered || 0,
          taxPercentage: 5,
          unit: 'Nos'
        },
      ],
    });
    setShowQuotationModal(true);
  };

  const handleProductSelect = (index: number, productId: string) => {
    if (!productId || productId === 'CUSTOM') {
      updateLineItem(index, 'productId', '');
      return;
    }
    const prod = products.find(p => p.id === productId);
    if (prod) {
      setQuotationData(prev => ({
        ...prev,
        lineItems: prev.lineItems.map((item, idx) => {
          if (idx !== index) return item;
          return {
            ...item,
            productId: prod.id,
            description: prod.name,
            hsnSacCode: prod.hsnSacCode || '',
            unit: prod.unit || 'Nos',
            unitRate: prod.sellingRate || 0,
            taxPercentage: prod.gstPercentage || 18,
          };
        })
      }));
    }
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
    const base = (Number(item.quantity) || 0) * (Number(item.unitRate) || 0);
    const discPct = Number(item.discountPercentage) || 0;
    const discount = discPct > 0 ? (base * (discPct / 100)) : (Number(item.discount) || 0);
    const afterDiscount = Math.max(0, base - discount);
    return afterDiscount + afterDiscount * ((Number(item.taxPercentage) || 0) / 100);
  };

  const calcLineBase = (item: any) => {
    const base = (Number(item.quantity) || 0) * (Number(item.unitRate) || 0);
    const discPct = Number(item.discountPercentage) || 0;
    const discount = discPct > 0 ? (base * (discPct / 100)) : (Number(item.discount) || 0);
    return Math.max(0, base - discount);
  };

  const grandSubtotal = quotationData.lineItems.reduce((sum, item) => sum + calcLineBase(item), 0);
  const grandTotal = quotationData.lineItems.reduce((sum, item) => sum + calcLineTotal(item), 0);
  const totalTaxAmount = grandTotal - grandSubtotal;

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
              <select
                value={lead.status}
                onChange={e => handleStatusChange(e.target.value)}
                className={`text-xs font-bold rounded-lg px-2.5 py-1 cursor-pointer focus:outline-none border shadow-2xs transition-all ${
                  STATUS_CLS[lead.status] || 'bg-gray-100 text-gray-700 border-gray-200'
                }`}
              >
                <option value="OPEN">Open Deal</option>
                <option value="WON">Won Deal ✓</option>
                <option value="LOST">Lost Deal ✗</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="DISQUALIFIED">Disqualified</option>
              </select>
            </div>
            <p className="text-sm text-text-muted mt-1">
              {lead.contact?.companyName && <span>{lead.contact.companyName} &bull; </span>}
              Added {new Date(lead.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-shrink-0">
          {hasSuperAdmin && (
            <button 
              onClick={() => setShowAssignModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors shadow-xs"
              title="Super Admin Only: Reassign this lead to another sales executive"
            >
              <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
              Reassign Lead
            </button>
          )}
          <button 
            onClick={() => setShowMeetingModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-purple-200 bg-purple-50 text-purple-700 rounded-lg text-xs font-semibold hover:bg-purple-100 transition-colors"
          >
            <Video className="w-3.5 h-3.5" />
            Schedule Meeting
          </button>
          <button onClick={() => setShowReminderModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-xs">
            <Bell className="w-3.5 h-3.5 text-amber-600" />
            Reminder
          </button>
          <button onClick={() => setShowNoteModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-amber-200 bg-amber-50 text-amber-800 rounded-lg text-xs font-semibold hover:bg-amber-100 transition-colors shadow-xs"
            title="Add internal note to this lead">
            <StickyNote className="w-3.5 h-3.5 text-amber-600" />
            Add Note
          </button>
          {canEditLead && (
            <button onClick={openEditModal}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-xs">
              <Edit className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
          <button onClick={openQuotationModal}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs">
            <FileText className="w-3.5 h-3.5" />
            Quotation
          </button>
          {hasSuperAdmin && (
            <button 
              onClick={() => setShowDeleteModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-rose-300 bg-rose-50 text-rose-700 rounded-lg text-xs font-semibold hover:bg-rose-100 transition-colors shadow-xs"
              title="Delete this lead (Super Admin)"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              Delete Lead
            </button>
          )}
        </div>
      </div>

      {/* Quotations list */}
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
          {/* Client & Firm Details */}
          <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5">
            <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-4">Client & Contact</h2>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-primary-700">
                    {(lead.clientName || lead.contact?.firstName)?.[0] || 'C'}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-text-primary">
                    {lead.clientName || (lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName || ''}`.trim() : 'Valued Client')}
                  </p>
                  {(lead.firmName || lead.contact?.companyName) && (
                    <p className="text-xs text-text-muted flex items-center gap-1 mt-0.5">
                      <Building2 className="w-3 h-3 text-slate-400" />
                      <span>{lead.firmName || lead.contact?.companyName}</span>
                    </p>
                  )}
                </div>
              </div>

              {(lead.gstNumber || lead.contact?.gstin) && (
                <div className="text-xs text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md font-mono font-semibold inline-block border border-slate-200">
                  GSTIN: {lead.gstNumber || lead.contact?.gstin}
                </div>
              )}

              {lead.contact?.phone && (
                <a href={`tel:${lead.contact.phone}`} className="flex items-center gap-2 text-sm text-text-secondary hover:text-primary-600 transition-colors">
                  <Phone className="w-4 h-4 text-text-muted" /> {lead.contact.phone}
                </a>
              )}
              {lead.contact?.email && (
                <a href={`mailto:${lead.contact.email}`} className="flex items-center gap-2 text-sm text-text-secondary hover:text-primary-600 transition-colors">
                  <Mail className="w-4 h-4 text-text-muted" /> {lead.contact.email}
                </a>
              )}

              {(lead.billingAddress || lead.contact?.address) && (
                <div className="text-xs text-text-secondary border-t border-border pt-2 mt-2">
                  <span className="font-semibold text-slate-500 block mb-0.5">Billing Address:</span>
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-text-muted flex-shrink-0 mt-0.5" />
                    <span>{lead.billingAddress || lead.contact?.address}</span>
                  </div>
                </div>
              )}

              {(lead.deliveryAddress || lead.siteAddress) && (
                <div className="text-xs text-text-secondary border-t border-border pt-2 mt-2">
                  <span className="font-semibold text-slate-500 block mb-0.5">Delivery / Site Address:</span>
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <span>{lead.deliveryAddress || lead.siteAddress}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Site Geolocation Card */}
          <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-blue-600" />
                Site GPS Geolocation
              </h2>
              <button
                type="button"
                onClick={handleQuickUpdateGps}
                disabled={capturingGps}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <MapPin className={`w-3 h-3 ${capturingGps ? 'animate-bounce' : ''}`} />
                {capturingGps ? 'Capturing...' : 'Update GPS'}
              </button>
            </div>

            {lead.siteLatitude && lead.siteLongitude ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-slate-800">
                    {lead.siteLatitude.toFixed(6)}, {lead.siteLongitude.toFixed(6)}
                  </span>
                  {lead.siteLocationAccuracy && (
                    <span className="text-[10px] text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                      ±{Math.round(lead.siteLocationAccuracy)}m
                    </span>
                  )}
                </div>

                <a
                  href={`https://maps.google.com/?q=${lead.siteLatitude},${lead.siteLongitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold transition-colors shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Google Maps
                </a>
              </div>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-center space-y-2">
                <p className="text-xs text-slate-500 italic">No GPS coordinates recorded for this site yet.</p>
                <button
                  type="button"
                  onClick={handleQuickUpdateGps}
                  disabled={capturingGps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Capture GPS On Site
                </button>
              </div>
            )}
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

          {/* Assigned Sales Representative */}
          <div className="bg-surface-card rounded-xl border border-border shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-text-muted uppercase tracking-wider">Lead Assignee</h2>
              <button 
                onClick={() => setShowAssignModal(true)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Change
              </button>
            </div>
            {lead.assignedTo ? (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                  {lead.assignedTo.firstName?.[0]}{lead.assignedTo.lastName?.[0]}
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">{lead.assignedTo.firstName} {lead.assignedTo.lastName}</p>
                  <p className="text-xs text-gray-500">{lead.assignedTo.email}</p>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-xs text-yellow-800 flex items-center justify-between">
                <span>Unassigned lead</span>
                <button onClick={() => setShowAssignModal(true)} className="font-bold underline">Assign</button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Lead History & Activities Timeline */}
        <div className="lg:col-span-2">
          <div className="bg-surface-card rounded-xl border border-border shadow-sm">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-text-primary">Lead History & Timeline</h2>
                <p className="text-xs text-text-muted mt-0.5">{lead.activities?.length || 0} activities & updates logged</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setShowMeetingModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold hover:bg-purple-100 transition-colors">
                  <Video className="w-3.5 h-3.5" /> Meeting Link
                </button>
                <button onClick={() => setShowActivityModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors shadow-sm">
                  <Plus className="w-3.5 h-3.5" /> Log Activity
                </button>
              </div>
            </div>

            {/* Quick Note Composer */}
            <div className="p-4 bg-amber-50/60 border-b border-amber-200/80">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-amber-100 rounded-lg text-amber-700 mt-0.5 flex-shrink-0">
                  <StickyNote className="w-4 h-4" />
                </div>
                <div className="flex-1 space-y-2">
                  <textarea
                    rows={2}
                    value={quickNoteText}
                    onChange={(e) => setQuickNoteText(e.target.value)}
                    placeholder="Write an internal note, site observation, or client update for this lead..."
                    className="block w-full bg-white border border-amber-200 rounded-lg p-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-colors"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-800">
                      📝 Internal note visible to your sales team & admins
                    </span>
                    <button
                      type="button"
                      disabled={submittingNote || !quickNoteText.trim()}
                      onClick={() => handleAddNote(quickNoteText, false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submittingNote ? 'Posting...' : 'Post Note'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Timeline Filter Tabs */}
            <div className="px-6 py-2.5 bg-slate-50 border-b border-border flex items-center justify-between gap-2 overflow-x-auto">
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'ALL', label: 'All Activities', count: lead.activities?.length || 0 },
                  { id: 'NOTES', label: 'Notes 📝', count: (lead.activities || []).filter((a: any) => a.type === 'SYSTEM_NOTE').length },
                  { id: 'MEETINGS', label: 'Meetings & Visits 📍', count: (lead.activities || []).filter((a: any) => a.type === 'VIRTUAL_MEETING' || a.type === 'PHYSICAL_MEETING' || a.type === 'SITE_SURVEY').length },
                  { id: 'CALLS', label: 'Calls & Reminders 📞', count: (lead.activities || []).filter((a: any) => a.type === 'PHONE_CALL' || a.type === 'FOLLOW_UP_CALL').length },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTimelineFilter(tab.id as any)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                      timelineFilter === tab.id
                        ? 'bg-white text-slate-900 border border-slate-300 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[10px] px-1 py-0.2 rounded-full bg-slate-100 text-slate-600">
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6">
              {(() => {
                const filteredActs = (lead.activities || []).filter((act: any) => {
                  if (timelineFilter === 'NOTES') return act.type === 'SYSTEM_NOTE';
                  if (timelineFilter === 'MEETINGS') return act.type === 'VIRTUAL_MEETING' || act.type === 'PHYSICAL_MEETING' || act.type === 'SITE_SURVEY';
                  if (timelineFilter === 'CALLS') return act.type === 'PHONE_CALL' || act.type === 'FOLLOW_UP_CALL';
                  return true;
                });

                if (filteredActs.length === 0) {
                  return (
                    <div className="text-center py-12">
                      <Clock className="w-12 h-12 text-text-muted mx-auto mb-3 opacity-40" />
                      <p className="text-text-primary font-medium">No items found in this filter</p>
                      <p className="text-text-muted text-sm mt-1">
                        {timelineFilter === 'NOTES' ? 'No internal notes added yet. Use the composer above to write a note.' :
                         timelineFilter === 'MEETINGS' ? 'No meetings scheduled yet.' :
                         'No calls or follow-ups logged yet.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <ol className="relative border-l-2 border-border ml-4 space-y-6">
                    {filteredActs.map((activity: any) => {
                      const actConfig = ACTIVITY_ICONS[activity.type] || ACTIVITY_ICONS['OTHER'];
                      const outcomeConfig = OUTCOME_BADGES[activity.outcome];
                      const Icon = actConfig.icon;
                      const isPastFollowUp = activity.nextFollowUp && new Date(activity.nextFollowUp) < new Date();

                      // Dedicated Sticky Note card for internal notes
                      if (activity.type === 'SYSTEM_NOTE') {
                        return (
                          <li key={activity.id} className="ml-6">
                            <span className="absolute -left-4 flex items-center justify-center w-8 h-8 rounded-full ring-4 ring-surface-card bg-amber-100 text-amber-700">
                              <StickyNote className="w-4 h-4" />
                            </span>
                            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 shadow-2xs">
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                                  <StickyNote className="w-3.5 h-3.5 text-amber-700" />
                                  Internal Note
                                </span>
                                <span className="text-[11px] text-slate-500 font-medium">
                                  {new Date(activity.date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                                {activity.description}
                              </p>
                              <div className="mt-2.5 pt-2 border-t border-amber-200/60 flex items-center justify-between text-[11px] text-amber-800">
                                <span className="font-semibold flex items-center gap-1">
                                  <UserCheck className="w-3 h-3 text-amber-600" />
                                  By {activity.performedBy ? `${activity.performedBy.firstName} ${activity.performedBy.lastName}` : 'Sales Team'}
                                </span>
                                <span className="text-slate-400 text-[10px]">Internal only</span>
                              </div>
                            </div>
                          </li>
                        );
                      }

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

                            {/* Meeting Link display */}
                            {activity.meetingLink && (
                              <div className="mt-3">
                                <a
                                  href={activity.meetingLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-bold hover:bg-purple-100 transition-colors"
                                >
                                  <Video className="w-3.5 h-3.5 text-purple-600" />
                                  <span>Open Saved Meeting Link</span>
                                  <ExternalLink className="w-3 h-3 text-purple-500" />
                                </a>
                              </div>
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
                );
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Reassign Lead Modal ─── */}
      <Modal isOpen={showAssignModal} onClose={() => setShowAssignModal(false)} title="Reassign Lead" maxWidth="max-w-md">
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <p className="text-sm text-gray-600">Select an authorized sales team member to assign responsibility for this lead:</p>
          {teamUsers.length === 0 ? (
            <div className="p-3 bg-amber-50 text-amber-800 rounded-lg border border-amber-200 text-xs">
              <p className="font-semibold">No Sales Representatives Available</p>
              <p className="mt-0.5">No team members have been granted Sales CRM access yet. A Super Admin can grant access in Sales CRM Settings &gt; Sales Team Access.</p>
            </div>
          ) : (
            <div>
              <label className={LABEL_CLS}>Sales Representative</label>
              <SearchableEmployeeSelect
                employees={teamUsers.map((u: any) => ({ ...u, employeeCode: u.email }))}
                value={assigneeId}
                onChange={setAssigneeId}
                placeholder="-- Unassigned --"
              />
            </div>
          )}
          <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
            <button type="button" onClick={() => setShowAssignModal(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
              {submitting ? 'Reassigning...' : 'Save Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Schedule Meeting Modal ─── */}
      <Modal isOpen={showMeetingModal} onClose={() => setShowMeetingModal(false)} title="Schedule Meeting with Client" maxWidth="max-w-lg">
        <form onSubmit={handleMeetingSubmit} className="space-y-4">
          {/* Online vs Offline Meeting Mode Toggle */}
          <div>
            <label className={LABEL_CLS}>Meeting Mode</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMeetingMode('VIRTUAL');
                  if (!meetingData.location || meetingData.location.includes('GPS')) {
                    setMeetingData(prev => ({ ...prev, location: 'Google Meet' }));
                  }
                }}
                className={`flex items-center justify-center gap-2 py-2 rounded-md text-xs font-semibold transition-all ${
                  meetingMode === 'VIRTUAL'
                    ? 'bg-white text-purple-700 shadow-xs border border-purple-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Online / Virtual Meeting</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMeetingMode('PHYSICAL');
                  if (meetingData.location === 'Google Meet') {
                    setMeetingData(prev => ({ ...prev, location: lead?.billingAddress || lead?.deliveryAddress || '' }));
                  }
                }}
                className={`flex items-center justify-center gap-2 py-2 rounded-md text-xs font-semibold transition-all ${
                  meetingMode === 'PHYSICAL'
                    ? 'bg-white text-emerald-700 shadow-xs border border-emerald-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Offline / On-Site Meeting</span>
              </button>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Meeting Title / Subject *</label>
            <input 
              type="text" 
              required 
              placeholder={meetingMode === 'VIRTUAL' ? "e.g. Solar System Proposal Review via Google Meet" : "e.g. Rooftop Inspection & Technical Feasibility Meeting"}
              value={meetingData.subject} 
              onChange={e => setMeetingData({ ...meetingData, subject: e.target.value })} 
              className={INPUT_CLS} 
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Date & Time *</label>
              <input 
                type="datetime-local" 
                required 
                value={meetingData.date}
                onChange={e => setMeetingData({ ...meetingData, date: e.target.value })} 
                className={INPUT_CLS} 
              />
            </div>
            <div>
              <label className={LABEL_CLS}>{meetingMode === 'VIRTUAL' ? 'Platform' : 'Venue / Site Address'}</label>
              <input 
                type="text" 
                placeholder={meetingMode === 'VIRTUAL' ? "Google Meet, Zoom, MS Teams..." : "Client Site Address, Office..."}
                value={meetingData.location} 
                onChange={e => setMeetingData({ ...meetingData, location: e.target.value })} 
                className={INPUT_CLS} 
              />
            </div>
          </div>

          {meetingMode === 'VIRTUAL' ? (
            <div>
              <label className={LABEL_CLS}>Meeting Link (Google Meet / Zoom URL)</label>
              <div className="relative">
                <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="meet.google.com/abc-defg-hij or zoom.us/j/123456"
                  value={meetingData.meetingLink}
                  onChange={e => setMeetingData({ ...meetingData, meetingLink: e.target.value })} 
                  className={INPUT_CLS + ' pl-9'} 
                />
              </div>
              <p className="text-[11px] text-gray-500 mt-1">Users can click directly on this link from the Lead Timeline to join.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className={LABEL_CLS}>Meeting Location / Google Maps Pin</label>
                <button
                  type="button"
                  onClick={handleMeetingGpsCapture}
                  disabled={capturingMeetingGps}
                  className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-md transition-colors font-medium cursor-pointer"
                >
                  <Navigation className={`w-3 h-3 ${capturingMeetingGps ? 'animate-spin' : ''}`} />
                  {capturingMeetingGps ? 'Locating...' : '📍 Use Current GPS Location'}
                </button>
              </div>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="Google Maps link or paste coordinates (e.g. 26.9124, 75.7873)"
                  value={meetingData.meetingLink}
                  onChange={e => setMeetingData({ ...meetingData, meetingLink: e.target.value })} 
                  className={INPUT_CLS + ' pl-9'} 
                />
              </div>
              {meetingData.meetingLink && (
                <div className="flex items-center gap-2 mt-1">
                  <a 
                    href={meetingData.meetingLink.startsWith('http') ? meetingData.meetingLink : `https://${meetingData.meetingLink}`} 
                    target="_blank" 
                    rel="noreferrer"
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Preview location in Google Maps
                  </a>
                </div>
              )}
            </div>
          )}

          <div>
            <label className={LABEL_CLS}>Agenda / Discussion Notes</label>
            <textarea 
              rows={3} 
              placeholder="Key discussion points, agenda, site notes, materials to show..."
              value={meetingData.description} 
              onChange={e => setMeetingData({ ...meetingData, description: e.target.value })}
              className={INPUT_CLS + ' resize-none'} 
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowMeetingModal(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={submitting} className={`px-4 py-2 text-white rounded-lg text-sm font-semibold flex items-center gap-2 ${
              meetingMode === 'VIRTUAL' ? 'bg-purple-600 hover:bg-purple-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}>
              {meetingMode === 'VIRTUAL' ? <Video className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
              {submitting ? 'Saving...' : (meetingMode === 'VIRTUAL' ? 'Schedule Online Meeting' : 'Schedule Offline Meeting')}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Delete Lead Confirmation Modal ─── */}
      <Modal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)} title="Delete Lead" maxWidth="max-w-md">
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-red-50 text-red-700 rounded-lg border border-red-200">
            <Trash2 className="w-5 h-5 flex-shrink-0 text-red-600" />
            <div className="text-sm">
              <p className="font-semibold">Are you sure you want to delete this lead?</p>
              <p className="text-xs text-red-600 mt-0.5">This will permanently delete this opportunity along with all its recorded activities and quotations. This action cannot be undone.</p>
            </div>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1">
            <p><span className="font-semibold text-slate-700">Lead:</span> {lead?.title}</p>
            <p><span className="font-semibold text-slate-700">Client:</span> {lead?.clientName || lead?.contact?.firstName || 'Valued Client'}</p>
            {lead?.firmName && <p><span className="font-semibold text-slate-700">Firm:</span> {lead?.firmName}</p>}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button 
              type="button" 
              onClick={() => setShowDeleteModal(false)} 
              className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button 
              type="button" 
              disabled={deleting}
              onClick={handleDeleteLead}
              className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold hover:bg-rose-700 flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? 'Deleting...' : 'Yes, Delete Lead'}
            </button>
          </div>
        </div>
      </Modal>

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
            <label className={LABEL_CLS}>Meeting Link (Optional URL)</label>
            <input type="text" placeholder="meet.google.com/..."
              value={activityData.meetingLink} onChange={e => setActivityData({ ...activityData, meetingLink: e.target.value })} className={INPUT_CLS} />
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
              className="px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-60 shadow-sm">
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

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-3">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">Client & Firm Details</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Client Name</label>
                <input type="text" value={editData.clientName || ''}
                  onChange={e => setEditData({ ...editData, clientName: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Firm / Company Name</label>
                <input type="text" value={editData.firmName || ''}
                  onChange={e => setEditData({ ...editData, firmName: e.target.value })} className={INPUT_CLS} />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>GST Number (GSTIN)</label>
              <input type="text" value={editData.gstNumber || ''}
                onChange={e => setEditData({ ...editData, gstNumber: e.target.value.toUpperCase() })} className={`${INPUT_CLS} uppercase font-mono`} />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-3">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">Addresses & Site Geolocation</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Billing Address</label>
                <textarea rows={2} value={editData.billingAddress || ''}
                  onChange={e => setEditData({ ...editData, billingAddress: e.target.value })} className={`${INPUT_CLS} resize-none`} />
              </div>
              <div>
                <label className={LABEL_CLS}>Delivery / Site Address</label>
                <textarea rows={2} value={editData.deliveryAddress || ''}
                  onChange={e => setEditData({ ...editData, deliveryAddress: e.target.value })} className={`${INPUT_CLS} resize-none`} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Site Latitude</label>
                <input type="number" step="any" value={editData.siteLatitude || ''}
                  onChange={e => setEditData({ ...editData, siteLatitude: e.target.value })} className={`${INPUT_CLS} font-mono`} />
              </div>
              <div>
                <label className={LABEL_CLS}>Site Longitude</label>
                <input type="number" step="any" value={editData.siteLongitude || ''}
                  onChange={e => setEditData({ ...editData, siteLongitude: e.target.value })} className={`${INPUT_CLS} font-mono`} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={LABEL_CLS}>Status</label>
              <select value={editData.status || ''} onChange={e => setEditData({ ...editData, status: e.target.value })} className={INPUT_CLS}>
                <option value="OPEN">Open</option>
                <option value="WON">Won</option>
                <option value="LOST">Lost</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="DISQUALIFIED">Disqualified</option>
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
              <label className={LABEL_CLS}>Lead Source</label>
              <select value={editData.source || ''} onChange={e => setEditData({ ...editData, source: e.target.value })} className={INPUT_CLS}>
                <option value="REFERRAL">Referral</option>
                <option value="ONLINE">Online / Website</option>
                <option value="WALK_IN">Walk In</option>
                <option value="COLD_CALL">Cold Call</option>
                <option value="SOCIAL_MEDIA">Social Media</option>
                <option value="OTHER">Other</option>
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
              className="px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-60 shadow-sm">
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Create Quotation / Proforma Invoice Modal ─── */}
      <Modal isOpen={showQuotationModal} onClose={() => setShowQuotationModal(false)} title="Create Quotation / Proforma Invoice" maxWidth="max-w-5xl">
        <form onSubmit={handleQuotationSubmit} className="space-y-5">
          {!config?.quotationTemplates?.length && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-800">
              ⚠️ No quotation templates found. Please go to <Link to="/sales/settings" className="font-semibold underline">Sales Settings</Link> and ensure templates are configured.
            </div>
          )}

          {/* Top Row: Template, Voucher No., Dates */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Document & Voucher Reference
              </h3>
              {config?.companies && config.companies.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-text-muted font-medium whitespace-nowrap">Issuing Company:</span>
                  <select
                    value={quotationData.companyId || ''}
                    onChange={e => {
                      const compId = e.target.value;
                      const selectedComp = config.companies.find((c: any) => c.id === compId);
                      setQuotationData({
                        ...quotationData,
                        companyId: compId,
                        termsConditions: selectedComp?.defaultTerms || quotationData.termsConditions
                      });
                    }}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-border bg-white text-text-main focus:ring-1 focus:ring-primary shadow-xs"
                  >
                    <option value="">Default (Global Settings Fallback)</option>
                    {config.companies.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.id === config?.userCompany?.id ? '★ (Your Assigned Company)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                <label className={LABEL_CLS}>Voucher / Quote No. *</label>
                <input type="text" required value={quotationData.voucherNumber}
                  onChange={e => setQuotationData({ ...quotationData, voucherNumber: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Invoice Date *</label>
                <input type="date" required value={quotationData.date}
                  onChange={e => setQuotationData({ ...quotationData, date: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Valid Until *</label>
                <input type="date" required value={quotationData.validUntil}
                  onChange={e => setQuotationData({ ...quotationData, validUntil: e.target.value })} className={INPUT_CLS} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <label className={LABEL_CLS}>Buyer's Ref / Order No.</label>
                <input type="text" placeholder="e.g. SO/26-27/6984" value={quotationData.buyersOrderNo}
                  onChange={e => setQuotationData({ ...quotationData, buyersOrderNo: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Payment Mode / Terms</label>
                <input type="text" placeholder="e.g. Ravi Ji Xwatt / 50% Advance" value={quotationData.paymentTerms}
                  onChange={e => setQuotationData({ ...quotationData, paymentTerms: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Dispatched Through</label>
                <input type="text" placeholder="e.g. By Road / Transport" value={quotationData.dispatchedThrough}
                  onChange={e => setQuotationData({ ...quotationData, dispatchedThrough: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                {(() => {
                  const targetState = quotationData.consigneeState || quotationData.buyerState;
                  const isNorthern = isNorthernState(targetState);
                  const distList = getDistrictsForState(targetState);
                  const distOptions = distList.map(d => ({ value: d, label: d }));

                  return (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className={LABEL_CLS}>Destination</label>
                        {isNorthern && (
                          <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            {distList.length} Districts
                          </span>
                        )}
                      </div>
                      {isNorthern ? (
                        <SearchableDropdown
                          options={distOptions}
                          value={quotationData.destination}
                          onChange={val => setQuotationData({ ...quotationData, destination: val })}
                          placeholder="Select Destination District..."
                        />
                      ) : (
                        <input
                          type="text"
                          placeholder="e.g. Nawalgarh / Jaipur"
                          value={quotationData.destination}
                          onChange={e => setQuotationData({ ...quotationData, destination: e.target.value })}
                          className={INPUT_CLS}
                        />
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Consignee (Ship to) & Buyer (Bill to) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Consignee */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-emerald-600" />
                  Consignee (Ship To)
                </h3>
              </div>
              <div>
                <label className={LABEL_CLS}>Consignee Name / Firm</label>
                <input type="text" placeholder="Firm or Client Name" value={quotationData.consigneeName}
                  onChange={e => setQuotationData({ ...quotationData, consigneeName: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Delivery Address</label>
                <textarea rows={2} placeholder="Complete site / delivery address" value={quotationData.consigneeAddress}
                  onChange={e => setQuotationData({ ...quotationData, consigneeAddress: e.target.value })} className={INPUT_CLS + ' resize-none'} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={LABEL_CLS}>GSTIN / UIN</label>
                  <input type="text" placeholder="08FHMPK7005P1ZO" value={quotationData.consigneeGst}
                    onChange={e => setQuotationData({ ...quotationData, consigneeGst: e.target.value })} className={INPUT_CLS} />
                </div>
                <div>
                  <label className={LABEL_CLS}>State & Code</label>
                  <div className="flex gap-1.5 items-center">
                    <div className="flex-1">
                      <SearchableDropdown
                        options={INDIAN_STATES.map(s => ({ value: s.name, label: `${s.name} (${s.code})` }))}
                        value={quotationData.consigneeState}
                        onChange={val => {
                          const norm = normalizeStateName(val);
                          setQuotationData(prev => ({
                            ...prev,
                            consigneeState: norm ? norm.name : val,
                            consigneeStateCode: norm ? norm.code : prev.consigneeStateCode
                          }));
                        }}
                        placeholder="Select State..."
                      />
                    </div>
                    <input
                      type="text"
                      readOnly
                      value={quotationData.consigneeStateCode}
                      className="w-12 text-center bg-slate-100 border border-slate-300 rounded-lg px-1.5 py-2 text-xs font-mono font-bold text-slate-700"
                      placeholder="08"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Buyer */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  Buyer (Bill To)
                </h3>
                <button
                  type="button"
                  onClick={() => setQuotationData(prev => ({
                    ...prev,
                    buyerName: prev.consigneeName,
                    buyerAddress: prev.consigneeAddress,
                    buyerGst: prev.consigneeGst,
                    buyerState: prev.consigneeState,
                    buyerStateCode: prev.consigneeStateCode
                  }))}
                  className="text-[11px] text-indigo-600 hover:text-indigo-700 font-semibold"
                >
                  Copy Consignee
                </button>
              </div>
              <div>
                <label className={LABEL_CLS}>Buyer Name / Firm</label>
                <input type="text" placeholder="Firm or Client Name" value={quotationData.buyerName}
                  onChange={e => setQuotationData({ ...quotationData, buyerName: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className={LABEL_CLS}>Billing Address</label>
                <textarea rows={2} placeholder="Complete billing address" value={quotationData.buyerAddress}
                  onChange={e => setQuotationData({ ...quotationData, buyerAddress: e.target.value })} className={INPUT_CLS + ' resize-none'} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={LABEL_CLS}>GSTIN / UIN</label>
                  <input type="text" placeholder="08FHMPK7005P1ZO" value={quotationData.buyerGst}
                    onChange={e => setQuotationData({ ...quotationData, buyerGst: e.target.value })} className={INPUT_CLS} />
                </div>
                <div>
                  <label className={LABEL_CLS}>State & Code</label>
                  <div className="flex gap-1.5 items-center">
                    <div className="flex-1">
                      <SearchableDropdown
                        options={INDIAN_STATES.map(s => ({ value: s.name, label: `${s.name} (${s.code})` }))}
                        value={quotationData.buyerState}
                        onChange={val => {
                          const norm = normalizeStateName(val);
                          setQuotationData(prev => ({
                            ...prev,
                            buyerState: norm ? norm.name : val,
                            buyerStateCode: norm ? norm.code : prev.buyerStateCode
                          }));
                        }}
                        placeholder="Select State..."
                      />
                    </div>
                    <input
                      type="text"
                      readOnly
                      value={quotationData.buyerStateCode}
                      className="w-12 text-center bg-slate-100 border border-slate-300 rounded-lg px-1.5 py-2 text-xs font-mono font-bold text-slate-700"
                      placeholder="08"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Line Items with Item Selector */}
          <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amber-600" />
                  Line Items & Products Selection
                </h3>
                <p className="text-[11px] text-slate-500">
                  Select products directly from your catalog or enter custom line items with HSN/SAC codes.
                </p>
              </div>
              <button type="button" onClick={addLineItem}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-bold transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Line Item
              </button>
            </div>

            <div className="space-y-3">
              {quotationData.lineItems.map((item, i) => (
                <div key={i} className="p-3 bg-slate-50/70 border border-slate-200 rounded-lg space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    {/* Item Selector */}
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                        Select Item from Catalog
                      </label>
                      <select
                        value={item.productId || ''}
                        onChange={e => handleProductSelect(i, e.target.value)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white font-medium'}
                      >
                        <option value="">-- Choose Product / Material --</option>
                        {products.map((p: any) => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.itemCode ? `[${p.itemCode}]` : ''} - ₹{p.sellingRate}/{p.unit || 'Nos'} ({p.gstPercentage}% GST)
                          </option>
                        ))}
                        <option value="CUSTOM">✏️ Manual / Custom Item Entry</option>
                      </select>
                    </div>

                    {/* Description */}
                    <div className="sm:col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                        Description of Goods *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 3.6KWP - GTI - 1PH - Xwatt"
                        value={item.description}
                        onChange={e => updateLineItem(i, 'description', e.target.value)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white'}
                      />
                    </div>

                    {/* HSN/SAC */}
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                        HSN / SAC
                      </label>
                      <input
                        type="text"
                        placeholder="85044090"
                        value={item.hsnSacCode}
                        onChange={e => updateLineItem(i, 'hsnSacCode', e.target.value)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white'}
                      />
                    </div>
                  </div>

                  {/* Quantity, Unit, Rate, Disc %, GST %, Line Total */}
                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Quantity</label>
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        value={item.quantity}
                        onChange={e => updateLineItem(i, 'quantity', parseFloat(e.target.value) || 0)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white text-right font-medium'}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Unit (per)</label>
                      <input
                        type="text"
                        placeholder="Nos / Mtr / Set"
                        value={item.unit}
                        onChange={e => updateLineItem(i, 'unit', e.target.value)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white'}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Rate (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.unitRate}
                        onChange={e => updateLineItem(i, 'unitRate', parseFloat(e.target.value) || 0)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white text-right font-medium'}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Disc. %</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={item.discountPercentage}
                        onChange={e => updateLineItem(i, 'discountPercentage', parseFloat(e.target.value) || 0)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white text-right'}
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">GST %</label>
                      <select
                        value={item.taxPercentage}
                        onChange={e => updateLineItem(i, 'taxPercentage', parseFloat(e.target.value) || 0)}
                        className={INPUT_CLS + ' text-xs py-1.5 bg-white'}
                      >
                        <option value={0}>0%</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                        <option value={28}>28%</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2 text-right">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Amount (₹)</label>
                      <p className="text-sm font-bold text-slate-900 pt-1">
                        ₹{calcLineTotal(item).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </p>
                    </div>

                    <div className="sm:col-span-1 text-right pt-4">
                      {quotationData.lineItems.length > 1 && (
                        <button type="button" onClick={() => removeLineItem(i)}
                          className="p-1.5 text-slate-400 hover:text-red-500 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Calculations & Totals Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pt-3 border-t border-slate-200">
              <div className="text-xs text-slate-500">
                <span>Tax Breakdown: </span>
                <span className="font-semibold text-slate-700">
                  CGST: ₹{(totalTaxAmount / 2).toLocaleString('en-IN', { maximumFractionDigits: 2 })} + SGST: ₹{(totalTaxAmount / 2).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="bg-slate-900 text-white rounded-xl px-5 py-3 text-right">
                <p className="text-xs text-slate-300 uppercase tracking-wider font-semibold">Total Payable (incl. GST)</p>
                <p className="text-xl font-extrabold tracking-tight">₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
              </div>
            </div>
          </div>

          {/* Terms & Conditions (from Settings) & Client Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-border pt-4">
            <div>
              <label className={LABEL_CLS}>Client Notes</label>
              <textarea rows={3} placeholder="Notes visible to the client on the quotation..." value={quotationData.clientNotes}
                onChange={e => setQuotationData({ ...quotationData, clientNotes: e.target.value })}
                className={INPUT_CLS + ' resize-none text-xs'} />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={LABEL_CLS}>Terms & Conditions</label>
                <span className="text-[11px] text-slate-400 font-medium">(Pre-filled from Settings)</span>
              </div>
              <textarea rows={3} value={quotationData.termsConditions}
                onChange={e => setQuotationData({ ...quotationData, termsConditions: e.target.value })}
                className={INPUT_CLS + ' resize-none text-xs'} />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowQuotationModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">Cancel</button>
            <button type="submit" disabled={submitting}
              className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-60 shadow-sm flex items-center gap-2">
              <FileText className="w-4 h-4" />
              {submitting ? 'Generating Quotation...' : 'Create Quotation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── Add Internal Note Modal ─── */}
      <Modal isOpen={showNoteModal} onClose={() => setShowNoteModal(false)} title="Add Internal Note" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); handleAddNote(modalNoteText, true); }} className="space-y-4">
          <p className="text-xs text-slate-500">Record discussion notes, requirement updates, or observations for this lead:</p>
          <div>
            <textarea
              rows={4}
              required
              value={modalNoteText}
              onChange={(e) => setModalNoteText(e.target.value)}
              placeholder="Type internal note..."
              className={INPUT_CLS}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowNoteModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-medium">Cancel</button>
            <button type="submit" disabled={submittingNote || !modalNoteText.trim()} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5" />
              {submittingNote ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
