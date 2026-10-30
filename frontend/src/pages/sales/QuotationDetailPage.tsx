import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Printer, 
  Send, 
  CheckCircle, 
  XCircle, 
  Clock, 
  FileText, 
  Download,
  CreditCard,
  Plus,
  Receipt,
  X,
  Edit2,
  Trash2,
  Lock,
  Paperclip,
  Upload,
  ExternalLink,
  Eye
} from 'lucide-react';
import api from '../../services/api';
import { exportToCSV } from '../../utils/export';
import { getLocalDateStr } from '../../utils/date';
import { useAuthStore } from '../../stores/authStore';

const STATUS_CONFIG: Record<string, { label: string; cls: string; icon: any }> = {
  DRAFT:     { label: 'Draft',     cls: 'bg-gray-100 text-gray-700 border-gray-200',     icon: FileText },
  SUBMITTED: { label: 'Submitted', cls: 'bg-indigo-100 text-indigo-700 border-indigo-200', icon: Send },
  SENT:      { label: 'Sent',      cls: 'bg-blue-100 text-blue-700 border-blue-200',     icon: Send },
  VIEWED:    { label: 'Viewed',    cls: 'bg-purple-100 text-purple-700 border-purple-200', icon: Clock },
  ACCEPTED:  { label: 'Accepted',  cls: 'bg-green-100 text-green-700 border-green-200',  icon: CheckCircle },
  REJECTED:  { label: 'Rejected',  cls: 'bg-red-100 text-red-700 border-red-200',        icon: XCircle },
  DELIVERED: { label: 'Delivered', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: CheckCircle },
  EXPIRED:   { label: 'Expired',   cls: 'bg-orange-100 text-orange-700 border-orange-200', icon: Clock },
};

// Fallback Indian currency number-to-words
function numberToWords(amount: number): string {
  if (!amount || amount === 0) return 'INR Zero Only';
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const inWords = (num: number): string => {
    if (num < 20) return a[num];
    if (num < 100) return b[Math.floor(num / 10)] + (num % 10 !== 0 ? ' ' + a[num % 10] : ' ');
    if (num < 1000) return inWords(Math.floor(num / 100)) + 'Hundred ' + (num % 100 !== 0 ? inWords(num % 100) : '');
    if (num < 100000) return inWords(Math.floor(num / 1000)) + 'Thousand ' + (num % 1000 !== 0 ? inWords(num % 1000) : '');
    if (num < 10000000) return inWords(Math.floor(num / 100000)) + 'Lakh ' + (num % 100000 !== 0 ? inWords(num % 100000) : '');
    return inWords(Math.floor(num / 10000000)) + 'Crore ' + (num % 10000000 !== 0 ? inWords(num % 10000000) : '');
  };

  const whole = Math.floor(amount);
  const fraction = Math.round((amount - whole) * 100);
  let res = 'INR ' + inWords(whole).trim();
  if (fraction > 0) {
    res += ' and ' + inWords(fraction).trim() + ' Paise';
  }
  return res + ' Only';
}

