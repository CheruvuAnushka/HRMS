import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  FileText,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  IndianRupee,
  Download,
  Plus,
  Edit2,
  Lock,
  Calendar,
  SlidersHorizontal,
  ChevronDown,
  X
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { exportToExcelWithFilterHeader } from '../../utils/export';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { useAuthStore } from '../../stores/authStore';

const STATUS_CONFIG: Record<string, { label: string; cls: string; icon: any }> = {
  DRAFT:     { label: 'Draft',     cls: 'bg-gray-100 text-gray-700 border border-gray-200',       icon: FileText },
  SUBMITTED: { label: 'Submitted', cls: 'bg-indigo-100 text-indigo-700 border border-indigo-200', icon: Send },
  SENT:      { label: 'Sent',      cls: 'bg-blue-100 text-blue-700 border border-blue-200',       icon: Send },
  VIEWED:    { label: 'Viewed',    cls: 'bg-purple-100 text-purple-700 border border-purple-200', icon: Clock },
  ACCEPTED:  { label: 'Accepted',  cls: 'bg-green-100 text-green-700 border border-green-200',    icon: CheckCircle },
  DELIVERED: { label: 'Delivered', cls: 'bg-teal-100 text-teal-700 border border-teal-200',       icon: CheckCircle },
  REJECTED:  { label: 'Rejected',  cls: 'bg-red-100 text-red-700 border border-red-200',         icon: XCircle },
  EXPIRED:   { label: 'Expired',   cls: 'bg-orange-100 text-orange-700 border border-orange-200',icon: Clock },
  REVISED:   { label: 'Revised',   cls: 'bg-yellow-100 text-yellow-700 border border-yellow-200', icon: FileText },
};

function PeriodSelectorDropdown({
  timeframe,
  date,
  startDate,
  endDate,
  onChange,
  onClear
}: {
  timeframe: string;
  date: string;
  startDate: string;
  endDate: string;
  onChange: (val: { timeframe?: string; date?: string; startDate?: string; endDate?: string }) => void;
  onClear: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const activeLabel = useMemo(() => {
    if (timeframe === 'today') return 'Today';
    if (timeframe === 'week' || timeframe === '7day') return 'This Week';
    if (timeframe === 'month') return 'This Month';
    if (date) return `Date: ${date}`;
    if (startDate && endDate) return `${startDate} → ${endDate}`;
    return 'All Dates';
  }, [timeframe, date, startDate, endDate]);

  const isCustomActive = Boolean(timeframe || date || (startDate && endDate));

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          isCustomActive
            ? 'bg-primary-50 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300 shadow-2xs'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
        }`}
      >
        <Calendar size={13} className={isCustomActive ? 'text-primary-600 dark:text-primary-400' : 'text-text-muted'} />
        <span>Period: {activeLabel}</span>
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-xl z-50 p-4 space-y-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-bold text-text-primary">
            <span>Filter by Quotation Date</span>
            {isCustomActive && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setIsOpen(false);
                }}
                className="text-[11px] text-primary-600 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'all', label: 'All Dates', action: () => onChange({}) },
              { id: 'today', label: 'Today', action: () => onChange({ timeframe: 'today' }) },
              { id: 'week', label: 'This Week', action: () => onChange({ timeframe: 'week' }) },
              { id: 'month', label: 'This Month', action: () => onChange({ timeframe: 'month' }) }
            ].map((p) => {
              const active = p.id === 'all' ? !isCustomActive : timeframe === p.id && !date && !startDate;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    p.action();
                    setIsOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary-600 text-white font-semibold'
                      : 'hover:bg-surface-hover text-text-primary'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="block text-[11px] font-semibold text-text-secondary">Single Date</label>
            <input
              type="date"
              value={date || ''}
              onChange={(e) => {
                if (e.target.value) {
                  onChange({ date: e.target.value });
                  setIsOpen(false);
                }
              }}
              className="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary focus:ring-1 focus:ring-primary-500"
            />
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="block text-[11px] font-semibold text-text-secondary">Custom Range</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={startDate || ''}
                placeholder="Start"
                onChange={(e) => onChange({ startDate: e.target.value, endDate })}
                className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
              />
              <input
                type="date"
                value={endDate || ''}
                placeholder="End"
                onChange={(e) => onChange({ startDate, endDate: e.target.value })}
                className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
              />
            </div>
            {startDate && endDate && (
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full mt-1 px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              >
                Apply Range
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function QuotationFilterDropdown({
  activeCount,
  createdById,
  onCreatedByChange,
  assignedToId,
  onAssignedToChange,
  status,
  onStatusChange,
  paymentStatus,
  onPaymentStatusChange,
  state,
  onStateChange,
  salesTeamUsers,
  allPortalUsers,
  availableStates,
  onClearAll
}: {
  activeCount: number;
  createdById: string;
  onCreatedByChange: (val: string) => void;
  assignedToId: string;
  onAssignedToChange: (val: string) => void;
  status: string;
  onStatusChange: (val: string) => void;
  paymentStatus: string;
  onPaymentStatusChange: (val: string) => void;
  state: string;
  onStateChange: (val: string) => void;
  salesTeamUsers: any[];
  allPortalUsers: any[];
  availableStates: string[];
  onClearAll: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('.fixed') || target.closest('[data-portal]'))) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          activeCount > 0
            ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
        }`}
      >
        <SlidersHorizontal size={13} className={activeCount > 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-text-muted'} />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
            {activeCount}
          </span>
        )}
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[380px] bg-surface-card border border-border rounded-2xl shadow-2xl z-50 p-4 space-y-3.5 animate-in fade-in zoom-in-95 duration-100 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-text-primary">Quotation Filters</span>
              {activeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                  {activeCount} active
                </span>
              )}
            </div>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Created By User (Author)
            </label>
            <SearchableDropdown
              options={[
                { value: '', label: 'Any Creator / Staff' },
                ...allPortalUsers.map((u) => ({
                  value: u.id,
                  label: `${u.firstName} ${u.lastName}`
                }))
              ]}
              value={createdById}
              onChange={onCreatedByChange}
              placeholder="Any Creator / Staff"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">
              Assigned Sales Rep
            </label>
            <SearchableDropdown
              options={[
                { value: '', label: 'All Representatives' },
                ...salesTeamUsers.map((u) => ({
                  value: u.id,
                  label: `${u.firstName} ${u.lastName} (${u.crmRole || 'Sales Rep'})`
                }))
              ]}
              value={assignedToId}
              onChange={onAssignedToChange}
              placeholder="All Representatives"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">Status</label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'PENDING_GROUP', label: 'Pending Review' },
                  ...Object.entries(STATUS_CONFIG).map(([val, cfg]) => ({
                    value: val,
                    label: cfg.label
                  }))
                ]}
                value={status}
                onChange={onStatusChange}
                placeholder="All Statuses"
                allowClear={true}
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-text-secondary mb-1">Payment</label>
              <SearchableDropdown
                options={[
                  { value: '', label: 'All Payment' },
                  { value: 'FULLY_PAID', label: 'Fully Paid (100%)' },
                  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
                  { value: 'UNPAID', label: 'Not Paid / Unpaid' }
                ]}
                value={paymentStatus}
                onChange={onPaymentStatusChange}
                placeholder="All Payment"
                allowClear={true}
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">State / Territory</label>
            <SearchableDropdown
              options={[
                { value: '', label: 'All States' },
                ...availableStates.map((s) => ({ value: s, label: s }))
              ]}
              value={state}
              onChange={onStateChange}
              placeholder="All States"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          <div className="pt-2 border-t border-border flex justify-end">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-4 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function QuotationListSkeleton() {
  return (
    <div className="p-6 space-y-4 animate-pulse">
      <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-1/4 mb-4" />
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-3 border-b border-border/50">
          <div className="space-y-2 flex-1">
            <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
            <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/2" />
          </div>
          <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-24" />
          <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-24" />
          <div className="h-7 bg-slate-200 dark:bg-slate-700 rounded-lg w-20" />
        </div>
      ))}
    </div>
  );
}

