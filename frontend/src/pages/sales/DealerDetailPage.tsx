import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Phone,
  Mail,
  FileText,
  CalendarPlus,
  Navigation,
  Clock,
  ThumbsUp,
  ThumbsDown,
  Minus,
  ExternalLink,
  Copy,
  Check,
  Edit2,
  Trash2,
  Camera,
  CreditCard,
  UserCheck,
  Calendar,
  IndianRupee,
  Compass,
  AlertCircle,
  MessageCircle,
  ChevronRight,
  X,
  Loader2
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { getImageUrl } from '../../utils/image';
import { INDIAN_STATES, getDistrictsForState } from '../../utils/indiaGeo';

interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  crmRole?: string;
}

interface DealerMeeting {
  id: string;
  scheduledDate: string;
  scheduledTime: string;
  agenda: string;
  remarks?: string | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'RESCHEDULED' | 'CANCELLED';
  completedAt?: string | null;
  completionLatitude?: number | null;
  completionLongitude?: number | null;
  completionAccuracy?: number | null;
  googleMapsLink?: string | null;
  meetingNotes?: string | null;
  outcome?: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | string | null;
  followUpDate?: string | null;
  followUpType?: string | null;
  followUpNotes?: string | null;
  followUpCompleted?: boolean;
  assignedTo?: { id: string; firstName: string; lastName: string };
  scheduledBy?: { id: string; firstName: string; lastName: string };
  createdAt: string;
}

interface DealerQuotation {
  id: string;
  quotationNumber: string;
  grandTotal: number;
  status: string;
  createdAt: string;
}

interface DealerDetail {
  id: string;
  name: string;
  contactPerson?: string | null;
  phone: string;
  altPhone?: string | null;
  email?: string | null;
  gstin?: string | null;
  address?: string | null;
  state: string;
  district: string;
  area?: string | null;
  pincode?: string | null;
  category?: string | null;
  isActive: boolean;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationAccuracy?: number | null;
  locationTag?: 'ORIGINAL' | 'OTHER' | string | null;
  locationAddress?: string | null;
  visitingCardUrl?: string | null;
  shopPhotoUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  createdById?: string;
  createdBy?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    crmRole?: string;
    employee?: {
      designation?: { name?: string };
    };
  };
  assignedTo?: UserSummary | null;
  gm?: UserSummary | null;
  rm?: UserSummary | null;
  sm?: UserSummary | null;
  coordinator?: UserSummary | null;
  asm?: UserSummary | null;
  meetings: DealerMeeting[];
  quotations: DealerQuotation[];
}

