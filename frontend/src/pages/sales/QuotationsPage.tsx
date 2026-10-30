import { useState, useEffect } from 'react';
import { Search, FileText, Eye, CheckCircle, XCircle, Clock, Send, IndianRupee, Download, Plus, Edit2, Lock } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { exportToCSV } from '../../utils/export';
import { useAuthStore } from '../../stores/authStore';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';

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

export default function QuotationsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isSuperAdmin, hasPermission } = useAuthStore();
  const [quotations, setQuotations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [paymentFilter, setPaymentFilter] = useState(searchParams.get('paymentStatus') || '');
  const [userIdFilter, setUserIdFilter] = useState(searchParams.get('userId') || '');

  useEffect(() => {
    const s = searchParams.get('status');
    if (s !== null) setStatusFilter(s);
    const p = searchParams.get('paymentStatus');
    if (p !== null) setPaymentFilter(p);
    const u = searchParams.get('userId');
    if (u !== null) setUserIdFilter(u);
  }, [searchParams]);

  // Handle URL param newForDealerId -> redirect to /sales/quotations/new?dealerId=...
  useEffect(() => {
    const dealerId = searchParams.get('newForDealerId');
    if (dealerId) {
      navigate(`/sales/quotations/new?dealerId=${dealerId}`, { replace: true });
    }
  }, [searchParams, navigate]);

  useEffect(() => { fetchQuotations(); }, []);

  const fetchQuotations = async () => {
    try {
      const res = await api.get('/sales/quotations');
      setQuotations(res.data);
    } catch (error) {
      console.error('Error fetching quotations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    setQuotations(prev => prev.map(q => q.id === id ? { ...q, status } : q));
    try {
      await api.put(`/sales/quotations/${id}/status`, { status });
    } catch (err) {
      console.error(err);
      fetchQuotations();
    }
  };

  const filtered = quotations.filter(q => {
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

    const matchUser = !userIdFilter || q.createdById === userIdFilter || q.assignedToId === userIdFilter;
    return matchSearch && matchStatus && matchPayment && matchUser;
  });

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
    exportToCSV(exportData, `Quotations_Export_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Quotations & Proposals</h1>
          <p className="text-sm text-text-secondary">Manage sales quotations</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/sales/quotations/new')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Create Quotation</span>
          </button>
          <button
            type="button"
            onClick={handleExportQuotations}
            disabled={filtered.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Export filtered quotations to CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Summary KPIs as Interactive Filters */}
      {quotations.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              {
                key: 'TOTAL',
                label: 'All Quotations',
                value: quotations.length,
                sub: `₹${(totalValue / 100000).toFixed(1)}L total`,
                color: 'bg-blue-100 text-blue-600',
                activeCls: 'ring-2 ring-blue-500 border-blue-400 bg-blue-50/40 shadow-xs',
                isActive: !statusFilter
              },
              {
                key: 'ACCEPTED',
                label: 'Accepted',
                value: acceptedQuotes.length,
                sub: `₹${(acceptedTotalValue / 100000).toFixed(1)}L (₹${(acceptedTotalPaid / 100000).toFixed(1)}L rec'd)`,
                color: 'bg-green-100 text-green-600',
                activeCls: 'ring-2 ring-emerald-500 border-emerald-400 bg-emerald-50/40 shadow-xs',
                isActive: statusFilter === 'ACCEPTED'
              },
              {
                key: 'PENDING',
                label: 'Pending Review',
                value: pendingQuotes.length,
                sub: `₹${(pendingValue / 100000).toFixed(1)}L awaiting response`,
                color: 'bg-yellow-100 text-yellow-600',
                activeCls: 'ring-2 ring-amber-500 border-amber-400 bg-amber-50/40 shadow-xs',
                isActive: statusFilter === 'PENDING_GROUP' || ['DRAFT', 'SUBMITTED', 'SENT', 'VIEWED'].includes(statusFilter)
              },
              {
                key: 'REJECTED',
                label: 'Rejected',
                value: rejectedQuotes.length,
                sub: `₹${(rejectedValue / 100000).toFixed(1)}L not accepted`,
                color: 'bg-red-100 text-red-600',
                activeCls: 'ring-2 ring-rose-500 border-rose-400 bg-rose-50/40 shadow-xs',
                isActive: statusFilter === 'REJECTED'
              },
            ].map(({ key, label, value, sub, color, activeCls, isActive }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKpiCardClick(key)}
                className={`text-left bg-surface-card rounded-xl border p-4 flex items-center gap-3 transition-all cursor-pointer relative ${
                  isActive ? activeCls : 'border-border hover:border-slate-300 hover:shadow-xs'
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
            <div className="bg-slate-50/80 border border-emerald-200/90 rounded-2xl p-4 shadow-xs space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Accepted Quotations · Payment Realization
                  </h3>
                  <span className="text-xs font-medium text-slate-500">
                    ({acceptedQuotes.length} quotes · ₹{acceptedTotalValue.toLocaleString('en-IN')} total)
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Filter:</span>
                  {paymentFilter ? (
                    <button
                      type="button"
                      onClick={() => setPaymentFilter('')}
                      className="text-xs font-semibold text-primary-600 hover:text-primary-700 underline cursor-pointer"
                    >
                      Show All Accepted
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Click a card below to filter</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* 1. All Accepted */}
                <button
                  type="button"
                  onClick={() => setPaymentFilter('')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    !paymentFilter 
                      ? 'bg-white border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs' 
                      : 'bg-white/80 border-slate-200 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-slate-600">All Accepted</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                  <p className="text-lg font-extrabold text-slate-900">{acceptedQuotes.length}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    ₹{(acceptedTotalValue / 100000).toFixed(1)}L Total Value
                  </p>
                </button>

                {/* 2. Fully Paid */}
                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'FULLY_PAID' ? '' : 'FULLY_PAID')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    paymentFilter === 'FULLY_PAID' 
                      ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/30 shadow-xs' 
                      : 'bg-white/80 border-slate-200 hover:bg-emerald-50/30 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-emerald-800">Fully Paid</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      100%
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-emerald-950">{fullyPaidQuotes.length}</p>
                  <p className="text-[11px] text-emerald-700 mt-0.5 truncate font-medium">
                    ₹{(fullyPaidTotal / 100000).toFixed(1)}L Rec'd (0 Due)
                  </p>
                </button>

                {/* 3. Partially Paid */}
                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'PARTIALLY_PAID' ? '' : 'PARTIALLY_PAID')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    paymentFilter === 'PARTIALLY_PAID' 
                      ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/30 shadow-xs' 
                      : 'bg-white/80 border-slate-200 hover:bg-amber-50/30 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-amber-800">Partially Paid</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
                      Advance
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-amber-950">{partiallyPaidQuotes.length}</p>
                  <p className="text-[11px] text-amber-800 mt-0.5 truncate font-medium">
                    ₹{(partiallyPaidReceived / 100000).toFixed(1)}L Rec'd · ₹{(partiallyPaidPending / 100000).toFixed(1)}L Due
                  </p>
                </button>

                {/* 4. Not Paid */}
                <button
                  type="button"
                  onClick={() => setPaymentFilter(paymentFilter === 'UNPAID' ? '' : 'UNPAID')}
                  className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    paymentFilter === 'UNPAID' 
                      ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/30 shadow-xs' 
                      : 'bg-white/80 border-slate-200 hover:bg-rose-50/30 hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-rose-800">Not Paid / Unpaid</span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">
                      0%
                    </span>
                  </div>
                  <p className="text-lg font-extrabold text-rose-950">{unpaidQuotes.length}</p>
                  <p className="text-[11px] text-rose-700 mt-0.5 truncate font-medium">
                    ₹{(unpaidTotal / 100000).toFixed(1)}L Pending
                  </p>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="bg-surface-card rounded-xl border border-border shadow-sm">
        {/* Filters */}
        <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input type="text" placeholder="Search by number, lead, or client..."
              value={search} onChange={e => setSearch(e.target.value)}
              className={INPUT_CLS + ' pl-9'} />
          </div>
          <select 
            value={statusFilter} 
            onChange={e => { 
              setStatusFilter(e.target.value); 
              if (e.target.value !== 'ACCEPTED') setPaymentFilter(''); 
            }}
            className={INPUT_CLS + ' sm:w-44'}
          >
            <option value="">All Quotation Statuses</option>
            <option value="PENDING_GROUP">Pending Review (Draft/Sent/Viewed)</option>
            {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>{cfg.label}</option>
            ))}
          </select>
          <select 
            value={paymentFilter} 
            onChange={e => setPaymentFilter(e.target.value)}
            className={INPUT_CLS + ' sm:w-44'}
          >
            <option value="">All Payment Statuses</option>
            <option value="FULLY_PAID">Fully Paid (100%)</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="UNPAID">Not Paid / Unpaid (0%)</option>
          </select>
          {(statusFilter || paymentFilter || search) && (
            <button
              type="button"
              onClick={() => { setStatusFilter(''); setPaymentFilter(''); setSearch(''); }}
              className="text-xs text-text-muted hover:text-text-primary underline px-2 py-2 whitespace-nowrap cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-12 text-center text-text-muted">Loading quotations...</div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="w-14 h-14 text-text-muted mx-auto mb-3 opacity-40" />
            <p className="text-text-primary font-semibold">
              {quotations.length === 0 ? 'No quotations yet' : 'No quotations match your filters'}
            </p>
            <p className="text-text-muted text-sm mt-1">
              {quotations.length === 0
                ? 'Open a lead and click "Create Quotation" to get started.'
                : 'Try adjusting your filters.'}
            </p>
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
                          <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center flex-shrink-0">
                            <FileText className="w-4 h-4 text-primary-600" />
                          </div>
                          <div>
                            <Link to={`/sales/quotations/${quote.id}`}
                              className="text-sm font-semibold text-primary-600 hover:text-primary-700 transition-colors">
                              {quote.quotationNumber}
                            </Link>
                            <p className="text-xs text-text-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>{new Date(quote.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                              {quote.company?.name && (
                                <span className="inline-block text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded">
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
                              <span className="text-[10px] font-bold text-slate-500 font-mono">
                                {paidPct}%
                              </span>
                            )}
                          </div>

                          <div className="text-xs space-y-0.5">
                            <div className="flex items-center justify-between gap-2 text-text-muted">
                              <span>Rec'd:</span>
                              <span className={`font-semibold ${totalPaid > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                ₹{Number(totalPaid).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-text-muted">
                              <span>Pending:</span>
                              <span className={`font-semibold ${balanceDue > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                                ₹{Number(balanceDue).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                              </span>
                            </div>
                          </div>

                          {grandTotal > 0 && (
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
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
                        <p className={`text-sm font-medium ${isExpired ? 'text-red-600' : 'text-text-primary'}`}>
                          {new Date(quote.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </p>
                        {isExpired && <p className="text-xs text-red-500 font-semibold">Expired</p>}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link to={`/sales/quotations/${quote.id}`}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors">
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
                                  className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 bg-slate-100 rounded-lg"
                                  title="Editing locked: Full payment received"
                                >
                                  <Lock className="w-3 h-3" /> Paid
                                </span>
                              );
                            }

                            if (isAuthorized) {
                              return (
                                <Link to={`/sales/quotations/${quote.id}/edit`}
                                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-600 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors">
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
