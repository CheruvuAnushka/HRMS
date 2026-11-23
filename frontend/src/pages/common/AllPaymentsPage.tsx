import { useState, useEffect, useMemo } from 'react';
import { 
  IndianRupee, 
  Search, 
  Download, 
  RefreshCw, 
  Filter, 
  X, 
  Truck, 
  FileText, 
  Building2, 
  Clock, 
  CheckCircle2, 
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Copy,
  Check
} from 'lucide-react';
import api from '../../services/api';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import PeriodSelectorDropdown from '../../components/common/PeriodSelectorDropdown';
import QuotationQuickViewModal from '../../components/dispatch/QuotationQuickViewModal';
import DealerQuickViewModal from '../../components/dispatch/DealerQuickViewModal';
import { exportToExcelWithFilterHeader } from '../../utils/export';

interface AllPaymentsPageProps {
  module: 'sales' | 'dispatch';
}

export default function AllPaymentsPage({ module }: AllPaymentsPageProps) {
  const [payments, setPayments] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOfficeId, setSelectedOfficeId] = useState('');
  const [paymentModeFilter, setPaymentModeFilter] = useState('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  // Quick View Modals
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [selectedDealerId, setSelectedDealerId] = useState<string | null>(null);

  const fetchPayments = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const endpoint = module === 'dispatch' ? '/dispatch/payments' : '/sales/payments';
      const [payRes, offRes] = await Promise.all([
        api.get(endpoint, {
          params: {
            search: searchTerm || undefined,
            officeId: selectedOfficeId || undefined,
            paymentMode: paymentModeFilter !== 'ALL' ? paymentModeFilter : undefined,
            timeframe: timeframeFilter || undefined,
            date: dateFilter || undefined,
            startDate: startDateFilter || undefined,
            endDate: endDateFilter || undefined,
          }
        }),
        api.get('/dispatch/offices').catch(() => ({ data: [] }))
      ]);

      setPayments(payRes.data?.payments || []);
      setOffices(offRes.data || []);
    } catch (err) {
      console.error('Failed to load payments ledger:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, [selectedOfficeId, paymentModeFilter, timeframeFilter, dateFilter, startDateFilter, endDateFilter]);

  // Handle Search on Enter or debounced
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPayments();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Top summary KPIs
  const kpis = useMemo(() => {
    const total = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const count = payments.length;

    const todayStr = new Date().toDateString();
    const todayTotal = payments
      .filter((p) => p.paymentDate && new Date(p.paymentDate).toDateString() === todayStr)
      .reduce((sum, p) => sum + (p.amount || 0), 0);

    const now = new Date();
    const thisMonthTotal = payments
      .filter((p) => {
        if (!p.paymentDate) return false;
        const d = new Date(p.paymentDate);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((sum, p) => sum + (p.amount || 0), 0);

    return { total, count, todayTotal, thisMonthTotal };
  }, [payments]);

  // Export to Excel
  const handleExportToExcel = () => {
    if (payments.length === 0) return;

    const dataToExport = payments.map((p) => {
      const q = p.quotation;
      const o = q?.dispatchOrder;
      return {
        'Payment Date': p.paymentDate ? new Date(p.paymentDate).toLocaleString('en-IN') : 'N/A',
        'Amount (INR)': p.amount || 0,
        'Payment Mode': p.paymentMode || 'N/A',
        'Reference / UTR': p.referenceNumber || 'N/A',
        'Quotation Number': q?.quotationNumber || 'N/A',
        'Buyer Name': q?.buyerName || 'N/A',
        'Quote Grand Total': q?.grandTotal || 0,
        'Dealer Partner': q?.dealer?.name || 'Direct / None',
        'Linked Order #': o?.orderNumber || 'Pending Dispatch Creation',
        'Order Status': o?.status || 'N/A',
        'Fulfillment Office': o?.office?.name || q?.office?.name || 'N/A',
        'Recorded By': p.receivedBy ? `${p.receivedBy.firstName} ${p.receivedBy.lastName}` : 'System',
        'Gate Verification': o?.isPaymentVerified ? (o.paymentNotes?.includes('CREDIT') ? 'Approved on Credit' : 'Verified') : 'Pending',
        'Notes': p.notes || ''
      };
    });

    const officeName = offices.find((off) => off.id === selectedOfficeId)?.name || 'All Offices';

    exportToExcelWithFilterHeader(
      dataToExport,
      `Payments_Ledger_${new Date().toISOString().split('T')[0]}`,
      {
        title: 'Central Payments & Settlement Ledger',
        generatedAt: new Date().toLocaleString('en-IN'),
        filters: {
          'Module': module.toUpperCase(),
          'Office / Godown': selectedOfficeId ? officeName : undefined,
          'Payment Mode': paymentModeFilter !== 'ALL' ? paymentModeFilter : undefined,
          'Period': timeframeFilter || dateFilter || (startDateFilter ? `${startDateFilter} to ${endDateFilter}` : undefined),
          'Search Term': searchTerm || undefined,
        }
      },
      'Payments Ledger'
    );
  };

  const getPaymentModeBadge = (mode: string) => {
    switch (mode) {
      case 'UPI':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">UPI</span>;
      case 'BANK_TRANSFER':
      case 'NEFT':
      case 'RTGS':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">{mode.replace('_', ' ')}</span>;
      case 'CASH':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">CASH</span>;
      case 'CHEQUE':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">CHEQUE</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200">{mode}</span>;
    }
  };

  const hasActiveFilters = Boolean(
    selectedOfficeId || 
    paymentModeFilter !== 'ALL' || 
    timeframeFilter || 
    dateFilter || 
    startDateFilter || 
    endDateFilter || 
    searchTerm.trim()
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* ─── Executive Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-100 dark:border-emerald-800">
              <IndianRupee size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">All Payments & Settlements</h1>
              <p className="text-xs text-text-muted mt-0.5">
                Central ledger of customer installments, advance deposits, and settlement payments linked to Quotations and Dispatch Orders.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => fetchPayments(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-xl transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleExportToExcel}
            disabled={payments.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-text-primary bg-surface hover:bg-surface-hover border border-border rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Download size={14} className="text-emerald-600" />
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* ─── Financial Summary Cards ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Collected */}
        <div className="p-4 bg-surface-card border border-border rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-text-secondary">Total Collected</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
              <IndianRupee size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-text-primary">
              {formatCurrency(kpis.total)}
            </span>
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            Across <b>{kpis.count}</b> recorded transactions
          </div>
        </div>

        {/* Today's Collections */}
        <div className="p-4 bg-surface-card border border-border rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-text-secondary">Today's Collections</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-blue-600 dark:text-blue-400">
              {formatCurrency(kpis.todayTotal)}
            </span>
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            Settled today
          </div>
        </div>

        {/* This Month's Collections */}
        <div className="p-4 bg-surface-card border border-border rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-text-secondary">This Month</span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-purple-600 dark:text-purple-400">
              {formatCurrency(kpis.thisMonthTotal)}
            </span>
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            Current calendar month
          </div>
        </div>

        {/* Transactions Count */}
        <div className="p-4 bg-surface-card border border-border rounded-2xl shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-text-secondary">Total Entries</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
              <FileText size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-text-primary">
              {payments.length}
            </span>
          </div>
          <div className="text-[11px] text-text-muted mt-1">
            Filtered payments count
          </div>
        </div>
      </div>

      {/* ─── Command Filter Bar ─── */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap">
          {/* Godown Searchable Dropdown */}
          <div className="w-56">
            <SearchableDropdown
              options={[
                { value: '', label: 'All Godowns & Offices' },
                ...offices.map((off) => ({
                  value: off.id,
                  label: off.name,
                }))
              ]}
              value={selectedOfficeId}
              onChange={setSelectedOfficeId}
              placeholder="All Godowns"
              allowClear={true}
              buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
            />
          </div>

          {/* Payment Mode Selector */}
          <select
            value={paymentModeFilter}
            onChange={(e) => setPaymentModeFilter(e.target.value)}
            className="px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium focus:ring-2 focus:ring-primary-500 focus:outline-hidden cursor-pointer"
          >
            <option value="ALL">All Payment Modes</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
            <option value="CASH">Cash</option>
            <option value="CHEQUE">Cheque</option>
            <option value="CREDIT_CARD">Credit Card</option>
            <option value="OTHER">Other</option>
          </select>

          {/* Period Selector Dropdown */}
          <PeriodSelectorDropdown
            timeframe={timeframeFilter}
            date={dateFilter}
            startDate={startDateFilter}
            endDate={endDateFilter}
            onChange={(val) => {
              setTimeframeFilter(val.timeframe || '');
              setDateFilter(val.date || '');
              setStartDateFilter(val.startDate || '');
              setEndDateFilter(val.endDate || '');
            }}
            onClear={() => {
              setTimeframeFilter('');
              setDateFilter('');
              setStartDateFilter('');
              setEndDateFilter('');
            }}
          />
        </div>

        {/* Quick Search */}
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search Quote #, Order #, UTR, Buyer, Staff..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-hidden"
          />
          <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2.5 text-text-muted hover:text-text-primary cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ─── Active Filter Pills ─── */}
      {hasActiveFilters && (
        <div className="flex items-center gap-2 flex-wrap text-xs bg-surface-card p-3 rounded-xl border border-border">
          <span className="font-semibold text-text-muted flex items-center gap-1">
            <Filter size={12} /> Active Filters:
          </span>

          {selectedOfficeId && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-semibold">
              <Building2 size={12} />
              Office: {offices.find(o => o.id === selectedOfficeId)?.name || selectedOfficeId}
              <button onClick={() => setSelectedOfficeId('')} className="hover:text-indigo-900 cursor-pointer ml-0.5">
                <X size={12} />
              </button>
            </span>
          )}

          {paymentModeFilter !== 'ALL' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-semibold">
              Mode: {paymentModeFilter}
              <button onClick={() => setPaymentModeFilter('ALL')} className="hover:text-purple-900 cursor-pointer ml-0.5">
                <X size={12} />
              </button>
            </span>
          )}

          {(timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-semibold">
              <Clock size={12} />
              Period Active
              <button
                onClick={() => {
                  setTimeframeFilter('');
                  setDateFilter('');
                  setStartDateFilter('');
                  setEndDateFilter('');
                }}
                className="hover:text-blue-900 cursor-pointer ml-0.5"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {searchTerm.trim() && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-text-primary border border-border font-semibold">
              Search: "{searchTerm}"
              <button onClick={() => setSearchTerm('')} className="hover:text-text-primary cursor-pointer ml-0.5">
                <X size={12} />
              </button>
            </span>
          )}

          <button
            onClick={() => {
              setSelectedOfficeId('');
              setPaymentModeFilter('ALL');
              setTimeframeFilter('');
              setDateFilter('');
              setStartDateFilter('');
              setEndDateFilter('');
              setSearchTerm('');
            }}
            className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer ml-auto"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* ─── Payments Table ─── */}
      <div className="bg-surface-card border border-border rounded-2xl overflow-hidden shadow-2xs">
        {loading ? (
          <div className="flex items-center justify-center p-12">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-text-muted">Loading payments ledger...</p>
            </div>
          </div>
        ) : payments.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-text-muted flex items-center justify-center mx-auto mb-3">
              <IndianRupee size={24} />
            </div>
            <h3 className="text-sm font-bold text-text-primary">No Payments Found</h3>
            <p className="text-xs text-text-muted mt-1 max-w-sm mx-auto">
              No payment transactions match your current search and filters. Try adjusting the period or search term.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-surface text-text-muted font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Quotation (Buyer)</th>
                  <th className="py-3 px-4">Linked Order & Godown</th>
                  <th className="py-3 px-4">Amount & Mode</th>
                  <th className="py-3 px-4">UTR / Reference</th>
                  <th className="py-3 px-4">Received By</th>
                  <th className="py-3 px-4">Gate Status</th>
                  <th className="py-3 px-4 text-right">Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => {
                  const q = p.quotation;
                  const o = q?.dispatchOrder;
                  const isCreditGate = o?.paymentNotes?.includes('CREDIT') || q?.paymentTerms?.toLowerCase().includes('credit');

                  return (
                    <tr key={p.id} className="hover:bg-surface-hover/50 transition-colors">
                      {/* Date & Time */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-text-primary">
                          {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
                        </div>
                        <div className="text-[10px] text-text-muted">
                          {p.paymentDate ? new Date(p.paymentDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}
                        </div>
                      </td>

                      {/* Quotation & Buyer */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedQuoteId(q?.id)}
                            className="font-bold text-primary-600 hover:text-primary-700 hover:underline cursor-pointer flex items-center gap-0.5"
                            title="Quick view quotation items & details"
                          >
                            <span>{q?.quotationNumber || 'N/A'}</span>
                            <ExternalLink size={10} />
                          </button>
                        </div>
                        <div className="font-medium text-text-secondary truncate max-w-[180px] mt-0.5">
                          {q?.buyerName || 'Direct Client'}
                        </div>
                        {q?.dealer && (
                          <button
                            type="button"
                            onClick={() => setSelectedDealerId(q.dealer.id)}
                            className="text-[10px] text-text-muted hover:text-primary-600 hover:underline cursor-pointer block mt-0.5"
                            title="View dealer partner details"
                          >
                            Dealer: {q.dealer.name}
                          </button>
                        )}
                      </td>

                      {/* Linked Dispatch Order */}
                      <td className="py-3 px-4">
                        {o ? (
                          <div>
                            <a
                              href={`/dispatch/orders/${o.id}`}
                              className="font-bold text-text-primary hover:text-primary-600 hover:underline flex items-center gap-1"
                            >
                              <Truck size={12} className="text-primary-600" />
                              <span>#{o.orderNumber}</span>
                            </a>
                            <div className="text-[10px] text-text-muted mt-0.5 flex items-center gap-1">
                              <Building2 size={10} />
                              <span>{o.office?.name || q?.office?.name || 'Assigned Godown'}</span>
                            </div>
                            <div className="mt-1">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-surface border border-border text-text-secondary">
                                {o.status}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-text-muted italic text-[11px]">Pending Acceptance</span>
                        )}
                      </td>

                      {/* Amount & Mode */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(p.amount)}
                        </div>
                        <div className="mt-1">
                          {getPaymentModeBadge(p.paymentMode)}
                        </div>
                      </td>

                      {/* UTR / Ref Number */}
                      <td className="py-3 px-4">
                        {p.referenceNumber ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-text-primary bg-surface px-2 py-0.5 rounded border border-border">
                              {p.referenceNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(p.referenceNumber, p.id)}
                              className="text-text-muted hover:text-text-primary cursor-pointer p-0.5"
                              title="Copy reference number"
                            >
                              {copiedId === p.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                            </button>
                          </div>
                        ) : (
                          <span className="text-text-muted italic text-[11px]">No Reference #</span>
                        )}
                        {p.notes && (
                          <div className="text-[10px] text-text-muted mt-1 max-w-[200px] truncate" title={p.notes}>
                            {p.notes}
                          </div>
                        )}
                      </td>

                      {/* Received By */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-text-primary">
                          {p.receivedBy ? `${p.receivedBy.firstName} ${p.receivedBy.lastName}` : 'System'}
                        </div>
                        <div className="text-[10px] text-text-muted">
                          {p.receivedBy?.email || ''}
                        </div>
                      </td>

                      {/* Gate Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {o?.isPaymentVerified ? (
                          isCreditGate ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              <ShieldCheck size={11} /> Approved on Credit
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 size={11} /> Gate Unlocked
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            Locked Gate
                          </span>
                        )}
                      </td>

                      {/* Proof Document */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {p.receiptUrl ? (
                          <a
                            href={p.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-primary-600 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 rounded-lg hover:bg-primary-100 transition-colors"
                          >
                            <ExternalLink size={11} />
                            <span>Receipt</span>
                          </a>
                        ) : (
                          <span className="text-text-muted text-[11px] italic">No doc</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Reusable In-Dispatch / In-CRM Quick View Modals ─── */}
      {selectedQuoteId && (
        <QuotationQuickViewModal
          quotationId={selectedQuoteId}
          isOpen={true}
          onClose={() => setSelectedQuoteId(null)}
        />
      )}

      {selectedDealerId && (
        <DealerQuickViewModal
          dealerId={selectedDealerId}
          isOpen={true}
          onClose={() => setSelectedDealerId(null)}
        />
      )}
    </div>
  );
}
