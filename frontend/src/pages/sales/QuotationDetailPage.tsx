import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Printer, Download, Send, CheckCircle, XCircle, Clock, FileText } from 'lucide-react';
import api from '../../services/api';

const STATUS_CONFIG: Record<string, { label: string; cls: string; icon: any }> = {
  DRAFT:    { label: 'Draft',    cls: 'bg-gray-100 text-gray-700 border-gray-200',    icon: FileText },
  SENT:     { label: 'Sent',     cls: 'bg-blue-100 text-blue-700 border-blue-200',    icon: Send },
  VIEWED:   { label: 'Viewed',   cls: 'bg-purple-100 text-purple-700 border-purple-200', icon: Clock },
  ACCEPTED: { label: 'Accepted', cls: 'bg-green-100 text-green-700 border-green-200', icon: CheckCircle },
  REJECTED: { label: 'Rejected', cls: 'bg-red-100 text-red-700 border-red-200',       icon: XCircle },
  EXPIRED:  { label: 'Expired',  cls: 'bg-orange-100 text-orange-700 border-orange-200', icon: Clock },
};

export default function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [quotation, setQuotation] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => { fetchData(); }, [id]);

  const fetchData = async () => {
    try {
      const [qRes, configRes] = await Promise.all([
        api.get(`/sales/quotations/${id}`),
        api.get('/sales/config'),
      ]);
      setQuotation(qRes.data);
      setConfig(configRes.data);
    } catch (err) {
      console.error('Error fetching quotation:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (status: string) => {
    setUpdatingStatus(true);
    try {
      await api.put(`/sales/quotations/${id}/status`, { status });
      setQuotation((prev: any) => ({ ...prev, status }));
    } catch (err) { console.error(err); }
    finally { setUpdatingStatus(false); }
  };

  const handlePrint = () => window.print();

  if (loading) return <div className="p-12 text-center text-text-muted">Loading quotation...</div>;
  if (!quotation) return (
    <div className="p-12 text-center">
      <p className="text-text-primary font-medium">Quotation not found</p>
      <Link to="/sales/quotations" className="text-primary-600 text-sm mt-2 inline-block">← Back to Quotations</Link>
    </div>
  );

  const { lead, lineItems = [], createdBy } = quotation;
  const contact = lead?.contact;
  const statusCfg = STATUS_CONFIG[quotation.status] || STATUS_CONFIG['DRAFT'];
  const StatusIcon = statusCfg.icon;
  const isExpired = new Date(quotation.validUntil) < new Date();

  return (
    <div className="space-y-6">
      {/* Top Bar — hidden on print */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link to="/sales/quotations"
            className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-lighter transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-text-primary">{quotation.quotationNumber}</h1>
            <p className="text-sm text-text-muted">{lead?.title}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Status changer */}
          <select
            value={quotation.status}
            disabled={updatingStatus}
            onChange={e => handleStatusChange(e.target.value)}
            className={`text-xs font-semibold rounded-full border px-3 py-1.5 cursor-pointer focus:outline-none appearance-none transition-colors ${statusCfg.cls}`}
          >
            {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>{cfg.label}</option>
            ))}
          </select>
          <button onClick={handlePrint}
            className="flex items-center gap-2 px-3 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Quotation Document */}
      <div ref={printRef}
        className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden print:shadow-none print:border-none print:rounded-none">

        {/* Header */}
        <div className="bg-gradient-to-r from-primary-600 to-primary-700 px-8 py-7 text-white">
          <div className="flex items-start justify-between">
            <div>
              {config?.companyName ? (
                <h2 className="text-2xl font-bold tracking-tight">{config.companyName}</h2>
              ) : (
                <h2 className="text-2xl font-bold tracking-tight">SK Solar</h2>
              )}
              {config?.companyAddress && <p className="text-primary-100 text-sm mt-1">{config.companyAddress}</p>}
              <div className="flex items-center gap-4 mt-2 text-sm text-primary-100">
                {config?.companyPhone && <span>📞 {config.companyPhone}</span>}
                {config?.companyEmail && <span>✉ {config.companyEmail}</span>}
              </div>
              {config?.gstin && <p className="text-primary-200 text-xs mt-1.5">GSTIN: {config.gstin}</p>}
            </div>
            <div className="text-right">
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white border border-white/30`}>
                <StatusIcon className="w-3.5 h-3.5" />
                {statusCfg.label}
              </div>
              <p className="text-3xl font-black mt-2 tracking-tight">{quotation.quotationNumber}</p>
              <p className="text-primary-200 text-xs mt-1">Solar Installation Quotation</p>
            </div>
          </div>
        </div>

        {/* Meta Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-border border-b border-border">
          {[
            { label: 'Date', value: new Date(quotation.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) },
            { label: 'Valid Until', value: new Date(quotation.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), warn: isExpired },
            { label: 'Prepared By', value: createdBy ? `${createdBy.firstName} ${createdBy.lastName}` : '—' },
            { label: 'Version', value: `v${quotation.version}${quotation.isLatestVersion ? ' (latest)' : ''}` },
          ].map(({ label, value, warn }) => (
            <div key={label} className="px-6 py-4">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider">{label}</p>
              <p className={`text-sm font-semibold mt-1 ${warn ? 'text-red-600' : 'text-text-primary'}`}>
                {value}{warn && ' (Expired)'}
              </p>
            </div>
          ))}
        </div>

        {/* Billed To */}
        <div className="px-8 py-6 border-b border-border bg-surface">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-bold text-text-muted uppercase tracking-widest mb-2">Billed To</p>
              {contact ? (
                <div className="space-y-0.5">
                  <p className="text-base font-bold text-text-primary">{contact.firstName} {contact.lastName}</p>
                  {contact.companyName && <p className="text-sm text-text-secondary">{contact.companyName}</p>}
                  {contact.email && <p className="text-sm text-text-muted">{contact.email}</p>}
                  {contact.phone && <p className="text-sm text-text-muted">{contact.phone}</p>}
                  {contact.address && <p className="text-sm text-text-muted">{contact.address}</p>}
                </div>
              ) : (
                <p className="text-sm text-text-muted italic">No contact linked</p>
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-text-muted uppercase tracking-widest mb-2">Lead / Project</p>
              <p className="text-base font-bold text-text-primary">{lead?.title}</p>
              {lead?.kNumber && <p className="text-sm text-text-muted mt-0.5">K-Number: {lead.kNumber}</p>}
              {lead?.discom && <p className="text-sm text-text-muted">DISCOM: {lead.discom}</p>}
              {lead?.requiredCapacity && <p className="text-sm text-text-muted">Required Capacity: {lead.requiredCapacity} kW</p>}
              {lead?.connectionType && <p className="text-sm text-text-muted">Type: {lead.connectionType.replace(/_/g, ' ')}</p>}
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="px-8 py-6">
          <table className="min-w-full">
            <thead>
              <tr className="border-b-2 border-border">
                <th className="pb-3 text-left text-xs font-bold text-text-muted uppercase tracking-wider w-8">#</th>
                <th className="pb-3 text-left text-xs font-bold text-text-muted uppercase tracking-wider">Description</th>
                <th className="pb-3 text-center text-xs font-bold text-text-muted uppercase tracking-wider w-16">HSN/SAC</th>
                <th className="pb-3 text-right text-xs font-bold text-text-muted uppercase tracking-wider w-16">Qty</th>
                <th className="pb-3 text-right text-xs font-bold text-text-muted uppercase tracking-wider w-20">Unit</th>
                <th className="pb-3 text-right text-xs font-bold text-text-muted uppercase tracking-wider w-28">Rate (₹)</th>
                <th className="pb-3 text-right text-xs font-bold text-text-muted uppercase tracking-wider w-20">GST %</th>
                <th className="pb-3 text-right text-xs font-bold text-text-muted uppercase tracking-wider w-28">GST Amt (₹)</th>
                <th className="pb-3 text-right text-xs font-bold text-text-muted uppercase tracking-wider w-28">Total (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lineItems.map((item: any, i: number) => {
                const base = item.quantity * item.unitRate;
                const afterDiscount = base - (item.discount || 0);
                const taxAmt = item.taxAmount || (afterDiscount * (item.taxPercentage / 100));
                const total = item.totalAmount || (afterDiscount + taxAmt);
                return (
                  <tr key={item.id} className="hover:bg-surface transition-colors">
                    <td className="py-3.5 pr-4 text-sm text-text-muted">{i + 1}</td>
                    <td className="py-3.5 pr-4">
                      <p className="text-sm font-semibold text-text-primary">{item.description}</p>
                      {item.hsnSacCode && <p className="text-xs text-text-muted mt-0.5">HSN: {item.hsnSacCode}</p>}
                    </td>
                    <td className="py-3.5 text-center text-xs text-text-muted">{item.hsnSacCode || '—'}</td>
                    <td className="py-3.5 text-right text-sm text-text-primary">{item.quantity}</td>
                    <td className="py-3.5 text-right text-xs text-text-muted">{item.unit}</td>
                    <td className="py-3.5 text-right text-sm text-text-primary">{item.unitRate.toLocaleString('en-IN')}</td>
                    <td className="py-3.5 text-right text-sm text-text-muted">{item.taxPercentage}%</td>
                    <td className="py-3.5 text-right text-sm text-text-muted">{taxAmt.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</td>
                    <td className="py-3.5 text-right text-sm font-semibold text-text-primary">{total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Totals */}
          <div className="flex justify-end mt-6">
            <div className="w-72 space-y-2">
              <div className="flex justify-between text-sm text-text-secondary">
                <span>Sub Total</span>
                <span className="font-medium">₹{Number(quotation.subTotal).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
              {quotation.totalDiscount > 0 && (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Discount</span>
                  <span className="font-medium">– ₹{Number(quotation.totalDiscount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                </div>
              )}
              <div className="flex justify-between text-sm text-text-secondary">
                <span>Total GST</span>
                <span className="font-medium">₹{Number(quotation.totalTax).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-text-primary pt-2 border-t-2 border-border">
                <span>Grand Total</span>
                <span>₹{Number(quotation.grandTotal).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
              </div>
              <p className="text-xs text-text-muted text-right italic">
                {numberToWords(Math.round(quotation.grandTotal))} Only
              </p>
            </div>
          </div>
        </div>

        {/* Terms & Notes */}
        {(quotation.termsConditions || quotation.clientNotes) && (
          <div className="px-8 py-5 border-t border-border bg-surface grid grid-cols-1 md:grid-cols-2 gap-6">
            {quotation.termsConditions && (
              <div>
                <p className="text-xs font-bold text-text-muted uppercase tracking-widest mb-2">Terms & Conditions</p>
                <p className="text-sm text-text-secondary whitespace-pre-line leading-relaxed">{quotation.termsConditions}</p>
              </div>
            )}
            {quotation.clientNotes && (
              <div>
                <p className="text-xs font-bold text-text-muted uppercase tracking-widest mb-2">Notes</p>
                <p className="text-sm text-text-secondary whitespace-pre-line leading-relaxed">{quotation.clientNotes}</p>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-8 py-5 border-t border-border flex items-center justify-between">
          <p className="text-xs text-text-muted">
            This is a computer generated quotation and does not require a physical signature.
          </p>
          <div className="text-right">
            <p className="text-xs text-text-muted font-medium">For {config?.companyName || 'SK Solar'}</p>
            <div className="h-10 border-b border-border w-32 mt-4 ml-auto" />
            <p className="text-xs text-text-muted mt-1">Authorised Signatory</p>
          </div>
        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #root, #root * { visibility: hidden; }
          .print\\:hidden { display: none !important; }
          [ref="printRef"], [ref="printRef"] * { visibility: visible; }
          .bg-surface-card { box-shadow: none !important; }
        }
      `}</style>
    </div>
  );
}

// Simple number to words for Indian amounts
function numberToWords(num: number): string {
  if (num === 0) return 'Zero Rupees';
  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convert = (n: number): string => {
    if (n < 20) return units[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + units[n % 10] : '');
    if (n < 1000) return units[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convert(n % 100) : '');
    if (n < 100000) return convert(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + convert(n % 1000) : '');
    if (n < 10000000) return convert(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + convert(n % 100000) : '');
    return convert(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + convert(n % 10000000) : '');
  };

  return convert(num) + ' Rupees';
}