export default function DealerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : false;

  const [dealer, setDealer] = useState<DealerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'meetings' | 'quotations'>('overview');
  const [meetingFilterStatus, setMeetingFilterStatus] = useState<'ALL' | 'COMPLETED' | 'SCHEDULED' | 'CANCELLED'>('ALL');
  const [copiedGstin, setCopiedGstin] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [crmRoles, setCrmRoles] = useState<any[]>([]);

  useEffect(() => {
    api.get('/sales/roles')
      .then((res) => {
        if (res.data && Array.isArray(res.data)) {
          setCrmRoles(res.data);
        }
      })
      .catch((err) => {
        console.error('Failed to load CRM roles:', err);
      });
  }, []);

  const effectiveRoles = useMemo(() => {
    if (crmRoles && crmRoles.length > 0) {
      return [...crmRoles].sort((a, b) => (a.level || 0) - (b.level || 0));
    }
    return [
      { code: 'GM', name: 'General Manager', level: 1 },
      { code: 'RM', name: 'Regional Manager', level: 2 },
      { code: 'COORDINATOR', name: 'Sales Coordinator', level: 3 },
      { code: 'SM', name: 'Sales Manager', level: 4 },
      { code: 'ASM', name: 'Area Sales Manager', level: 5 },
      { code: 'EXECUTIVE', name: 'Sales Executive', level: 6 }
    ];
  }, [crmRoles]);

  const lowestLevel = useMemo(() => {
    return effectiveRoles.length > 0 ? Math.max(...effectiveRoles.map((r) => r.level)) : 6;
  }, [effectiveRoles]);

  const viewerLevel = useMemo(() => {
    if (isAdmin) return 0;
    const roleCode = (user?.crmRole || '').toUpperCase();
    const matched = effectiveRoles.find((r) => r.code.toUpperCase() === roleCode);
    if (matched) return matched.level;
    return lowestLevel;
  }, [user, isAdmin, effectiveRoles, lowestLevel]);

  const isLowestLevelUser = !isAdmin && viewerLevel >= lowestLevel;

  const visibleHierarchyRoles = useMemo(() => {
    if (isLowestLevelUser) return [];
    return effectiveRoles.filter((r) => r.level > viewerLevel);
  }, [isLowestLevelUser, effectiveRoles, viewerLevel]);

  const fetchDealer = async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/sales/dealers/${id}`);
      setDealer(res.data);
    } catch (err: any) {
      console.error('Failed to load dealer details:', err);
      setError(err.response?.data?.message || 'Dealer not found or failed to load');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDealer();
  }, [id]);

  const handleCopyGstin = () => {
    if (dealer?.gstin) {
      navigator.clipboard.writeText(dealer.gstin);
      setCopiedGstin(true);
      setTimeout(() => setCopiedGstin(false), 2000);
    }
  };

  const handleDelete = async () => {
    if (!dealer) return;
    if (
      !window.confirm(
        `Are you sure you want to permanently delete "${dealer.name}"? This action cannot be undone.`
      )
    ) {
      return;
    }
    try {
      setIsDeleting(true);
      await api.delete(`/sales/dealers/${dealer.id}`);
      navigate('/sales/dealers');
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete dealer');
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        </div>
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
      </div>
    );
  }

  if (error || !dealer) {
    return (
      <div className="p-6 max-w-4xl mx-auto text-center py-16">
        <div className="w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center mb-4">
          <AlertCircle size={32} />
        </div>
        <h2 className="text-xl font-bold text-text-primary mb-2">Dealer Not Found</h2>
        <p className="text-sm text-text-muted mb-6">{error || 'The requested dealer record could not be found.'}</p>
        <Link
          to="/sales/dealers"
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl text-sm transition-colors"
        >
          <ArrowLeft size={16} />
          <span>Back to All Dealers</span>
        </Link>
      </div>
    );
  }

  const completedMeetings = dealer.meetings.filter((m) => m.status === 'COMPLETED');
  const scheduledMeetings = dealer.meetings.filter((m) => m.status === 'SCHEDULED');
  const filteredDealerMeetings = useMemo(() => {
    if (meetingFilterStatus === 'ALL') return dealer.meetings;
    return dealer.meetings.filter((m) => m.status === meetingFilterStatus);
  }, [dealer.meetings, meetingFilterStatus]);
  const totalQuotationValue = dealer.quotations.reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0);
  const isOriginalLocation = (dealer.locationTag || 'ORIGINAL').toUpperCase() === 'ORIGINAL';

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <Link to="/sales/dashboard" className="hover:text-primary-600 transition-colors">
          Sales CRM
        </Link>
        <ChevronRight size={13} className="text-slate-400" />
        <Link to="/sales/dealers" className="hover:text-primary-600 transition-colors">
          Dealers
        </Link>
        <ChevronRight size={13} className="text-slate-400" />
        <span className="font-semibold text-text-primary truncate max-w-xs">{dealer.name}</span>
      </div>

      {/* Hero Header Card */}
      <div className="bg-surface border border-border rounded-2xl p-5 sm:p-6 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary-500/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to="/sales/dealers"
                className="p-1.5 rounded-lg border border-border bg-slate-50 dark:bg-slate-800 text-text-secondary hover:text-primary-600 hover:bg-surface-hover transition-colors"
                title="Back to Dealers"
              >
                <ArrowLeft size={16} />
              </Link>

              <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {dealer.category || 'Solar Dealer'}
              </span>

              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${
                  dealer.isActive
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                }`}
              >
                {dealer.isActive ? 'Active' : 'Inactive'}
              </span>

              {isOriginalLocation ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300">
                  <Navigation size={11} />
                  <span>Original Site</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300">
                  <Compass size={11} />
                  <span>Somewhere Else / Remote</span>
                </span>
              )}
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
                {dealer.name}
              </h1>
              <div className="flex items-center gap-2 text-xs text-text-muted mt-1 flex-wrap">
                <MapPin size={13} className="text-primary-500" />
                <span>
                  {dealer.area ? `${dealer.area}, ` : ''}
                  {dealer.district}, {dealer.state}
                  {dealer.pincode ? ` — PIN: ${dealer.pincode}` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {dealer.phone && (
              <a
                href={`tel:${dealer.phone}`}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                title={`Call ${dealer.phone}`}
              >
                <Phone size={14} />
                <span>Call ({dealer.phone})</span>
              </a>
            )}

            {dealer.phone && (
              <a
                href={`https://wa.me/91${dealer.phone.replace(/[^0-9]/g, '').slice(-10)}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                title="Chat on WhatsApp"
              >
                <MessageCircle size={14} className="text-emerald-600" />
                <span>WhatsApp</span>
              </a>
            )}

            {dealer.latitude && dealer.longitude && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${dealer.latitude},${dealer.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                title="Open in Google Maps"
              >
                <Navigation size={14} className="text-sky-600" />
                <span>Directions</span>
              </a>
            )}

            <button
              onClick={() =>
                navigate(`/sales/meetings/schedule?dealerIds=${dealer.id}`, {
                  state: { dealers: [dealer] }
                })
              }
              className="px-3.5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-all"
            >
              <CalendarPlus size={14} />
              <span>Schedule Visit</span>
            </button>

            <button
              onClick={() => navigate(`/sales/quotations/new?dealerId=${dealer.id}`)}
              className="px-3.5 py-2 rounded-xl bg-surface border border-border hover:bg-surface-hover text-text-primary font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <FileText size={14} className="text-primary-500" />
              <span>Create Quote</span>
            </button>

            {(isAdmin || dealer.createdById === user?.id || dealer.createdBy?.id === user?.id) && (
              <button
                onClick={() => setShowEditModal(true)}
                className="px-3.5 py-2 rounded-xl bg-surface border border-border hover:bg-surface-hover text-amber-600 font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
                title="Edit Dealer Details"
              >
                <Edit2 size={14} />
                <span>Edit</span>
              </button>
            )}

            {isAdmin && (
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 hover:bg-rose-100 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                title="Delete Dealer (Admin only)"
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">Delete</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div 
          onClick={() => setActiveTab('meetings')}
          className="bg-surface border border-border rounded-xl p-4 shadow-2xs hover:border-primary-400 dark:hover:border-primary-600 transition-all cursor-pointer group"
          title="Click to view all visits for this dealer"
        >
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold group-hover:text-primary-600 transition-colors">Total Visits Logged</span>
            <Calendar size={16} className="text-primary-500" />
          </div>
          <div className="text-2xl font-black text-text-primary group-hover:text-primary-600 transition-colors">{dealer.meetings.length}</div>
          <div className="text-[11px] text-text-muted mt-1 flex items-center justify-between">
            <div>
              <span className="text-emerald-600 font-semibold">{completedMeetings.length} Completed</span>
              {scheduledMeetings.length > 0 && <span> · {scheduledMeetings.length} Scheduled</span>}
            </div>
            <span className="text-[10px] text-primary-600 font-bold group-hover:translate-x-0.5 transition-transform hidden sm:inline">
              View →
            </span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Quotations</span>
            <FileText size={16} className="text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-text-primary">{dealer.quotations.length}</div>
          <div className="text-[11px] text-text-muted mt-1">
            {dealer.quotations.length > 0
              ? `${dealer.quotations.filter((q) => q.status === 'ACCEPTED').length} Accepted`
              : 'No quotes yet'}
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Quotation Pipeline</span>
            <IndianRupee size={16} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {new Intl.NumberFormat('en-IN', {
              style: 'currency',
              currency: 'INR',
              maximumFractionDigits: 0
            }).format(totalQuotationValue)}
          </div>
          <div className="text-[11px] text-text-muted mt-1">Gross quoted value</div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Assigned Executive</span>
            <UserCheck size={16} className="text-purple-500" />
          </div>
          <div className="text-base font-bold text-text-primary truncate">
            {dealer.assignedTo
              ? `${dealer.assignedTo.firstName} ${dealer.assignedTo.lastName}`
              : 'Unassigned'}
          </div>
          <div className="text-[11px] text-indigo-600 font-semibold mt-1">
            {dealer.assignedTo?.crmRole || (dealer.assignedTo ? 'Field Rep' : 'Needs assignment')}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border text-sm font-semibold gap-6">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 px-1 border-b-2 transition-all cursor-pointer ${
            activeTab === 'overview'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          {isLowestLevelUser ? 'Overview' : 'Overview & Hierarchy'}
        </button>
        <button
          onClick={() => setActiveTab('meetings')}
          className={`pb-3 px-1 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'meetings'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          <span>Visits / Meetings</span>
          <span className="text-xs px-2 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-text-secondary">
            {dealer.meetings.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('quotations')}
          className={`pb-3 px-1 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'quotations'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-text-muted hover:text-text-primary'
          }`}
        >
          <span>Quotations</span>
          <span className="text-xs px-2 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-text-secondary">
            {dealer.quotations.length}
          </span>
        </button>
      </div>

      {/* Tab 1: Overview & Hierarchy */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Details */}
            <div className="lg:col-span-2 space-y-6">
              {/* Business & Contact Card */}
              <div className="bg-surface border border-border rounded-xl p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 pb-3 border-b border-border">
                  <Building2 size={16} className="text-primary-500" />
                  <span>Business Identity & Contact Info</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-text-muted block mb-0.5">Contact Person</span>
                    <span className="font-semibold text-text-primary text-sm">
                      {dealer.contactPerson || '—'}
                    </span>
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Primary Phone</span>
                    {dealer.phone ? (
                      <a
                        href={`tel:${dealer.phone}`}
                        className="font-semibold text-primary-600 hover:underline flex items-center gap-1"
                      >
                        <Phone size={12} />
                        <span>{dealer.phone}</span>
                      </a>
                    ) : (
                      '—'
                    )}
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Alternate Phone</span>
                    <span className="font-medium text-text-primary">{dealer.altPhone || '—'}</span>
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Email Address</span>
                    {dealer.email ? (
                      <a
                        href={`mailto:${dealer.email}`}
                        className="font-medium text-primary-600 hover:underline flex items-center gap-1"
                      >
                        <Mail size={12} />
                        <span>{dealer.email}</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">GSTIN</span>
                    {dealer.gstin ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-border">
                          {dealer.gstin}
                        </span>
                        <button
                          onClick={handleCopyGstin}
                          className="p-1 rounded text-slate-400 hover:text-primary-600 transition-colors"
                          title="Copy GSTIN"
                        >
                          {copiedGstin ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400">No GSTIN provided</span>
                    )}
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Category</span>
                    <span className="font-medium text-text-primary">{dealer.category || 'Solar Dealer'}</span>
                  </div>
                </div>

                {dealer.notes && (
                  <div className="pt-3 border-t border-border">
                    <span className="text-text-muted text-xs block mb-1">Notes & Remarks</span>
                    <p className="text-xs text-text-secondary bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-border">
                      {dealer.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Location & GPS Geotag Card */}
              <div className="bg-surface border border-border rounded-xl p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-text-primary flex items-center justify-between pb-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <MapPin size={16} className="text-rose-500" />
                    <span>Location & Verified Geotag</span>
                  </div>
                  {dealer.latitude && dealer.longitude && (
                    <a
                      href={`https://www.google.com/maps?q=${dealer.latitude},${dealer.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary-600 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <span>Open Live Map</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="sm:col-span-2">
                    <span className="text-text-muted block mb-0.5">Full Registered Address</span>
                    <p className="font-medium text-text-primary text-xs leading-relaxed">
                      {dealer.address || dealer.locationAddress || `${dealer.area || ''}, ${dealer.district}, ${dealer.state} ${dealer.pincode || ''}`}
                    </p>
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">District & State</span>
                    <span className="font-semibold text-text-primary">
                      {dealer.district}, {dealer.state}
                    </span>
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Area / Tehsil</span>
                    <span className="font-medium text-text-primary">{dealer.area || '—'}</span>
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Postal PIN Code</span>
                    <span className="font-mono font-medium text-text-primary">{dealer.pincode || '—'}</span>
                  </div>

                  <div>
                    <span className="text-text-muted block mb-0.5">Location Tag</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                        isOriginalLocation
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {isOriginalLocation ? 'At Dealer Shop / Office (Original)' : 'Somewhere Else / Remote'}
                    </span>
                  </div>

                  {dealer.latitude && dealer.longitude && (
                    <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-border flex items-center justify-between flex-wrap gap-2">
                      <div className="text-xs font-mono">
                        <span className="text-slate-400">GPS: </span>
                        <strong className="text-text-primary">
                          {dealer.latitude.toFixed(6)}, {dealer.longitude.toFixed(6)}
                        </strong>
                        {dealer.locationAccuracy && (
                          <span className="text-slate-400 ml-2">
                            (±{dealer.locationAccuracy.toFixed(1)}m precision)
                          </span>
                        )}
                      </div>
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${dealer.latitude},${dealer.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded bg-primary-50 dark:bg-primary-950 text-primary-700 dark:text-primary-300 border border-primary-200 text-xs font-semibold hover:bg-primary-100 flex items-center gap-1 transition-colors"
                      >
                        <Navigation size={12} />
                        <span>Navigate There</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {/* Sales Hierarchy Chain (Hidden for lowest level; top-to-bottom only for managers) */}
              {!isLowestLevelUser && visibleHierarchyRoles.length > 0 && (
                <div className="bg-surface border border-border rounded-xl p-5 shadow-2xs space-y-4">
                  <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 pb-3 border-b border-border">
                    <UserCheck size={16} className="text-indigo-500" />
                    <span>Sales Hierarchy & Ownership</span>
                  </h3>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {visibleHierarchyRoles.map((r) => {
                        const code = r.code.toUpperCase();
                        let person: any = null;
                        let borderClass = 'border-border bg-slate-50/50 dark:bg-slate-800/40 text-text-muted';
                        let tagClass = 'text-text-muted';
                        let label = r.name;

                        if (code === 'GM') {
                          person = dealer.gm;
                          borderClass = 'border-purple-200 bg-purple-50/50 dark:bg-purple-950/20';
                          tagClass = 'text-purple-700 dark:text-purple-300';
                          label = `${r.name} (GM)`;
                        } else if (code === 'RM') {
                          person = dealer.rm;
                          borderClass = 'border-blue-200 bg-blue-50/50 dark:bg-blue-950/20';
                          tagClass = 'text-blue-700 dark:text-blue-300';
                          label = `${r.name} (RM)`;
                        } else if (code === 'COORDINATOR') {
                          person = dealer.coordinator;
                          borderClass = 'border-amber-200 bg-amber-50/50 dark:bg-amber-950/20';
                          tagClass = 'text-amber-700 dark:text-amber-300';
                          label = `${r.name} (Coordinator)`;
                        } else if (code === 'SM') {
                          person = dealer.sm;
                          borderClass = 'border-teal-200 bg-teal-50/50 dark:bg-teal-950/20';
                          tagClass = 'text-teal-700 dark:text-teal-300';
                          label = `${r.name} (SM)`;
                        } else if (code === 'ASM') {
                          person = dealer.asm;
                          borderClass = 'border-sky-200 bg-sky-50/50 dark:bg-sky-950/20';
                          tagClass = 'text-sky-700 dark:text-sky-300';
                          label = `${r.name} (ASM)`;
                        } else if (code === 'EXECUTIVE') {
                          person = dealer.assignedTo;
                          borderClass = 'border-indigo-200 bg-indigo-50/50 dark:bg-indigo-950/20';
                          tagClass = 'text-indigo-700 dark:text-indigo-300';
                          label = `Assigned Representative (${r.name})`;
                        } else {
                          borderClass = 'border-slate-200 bg-slate-50/50 dark:bg-slate-800/30';
                          tagClass = 'text-slate-700 dark:text-slate-300';
                          label = r.name;
                        }

                        return (
                          <div key={r.code} className={`p-3 rounded-xl border ${borderClass}`}>
                            <span className={`text-[10px] font-bold ${tagClass} uppercase tracking-wider block`}>
                              {label}
                            </span>
                            <div className="font-bold text-xs text-text-primary mt-1">
                              {person ? `${person.firstName || ''} ${person.lastName || ''}`.trim() : (code === 'EXECUTIVE' ? 'Unassigned' : '—')}
                            </div>
                            {person?.email && <div className="text-[10px] text-slate-500 truncate">{person.email}</div>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Visits & Field Audits Card */}
              <div className="bg-surface border border-border rounded-xl p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <Calendar size={16} className="text-primary-600" />
                    <h3 className="text-sm font-bold text-text-primary">
                      Visits & Field Logs ({dealer.meetings.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/sales/meetings/schedule?dealerIds=${dealer.id}`, {
                          state: { dealers: [dealer] }
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <CalendarPlus size={12} />
                      <span>Schedule</span>
                    </button>
                    {dealer.meetings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('meetings')}
                        className="px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-hover border border-border text-primary-600 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>View All ({dealer.meetings.length})</span>
                        <ChevronRight size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {dealer.meetings.length === 0 ? (
                  <div className="text-center py-6 text-text-muted text-xs space-y-1">
                    <p className="font-semibold text-text-primary">No Visits Logged Yet</p>
                    <p className="text-[11px]">Schedule a visit to record field discussions, outcomes, and GPS check-ins.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {dealer.meetings.slice(0, 3).map((m) => {
                      const isCompleted = m.status === 'COMPLETED';
                      const isScheduled = m.status === 'SCHEDULED';
                      const isCancelled = m.status === 'CANCELLED';

                      return (
                        <div
                          key={m.id}
                          className="p-3.5 bg-slate-50/60 dark:bg-slate-800/30 border border-border rounded-xl space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                  isCompleted
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : isScheduled
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : isCancelled
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {m.status}
                              </span>

                              {m.outcome && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                  {m.outcome}
                                </span>
                              )}

                              <span className="font-semibold text-text-primary">
                                {new Date(m.scheduledDate).toLocaleDateString('en-IN', {
                                  weekday: 'short',
                                  day: 'numeric',
                                  month: 'short'
                                })}{' '}
                                at {m.scheduledTime || 'TBD'}
                              </span>
                            </div>

                            {m.assignedTo && (
                              <span className="text-[11px] text-text-muted">
                                Rep: <strong className="text-text-primary">{m.assignedTo.firstName} {m.assignedTo.lastName}</strong>
                              </span>
                            )}
                          </div>

                          {m.agenda && (
                            <div className="text-text-secondary text-[11px]">
                              <strong>Agenda:</strong> {m.agenda}
                            </div>
                          )}

                          {m.meetingNotes && (
                            <div className="text-[11px] bg-white dark:bg-surface p-2 rounded-lg border border-border text-text-secondary">
                              <strong className="block text-text-primary text-[10px] uppercase font-bold mb-0.5">Discussion Notes:</strong>
                              <p className="whitespace-pre-wrap line-clamp-2">{m.meetingNotes}</p>
                            </div>
                          )}

                          {isCompleted && m.googleMapsLink && (
                            <div className="pt-1 flex justify-end">
                              <a
                                href={m.googleMapsLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary-600 hover:underline flex items-center gap-1 font-semibold text-[11px]"
                              >
                                <span>GPS Pin</span>
                                <ExternalLink size={10} />
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Col: Media & Meta */}
            <div className="space-y-6">
              {/* Media & Storefront Photos */}
              <div className="bg-surface border border-border rounded-xl p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2 pb-3 border-b border-border">
                  <Camera size={16} className="text-purple-500" />
                  <span>Storefront & Visiting Card</span>
                </h3>

                <div className="space-y-4">
                  {/* Visiting Card */}
                  <div>
                    <span className="text-xs font-semibold text-text-muted flex items-center gap-1 mb-2">
                      <CreditCard size={13} className="text-blue-500" />
                      <span>Visiting Card</span>
                    </span>
                    {dealer.visitingCardUrl ? (
                      <div
                        onClick={() =>
                          setPreviewImage({
                            url: getImageUrl(dealer.visitingCardUrl),
                            title: `${dealer.name} — Visiting Card`
                          })
                        }
                        className="group relative rounded-xl overflow-hidden border border-border bg-slate-100 dark:bg-slate-800 cursor-pointer aspect-video flex items-center justify-center hover:opacity-95 transition-opacity"
                      >
                        <img
                          src={getImageUrl(dealer.visitingCardUrl)}
                          alt="Visiting Card"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition-opacity gap-1">
                          <ExternalLink size={14} />
                          <span>Click to Enlarge</span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-800/20 p-6 text-center text-xs text-slate-400">
                        No visiting card uploaded
                      </div>
                    )}
                  </div>

                  {/* Shop Photo */}
                  <div>
                    <span className="text-xs font-semibold text-text-muted flex items-center gap-1 mb-2">
                      <Building2 size={13} className="text-purple-500" />
                      <span>Store / Shop Photo</span>
                    </span>
                    {dealer.shopPhotoUrl ? (
                      <div
                        onClick={() =>
                          setPreviewImage({
                            url: getImageUrl(dealer.shopPhotoUrl),
                            title: `${dealer.name} — Shop Photo`
                          })
                        }
                        className="group relative rounded-xl overflow-hidden border border-border bg-slate-100 dark:bg-slate-800 cursor-pointer aspect-video flex items-center justify-center hover:opacity-95 transition-opacity"
                      >
                        <img
                          src={getImageUrl(dealer.shopPhotoUrl)}
                          alt="Shop Photo"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition-opacity gap-1">
                          <ExternalLink size={14} />
                          <span>Click to Enlarge</span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-800/20 p-6 text-center text-xs text-slate-400">
                        No shop photo uploaded
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Audit Card */}
              <div className="bg-surface border border-border rounded-xl p-5 shadow-2xs space-y-3 text-xs">
                <h3 className="font-bold text-text-primary pb-2 border-b border-border">
                  Audit & Record Info
                </h3>

                <div>
                  <span className="text-text-muted block">Created By</span>
                  <span className="font-semibold text-text-primary">
                    {dealer.createdBy
                      ? `${dealer.createdBy.firstName} ${dealer.createdBy.lastName}`
                      : 'System / Import'}
                  </span>
                  {dealer.createdBy?.employee?.designation?.name && (
                    <span className="text-[10px] text-slate-400 block">
                      {dealer.createdBy.employee.designation.name}
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-text-muted block">Added On</span>
                  <span className="font-medium text-text-primary">
                    {new Date(dealer.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>

                <div>
                  <span className="text-text-muted block">Last Updated</span>
                  <span className="font-medium text-text-primary">
                    {new Date(dealer.updatedAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Visits / Meetings */}
      {activeTab === 'meetings' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border">
            <div>
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span>All Visits & Field Logs</span>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300">
                  {dealer.meetings.length}
                </span>
              </h3>
              <p className="text-xs text-text-muted mt-0.5">
                Complete record of sales representative visits, agendas, discussion notes, and GPS check-ins for {dealer.name}.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to={`/sales/meetings?dealerId=${dealer.id}&view=all`}
                className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs font-semibold text-text-primary flex items-center gap-1.5 transition-colors"
                title="View in full Field Visits CRM"
              >
                <ExternalLink size={12} />
                <span>Open in Visits CRM</span>
              </Link>
              <button
                type="button"
                onClick={() =>
                  navigate(`/sales/meetings/schedule?dealerIds=${dealer.id}`, {
                    state: { dealers: [dealer] }
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CalendarPlus size={13} />
                <span>Schedule New Visit</span>
              </button>
            </div>
          </div>

          {/* Sub-filter tabs */}
          {dealer.meetings.length > 0 && (
            <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-border overflow-x-auto">
              {[
                { id: 'ALL', label: 'All Visits', count: dealer.meetings.length },
                { id: 'COMPLETED', label: 'Completed', count: completedMeetings.length, badgeClass: 'bg-emerald-100 text-emerald-800' },
                { id: 'SCHEDULED', label: 'Scheduled / Pending', count: scheduledMeetings.length, badgeClass: 'bg-blue-100 text-blue-800' },
                { id: 'CANCELLED', label: 'Cancelled', count: dealer.meetings.filter(m => m.status === 'CANCELLED').length, badgeClass: 'bg-rose-100 text-rose-800' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMeetingFilterStatus(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    meetingFilterStatus === tab.id
                      ? 'bg-surface-card text-text-primary shadow-2xs border border-border'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    meetingFilterStatus === tab.id ? 'bg-primary-100 text-primary-700' : 'bg-surface border border-border text-text-muted'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>
          )}

          {dealer.meetings.length === 0 ? (
            <div className="bg-surface border border-border rounded-xl p-12 text-center">
              <Clock size={32} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-bold text-text-primary">No Visits Logged Yet</p>
              <p className="text-xs text-text-muted mt-1">Schedule a visit to start logging notes and GPS check-ins.</p>
            </div>
          ) : filteredDealerMeetings.length === 0 ? (
            <div className="bg-surface border border-border rounded-xl p-8 text-center text-xs text-text-muted">
              <p className="font-semibold text-text-primary">No {meetingFilterStatus.toLowerCase()} visits found</p>
              <button
                type="button"
                onClick={() => setMeetingFilterStatus('ALL')}
                className="mt-2 text-primary-600 hover:underline font-bold"
              >
                Show All Visits
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDealerMeetings.map((m) => {
                const isCompleted = m.status === 'COMPLETED';
                const isScheduled = m.status === 'SCHEDULED';
                const isCancelled = m.status === 'CANCELLED';

                return (
                  <div
                    key={m.id}
                    className="bg-surface border border-border rounded-xl p-4 sm:p-5 shadow-2xs space-y-3 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
                            isCompleted
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isScheduled
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : isCancelled
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {m.status}
                        </span>

                        {m.outcome && (
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-md flex items-center gap-1 ${
                              m.outcome === 'POSITIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : m.outcome === 'NEGATIVE'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {m.outcome === 'POSITIVE' ? (
                              <ThumbsUp size={11} />
                            ) : m.outcome === 'NEGATIVE' ? (
                              <ThumbsDown size={11} />
                            ) : (
                              <Minus size={11} />
                            )}
                            <span>{m.outcome}</span>
                          </span>
                        )}

                        <span className="text-xs font-semibold text-text-primary">
                          {new Date(m.scheduledDate).toLocaleDateString('en-IN', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}{' '}
                          at {m.scheduledTime || 'TBD'}
                        </span>
                      </div>

                      {m.assignedTo && (
                        <div className="text-xs text-text-muted flex items-center gap-1">
                          <span>Representative:</span>
                          <strong className="text-text-primary font-semibold">
                            {m.assignedTo.firstName} {m.assignedTo.lastName}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-text-secondary">
                      <strong className="text-text-primary">Agenda: </strong>
                      <span>{m.agenda}</span>
                    </div>

                    {m.meetingNotes && (
                      <div className="text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-border space-y-1">
                        <strong className="text-text-primary block font-semibold">Meeting Notes & Discussion:</strong>
                        <p className="text-text-secondary whitespace-pre-wrap">{m.meetingNotes}</p>
                      </div>
                    )}

                    {/* Geotag & Completion Coordinates */}
                    {isCompleted && (m.completionLatitude || m.googleMapsLink) && (
                      <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-text-muted flex-wrap gap-2">
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          <Navigation size={12} className="text-emerald-500" />
                          <span>
                            Checked-in at {m.completionLatitude?.toFixed(5)}, {m.completionLongitude?.toFixed(5)}
                            {m.completionAccuracy ? ` (±${m.completionAccuracy.toFixed(1)}m)` : ''}
                          </span>
                        </div>
                        {m.googleMapsLink && (
                          <a
                            href={m.googleMapsLink}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary-600 hover:underline flex items-center gap-1 font-semibold text-[11px]"
                          >
                            <span>View Location Pin</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Quotations */}
      {activeTab === 'quotations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-text-primary">
              All Quotations ({dealer.quotations.length})
            </h3>
            <button
              onClick={() => navigate(`/sales/quotations/new?dealerId=${dealer.id}`)}
              className="px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <FileText size={13} />
              <span>Create New Quotation</span>
            </button>
          </div>

          {dealer.quotations.length === 0 ? (
            <div className="bg-surface border border-border rounded-xl p-12 text-center">
              <FileText size={32} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-bold text-text-primary">No Quotations Generated Yet</p>
              <p className="text-xs text-text-muted mt-1">Generate pricing estimates and sales quotes for this dealer.</p>
            </div>
          ) : (
            <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-border text-text-muted font-semibold">
                    <th className="p-3.5">Quote #</th>
                    <th className="p-3.5">Created Date</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Grand Total</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dealer.quotations.map((q) => (
                    <tr key={q.id} className="hover:bg-surface-hover transition-colors">
                      <td className="p-3.5 font-bold font-mono text-primary-600">
                        <Link to={`/sales/quotations/${q.id}`} className="hover:underline">
                          {q.quotationNumber}
                        </Link>
                      </td>
                      <td className="p-3.5 text-text-muted">
                        {new Date(q.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            q.status === 'ACCEPTED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : q.status === 'SENT'
                              ? 'bg-blue-100 text-blue-800'
                              : q.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right font-black text-text-primary text-sm">
                        {new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: 'INR',
                          maximumFractionDigits: 0
                        }).format(Number(q.grandTotal) || 0)}
                      </td>
                      <td className="p-3.5 text-right">
                        <Link
                          to={`/sales/quotations/${q.id}`}
                          className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-text-primary font-semibold text-xs inline-flex items-center gap-1 transition-colors"
                        >
                          <span>View Quote</span>
                          <ChevronRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Image Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="bg-surface rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl relative border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h4 className="font-bold text-sm text-text-primary">{previewImage.title}</h4>
              <button
                onClick={() => setPreviewImage(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-text-primary hover:bg-surface-hover"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-[70vh] w-auto object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Quick Edit Dealer Modal */}
      {showEditModal && (
        <EditDealerModalQuick
          dealer={dealer}
          onClose={() => setShowEditModal(false)}
          onSuccess={(updated) => {
            setDealer((prev) => (prev ? { ...prev, ...updated } : null));
            setShowEditModal(false);
          }}
        />
      )}
    </div>
  );
}

// ─── Inline Quick Edit Modal ───────────────────────────
function EditDealerModalQuick({
  dealer,
  onClose,
  onSuccess
}: {
  dealer: DealerDetail;
  onClose: () => void;
  onSuccess: (updated: any) => void;
}) {
  const [name, setName] = useState(dealer.name || '');
  const [contactPerson, setContactPerson] = useState(dealer.contactPerson || '');
  const [phone, setPhone] = useState(dealer.phone || '');
  const [altPhone, setAltPhone] = useState(dealer.altPhone || '');
  const [email, setEmail] = useState(dealer.email || '');
  const [category, setCategory] = useState(dealer.category || 'Dealer');
  const [gstin, setGstin] = useState(dealer.gstin || '');
  const [state, setState] = useState(dealer.state || 'Rajasthan');
  const [district, setDistrict] = useState(dealer.district || '');
  const [area, setArea] = useState(dealer.area || '');
  const [pincode, setPincode] = useState(dealer.pincode || '');
  const [address, setAddress] = useState(dealer.address || '');
  const [isActive, setIsActive] = useState(dealer.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const districtList = getDistrictsForState(state);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Dealer Name is required.');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('Phone Number is required.');
      return;
    }
    try {
      setSaving(true);
      setErrorMsg('');
      const res = await api.put(`/sales/dealers/${dealer.id}`, {
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: phone.trim(),
        altPhone: altPhone.trim() || undefined,
        email: email.trim() || undefined,
        category,
        gstin: gstin.trim().toUpperCase() || undefined,
        state,
        district,
        area: area.trim() || undefined,
        pincode: pincode.trim() || undefined,
        address: address.trim() || undefined,
        isActive
      });
      onSuccess(res.data);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to update dealer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl border border-border">
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-border">
          <h3 className="font-bold text-base text-text-primary flex items-center gap-2">
            <Edit2 size={16} className="text-amber-500" />
            <span>Edit Dealer Information</span>
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-text-primary hover:bg-surface-hover"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 bg-rose-50 text-rose-700 rounded-lg text-xs font-semibold border border-rose-200">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-text-muted mb-1">Dealer / Firm Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Contact Person</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              >
                <option value="Dealer">Dealer</option>
                <option value="Solar Dealer">Solar Dealer</option>
                <option value="Distributor">Distributor</option>
                <option value="EPC Contractor">EPC Contractor</option>
                <option value="Retailer">Retailer</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Phone Number *</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Alternate Phone</label>
              <input
                type="tel"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">GSTIN</label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="08XXXXXXXXXX"
                maxLength={15}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary uppercase font-mono focus:outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">State</label>
              <select
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  setDistrict('');
                }}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              >
                <option value="">Select District</option>
                {districtList.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Area / Tehsil</label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted mb-1">Pincode</label>
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                maxLength={6}
                className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-muted mb-1">Full Address</label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-primary-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="isActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-border text-primary-600 focus:ring-primary-500"
            />
            <label htmlFor="isActive" className="text-xs font-medium text-text-primary cursor-pointer">
              Active Dealer
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-border rounded-xl text-xs font-semibold text-text-secondary hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm"
            >
              {saving && <Loader2 size={13} className="animate-spin" />}
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
