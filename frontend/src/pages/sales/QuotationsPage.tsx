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
  const [userIdFilter, setUserIdFilter] = useState(searchParams.get('userId') || '');

  useEffect(() => {
    const s = searchParams.get('status');
    if (s !== null) setStatusFilter(s);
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
    const matchStatus = !statusFilter || q.status === statusFilter;
    const matchUser = !userIdFilter || q.createdById === userIdFilter || q.assignedToId === userIdFilter;
    return matchSearch && matchStatus && matchUser;
  });

  const totalValue = quotations.reduce((sum, q) => sum + (q.grandTotal || 0), 0);
  const acceptedValue = quotations.filter(q => q.status === 'ACCEPTED').reduce((sum, q) => sum + (q.grandTotal || 0), 0);

  const handleExportQuotations = () => {
    if (!filtered.length) return;
    const exportData = filtered.map((q: any) => ({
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
      'Grand Total (INR)': q.grandTotal || 0,
      'Payment Terms': q.paymentTerms || '',
      'Delivery Terms': q.termsOfDelivery || '',
      'Status': q.status || '',
      'Created By': q.createdBy ? `${q.createdBy.firstName || ''} ${q.createdBy.lastName || ''}`.trim() : '',
    }));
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

      {/* Summary KPIs */}
      {quotations.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Total', value: quotations.length, sub: `₹${(totalValue / 100000).toFixed(1)}L`, color: 'bg-blue-100 text-blue-600' },
            { label: 'Accepted', value: quotations.filter(q => q.status === 'ACCEPTED').length, sub: `₹${(acceptedValue / 100000).toFixed(1)}L`, color: 'bg-green-100 text-green-600' },
            { label: 'Pending', value: quotations.filter(q => ['DRAFT', 'SENT', 'VIEWED'].includes(q.status)).length, sub: 'awaiting response', color: 'bg-yellow-100 text-yellow-600' },
            { label: 'Rejected', value: quotations.filter(q => q.status === 'REJECTED').length, sub: 'not accepted', color: 'bg-red-100 text-red-600' },
          ].map(({ label, value, sub, color }) => (
            <div key={label} className="bg-surface-card rounded-xl border border-border shadow-sm p-4 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
                <IndianRupee className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xl font-bold text-text-primary">{value}</p>
                <p className="text-xs font-medium text-text-muted">{label}</p>
                <p className="text-xs text-text-muted opacity-70">{sub}</p>
              </div>
            </div>
          ))}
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
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className={INPUT_CLS + ' sm:w-40'}>
            <option value="">All Statuses</option>
            {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>{cfg.label}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-12 text-center text-text-muted">Loading quotations...</div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="w-14 h-14 text-text-muted mx-auto mb-3 opacity-40" />
            <p className="text-text-primary font-semibold">
              {quotations.length === 0 ? 'No quotations yet' : 'No quotations match your search'}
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
                  <th className="px-6 py-3.5 text-right text-xs font-semibold text-text-muted uppercase tracking-wider">Amount</th>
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
                          ₹{Number(quote.grandTotal).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </p>
                        <p className="text-xs text-text-muted">{(quote.lineItems?.length || 0)} items</p>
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
                            const totalPaid = Number(quote.totalPaid) || 0;
                            const grandTotal = Number(quote.grandTotal) || 0;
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