export default function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isSuperAdmin, hasPermission } = useAuthStore();
  const [quotation, setQuotation] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // Payment Ledger modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [editingPayment, setEditingPayment] = useState<any | null>(null);
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<{ url: string; title: string } | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentDate: getLocalDateStr(),
    paymentMode: 'UPI',
    referenceNo: '',
    receiptUrl: '',
    notes: ''
  });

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

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      alert('File size exceeds 25MB limit. Please choose a smaller file.');
      return;
    }

    setUploadingReceipt(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('/sales/quotations/payments/upload-receipt', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.url) {
        setPaymentForm(prev => ({ ...prev, receiptUrl: res.data.url }));
      }
    } catch (err: any) {
      console.error('Failed to upload receipt:', err);
      alert(err.response?.data?.message || 'Failed to upload receipt proof');
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleOpenAddPayment = () => {
    setEditingPayment(null);
    setPaymentForm({
      amount: '',
      paymentDate: getLocalDateStr(),
      paymentMode: 'UPI',
      referenceNo: '',
      receiptUrl: '',
      notes: ''
    });
    setShowPaymentModal(true);
  };

  const handleOpenEditPayment = (p: any) => {
    setEditingPayment(p);
    setPaymentForm({
      amount: String(p.amount || ''),
      paymentDate: p.paymentDate ? p.paymentDate.split('T')[0] : getLocalDateStr(),
      paymentMode: p.paymentMode || 'UPI',
      referenceNo: p.referenceNumber || p.referenceNo || '',
      receiptUrl: p.receiptUrl || '',
      notes: p.notes || ''
    });
    setShowPaymentModal(true);
  };

  const handleDeletePayment = async (paymentId: string, amount: number) => {
    if (!window.confirm(`Are you sure you want to delete this payment installment of ₹${Number(amount).toLocaleString('en-IN')}? This will update the quotation's balance and payment status.`)) {
      return;
    }
    try {
      await api.delete(`/sales/quotations/payments/${paymentId}`);
      fetchData();
    } catch (err: any) {
      console.error('Failed to delete payment:', err);
      alert(err.response?.data?.message || 'Failed to delete payment');
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentForm.amount || Number(paymentForm.amount) <= 0) return;
    setRecordingPayment(true);
    try {
      const payload = {
        amount: Number(paymentForm.amount),
        paymentDate: paymentForm.paymentDate,
        paymentMode: paymentForm.paymentMode,
        referenceNumber: paymentForm.referenceNo,
        referenceNo: paymentForm.referenceNo,
        receiptUrl: paymentForm.receiptUrl || null,
        notes: paymentForm.notes
      };

      if (editingPayment) {
        await api.put(`/sales/quotations/payments/${editingPayment.id}`, payload);
      } else {
        await api.post(`/sales/quotations/${id}/payments`, payload);
      }

      setShowPaymentModal(false);
      setEditingPayment(null);
      setPaymentForm({
        amount: '',
        paymentDate: getLocalDateStr(),
        paymentMode: 'UPI',
        referenceNo: '',
        receiptUrl: '',
        notes: ''
      });
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || `Failed to ${editingPayment ? 'update' : 'record'} installment payment`);
    } finally {
      setRecordingPayment(false);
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

  const handleExportCSV = () => {
    if (!quotation) return;
    const items = (quotation.lineItems || []).map((item: any, idx: number) => ({
      'Sl No': idx + 1,
      'Description of Goods': item.description,
      'HSN/SAC': item.hsnSacCode || '',
      'Due On': item.dueOn ? new Date(item.dueOn).toLocaleDateString('en-IN') : '',
      'Quantity': item.quantity,
      'Unit': item.unit || 'Nos',
      'Rate (₹)': item.unitRate,
      'Discount %': item.discountPercentage || 0,
      'GST %': item.taxPercentage || 0,
      'GST Amount (₹)': item.taxAmount || 0,
      'Total Amount (₹)': item.totalAmount || 0,
    }));
    exportToCSV(items, `Quotation_${quotation.voucherNumber || quotation.quotationNumber}`);
  };

  if (loading) return <div className="p-12 text-center text-text-muted font-sans">Loading quotation...</div>;
  if (!quotation) return (
    <div className="p-12 text-center font-sans">
      <p className="text-text-primary font-medium">Quotation not found</p>
      <Link to="/sales/quotations" className="text-primary-600 text-sm mt-2 inline-block">← Back to Quotations</Link>
    </div>
  );

  const { lead, lineItems = [] } = quotation;
  const contact = lead?.contact;
  const statusCfg = STATUS_CONFIG[quotation.status] || STATUS_CONFIG['DRAFT'];

  // Format dates matching reference PDF (e.g. 7-Sep-26)
  const formatDatePdf = (d: any) => {
    if (!d) return '—';
    const dateObj = new Date(d);
    if (isNaN(dateObj.getTime())) return '—';
    const day = dateObj.getDate();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[dateObj.getMonth()];
    const year = String(dateObj.getFullYear()).slice(-2);
    return `${day}-${month}-${year}`;
  };

  // Organization Office / Company Entity (Priority: quotation.office -> quotation.company -> config.userOffice -> config.userCompany -> config global defaults)
  const office = quotation.office || config?.userOffice;
  const comp = quotation.company || office?.company || config?.userCompany;

  // Tax calculations
  const sellerGstin = office?.gstin || comp?.gstin || config?.gstin || '';
  const buyerGstin = quotation.buyerGst || quotation.consigneeGst || '';
  
  let isIntraState = true;
  if (sellerGstin && buyerGstin) {
    isIntraState = sellerGstin.substring(0, 2) === buyerGstin.substring(0, 2);
  } else {
    const sellerStateCode = office?.stateCode || comp?.stateCode || config?.stateCode || '08';
    const buyerCode = quotation.buyerStateCode || quotation.consigneeStateCode || '08';
    isIntraState = buyerCode === sellerStateCode;
  }

  const subTotal = Number(quotation.subTotal) || 0;
  const totalTax = Number(quotation.totalTax) || 0;
  const cgstAmount = quotation.cgstAmount !== null && quotation.cgstAmount !== undefined ? quotation.cgstAmount : (isIntraState ? totalTax / 2 : 0);
  const sgstAmount = quotation.sgstAmount !== null && quotation.sgstAmount !== undefined ? quotation.sgstAmount : (isIntraState ? totalTax / 2 : 0);
  const igstAmount = quotation.igstAmount !== null && quotation.igstAmount !== undefined ? quotation.igstAmount : (!isIntraState ? totalTax : 0);
  const grandTotal = Number(quotation.grandTotal) || 0;

  const totalPaid = Number(quotation.totalPaid) || 0;
  const balanceDue = quotation.balanceDue !== undefined && quotation.balanceDue !== null ? Number(quotation.balanceDue) : Math.max(0, grandTotal - totalPaid);
  const paymentStatus = quotation.paymentStatus || (totalPaid >= grandTotal && grandTotal > 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'UNPAID');
  const paymentsList = quotation.payments || [];

  // Authentic seller defaults from Surya Enterprises / Kalyan Solar
  const companyName = office?.name || comp?.name || config?.companyName || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED';
  const regAddress = office?.address || comp?.address || config?.companyAddress || 'S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041';
  const godownAddress = office?.godownAddress || comp?.godownAddress || config?.godownAddress || 'Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012';
  const cinNumber = office?.cinNumber || comp?.cinNumber || config?.cinNumber || 'U43222RJ2024PTC095938';
  const gstin = office?.gstin || comp?.gstin || config?.gstin || '08ABNCS8715P1ZC';
  const stateName = office?.stateName || comp?.stateName || config?.stateName || 'Rajasthan';
  const sellerStateCode = office?.stateCode || comp?.stateCode || config?.stateCode || '08';
  const email = office?.email || comp?.email || config?.companyEmail || 'sksolarenergy87@gmail.com';
  const logoUrl = office?.logoUrl || comp?.logoUrl || config?.companyLogoUrl || '/SK LOGO.png';

  // Consignee & Buyer info (Checking Dealer -> Lead -> Contact)
  const clientFirm = quotation.dealer?.name || lead?.firmName || lead?.clientName || (contact ? `${contact.firstName || ''} ${contact.lastName || ''}`.trim() : 'Surya Enterprises');
  const consigneeName = quotation.consigneeName || clientFirm;
  const consigneeAddress = quotation.consigneeAddress || quotation.dealer?.address || lead?.deliveryAddress || lead?.siteLocation || lead?.billingAddress || contact?.address || '—';
  const consigneeGst = quotation.consigneeGst || quotation.dealer?.gstin || lead?.gstNumber || '08FHMPK7005P1ZO';
  const consigneeState = quotation.consigneeState || quotation.dealer?.state || 'Rajasthan';
  const consigneeStateCode = quotation.consigneeStateCode || '08';

  const buyerName = quotation.buyerName || consigneeName;
  const buyerAddress = quotation.buyerAddress || lead?.billingAddress || consigneeAddress;
  const buyerGst = quotation.buyerGst || consigneeGst;
  const buyerState = quotation.buyerState || consigneeState;
  const buyerStateCode = quotation.buyerStateCode || consigneeStateCode;

  // Bank info
  const offBank = office?.bankDetails as any;
  const compBank = comp?.bankDetails as any;
  const cfgBank = config?.bankDetails as any;
  const bankHolder = quotation.bankHolderName || offBank?.accountHolder || compBank?.accountHolder || cfgBank?.accountHolder || companyName;
  const bankName = quotation.bankName || offBank?.bankName || compBank?.bankName || cfgBank?.bankName || 'ICICI BANK LTD.';
  const bankAccount = quotation.bankAccountNo || offBank?.accountNumber || compBank?.accountNumber || cfgBank?.accountNumber || '777705514441';
  const bankBranchIfsc = quotation.bankIfsc || offBank?.branchAndIfsc || compBank?.branchAndIfsc || cfgBank?.branchAndIfsc || 'Vaishali Nagar & ICIC0005422';

  const words = quotation.amountInWords || numberToWords(grandTotal);

  return (
    <div className="space-y-6 max-w-5xl mx-auto py-4">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3">
          <Link to="/sales/quotations"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">{quotation.voucherNumber || quotation.quotationNumber}</h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Quotation
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {lead?.title || 'Solar Quotation'}
              {quotation.updatedBy && (
                <span className="ml-2 pl-2 border-l border-slate-300">
                  Last Edited By: {quotation.updatedBy.firstName} {quotation.updatedBy.lastName}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(() => {
            const isCreator = user?.id === quotation.createdById;
            const isManager = Boolean(user?.roles?.some((r: any) => /manager/i.test(r.name)) || hasPermission('sales:manage'));
            const isAdmin = Boolean(isSuperAdmin || user?.roles?.some((r: any) => /admin/i.test(r.name)));
            const isAuthorized = isCreator || isManager || isAdmin;
            const isLocked = quotation.canEdit === false || (grandTotal > 0 && totalPaid >= grandTotal);

            if (isLocked) {
              return (
                <span
                  className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold border border-slate-200"
                  title="Editing locked: All money has been received"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-500" /> Locked (Paid)
                </span>
              );
            }

            if (isAuthorized) {
              return (
                <Link
                  to={`/sales/quotations/${quotation.id}/edit`}
                  className="flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit Quotation
                </Link>
              );
            }
            return null;
          })()}

          <select
            value={quotation.status}
            disabled={updatingStatus}
            onChange={e => handleStatusChange(e.target.value)}
            className={`text-xs font-bold rounded-lg border px-3 py-2 cursor-pointer focus:outline-none transition-colors ${statusCfg.cls}`}
          >
            {Object.entries(STATUS_CONFIG).map(([val, cfg]) => (
              <option key={val} value={val}>{cfg.label}</option>
            ))}
          </select>

          <button onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs">
            <Download className="w-3.5 h-3.5 text-slate-500" /> Export CSV / Excel
          </button>

          <button onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors shadow-xs">
            <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
          </button>
        </div>
      </div>

      {/* Payment & Installments Ledger (Hidden in Print) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Payment & Installment Ledger</h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  paymentStatus === 'PAID' 
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : paymentStatus === 'PARTIAL'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}>
                  {paymentStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500">Track advances, partial installments, and outstanding balances</p>
            </div>
          </div>

          <button
            onClick={handleOpenAddPayment}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" /> Record Installment
          </button>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <span className="text-xs font-semibold text-slate-500 block">Total Quotation Value</span>
            <span className="text-lg font-extrabold text-slate-900 mt-1 block">
              ₹{grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200">
            <span className="text-xs font-semibold text-emerald-700 block">Total Amount Received</span>
            <span className="text-lg font-extrabold text-emerald-700 mt-1 block">
              ₹{totalPaid.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className={`p-4 rounded-xl border ${
            balanceDue <= 0 
              ? 'bg-slate-50 border-slate-200 text-slate-700' 
              : 'bg-rose-50/60 border-rose-200 text-rose-700'
          }`}>
            <span className="text-xs font-semibold block">Balance Outstanding</span>
            <span className="text-lg font-extrabold mt-1 block">
              ₹{balanceDue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Payment History List */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Installment History</h3>
          {paymentsList.length === 0 ? (
            <div className="text-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <p className="text-xs text-slate-500">No installments recorded yet. Click "+ Record Installment" when an advance is received.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">Reference / UTR</th>
                    <th className="py-2.5 px-3">Receipt / Proof</th>
                    <th className="py-2.5 px-3">Remarks / Notes</th>
                    <th className="py-2.5 px-3">Received By</th>
                    <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paymentsList.map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-medium">
                        {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                          {p.paymentMode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {p.referenceNumber || p.referenceNo || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        {p.receiptUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt({
                              url: p.receiptUrl,
                              title: `Receipt Proof — ₹${Number(p.amount).toLocaleString('en-IN')} (${p.paymentMode})`
                            })}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                            title="Click to view payment receipt / proof"
                          >
                            <Paperclip className="w-3 h-3 text-emerald-600" />
                            <span>View Proof</span>
                          </button>
                        ) : (
                          <span className="text-slate-300 text-[11px] font-medium">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {p.notes || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {p.receivedBy ? `${p.receivedBy.firstName || ''} ${p.receivedBy.lastName || ''}`.trim() : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        ₹{Number(p.amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditPayment(p)}
                            className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded transition-colors"
                            title="Edit Installment"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePayment(p.id, p.amount)}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                            title="Delete Installment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Record / Edit Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {editingPayment ? 'Edit Installment Payment' : 'Record Installment Payment'}
                </h3>
              </div>
              <button
                onClick={() => { setShowPaymentModal(false); setEditingPayment(null); }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Installment Amount (₹) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="1"
                    max={editingPayment ? (balanceDue + Number(editingPayment.amount || 0)) : (balanceDue > 0 ? balanceDue : undefined)}
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    placeholder={`e.g. ${editingPayment ? editingPayment.amount : (balanceDue > 0 ? balanceDue : 50000)}`}
                    className="w-full pl-7 pr-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                {balanceDue > 0 && !editingPayment && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Balance remaining on this quotation: <strong className="text-slate-700">₹{balanceDue.toLocaleString('en-IN')}</strong>
                  </p>
                )}
                {editingPayment && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Max allowed without exceeding total: <strong className="text-slate-700">₹{(balanceDue + Number(editingPayment.amount || 0)).toLocaleString('en-IN')}</strong>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Mode <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={paymentForm.paymentMode}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="UPI">UPI</option>
                    <option value="NEFT_RTGS">NEFT / RTGS</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reference / UTR / Cheque Number
                </label>
                <input
                  type="text"
                  value={paymentForm.referenceNo}
                  onChange={(e) => setPaymentForm({ ...paymentForm, referenceNo: e.target.value })}
                  placeholder="e.g. UTR492819284 / Cheque #10291"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                />
              </div>

              {/* Payment Proof / Receipt Attachment */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Receipt / Payment Proof (Image or PDF)
                </label>
                {paymentForm.receiptUrl ? (
                  <div className="flex items-center justify-between p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <Paperclip className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <div className="truncate">
                        <span className="text-xs font-bold text-emerald-900 block truncate">
                          Proof Attached
                        </span>
                        <a
                          href={paymentForm.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-emerald-700 hover:underline flex items-center gap-1 font-medium"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View uploaded file</span>
                        </a>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentForm(prev => ({ ...prev, receiptUrl: '' }))}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-800 bg-white hover:bg-rose-50 px-2 py-1 rounded-lg border border-rose-200 transition-colors ml-2 flex-shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer bg-slate-50 hover:bg-emerald-50/30 transition-colors">
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleReceiptFileChange}
                      className="hidden"
                      disabled={uploadingReceipt}
                    />
                    {uploadingReceipt ? (
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 py-1">
                        <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                        <span>Uploading receipt proof...</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-600 font-medium py-1">
                        <Upload className="w-4 h-4 text-emerald-600" />
                        <span>Upload receipt, cheque photo or bank transfer screenshot</span>
                      </div>
                    )}
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes / Remarks
                </label>
                <textarea
                  rows={2}
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  placeholder="e.g. 30% Advance payment received via Google Pay"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => { setShowPaymentModal(false); setEditingPayment(null); }}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordingPayment || uploadingReceipt}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-xs"
                >
                  {recordingPayment ? (editingPayment ? 'Updating...' : 'Recording...') : (editingPayment ? 'Update Payment' : 'Confirm Payment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Proof Preview Modal */}
      {previewReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">{previewReceipt.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewReceipt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewReceipt(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-100 max-h-[75vh] overflow-auto">
              {previewReceipt.url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={previewReceipt.url}
                  title="Payment Receipt PDF"
                  className="w-full h-[60vh] rounded-lg border border-slate-200"
                />
              ) : (
                <img
                  src={previewReceipt.url}
                  alt="Payment Receipt"
                  className="max-h-[65vh] max-w-full rounded-lg shadow-sm object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── 1:1 Authentic Quotation Container ─── */}
      <div 
        id="printable-invoice" 
        ref={printRef}
        className="bg-white border border-black text-black font-sans text-[11px] leading-tight shadow-md mx-auto print:border-black print:shadow-none print:m-0 w-full"
        style={{ minHeight: '1100px' }}
      >
        {/* Document Centered Title */}
        <div className="text-center py-2 font-bold text-sm uppercase tracking-wide border-b border-black">
          Quotation
        </div>

        {/* Top Split Section: Company & Consignee / Buyer (Left) + Voucher Table (Right) */}
        <div className="grid grid-cols-12 border-b border-black">
          {/* Left Column (7 of 12 cols) */}
          <div className="col-span-7 border-r border-black flex flex-col justify-between">
            {/* Company Info Box */}
            <div className="p-2.5 border-b border-black flex gap-2.5 items-start">
              <div className="flex-shrink-0 pt-0.5">
                <img 
                  src={logoUrl} 
                  alt="Company Logo" 
                  className="h-11 w-auto object-contain"
                />
              </div>
              <div className="space-y-0.5 flex-1 min-w-0">
                <h2 className="font-extrabold text-[12px] uppercase tracking-tight text-black leading-tight">
                  {companyName}
                </h2>
                <p className="text-[10px] text-black leading-tight">
                  {regAddress}
                </p>
                <p className="text-[9.5px] text-black leading-tight">
                  {godownAddress}
                </p>
                <p className="text-[10px] font-semibold text-black">
                  CIN NO.- {cinNumber} &nbsp; GSTIN/UIN: {gstin}
                </p>
                <p className="text-[10px] text-black">
                  State Name : {stateName}, Code : {sellerStateCode}
                </p>
                <p className="text-[10px] text-black">
                  E-Mail : {email}
                </p>
              </div>
            </div>

            {/* Consignee (Ship to) */}
            <div className="p-2.5 border-b border-black min-h-[95px]">
              <p className="font-semibold text-[10.5px] text-black">Consignee (Ship to)</p>
              <p className="font-bold text-[11px] text-black uppercase mt-0.5">{consigneeName}</p>
              <p className="text-[10px] text-black whitespace-pre-line">{consigneeAddress}</p>
              <p className="text-[10px] mt-1 font-semibold text-black">
                GSTIN/UIN &nbsp;: {consigneeGst}
              </p>
              <p className="text-[10px] text-black">
                State Name : {consigneeState}, Code : {consigneeStateCode}
              </p>
            </div>

            {/* Buyer (Bill to) */}
            <div className="p-2.5 min-h-[95px]">
              <p className="font-semibold text-[10.5px] text-black">Buyer (Bill to)</p>
              <p className="font-bold text-[11px] text-black uppercase mt-0.5">{buyerName}</p>
              <p className="text-[10px] text-black whitespace-pre-line">{buyerAddress}</p>
              <p className="text-[10px] mt-1 font-semibold text-black">
                GSTIN/UIN &nbsp;: {buyerGst}
              </p>
              <p className="text-[10px] text-black">
                State Name : {buyerState}, Code : {buyerStateCode}
              </p>
            </div>
          </div>

          {/* Right Column (5 of 12 cols): Voucher & Reference Matrix */}
          <div className="col-span-5 flex flex-col divide-y divide-black text-[10px]">
            {/* Voucher No & Dated */}
            <div className="grid grid-cols-2 divide-x divide-black">
              <div className="p-1.5 min-h-[44px]">
                <span className="text-black block text-[9.5px]">Voucher No.</span>
                <span className="font-bold text-[10.5px] text-black block mt-0.5">
                  {quotation.voucherNumber || quotation.quotationNumber}
                </span>
              </div>
              <div className="p-1.5 min-h-[44px]">
                <span className="text-black block text-[9.5px]">Dated</span>
                <span className="font-bold text-[10.5px] text-black block mt-0.5">
                  {formatDatePdf(quotation.date)}
                </span>
              </div>
            </div>

            {/* Payment Terms */}
            <div className="p-1.5 min-h-[44px]">
              <span className="text-black block text-[9.5px]">Mode/Terms of Payment</span>
              <span className="font-bold text-[10px] text-black block mt-0.5">
                {quotation.paymentTerms || 'Payment as agreed'}
              </span>
            </div>

            {/* Buyer Ref / Order No & Other References */}
            <div className="grid grid-cols-2 divide-x divide-black">
              <div className="p-1.5 min-h-[44px]">
                <span className="text-black block text-[9.5px]">Buyer's Ref./Order No.</span>
                <span className="font-bold text-[10.5px] text-black block mt-0.5">
                  {quotation.buyersOrderNo || quotation.voucherNumber || quotation.quotationNumber}
                </span>
              </div>
              <div className="p-1.5 min-h-[44px]">
                <span className="text-black block text-[9.5px]">Other References</span>
                <span className="text-[10px] text-black block mt-0.5">
                  {quotation.otherReferences || '—'}
                </span>
              </div>
            </div>

            {/* Dispatched Through & Destination */}
            <div className="grid grid-cols-2 divide-x divide-black">
              <div className="p-1.5 min-h-[44px]">
                <span className="text-black block text-[9.5px]">Dispatched through</span>
                <span className="text-[10px] font-semibold text-black block mt-0.5">
                  {quotation.dispatchedThrough || 'By Road'}
                </span>
              </div>
              <div className="p-1.5 min-h-[44px]">
                <span className="text-black block text-[9.5px]">Destination</span>
                <span className="text-[10px] font-semibold text-black block mt-0.5">
                  {quotation.destination || lead?.city || '—'}
                </span>
              </div>
            </div>

            {/* Terms of Delivery */}
            <div className="p-1.5 flex-1 min-h-[50px]">
              <span className="text-black block text-[9.5px]">Terms of Delivery</span>
              <span className="text-[10px] text-black block mt-0.5 whitespace-pre-line">
                {quotation.termsOfDelivery || 'Door Delivery / Site Unloading by Buyer'}
              </span>
            </div>
          </div>
        </div>

        {/* ─── Line Items Table ─── */}
        <div className="border-b border-black">
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="border-b border-black text-center font-bold">
                <th className="border-r border-black p-1 w-8 text-center">Sl<br />No.</th>
                <th className="border-r border-black p-1 text-left px-2">Description of Goods</th>
                <th className="border-r border-black p-1 w-20 text-center">HSN/SAC</th>
                <th className="border-r border-black p-1 w-14 text-center">GST<br />Rate</th>
                <th className="border-r border-black p-1 w-20 text-center">Due on</th>
                <th className="border-r border-black p-1 w-24 text-right px-1.5">Quantity</th>
                <th className="border-r border-black p-1 w-24 text-right px-1.5">Rate</th>
                <th className="border-r border-black p-1 w-12 text-center">per</th>
                <th className="border-r border-black p-1 w-16 text-right px-1">Disc. %</th>
                <th className="p-1 w-28 text-right px-2">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lineItems.map((item: any, idx: number) => {
                const qty = Number(item.quantity) || 0;
                const rate = Number(item.unitRate) || 0;
                const discPct = Number(item.discountPercentage) || 0;
                const baseAmount = qty * rate;
                const discount = discPct > 0 ? (baseAmount * (discPct / 100)) : (Number(item.discount) || 0);
                const amount = Math.max(0, baseAmount - discount);

                return (
                  <tr key={item.id || idx} className="align-top">
                    <td className="border-r border-black p-1 text-center font-bold">{idx + 1}</td>
                    <td className="border-r border-black p-1 px-2 font-bold uppercase text-black">
                      {item.description}
                      {(item.wattsPerPanel || item.ratePerWatt) && (
                        <div className="text-[9.5px] font-normal text-slate-700 normal-case">
                          {item.wattsPerPanel ? `${item.wattsPerPanel}W per panel` : ''}
                          {item.wattsPerPanel && item.ratePerWatt ? ' @ ' : ''}
                          {item.ratePerWatt ? `₹${item.ratePerWatt}/Watt` : ''}
                        </div>
                      )}
                    </td>
                    <td className="border-r border-black p-1 text-center">{item.hsnSacCode || '—'}</td>
                    <td className="border-r border-black p-1 text-center">{item.taxPercentage || 0} %</td>
                    <td className="border-r border-black p-1 text-center">{formatDatePdf(item.dueOn || quotation.date)}</td>
                    <td className="border-r border-black p-1 text-right px-1.5 font-bold whitespace-nowrap">
                      {qty.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} {item.unit || 'Nos.'}
                    </td>
                    <td className="border-r border-black p-1 text-right px-1.5 whitespace-nowrap">
                      {rate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border-r border-black p-1 text-center">{item.unit || 'Nos.'}</td>
                    <td className="border-r border-black p-1 text-right px-1">
                      {discPct > 0 ? `${discPct} %` : ''}
                    </td>
                    <td className="p-1 text-right px-2 font-bold whitespace-nowrap">
                      {amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}

              {/* Blank Spacers to mirror authentic Tally look */}
              {Array.from({ length: Math.max(0, 4 - lineItems.length) }).map((_, i) => (
                <tr key={`spacer-${i}`} className="h-6">
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black"></td>
                  <td></td>
                </tr>
              ))}

              {/* Subtotal Row */}
              <tr className="border-t border-black">
                <td className="border-r border-black"></td>
                <td className="border-r border-black p-1 px-2 font-bold"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="p-1 text-right px-2 font-bold whitespace-nowrap border-t border-black">
                  {subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>

              {quotation.freightCharges !== null && quotation.freightCharges !== undefined && Number(quotation.freightCharges) > 0 && (() => {
                const rawFreight = Number(quotation.freightCharges) || 0;
                const freightGstRate = Number(quotation.freightGstRate) || 0;
                const isFreightInclusive = Boolean(quotation.isFreightInclusive);
                const freightGstAmount = Number(quotation.freightGstAmount) || 0;
                const baseFreight = isFreightInclusive ? (rawFreight - freightGstAmount) : rawFreight;

                return (
                  <tr className="border-t border-black/40">
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black p-1 px-2 font-bold" colSpan={8}>
                      <div className="flex justify-between items-center">
                        <span className="italic">
                          FREIGHT & TRANSPORT CHARGES {freightGstRate > 0 ? `(GST ${freightGstRate}%)` : '(Without GST)'}
                          {isFreightInclusive ? ' [Incl. GST]' : ''}
                        </span>
                        <span className="text-[9.5px] font-normal text-black font-mono">SAC: 9965</span>
                      </div>
                    </td>
                    <td className="p-1 text-right px-2 font-bold whitespace-nowrap">
                      {baseFreight.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })()}

              {/* Output CGST & SGST (or IGST) */}
              {isIntraState ? (
                <>
                  <tr>
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black p-1 px-2 text-right font-bold italic pr-6" colSpan={8}>
                      OUTPUT CGST TAX
                    </td>
                    <td className="p-1 text-right px-2 font-bold whitespace-nowrap">
                      {cgstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr>
                    <td className="border-r border-black"></td>
                    <td className="border-r border-black p-1 px-2 text-right font-bold italic pr-6" colSpan={8}>
                      OUTPUT SGST TAX
                    </td>
                    <td className="p-1 text-right px-2 font-bold whitespace-nowrap">
                      {sgstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </>
              ) : (
                <tr>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black p-1 px-2 text-right font-bold italic pr-6" colSpan={8}>
                    OUTPUT IGST TAX
                  </td>
                  <td className="p-1 text-right px-2 font-bold whitespace-nowrap">
                    {igstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              )}

              {quotation.roundOff !== null && quotation.roundOff !== undefined && quotation.roundOff !== 0 && (
                <tr>
                  <td className="border-r border-black"></td>
                  <td className="border-r border-black p-1 px-2 text-right font-bold italic pr-6" colSpan={8}>
                    ROUND OFF
                  </td>
                  <td className="p-1 text-right px-2 font-bold whitespace-nowrap">
                    {Number(quotation.roundOff) > 0 ? `+${Number(quotation.roundOff).toFixed(2)}` : Number(quotation.roundOff).toFixed(2)}
                  </td>
                </tr>
              )}

              {/* Grand Total Row */}
              <tr className="border-t-2 border-b-2 border-black font-extrabold text-[11.5px]">
                <td className="border-r border-black p-1.5 text-center"></td>
                <td className="border-r border-black p-1.5 px-2 text-right font-bold" colSpan={8}>
                  Total
                </td>
                <td className="p-1.5 text-right px-2 font-black whitespace-nowrap">
                  ₹ {grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Amount in words & E. & O.E */}
        <div className="p-2 border-b border-black flex items-start justify-between">
          <div className="space-y-0.5">
            <span className="text-[9.5px] text-black">Amount Chargeable (in words)</span>
            <p className="font-bold text-[11px] text-black leading-tight uppercase">
              {words}
            </p>
          </div>
          <div className="text-right font-semibold text-[10px] text-black">
            E. & O.E
          </div>
        </div>

        {/* Company Bank Details & Signatory */}
        <div className="grid grid-cols-12 divide-x divide-black border-b border-black min-h-[140px]">
          {/* Bank Details */}
          <div className="col-span-7 p-2.5 text-[10px] space-y-1">
            <p className="font-bold underline text-[10.5px] text-black mb-1.5">Company's Bank Details</p>
            <div className="grid grid-cols-12 gap-1 text-[10px]">
              <span className="col-span-4 text-black">A/c Holder's Name</span>
              <span className="col-span-8 font-bold text-black">: {bankHolder}</span>

              <span className="col-span-4 text-black">Bank Name</span>
              <span className="col-span-8 font-bold text-black">: {bankName}</span>

              <span className="col-span-4 text-black">A/c No.</span>
              <span className="col-span-8 font-bold text-black">: {bankAccount}</span>

              <span className="col-span-4 text-black">Branch & IFS Code</span>
              <span className="col-span-8 font-bold text-black">: {bankBranchIfsc}</span>
            </div>
          </div>

          {/* Authorised Signatory */}
          <div className="col-span-5 p-2.5 flex flex-col justify-between text-right text-[10px]">
            <p className="font-bold text-[10px] text-black">
              for {companyName}
            </p>
            <div className="pt-10">
              <p className="font-bold text-[10px] text-black">
                Authorised Signatory
              </p>
            </div>
          </div>
        </div>

        {/* Document Note / Terms Footer */}
        {quotation.termsConditions && (
          <div className="p-2 border-b border-black text-[9.5px] text-black">
            <p className="font-bold uppercase tracking-wider mb-0.5">Terms & Conditions:</p>
            <p className="whitespace-pre-line text-black leading-tight">{quotation.termsConditions}</p>
          </div>
        )}

        {/* Bottom Generated Disclaimer */}
        <div className="flex items-center justify-between py-1 text-[9px] text-black">
          <div className="font-semibold text-left">
            Quotation Prepared by: {quotation.createdBy?.firstName} {quotation.createdBy?.lastName}
          </div>
          <div className="italic text-right">
            This is a Computer Generated Document
          </div>
        </div>
      </div>

      {/* Strict A4 Print Stylesheet */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm 8mm;
          }
          body {
            background: white !important;
            color: black !important;
          }
          body * {
            visibility: hidden;
          }
          #printable-invoice, #printable-invoice * {
            visibility: visible;
          }
          #printable-invoice {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: 1.5px solid black !important;
          }
          .print\\:hidden {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
