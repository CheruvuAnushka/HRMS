import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Printer, Send, CheckCircle, XCircle, Clock, FileText, Download } from 'lucide-react';
import api from '../../services/api';
import { exportToCSV } from '../../utils/export';

const STATUS_CONFIG: Record<string, { label: string; cls: string; icon: any }> = {
  DRAFT:    { label: 'Draft',    cls: 'bg-gray-100 text-gray-700 border-gray-200',    icon: FileText },
  SENT:     { label: 'Sent',     cls: 'bg-blue-100 text-blue-700 border-blue-200',    icon: Send },
  VIEWED:   { label: 'Viewed',   cls: 'bg-purple-100 text-purple-700 border-purple-200', icon: Clock },
  ACCEPTED: { label: 'Accepted', cls: 'bg-green-100 text-green-700 border-green-200', icon: CheckCircle },
  REJECTED: { label: 'Rejected', cls: 'bg-red-100 text-red-700 border-red-200',       icon: XCircle },
  EXPIRED:  { label: 'Expired',  cls: 'bg-orange-100 text-orange-700 border-orange-200', icon: Clock },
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

  // Organization Company Entity (Priority: quotation.company -> config.userCompany -> config global defaults)
  const comp = quotation.company || config?.userCompany;

  // Tax calculations
  const sellerStateCode = comp?.stateCode || config?.stateCode || '08';
  const buyerCode = quotation.buyerStateCode || quotation.consigneeStateCode || '08';
  const isIntraState = buyerCode === sellerStateCode;

  const subTotal = Number(quotation.subTotal) || 0;
  const totalTax = Number(quotation.totalTax) || 0;
  const cgstAmount = quotation.cgstAmount !== null && quotation.cgstAmount !== undefined ? quotation.cgstAmount : (isIntraState ? totalTax / 2 : 0);
  const sgstAmount = quotation.sgstAmount !== null && quotation.sgstAmount !== undefined ? quotation.sgstAmount : (isIntraState ? totalTax / 2 : 0);
  const igstAmount = quotation.igstAmount !== null && quotation.igstAmount !== undefined ? quotation.igstAmount : (!isIntraState ? totalTax : 0);
  const grandTotal = Number(quotation.grandTotal) || 0;

  // Authentic defaults from Surya Enterprises (Nawalgarh) 6984.pdf
  const companyName = comp?.name || config?.companyName || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED';
  const regAddress = comp?.address || config?.companyAddress || 'S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041';
  const godownAddress = comp?.godownAddress || config?.godownAddress || 'Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012';
  const cinNumber = comp?.cinNumber || config?.cinNumber || 'U43222RJ2024PTC095938';
  const gstin = comp?.gstin || config?.gstin || '08ABNCS8715P1ZC';
  const stateName = comp?.stateName || config?.stateName || 'Rajasthan';
  const email = comp?.email || config?.companyEmail || 'sksolarenergy87@gmail.com';
  const logoUrl = comp?.logoUrl || config?.companyLogoUrl || '/SK LOGO.png';

  // Consignee & Buyer info
  const clientFirm = lead?.firmName || lead?.clientName || (contact ? `${contact.firstName || ''} ${contact.lastName || ''}`.trim() : 'Surya Enterprises');
  const consigneeName = quotation.consigneeName || clientFirm;
  const consigneeAddress = quotation.consigneeAddress || lead?.deliveryAddress || lead?.siteLocation || lead?.billingAddress || contact?.address || '—';
  const consigneeGst = quotation.consigneeGst || lead?.gstNumber || '08FHMPK7005P1ZO';
  const consigneeState = quotation.consigneeState || 'Rajasthan';
  const consigneeStateCode = quotation.consigneeStateCode || '08';

  const buyerName = quotation.buyerName || consigneeName;
  const buyerAddress = quotation.buyerAddress || lead?.billingAddress || consigneeAddress;
  const buyerGst = quotation.buyerGst || consigneeGst;
  const buyerState = quotation.buyerState || consigneeState;
  const buyerStateCode = quotation.buyerStateCode || consigneeStateCode;

  // Bank info
  const compBank = comp?.bankDetails as any;
  const cfgBank = config?.bankDetails as any;
  const bankHolder = quotation.bankHolderName || compBank?.accountHolder || cfgBank?.accountHolder || companyName;
  const bankName = quotation.bankName || compBank?.bankName || cfgBank?.bankName || 'ICICI BANK LTD.';
  const bankAccount = quotation.bankAccountNo || compBank?.accountNumber || cfgBank?.accountNumber || '777705514441';
  const bankBranchIfsc = quotation.bankIfsc || compBank?.branchAndIfsc || cfgBank?.branchAndIfsc || 'Vaishali Nagar & ICIC0005422';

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
                Proforma Invoice
              </span>
            </div>
            <p className="text-xs text-slate-500">{lead?.title || 'Solar Quotation'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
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

      {/* ─── 1:1 Authentic Proforma Invoice Container ─── */}
      <div 
        id="printable-invoice" 
        ref={printRef}
        className="bg-white border border-black text-black font-sans text-[11px] leading-tight shadow-md mx-auto print:border-black print:shadow-none print:m-0 w-full"
        style={{ minHeight: '1100px' }}
      >
        {/* Document Centered Title */}
        <div className="text-center py-2 font-bold text-sm uppercase tracking-wide border-b border-black">
          Proforma Invoice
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
        <div className="text-center py-1 text-[9px] text-black italic">
          This is a Computer Generated Document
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
