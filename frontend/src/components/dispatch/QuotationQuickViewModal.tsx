import { useState, useEffect } from 'react';
import { X, FileText, ExternalLink, Calendar, MapPin, Printer } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { Link } from 'react-router-dom';
import api from '../../services/api';

interface QuotationQuickViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation?: any;
  quotationId?: string | null;
}

export default function QuotationQuickViewModal({ isOpen, onClose, quotation: initialQuote, quotationId }: QuotationQuickViewModalProps) {
  const { canAccessSalesCrm, isSuperAdmin } = useAuthStore();
  const hasCrmAccess = isSuperAdmin() || (typeof canAccessSalesCrm === 'function' ? canAccessSalesCrm() : false);

  const [quotation, setQuotation] = useState<any | null>(initialQuote || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuote) {
      setQuotation(initialQuote);
    } else if (isOpen && quotationId) {
      fetchQuotation(quotationId);
    }
  }, [isOpen, quotationId, initialQuote]);

  const fetchQuotation = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/sales/quotations/${id}`);
      setQuotation(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load quotation');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const formatINR = (val: number | null | undefined) => {
    if (val === null || val === undefined) return '₹0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const lineItems = quotation?.lineItems || [];
  const buyerName = quotation?.buyerName || quotation?.dealer?.name || 'Customer';
  const buyerGst = quotation?.buyerGst || quotation?.dealer?.gstin || 'N/A';
  const buyerAddress = quotation?.buyerAddress || quotation?.dealer?.address || quotation?.destination || 'N/A';

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACCEPTED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">Accepted & Active</span>;
      case 'SENT':
        return <span className="px-2 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-800 border border-blue-300">Sent to Client</span>;
      case 'DELIVERED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-black bg-purple-100 text-purple-800 border border-purple-300">Delivered</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-xs font-black bg-slate-100 text-slate-800 border border-slate-300">{status || 'Draft'}</span>;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface-card rounded-2xl w-full max-w-4xl p-6 sm:p-7 shadow-2xl my-6 border border-border" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-text-primary">
                  Quotation #{quotation?.quotationNumber || 'Loading...'}
                </h3>
                {quotation?.status && getStatusBadge(quotation.status)}
              </div>
              <p className="text-xs text-text-muted mt-0.5">
                Official Quotation Document • In-Dispatch Snapshot View
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasCrmAccess && quotation?.id && (
              <Link
                to={`/sales/quotations/${quotation.id}`}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-50 hover:bg-primary-100 text-primary-700 dark:bg-primary-950/40 dark:text-primary-300 rounded-xl text-xs font-bold transition-all border border-primary-200 dark:border-primary-800"
                title="Open in Sales CRM"
              >
                <span>Open in Sales CRM</span>
                <ExternalLink size={13} />
              </Link>
            )}
            <button
              onClick={() => window.print()}
              className="p-2 text-text-muted hover:text-text-primary rounded-xl hover:bg-surface-hover transition-colors cursor-pointer"
              title="Print Summary"
            >
              <Printer size={18} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-text-muted hover:text-text-primary rounded-xl hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        {loading ? (
          <div className="p-16 text-center text-text-muted text-xs">
            <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading quotation details...
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs">
            {error}
          </div>
        ) : !quotation ? (
          <div className="p-8 text-center text-text-muted text-xs">
            No quotation data found.
          </div>
        ) : (
          <div className="mt-5 space-y-6 max-h-[75vh] overflow-y-auto pr-1">
            {/* Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-surface p-4 rounded-xl border border-border text-xs">
              <div>
                <span className="text-text-muted text-[10px] uppercase font-bold tracking-wider block">Quote Date</span>
                <span className="font-bold text-text-primary mt-0.5 block flex items-center gap-1">
                  <Calendar size={13} className="text-primary-500" />
                  {quotation.date ? new Date(quotation.date).toLocaleDateString('en-IN') : 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-text-muted text-[10px] uppercase font-bold tracking-wider block">Valid Until</span>
                <span className="font-bold text-text-primary mt-0.5 block">
                  {quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString('en-IN') : 'Standard Validity'}
                </span>
              </div>
              <div>
                <span className="text-text-muted text-[10px] uppercase font-bold tracking-wider block">Fulfillment Office</span>
                <span className="font-bold text-text-primary mt-0.5 block truncate" title={quotation.office?.name || 'Assigned Office'}>
                  {quotation.office?.name || 'Jaipur Central Godown'}
                </span>
              </div>
              <div>
                <span className="text-text-muted text-[10px] uppercase font-bold tracking-wider block">Payment Terms</span>
                <span className="font-bold text-text-primary mt-0.5 block truncate">
                  {quotation.paymentTerms || '100% Advance Payment'}
                </span>
              </div>
            </div>

            {/* Parties: Buyer & Consignee */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-surface border border-border text-xs space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-text-muted block">
                  Buyer / Customer Details
                </span>
                <div className="font-extrabold text-sm text-text-primary">{buyerName}</div>
                <div className="text-text-secondary flex items-start gap-1">
                  <MapPin size={13} className="text-text-muted flex-shrink-0 mt-0.5" />
                  <span>{buyerAddress}</span>
                </div>
                <div className="text-[11px] text-text-muted font-mono">GSTIN: <b className="text-text-secondary">{buyerGst}</b></div>
              </div>

              <div className="p-4 rounded-xl bg-surface border border-border text-xs space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-text-muted block">
                  Consignee / Shipping Address
                </span>
                <div className="font-extrabold text-sm text-text-primary">
                  {quotation.consigneeName || buyerName}
                </div>
                <div className="text-text-secondary flex items-start gap-1">
                  <MapPin size={13} className="text-text-muted flex-shrink-0 mt-0.5" />
                  <span>{quotation.consigneeAddress || quotation.destination || buyerAddress}</span>
                </div>
                {quotation.consigneeGst && (
                  <div className="text-[11px] text-text-muted font-mono">GSTIN: <b className="text-text-secondary">{quotation.consigneeGst}</b></div>
                )}
              </div>
            </div>

            {/* Line Items Table */}
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="p-3 bg-surface border-b border-border font-bold text-xs text-text-primary">
                Quotation Items ({lineItems.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-hover/70 text-text-secondary font-bold border-b border-border">
                  <tr>
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Item Description</th>
                    <th className="p-2.5 text-right">Quantity</th>
                    <th className="p-2.5 text-right">Unit Rate</th>
                    <th className="p-2.5 text-right">Tax (GST)</th>
                    <th className="p-2.5 text-right">Total Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lineItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-text-muted">
                        No line items recorded on this quotation snapshot.
                      </td>
                    </tr>
                  ) : (
                    lineItems.map((item: any, idx: number) => (
                      <tr key={item.id || idx} className="hover:bg-surface-hover/40 transition-colors">
                        <td className="p-2.5 text-text-muted font-mono">{idx + 1}</td>
                        <td className="p-2.5 font-bold text-text-primary">
                          {item.description || item.product?.name || 'Product'}
                          {item.wattsPerPanel && (
                            <span className="block text-[10px] text-text-muted font-normal">
                              {item.wattsPerPanel}W • ₹{item.ratePerWatt || 0}/Watt
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-bold text-text-primary">
                          {item.quantity} {item.unit || item.product?.unit || 'Nos'}
                        </td>
                        <td className="p-2.5 text-right text-text-secondary font-mono">
                          {formatINR(item.unitRate)}
                        </td>
                        <td className="p-2.5 text-right text-text-muted">
                          {item.taxPercentage ? `${item.taxPercentage}%` : 'Included'}
                        </td>
                        <td className="p-2.5 text-right font-extrabold text-text-primary font-mono">
                          {formatINR(item.totalAmount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Financial Summary */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 p-4 rounded-xl bg-surface border border-border text-xs">
              <div className="space-y-1 max-w-sm">
                <span className="font-bold text-text-secondary block text-[11px] uppercase tracking-wider">
                  Quotation Notes & Terms
                </span>
                <p className="text-text-muted leading-relaxed">
                  {quotation.clientNotes || quotation.termsConditions || 'Standard warranty and fulfillment terms apply.'}
                </p>
              </div>

              <div className="space-y-1.5 sm:w-64 text-right">
                <div className="flex justify-between text-text-muted">
                  <span>Subtotal:</span>
                  <span className="font-mono">{formatINR(quotation.subTotal)}</span>
                </div>
                {quotation.totalDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Special Discount:</span>
                    <span className="font-mono">- {formatINR(quotation.totalDiscount)}</span>
                  </div>
                )}
                {quotation.totalTax > 0 && (
                  <div className="flex justify-between text-text-muted">
                    <span>Total GST:</span>
                    <span className="font-mono">{formatINR(quotation.totalTax)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-border flex justify-between items-baseline font-black text-sm text-text-primary">
                  <span>Grand Total:</span>
                  <span className="text-base text-primary-600 font-mono">{formatINR(quotation.grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
          <span className="text-[11px] text-text-muted">
            Read-only dispatch copy. Authorized under Sales CRM Quotation engine.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-surface hover:bg-surface-hover text-text-primary border border-border rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