export default function QuotationsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, isSuperAdmin, hasPermission } = useAuthStore();

  const [quotations, setQuotations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [paymentFilter, setPaymentFilter] = useState(searchParams.get('paymentStatus') || '');
  const [createdByIdFilter, setCreatedByIdFilter] = useState(searchParams.get('createdById') || '');
  const [assignedToIdFilter, setAssignedToIdFilter] = useState(searchParams.get('assignedToId') || searchParams.get('userId') || '');
  const [stateFilter, setStateFilter] = useState(searchParams.get('state') || '');
  const [timeframeFilter, setTimeframeFilter] = useState(searchParams.get('timeframe') || '');
  const [dateFilter, setDateFilter] = useState(searchParams.get('date') || '');
  const [startDateFilter, setStartDateFilter] = useState(searchParams.get('startDate') || '');
  const [endDateFilter, setEndDateFilter] = useState(searchParams.get('endDate') || '');

  const [salesTeamUsers, setSalesTeamUsers] = useState<any[]>([]);
  const [allPortalUsers, setAllPortalUsers] = useState<any[]>([]);

  // Load team and portal users for filters
  useEffect(() => {
    api.get('/sales/team/users')
      .then((res) => {
        if (res.data?.teamUsers && Array.isArray(res.data.teamUsers)) {
          setSalesTeamUsers(res.data.teamUsers);
        }
        if (res.data?.allUsers && Array.isArray(res.data.allUsers)) {
          setAllPortalUsers(res.data.allUsers);
        }
      })
      .catch((err) => console.error('Failed to load team users for quotation filters:', err));
  }, []);

  useEffect(() => {
    const s = searchParams.get('status');
    if (s !== null) setStatusFilter(s);
    const p = searchParams.get('paymentStatus');
    if (p !== null) setPaymentFilter(p);
    const u = searchParams.get('assignedToId') || searchParams.get('userId');
    if (u !== null) setAssignedToIdFilter(u);
    const c = searchParams.get('createdById');
    if (c !== null) setCreatedByIdFilter(c);
    const st = searchParams.get('state');
    if (st !== null) setStateFilter(st);
    const tf = searchParams.get('timeframe');
    if (tf !== null) setTimeframeFilter(tf);
    const df = searchParams.get('date');
    if (df !== null) setDateFilter(df);
    const sdf = searchParams.get('startDate');
    if (sdf !== null) setStartDateFilter(sdf);
    const edf = searchParams.get('endDate');
    if (edf !== null) setEndDateFilter(edf);
  }, [searchParams]);

  // Handle URL param newForDealerId -> redirect to /sales/quotations/new?dealerId=...
  useEffect(() => {
    const dealerId = searchParams.get('newForDealerId');
    if (dealerId) {
      navigate(`/sales/quotations/new?dealerId=${dealerId}`, { replace: true });
    }
  }, [searchParams, navigate]);

  const fetchQuotations = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (statusFilter && statusFilter !== 'PENDING_GROUP') params.status = statusFilter;
      if (createdByIdFilter) params.createdById = createdByIdFilter;
      if (assignedToIdFilter) params.assignedToId = assignedToIdFilter;
      if (stateFilter) params.state = stateFilter;
      if (timeframeFilter) params.timeframe = timeframeFilter;
      if (dateFilter) params.date = dateFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;

      const res = await api.get('/sales/quotations', { params });
      setQuotations(res.data || []);
    } catch (error) {
      console.error('Error fetching quotations:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotations();
  }, [
    statusFilter,
    createdByIdFilter,
    assignedToIdFilter,
    stateFilter,
    timeframeFilter,
    dateFilter,
    startDateFilter,
    endDateFilter
  ]);

  const handleStatusChange = async (id: string, status: string) => {
    setQuotations(prev => prev.map(q => q.id === id ? { ...q, status } : q));
    try {
      await api.put(`/sales/quotations/${id}/status`, { status });
    } catch (err) {
      console.error(err);
      fetchQuotations();
    }
  };

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    quotations.forEach((q) => {
      const s = q.dealer?.state || q.lead?.state;
      if (s) set.add(s);
    });
    return Array.from(set).sort();
  }, [quotations]);

  const filtered = useMemo(() => {
    return quotations.filter(q => {
      const contact = q.lead?.contact;
      const contactName = contact ? `${contact.firstName} ${contact.lastName}` : '';
      const dealerName = q.dealer?.name || '';
      const buyerFirm = q.buyerName || q.consigneeName || '';
      const matchSearch = !search ||
        (q.quotationNumber && q.quotationNumber.toLowerCase().includes(search.toLowerCase())) ||
        (q.voucherNumber && q.voucherNumber.toLowerCase().includes(search.toLowerCase())) ||
        (q.lead?.title && q.lead.title.toLowerCase().includes(search.toLowerCase())) ||
        contactName.toLowerCase().includes(search.toLowerCase()) ||
        dealerName.toLowerCase().includes(search.toLowerCase()) ||
        buyerFirm.toLowerCase().includes(search.toLowerCase());

      let matchStatus = true;
      if (statusFilter === 'PENDING_GROUP') {
        matchStatus = ['DRAFT', 'SUBMITTED', 'SENT', 'VIEWED'].includes(q.status);
      } else if (statusFilter) {
        matchStatus = q.status === statusFilter;
      }

      const totalPaid = q.totalPaid ?? (q.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
      const grandTotal = Number(q.grandTotal) || 0;
      const paymentStatus = q.paymentStatus || (totalPaid >= grandTotal && grandTotal > 0 ? 'FULLY_PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID');

      let matchPayment = true;
      if (paymentFilter) {
        matchPayment = paymentStatus === paymentFilter;
      }

      const matchCreatedBy = !createdByIdFilter || q.createdById === createdByIdFilter;
      const matchAssignedTo = !assignedToIdFilter || q.assignedToId === assignedToIdFilter;
      const quoteState = q.dealer?.state || q.lead?.state || '';
      const matchState = !stateFilter || quoteState.toLowerCase() === stateFilter.toLowerCase();

      return matchSearch && matchStatus && matchPayment && matchCreatedBy && matchAssignedTo && matchState;
    });
  }, [quotations, search, statusFilter, paymentFilter, createdByIdFilter, assignedToIdFilter, stateFilter]);

  const totalValue = quotations.reduce((sum, q) => sum + (q.grandTotal || 0), 0);
  const acceptedQuotes = quotations.filter(q => q.status === 'ACCEPTED');
  const acceptedTotalValue = acceptedQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);
  const acceptedTotalPaid = acceptedQuotes.reduce((sum, q) => {
    const paid = q.totalPaid ?? (q.payments || []).reduce((pSum: number, p: any) => pSum + (p.amount || 0), 0);
    return sum + paid;
  }, 0);

  const pendingQuotes = quotations.filter(q => ['DRAFT', 'SUBMITTED', 'SENT', 'VIEWED'].includes(q.status));
  const pendingValue = pendingQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);
  const rejectedQuotes = quotations.filter(q => q.status === 'REJECTED');
  const rejectedValue = rejectedQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);

  // Accepted Payment Status breakdowns
  const fullyPaidQuotes = acceptedQuotes.filter(q => {
    const totalPaid = q.totalPaid ?? (q.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    return totalPaid >= (q.grandTotal || 0) && (q.grandTotal || 0) > 0;
  });
  const fullyPaidTotal = fullyPaidQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);

  const partiallyPaidQuotes = acceptedQuotes.filter(q => {
    const totalPaid = q.totalPaid ?? (q.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    return totalPaid > 0 && totalPaid < (q.grandTotal || 0);
  });
  const partiallyPaidReceived = partiallyPaidQuotes.reduce((sum, q) => {
    const paid = q.totalPaid ?? (q.payments || []).reduce((pSum: number, p: any) => pSum + (p.amount || 0), 0);
    return sum + paid;
  }, 0);
  const partiallyPaidPending = partiallyPaidQuotes.reduce((sum, q) => {
    const paid = q.totalPaid ?? (q.payments || []).reduce((pSum: number, p: any) => pSum + (p.amount || 0), 0);
    return sum + Math.max(0, (q.grandTotal || 0) - paid);
  }, 0);

  const unpaidQuotes = acceptedQuotes.filter(q => {
    const totalPaid = q.totalPaid ?? (q.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    return totalPaid === 0 && (q.grandTotal || 0) > 0;
  });
  const unpaidTotal = unpaidQuotes.reduce((sum, q) => sum + (q.grandTotal || 0), 0);

  const handleKpiCardClick = (cardKey: string) => {
    if (cardKey === 'TOTAL') {
      setStatusFilter('');
      setPaymentFilter('');
    } else if (cardKey === 'ACCEPTED') {
      if (statusFilter === 'ACCEPTED') {
        setStatusFilter('');
        setPaymentFilter('');
      } else {
        setStatusFilter('ACCEPTED');
        setPaymentFilter('');
      }
    } else if (cardKey === 'PENDING') {
      if (statusFilter === 'PENDING_GROUP') {
        setStatusFilter('');
        setPaymentFilter('');
      } else {
        setStatusFilter('PENDING_GROUP');
        setPaymentFilter('');
      }
    } else if (cardKey === 'REJECTED') {
      if (statusFilter === 'REJECTED') {
        setStatusFilter('');
        setPaymentFilter('');
      } else {
        setStatusFilter('REJECTED');
        setPaymentFilter('');
      }
    }
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter) count++;
    if (paymentFilter) count++;
    if (createdByIdFilter) count++;
    if (assignedToIdFilter) count++;
    if (stateFilter) count++;
    return count;
  }, [statusFilter, paymentFilter, createdByIdFilter, assignedToIdFilter, stateFilter]);

  const hasAnyFilterActive = Boolean(
    activeFilterCount > 0 ||
    timeframeFilter ||
    dateFilter ||
    (startDateFilter && endDateFilter) ||
    search
  );

  const handleClearAllFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPaymentFilter('');
    setCreatedByIdFilter('');
    setAssignedToIdFilter('');
    setStateFilter('');
    setTimeframeFilter('');
    setDateFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setSearchParams({});
  };

  const getCreatedByName = (id: string) => {
    const u = allPortalUsers.find((x) => x.id === id) || salesTeamUsers.find((x) => x.id === id);
    return u ? `${u.firstName} ${u.lastName}` : 'Selected Author';
  };

  const getAssignedToName = (id: string) => {
    const u = salesTeamUsers.find((x) => x.id === id);
    return u ? `${u.firstName} ${u.lastName}` : 'Selected Rep';
  };

  const handleExportQuotations = () => {
    if (!filtered.length) return;
    const exportData = filtered.map((q: any) => {
      const totalPaid = q.totalPaid ?? (q.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
      const grandTotal = Number(q.grandTotal) || 0;
      const balanceDue = q.balanceDue ?? Math.max(0, grandTotal - totalPaid);
      const paymentStatus = q.paymentStatus || (totalPaid >= grandTotal && grandTotal > 0 ? 'FULLY_PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID');

      return {
        'Voucher / Quotation No': q.voucherNumber || q.quotationNumber || '',
        'Issuing Company': q.company?.name || '',
        'Buyer / Firm': q.buyerName || q.consigneeName || q.lead?.firmName || q.lead?.clientName || '',
        'Lead / Project': q.lead?.title || '',
        'Date': q.date ? new Date(q.date).toLocaleDateString('en-IN') : '',
        'Valid Until': q.validUntil ? new Date(q.validUntil).toLocaleDateString('en-IN') : '',
        'Subtotal (INR)': q.subTotal || 0,
        'Total Discount (INR)': q.totalDiscount || 0,
        'CGST (INR)': q.cgstAmount || 0,
        'SGST (INR)': q.sgstAmount || 0,
        'IGST (INR)': q.igstAmount || 0,
        'Total Tax (INR)': q.totalTax || 0,
        'Grand Total (INR)': grandTotal,
        'Total Received (INR)': totalPaid,
        'Balance Due (INR)': balanceDue,
        'Payment Status': paymentStatus,
        'Payment Terms': q.paymentTerms || '',
        'Delivery Terms': q.termsOfDelivery || '',
        'Status': q.status || '',
        'Created By': q.createdBy ? `${q.createdBy.firstName || ''} ${q.createdBy.lastName || ''}`.trim() : '',
      };
    });

    exportToExcelWithFilterHeader(
      exportData,
      `Quotations_Export_${new Date().toISOString().slice(0, 10)}`,
      {
        title: 'Quotations & Proposals Report',
        filters: {
          'Search': search || undefined,
          'Period': timeframeFilter || (startDateFilter && endDateFilter ? `${startDateFilter} to ${endDateFilter}` : dateFilter || undefined),
          'Quotation Status': statusFilter === 'PENDING_GROUP' ? 'Pending Review' : statusFilter || undefined,
          'Payment Status': paymentFilter || undefined,
          'Author': createdByIdFilter ? getCreatedByName(createdByIdFilter) : undefined,
          'Sales Rep': assignedToIdFilter ? getAssignedToName(assignedToIdFilter) : undefined,
          'State': stateFilter || undefined,
        }
      },
      'Quotations'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Quotations & Proposals</h1>
          <p className="text-sm text-text-secondary">Manage sales quotations, pricing proposals, and customer commitments</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/sales/quotations/new')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Quotation</span>
          </button>
          <button
            type="button"
            onClick={handleExportQuotations}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-surface hover:bg-surface-hover text-text-secondary hover:text-text-primary border border-border rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            title="Export filtered quotations to Excel (.xlsx)"
          >
            <Download className="w-3.5 h-3.5 text-text-muted" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs as Interactive Status Cards */}
      {quotations.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              {
                key: 'TOTAL',
                label: 'All Quotations',
                value: quotations.length,
                sub: `₹${(totalValue / 100000).toFixed(1)}L total`,
                color: 'bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
                activeCls: 'ring-2 ring-blue-500 border-blue-400 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs',
                isActive: !statusFilter
              },
              {
                key: 'ACCEPTED',
                label: 'Accepted',
                value: acceptedQuotes.length,
                sub: `₹${(acceptedTotalValue / 100000).toFixed(1)}L (₹${(acceptedTotalPaid / 100000).toFixed(1)}L rec'd)`,
                color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                activeCls: 'ring-2 ring-emerald-500 border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-xs',
                isActive: statusFilter === 'ACCEPTED'
              },
              {
                key: 'PENDING',
                label: 'Pending Review',
                value: pendingQuotes.length,
                sub: `₹${(pendingValue / 100000).toFixed(1)}L awaiting response`,
                color: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                activeCls: 'ring-2 ring-amber-500 border-amber-400 bg-amber-50/40 dark:bg-amber-950/20 shadow-xs',
                isActive: statusFilter === 'PENDING_GROUP' || ['DRAFT', 'SUBMITTED', 'SENT', 'VIEWED'].includes(statusFilter)
              },
              {
                key: 'REJECTED',
                label: 'Rejected',
                value: rejectedQuotes.length,
                sub: `₹${(rejectedValue / 100000).toFixed(1)}L not accepted`,
                color: 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
                activeCls: 'ring-2 ring-rose-500 border-rose-400 bg-rose-50/40 dark:bg-rose-950/20 shadow-xs',
                isActive: statusFilter === 'REJECTED'
              },
            ].map(({ key, label, value, sub, color, activeCls, isActive }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKpiCardClick(key)}
                className={`text-left bg-surface-card rounded-2xl border p-4 flex items-center gap-3 transition-all cursor-pointer relative ${
                  isActive ? activeCls : 'border-border hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-2xs'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
                  <IndianRupee className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xl font-bold text-text-primary">{value}</p>
                    {isActive && (
                      <span className="w-2 h-2 rounded-full bg-primary-600 flex-shrink-0" title="Active Filter" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-text-muted truncate">{label}</p>
                  <p className="text-[11px] text-text-muted opacity-80 truncate">{sub}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Accepted Quotations Payment Realization Sub-Cards */}
          {statusFilter === 'ACCEPTED' && (
            <div className="bg-slate-50/80 dark:bg-slate-900/40 border border-emerald-200/90 dark:border-emerald-800/60 rounded-2xl p-4 shadow-xs space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                    Accepted Quotations · Payment Realization
                  </h3>
                  <span className="text-xs font-medium text-text-muted">
                    ({acceptedQuotes.length} quotes · ₹{acceptedTotalValue.toLocaleString('en-IN')} total)
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-text-muted">
                  <span>Filter:</span>
                  {paymentFilter ? (
                    <button
                      type="button"
                      onClick={() => setPaymentFilter('')}
                      className="text-xs font-semibold text-primary-600 hover:underline cursor-pointer"
                    >
                      Show All Accepted
                    </button>
                  ) : (
                    <span className="text-[11px] text-text-muted">Click a card below to filter</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentFilter('')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    !paymentFilter 
                      ? 'bg-surface border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs' 
                      : 'bg-surface/80 border-border hover:bg-surface hover:border-border-hover'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-text-secondary">All Accepted</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                  <p className="text-lg font-extrabold text-text-primary">{acceptedQuotes.length}</p>
                  <p className="text-[11px] text-text-muted mt-0.5 truncate">
                    ₹{(acceptedTotalValue / 100000).toFixed(1)}L Total Value
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'FULLY_PAID' ? '' : 'FULLY_PAID')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    paymentFilter === 'FULLY_PAID' 
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/30 shadow-xs' 
                      : 'bg-surface/80 border-border hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Fully Paid</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      100%
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-emerald-950 dark:text-emerald-100">{fullyPaidQuotes.length}</p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 truncate font-medium">
                    ₹{(fullyPaidTotal / 100000).toFixed(1)}L Rec'd (0 Due)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'PARTIALLY_PAID' ? '' : 'PARTIALLY_PAID')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    paymentFilter === 'PARTIALLY_PAID' 
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 ring-2 ring-amber-500/30 shadow-xs' 
                      : 'bg-surface/80 border-border hover:bg-amber-50/30 dark:hover:bg-amber-950/20 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">Partially Paid</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                      Advance
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-amber-950 dark:text-amber-100">{partiallyPaidQuotes.length}</p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-400 mt-0.5 truncate font-medium">
                    ₹{(partiallyPaidReceived / 100000).toFixed(1)}L Rec'd · ₹{(partiallyPaidPending / 100000).toFixed(1)}L Due
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'UNPAID' ? '' : 'UNPAID')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    paymentFilter === 'UNPAID' 
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-2 ring-rose-500/30 shadow-xs' 
                      : 'bg-surface/80 border-border hover:bg-rose-50/30 dark:hover:bg-rose-950/20 hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-rose-800 dark:text-rose-300">Not Paid / Unpaid</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                      0%
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-rose-950 dark:text-rose-100">{unpaidQuotes.length}</p>
                  <p className="text-[11px] text-rose-700 dark:text-rose-400 mt-0.5 truncate font-medium">
                    ₹{(unpaidTotal / 100000).toFixed(1)}L Pending
                  </p>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Quotations Card with Executive Command Bar */}
      <div className="bg-surface-card rounded-2xl border border-border shadow-2xs space-y-4">
        {/* Command Bar */}
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted pointer-events-none" />
              <input
                type="text"
                placeholder="Search by quote #, client, lead title, dealer..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary text-xs cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PeriodSelectorDropdown
                timeframe={timeframeFilter}
                date={dateFilter}
                startDate={startDateFilter}
                endDate={endDateFilter}
                onChange={({ timeframe, date, startDate, endDate }) => {
                  setTimeframeFilter(timeframe || '');
                  setDateFilter(date || '');
                  setStartDateFilter(startDate || '');
                  setEndDateFilter(endDate || '');
                  const next: any = {};
                  if (timeframe) next.timeframe = timeframe;
                  if (date) next.date = date;
                  if (startDate) next.startDate = startDate;
                  if (endDate) next.endDate = endDate;
                  setSearchParams(next);
                }}
                onClear={() => {
                  setTimeframeFilter('');
                  setDateFilter('');
                  setStartDateFilter('');
                  setEndDateFilter('');
                  setSearchParams({});
                }}
              />

              <QuotationFilterDropdown
                activeCount={activeFilterCount}
                createdById={createdByIdFilter}
                onCreatedByChange={(val) => {
                  setCreatedByIdFilter(val);
                  const next: any = { ...Object.fromEntries(searchParams.entries()) };
                  if (val) next.createdById = val; else delete next.createdById;
                  setSearchParams(next);
                }}
                assignedToId={assignedToIdFilter}
                onAssignedToChange={(val) => {
                  setAssignedToIdFilter(val);
                  const next: any = { ...Object.fromEntries(searchParams.entries()) };
                  if (val) next.assignedToId = val; else delete next.assignedToId;
                  setSearchParams(next);
                }}
                status={statusFilter}
                onStatusChange={(val) => {
                  setStatusFilter(val);
                  const next: any = { ...Object.fromEntries(searchParams.entries()) };
                  if (val) next.status = val; else delete next.status;
                  setSearchParams(next);
                }}
                paymentStatus={paymentFilter}
                onPaymentStatusChange={(val) => {
                  setPaymentFilter(val);
                  const next: any = { ...Object.fromEntries(searchParams.entries()) };
                  if (val) next.paymentStatus = val; else delete next.paymentStatus;
                  setSearchParams(next);
                }}
                state={stateFilter}
                onStateChange={(val) => {
                  setStateFilter(val);
                  const next: any = { ...Object.fromEntries(searchParams.entries()) };
                  if (val) next.state = val; else delete next.state;
                  setSearchParams(next);
                }}
                salesTeamUsers={salesTeamUsers}
                allPortalUsers={allPortalUsers}
                availableStates={availableStates}
                onClearAll={handleClearAllFilters}
              />
            </div>
          </div>

          {/* Active Filter Badges */}
          {hasAnyFilterActive && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border animate-in fade-in duration-150">
              <span className="text-[11px] font-bold text-text-muted mr-1">Active:</span>

              {search && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                  <span>Search: "{search}"</span>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="hover:text-primary-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {(timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                  <Calendar size={11} />
                  <span>
                    {timeframeFilter === 'today' ? 'Today' : timeframeFilter === 'week' ? 'This Week' : timeframeFilter === 'month' ? 'This Month' : dateFilter ? `Date: ${dateFilter}` : `${startDateFilter} → ${endDateFilter}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTimeframeFilter('');
                      setDateFilter('');
                      setStartDateFilter('');
                      setEndDateFilter('');
                      setSearchParams({});
                    }}
                    className="hover:text-primary-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {createdByIdFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                  <span>Author: {getCreatedByName(createdByIdFilter)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedByIdFilter('');
                      const next = { ...Object.fromEntries(searchParams.entries()) };
                      delete next.createdById;
                      setSearchParams(next);
                    }}
                    className="hover:text-violet-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {assignedToIdFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  <span>Rep: {getAssignedToName(assignedToIdFilter)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignedToIdFilter('');
                      const next = { ...Object.fromEntries(searchParams.entries()) };
                      delete next.assignedToId;
                      delete next.userId;
                      setSearchParams(next);
                    }}
                    className="hover:text-indigo-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {statusFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <span>Status: {statusFilter === 'PENDING_GROUP' ? 'Pending Review' : statusFilter}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('');
                      const next = { ...Object.fromEntries(searchParams.entries()) };
                      delete next.status;
                      setSearchParams(next);
                    }}
                    className="hover:text-amber-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {paymentFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <span>Payment: {paymentFilter}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentFilter('');
                      const next = { ...Object.fromEntries(searchParams.entries()) };
                      delete next.paymentStatus;
                      setSearchParams(next);
                    }}
                    className="hover:text-emerald-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              {stateFilter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <span>State: {stateFilter}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStateFilter('');
                      const next = { ...Object.fromEntries(searchParams.entries()) };
                      delete next.state;
                      setSearchParams(next);
                    }}
                    className="hover:text-blue-900 dark:hover:text-white cursor-pointer ml-0.5"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={handleClearAllFilters}
                className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline ml-1 cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </div>

        {/* Content Table / Empty State / Skeleton */}
        {loading ? (
          <QuotationListSkeleton />
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="w-14 h-14 text-text-muted mx-auto mb-3 opacity-40" />
            <p className="text-text-primary font-semibold">
              {quotations.length === 0 ? 'No quotations yet' : 'No quotations match your filters'}
            </p>
            <p className="text-text-muted text-sm mt-1">
              {quotations.length === 0
                ? 'Open a lead and click "Create Quotation" to get started.'
                : 'Try adjusting your search or active filters.'}
            </p>
            {hasAnyFilterActive && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="mt-4 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-surface-lighter">
                <tr>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Quotation #</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Client / Lead</th>
                  <th className="px-6 py-3.5 text-right text-xs font-semibold text-text-muted uppercase tracking-wider">Grand Total</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Payment & Balance</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Validity</th>
                  <th className="px-6 py-3.5 text-right text-xs font-semibold text-text-muted uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(quote => {
                  const contact = quote.lead?.contact;
                  const scfg = STATUS_CONFIG[quote.status] || STATUS_CONFIG['DRAFT'];
                  const isExpired = new Date(quote.validUntil) < new Date() && !['ACCEPTED', 'REJECTED'].includes(quote.status);

                  const totalPaid = quote.totalPaid ?? (quote.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
                  const grandTotal = Number(quote.grandTotal) || 0;
                  const balanceDue = quote.balanceDue ?? Math.max(0, grandTotal - totalPaid);
                  const paymentStatus = quote.paymentStatus || (totalPaid >= grandTotal && grandTotal > 0 ? 'FULLY_PAID' : totalPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID');
                  const paidPct = grandTotal > 0 ? Math.min(100, Math.round((totalPaid / grandTotal) * 100)) : 0;

                  return (
                    <tr key={quote.id} className="hover:bg-surface-lighter transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-950/40 flex items-center justify-center flex-shrink-0">
                            <FileText className="w-4 h-4 text-primary-600 dark:text-primary-400" />
                          </div>
                          <div>
                            <Link to={`/sales/quotations/${quote.id}`}
                              className="text-sm font-semibold text-primary-600 hover:text-primary-700 transition-colors">
                              {quote.quotationNumber}
                            </Link>
                            <p className="text-xs text-text-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>{new Date(quote.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                              {quote.company?.name && (
                                <span className="inline-block text-[10px] font-semibold text-text-secondary bg-surface border border-border px-1.5 py-0.2 rounded">
                                  {quote.company.name}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm font-medium text-text-primary">
                          {quote.dealer?.name || (contact ? `${contact.firstName} ${contact.lastName}` : quote.buyerName || quote.consigneeName || 'Dealer / Buyer')}
                        </p>
                        {quote.dealer ? (
                          <span className="text-xs text-text-muted mt-0.5 block truncate max-w-[200px]">
                            {quote.dealer.area ? `${quote.dealer.area}, ` : ''}{quote.dealer.district || ''} ({quote.dealer.state})
                          </span>
                        ) : quote.lead ? (
                          <span className="text-xs text-text-muted mt-0.5 block truncate max-w-[200px]">
                            {quote.lead.title}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <p className="text-sm font-bold text-text-primary">
                          ₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </p>
                        <p className="text-xs text-text-muted">{(quote.lineItems?.length || 0)} items</p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1.5 min-w-[150px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              paymentStatus === 'FULLY_PAID' 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                : paymentStatus === 'PARTIALLY_PAID' 
                                ? 'bg-amber-50 text-amber-700 border-amber-200' 
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}>
                              {paymentStatus === 'FULLY_PAID' ? 'Fully Paid' : paymentStatus === 'PARTIALLY_PAID' ? 'Partially Paid' : 'Not Paid'}
                            </span>
                            {grandTotal > 0 && totalPaid > 0 && (
                              <span className="text-[10px] font-bold text-text-muted font-mono">
                                {paidPct}%
                              </span>
                            )}
                          </div>

                          <div className="text-xs space-y-0.5">
                            <div className="flex items-center justify-between gap-2 text-text-muted">
                              <span>Rec'd:</span>
                              <span className={`font-semibold ${totalPaid > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-text-muted'}`}>
                                ₹{Number(totalPaid).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-text-muted">
                              <span>Pending:</span>
                              <span className={`font-semibold ${balanceDue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-text-muted'}`}>
                                ₹{Number(balanceDue).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                              </span>
                            </div>
                          </div>

                          {grandTotal > 0 && (
                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                              <div 
                                className={`h-full rounded-full transition-all ${
                                  paymentStatus === 'FULLY_PAID' ? 'bg-emerald-500' : totalPaid > 0 ? 'bg-amber-500' : 'bg-transparent'
                                }`}
                                style={{ width: `${paidPct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <select
                          value={quote.status}
                          onChange={e => handleStatusChange(quote.id, e.target.value)}
                          onClick={e => e.stopPropagation()}
                          className={`text-xs font-semibold rounded-full px-2.5 py-1 cursor-pointer focus:outline-none appearance-none ${scfg.cls}`}
                        >
                          {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
                            <option key={val} value={val}>{cfg.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <p className={`text-sm font-medium ${isExpired ? 'text-rose-600 dark:text-rose-400' : 'text-text-primary'}`}>
                          {new Date(quote.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                        {isExpired && <p className="text-xs text-rose-500 font-semibold">Expired</p>}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link to={`/sales/quotations/${quote.id}`}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:hover:bg-primary-900/40 rounded-lg transition-colors">
                            <Eye className="w-3.5 h-3.5" /> View
                          </Link>
                          {(() => {
                            const isCreator = user?.id === quote.createdById;
                            const isManager = Boolean(user?.roles?.some((r: any) => /manager/i.test(r.name)) || hasPermission('sales:manage'));
                            const isAdmin = Boolean(isSuperAdmin || user?.roles?.some((r: any) => /admin/i.test(r.name)));
                            const isAuthorized = isCreator || isManager || isAdmin;
                            const isLocked = quote.canEdit === false || (grandTotal > 0 && totalPaid >= grandTotal);

                            if (isLocked) {
                              return (
                                <span
                                  className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-lg"
                                  title="Editing locked: Full payment received"
                                >
                                  <Lock className="w-3 h-3" /> Paid
                                </span>
                              );
                            }

                            if (isAuthorized) {
                              return (
                                <Link to={`/sales/quotations/${quote.id}/edit`}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-600 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/40 rounded-lg transition-colors">
                                  <Edit2 className="w-3.5 h-3.5" /> Edit
                                </Link>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
