import React, { useState, useEffect, useMemo } from 'react';
import { 
  FileText, 
  ArrowLeft, 
  Plus, 
  Trash2, 
  Building2, 
  CheckCircle2, 
  AlertCircle, 
  Save, 
  UserCheck, 
  Truck, 
  ReceiptIndianRupee, 
  CreditCard,
  Sparkles,
  Lock
} from 'lucide-react';
import { Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';
import { useAuthStore } from '../../stores/authStore';
import ProductSearchableDropdown from '../../components/sales/ProductSearchableDropdown';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { INDIAN_STATES, getDistrictsForState, normalizeStateName } from '../../utils/indiaGeo';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-xl px-3.5 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors shadow-2xs';
const LABEL_CLS = 'block text-xs font-semibold text-text-secondary mb-1.5';

interface LineItem {
  productId: string;
  description: string;
  hsnSacCode: string;
  unit: string;
  quantity: number;
  unitRate: number;
  wattsPerPanel?: number | string;
  ratePerWatt?: number | string;
  discount: number;
  discountPercentage: number;
  taxPercentage: number;
}

const EMPTY_LINE_ITEM: LineItem = {
  productId: '',
  description: '',
  hsnSacCode: '8541',
  unit: 'Nos',
  quantity: 1,
  unitRate: 0,
  wattsPerPanel: '',
  ratePerWatt: '',
  discount: 0,
  discountPercentage: 0,
  taxPercentage: 18,
};

function parseBankDetails(raw: any): {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  branch: string;
  ifsc: string;
} {
  if (!raw) {
    return { accountHolder: '', bankName: '', accountNumber: '', branch: '', ifsc: '' };
  }
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return { accountHolder: '', bankName: raw, accountNumber: '', branch: '', ifsc: '' };
    }
  }
  if (!obj || typeof obj !== 'object') {
    return { accountHolder: '', bankName: '', accountNumber: '', branch: '', ifsc: '' };
  }

  const branchAndIfsc = typeof obj.branchAndIfsc === 'string' ? obj.branchAndIfsc : '';
  const splitIfsc = branchAndIfsc.includes('&')
    ? branchAndIfsc.split('&')
    : branchAndIfsc.includes('-')
    ? branchAndIfsc.split('-')
    : [];

  const branch = (typeof obj.branch === 'string' && obj.branch)
    ? obj.branch
    : (splitIfsc[0]?.trim() || '');

  const ifsc = (typeof obj.ifsc === 'string' && obj.ifsc)
    ? obj.ifsc
    : (splitIfsc[1]?.trim() || '');

  return {
    accountHolder: String(obj.accountHolder || obj.holderName || ''),
    bankName: String(obj.bankName || ''),
    accountNumber: String(obj.accountNumber || obj.accountNo || ''),
    branch,
    ifsc,
  };
}

export default function CreateQuotationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const { user, isSuperAdmin, hasPermission } = useAuthStore();

  const initialDealerId = searchParams.get('dealerId') || '';

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState('');
  const [existingQuote, setExistingQuote] = useState<any>(null);

  const [config, setConfig] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [dealers, setDealers] = useState<any[]>([]);
  const [selectedDealerId, setSelectedDealerId] = useState<string>(initialDealerId);
  const [lastSelectedCategory, setLastSelectedCategory] = useState<string>('ALL');

  const dealerOptions = useMemo(() => {
    return dealers.map((d: any) => ({
      value: d.id,
      label: `${d.name} (${d.district || d.area || d.state || 'N/A'})${d.phone ? ` • 📞 ${d.phone}` : ''}`,
    }));
  }, [dealers]);

  const [formData, setFormData] = useState({
    templateId: '',
    companyId: '',
    officeId: '',
    voucherNumber: '',
    buyersOrderNo: '',
    date: getLocalDateStr(),
    validUntil: '',
    paymentTerms: '50% Advance, 50% on Delivery',
    dispatchedThrough: 'By Road / Transport',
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
    bankHolderName: '',
    bankName: '',
    bankAccountNo: '',
    bankIfsc: '',
    bankBranch: '',
    freightCharges: 0,
    freightGstRate: 0,
    isFreightInclusive: false,
    lineItems: [
      {
        ...EMPTY_LINE_ITEM,
        description: 'Solar PV Modules / Inverter System Package',
      },
    ] as LineItem[],
  });

  const stateOptions = useMemo(() => {
    return INDIAN_STATES.map((s) => ({
      value: s.name,
      label: `${s.name} (${s.code})`
    }));
  }, []);

  const destinationDistricts = useMemo(() => {
    return getDistrictsForState(formData.consigneeState || formData.buyerState);
  }, [formData.consigneeState, formData.buyerState]);

  // Load initial settings, product catalog, dealers, and quotation if in edit mode
  useEffect(() => {
    const initPage = async () => {
      setLoadingConfig(true);
      setError('');
      try {
        const promises: Promise<any>[] = [
          api.get('/sales/config'),
          api.get('/sales/products'),
          api.get('/sales/dealers', { params: { all: 'true', limit: 10000 } }),
        ];

        if (isEditMode && id) {
          promises.push(api.get(`/sales/quotations/${id}`));
        }

        const [cfgRes, prodRes, dealersRes, quoteRes] = await Promise.all(promises);

        const cfg = cfgRes.data;
        setConfig(cfg);
        setProducts(prodRes.data || []);
        const dealersList = dealersRes.data?.dealers || [];
        setDealers(dealersList);

        if (isEditMode && quoteRes?.data) {
          const q = quoteRes.data;
          setExistingQuote(q);

          // 1. Check Lock: fully paid
          const totalPaid = Number(q.totalPaid) || 0;
          const grandTotal = Number(q.grandTotal) || 0;
          if (q.canEdit === false || (grandTotal > 0 && totalPaid >= grandTotal)) {
            setIsLocked(true);
            setLockReason(`This quotation is locked because all money (₹${totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}) has already been received.`);
          }

          // 2. Check Permission: Creator, Manager of creator, or Super Admin
          const isCreator = user?.id === q.createdById;
          const isManager = Boolean(user?.roles?.some((r: any) => /manager/i.test(r.name)) || hasPermission('sales:manage'));
          const isAdmin = Boolean(isSuperAdmin || user?.roles?.some((r: any) => /admin/i.test(r.name)));

          if (!isCreator && !isManager && !isAdmin) {
            setIsLocked(true);
            setLockReason('Only the creator of this quotation, their reporting manager, or a super administrator can edit it.');
          }

          if (q.dealerId) {
            setSelectedDealerId(q.dealerId);
          }

          setFormData({
            templateId: q.templateId || '',
            companyId: q.companyId || '',
            officeId: q.officeId || '',
            voucherNumber: q.voucherNumber || q.quotationNumber || '',
            buyersOrderNo: q.buyersOrderNo || '',
            date: q.date ? q.date.split('T')[0] : getLocalDateStr(),
            validUntil: q.validUntil ? q.validUntil.split('T')[0] : '',
            paymentTerms: q.paymentTerms || '',
            dispatchedThrough: q.dispatchedThrough || '',
            destination: q.destination || '',
            termsOfDelivery: q.termsOfDelivery || '',
            consigneeName: q.consigneeName || '',
            consigneeAddress: q.consigneeAddress || '',
            consigneeGst: q.consigneeGst || '',
            consigneeState: q.consigneeState || 'Rajasthan',
            consigneeStateCode: q.consigneeStateCode || '08',
            buyerName: q.buyerName || '',
            buyerAddress: q.buyerAddress || '',
            buyerGst: q.buyerGst || '',
            buyerState: q.buyerState || 'Rajasthan',
            buyerStateCode: q.buyerStateCode || '08',
            clientNotes: q.clientNotes || '',
            termsConditions: q.termsConditions || '',
            internalNotes: q.internalNotes || '',
            bankHolderName: q.bankHolderName || '',
            bankName: q.bankName || '',
            bankAccountNo: q.bankAccountNo || '',
            bankIfsc: q.bankIfsc || '',
            bankBranch: q.bankBranch || '',
            freightCharges: q.freightCharges || 0,
            freightGstRate: q.freightGstRate || 0,
            isFreightInclusive: Boolean(q.isFreightInclusive),
            lineItems: (q.lineItems && q.lineItems.length > 0)
              ? q.lineItems.map((it: any) => ({
                  productId: it.productId || '',
                  description: it.description || '',
                  hsnSacCode: it.hsnSacCode || '8541',
                  unit: it.unit || 'Nos',
                  quantity: Number(it.quantity) || 1,
                  unitRate: Number(it.unitRate) || 0,
                  wattsPerPanel: it.wattsPerPanel || '',
                  ratePerWatt: it.ratePerWatt || '',
                  discount: Number(it.discount) || 0,
                  discountPercentage: Number(it.discountPercentage) || 0,
                  taxPercentage: Number(it.taxPercentage) || 18,
                }))
              : [{ ...EMPTY_LINE_ITEM, description: 'Solar PV Modules / Inverter System Package' }],
          });
        } else {
          // Normal creation defaults
          const defaultTemplate = cfg?.quotationTemplates?.[0];
          const availableOffices = (cfg?.allowedOffices && cfg.allowedOffices.length > 0) ? cfg.allowedOffices : (cfg?.offices || []);
          const issuingOffice = availableOffices[0] || cfg?.userOffice || cfg?.offices?.[0];
          const issuingCompany = issuingOffice?.company || cfg?.userCompany || cfg?.companies?.[0];
          const defaultTerms = issuingOffice?.defaultTerms || issuingCompany?.defaultTerms || cfg?.defaultTerms || 
            '1. Payment: As per agreed terms.\n2. Goods once sold will not be taken back.\n3. Warranty: As per manufacturer warranty terms.\n4. All disputes subject to Jaipur jurisdiction.';

          const nextNo = cfg?.nextQuotationNumber || 1001;
          const curYear = new Date().getFullYear();
          const yearSlice = `${curYear.toString().slice(-2)}-${(curYear + 1).toString().slice(-2)}`;
          const autoVoucher = `SO/${yearSlice}/${nextNo}`;

          const validDate = new Date();
          validDate.setDate(validDate.getDate() + (cfg?.defaultValidityDays || 15));
          const validUntilStr = getLocalDateStr(validDate);

          const bank = parseBankDetails(issuingOffice?.bankDetails || issuingCompany?.bankDetails || cfg?.bankDetails);

          setFormData(prev => ({
            ...prev,
            templateId: defaultTemplate?.id || '',
            officeId: issuingOffice?.id || '',
            companyId: issuingCompany?.id || '',
            voucherNumber: autoVoucher,
            buyersOrderNo: autoVoucher,
            date: getLocalDateStr(),
            validUntil: validUntilStr,
            termsConditions: defaultTerms,
            bankHolderName: bank.accountHolder || issuingOffice?.name || issuingCompany?.name || cfg?.companyName || '',
            bankName: bank.bankName || '',
            bankAccountNo: bank.accountNumber || '',
            bankIfsc: bank.ifsc || '',
            bankBranch: bank.branch || '',
          }));

          // If dealerId provided in URL, auto-fill from that dealer
          if (initialDealerId) {
            const matched = dealersList.find((d: any) => d.id === initialDealerId);
            if (matched) {
              applyDealerToForm(matched);
            } else {
              try {
                const singleDealerRes = await api.get(`/sales/dealers/${initialDealerId}`);
                if (singleDealerRes.data) {
                  applyDealerToForm(singleDealerRes.data);
                }
              } catch (dErr) {
                console.warn('Could not load specific dealer', dErr);
              }
            }
          }
        }
      } catch (err: any) {
        console.error('Failed to initialize quotation page', err);
        setError('Failed to load configuration. Please verify your connection.');
      } finally {
        setLoadingConfig(false);
      }
    };

    initPage();
  }, [initialDealerId, id]);

  const applyDealerToForm = (d: any) => {
    setSelectedDealerId(d.id);
    const dName = d.name || '';
    const dFullAddr = d.address || 
      [d.area, d.district, d.state, d.pincode].filter(Boolean).join(', ');
    const dState = d.state || 'Rajasthan';
    const isRaj = dState.toLowerCase().includes('rajasthan');
    const dGst = d.gstin || '';

    setFormData(prev => ({
      ...prev,
      buyerName: dName,
      buyerAddress: dFullAddr,
      buyerGst: dGst,
      buyerState: dState,
      buyerStateCode: isRaj ? '08' : '01',
      consigneeName: dName,
      consigneeAddress: dFullAddr,
      consigneeGst: dGst,
      consigneeState: dState,
      consigneeStateCode: isRaj ? '08' : '01',
      destination: d.district || d.area || 'Site Location',
      internalNotes: `Created for Dealer: ${d.name} (${d.district || d.state})`,
    }));
  };

  const handleDealerChange = (dealerId: string) => {
    setSelectedDealerId(dealerId);
    if (!dealerId) return;
    const d = dealers.find(item => item.id === dealerId);
    if (d) {
      applyDealerToForm(d);
    }
  };

  const handleProductSelect = (index: number, productId: string) => {
    if (!productId || productId === 'CUSTOM') {
      updateLineItem(index, 'productId', '');
      return;
    }
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      const w = prod.wattsPerPanel || '';
      const r = prod.ratePerWatt || '';
      const rate = (w && r) ? Number(w) * Number(r) : (prod.sellingRate || 0);
      setFormData((prev) => ({
        ...prev,
        lineItems: prev.lineItems.map((item, idx) => {
          if (idx !== index) return item;
          return {
            ...item,
            productId: prod.id,
            description: prod.name,
            hsnSacCode: prod.hsnSacCode || '8541',
            unit: prod.unit || 'Nos',
            unitRate: rate,
            wattsPerPanel: w,
            ratePerWatt: r,
            taxPercentage: prod.gstPercentage || 18,
          };
        }),
      }));
    }
  };

  const addLineItem = () => {
    setFormData((prev) => ({
      ...prev,
      lineItems: [...prev.lineItems, { ...EMPTY_LINE_ITEM }],
    }));
  };

  const removeLineItem = (i: number) => {
    if (formData.lineItems.length === 1) return;
    setFormData((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, idx) => idx !== i),
    }));
  };

  const updateLineItem = (i: number, field: keyof LineItem, value: any) => {
    setFormData((prev) => ({
      ...prev,
      lineItems: prev.lineItems.map((item, idx) =>
        idx === i ? { ...item, [field]: value } : item
      ),
    }));
  };

  // Pricing calculations
  const calcLineBase = (item: LineItem) => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.unitRate) || 0;
    const gross = qty * rate;
    const discPct = Number(item.discountPercentage) || 0;
    const discount = discPct > 0 ? gross * (discPct / 100) : Number(item.discount) || 0;
    return Math.max(0, gross - discount);
  };

  const calcLineTax = (item: LineItem) => {
    const base = calcLineBase(item);
    const taxRate = Number(item.taxPercentage) || 0;
    return base * (taxRate / 100);
  };

  const calcLineTotal = (item: LineItem) => {
    return calcLineBase(item) + calcLineTax(item);
  };

  const subtotal = formData.lineItems.reduce((sum, it) => sum + calcLineBase(it), 0);
  const itemsTax = formData.lineItems.reduce((sum, it) => sum + calcLineTax(it), 0);

  const rawFreight = Math.max(0, Number(formData.freightCharges) || 0);
  const freightGstRate = Math.max(0, Number(formData.freightGstRate) || 0);
  const isFreightInclusive = Boolean(formData.isFreightInclusive);

  let baseFreight = 0;
  let freightGstAmount = 0;

  if (rawFreight > 0) {
    if (freightGstRate > 0) {
      if (isFreightInclusive) {
        baseFreight = Number((rawFreight / (1 + freightGstRate / 100)).toFixed(2));
        freightGstAmount = Number((rawFreight - baseFreight).toFixed(2));
      } else {
        baseFreight = rawFreight;
        freightGstAmount = Number((baseFreight * (freightGstRate / 100)).toFixed(2));
      }
    } else {
      baseFreight = rawFreight;
      freightGstAmount = 0;
    }
  }

  const totalTax = itemsTax + freightGstAmount;
  const rawTotal = subtotal + baseFreight + totalTax;
  // Standard half-up roundoff: 0.5 is 1, lesser is 0, greater is 1
  const grandTotal = Math.round(rawTotal);
  const roundOff = Number((grandTotal - rawTotal).toFixed(2));

  const availableOffices = (config?.allowedOffices && config.allowedOffices.length > 0 ? config.allowedOffices : config?.offices) || [];
  const activeOffice = availableOffices.find((o: any) => o.id === formData.officeId) || config?.userOffice || availableOffices[0];
  const activeComp = activeOffice?.company || config?.userCompany || config?.companies?.[0];
  const sellerGstin = activeOffice?.gstin || activeComp?.gstin || config?.gstin || '';
  
  let isIntraState = true;
  if (sellerGstin && formData.buyerGst) {
    isIntraState = sellerGstin.substring(0, 2) === formData.buyerGst.substring(0, 2);
  } else {
    // Fallback if GST is missing
    const sellerState = activeOffice?.stateName || activeComp?.stateName || config?.stateName || 'Rajasthan';
    isIntraState = formData.buyerState.toLowerCase() === sellerState.toLowerCase();
  }

  const cgstAmount = isIntraState ? totalTax / 2 : 0;
  const sgstAmount = isIntraState ? totalTax / 2 : 0;
  const igstAmount = !isIntraState ? totalTax : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      setError(lockReason || 'This quotation is locked for editing.');
      return;
    }
    if (!formData.voucherNumber.trim()) {
      setError('Voucher / Quotation number is required.');
      return;
    }
    if (!formData.buyerName.trim()) {
      setError('Buyer / Customer name is required.');
      return;
    }
    if (formData.lineItems.length === 0) {
      setError('Please add at least one line item.');
      return;
    }

    if (isEditMode && existingQuote) {
      const totalPaid = Number(existingQuote.totalPaid) || 0;
      if (grandTotal < totalPaid) {
        setError(`New quotation total (₹${grandTotal.toLocaleString('en-IN')}) cannot be less than the amount already received (₹${totalPaid.toLocaleString('en-IN')}).`);
        return;
      }
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        ...formData,
        freightCharges: rawFreight,
        freightGstRate,
        isFreightInclusive,
        officeId: formData.officeId || undefined,
        companyId: formData.companyId || undefined,
        lineItems: formData.lineItems.map(item => ({
          ...item,
          wattsPerPanel: item.wattsPerPanel ? Number(item.wattsPerPanel) : undefined,
          ratePerWatt: item.ratePerWatt ? Number(item.ratePerWatt) : undefined,
        })),
        templateId: formData.templateId || config?.quotationTemplates?.[0]?.id || undefined,
        dealerId: selectedDealerId || undefined,
      };

      if (isEditMode && id) {
        await api.put(`/sales/quotations/${id}`, payload);
        navigate(`/sales/quotations/${id}`);
      } else {
        const res = await api.post('/sales/quotations', payload);
        navigate(`/sales/quotations/${res.data.id}`);
      }
    } catch (err: any) {
      console.error('Save quotation error', err);
      setError(err?.response?.data?.message || err.message || 'Failed to save quotation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingConfig) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3">
        <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-text-secondary">
          {isEditMode ? 'Loading quotation details...' : 'Loading quotation generator...'}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
      
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-text-muted mb-1.5">
            <Link to="/sales/quotations" className="hover:text-primary-600 transition-colors flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quotations</span>
            </Link>
            <span>/</span>
            <span className="text-text-primary">
              {isEditMode ? `Edit ${formData.voucherNumber || 'Quotation'}` : 'New Quotation'}
            </span>
            {isLocked && (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                <Lock className="w-3 h-3" /> Locked
              </span>
            )}
            {selectedDealerId && (
              <span className="px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 text-[11px] font-bold">
                For Dealer
              </span>
            )}
          </div>
          <h1 className="text-2xl font-black text-text-primary tracking-tight flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-primary-600" />
            <span>{isEditMode ? 'Edit Quotation' : 'Generate Quotation'}</span>
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            {isEditMode
              ? 'Modify items, pricing, or terms. Editing remains enabled until all money is received.'
              : 'Create an official GST quotation with itemized catalog pricing, terms, and payment milestones.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-4 py-2 border border-border bg-surface hover:bg-surface-hover text-text-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || isLocked}
            className="flex items-center gap-2 px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold shadow-sm hover:shadow-md transition-all cursor-pointer disabled:opacity-50"
          >
            {isLocked ? <Lock className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>
              {submitting
                ? (isEditMode ? 'Updating Quotation...' : 'Generating Quotation...')
                : isLocked
                ? 'Locked (Cannot Edit)'
                : (isEditMode ? 'Update Quotation' : 'Create & Save Quotation')}
            </span>
          </button>
        </div>
      </div>

      {isLocked && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-200 text-sm flex items-start gap-3 shadow-xs">
          <Lock className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Quotation Editing Locked</p>
            <p className="text-xs mt-0.5">{lockReason}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span className="font-medium">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        
        {/* Section 1: Issuing Office / Company & Template Header */}
        <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50/60 dark:bg-slate-800/40 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary-600" />
              1. Document Reference & Issuing Profile
            </span>
            {((config?.allowedOffices && config.allowedOffices.length > 0 ? config.allowedOffices : config?.offices) || []).length > 0 ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-secondary font-medium">Issuing Office:</span>
                <select
                  value={formData.officeId}
                  onChange={(e) => {
                    const offId = e.target.value;
                    const availableOffices = (config?.allowedOffices && config.allowedOffices.length > 0 ? config.allowedOffices : config?.offices) || [];
                    const off = availableOffices.find((item: any) => item.id === offId);
                    const comp = off?.company || config.companies?.find((c: any) => c.id === off?.companyId);
                    const bank = parseBankDetails(off?.bankDetails || comp?.bankDetails || config?.bankDetails);
                    setFormData(prev => ({
                      ...prev,
                      officeId: offId,
                      companyId: comp?.id || prev.companyId,
                      termsConditions: off?.defaultTerms || comp?.defaultTerms || prev.termsConditions,
                      bankHolderName: bank.accountHolder || off?.name || comp?.name || prev.bankHolderName,
                      bankName: bank.bankName || prev.bankName,
                      bankAccountNo: bank.accountNumber || prev.bankAccountNo,
                      bankIfsc: bank.ifsc || prev.bankIfsc,
                      bankBranch: bank.branch || prev.bankBranch,
                    }));
                  }}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-border bg-surface text-text-primary shadow-2xs"
                >
                  {((config?.allowedOffices && config.allowedOffices.length > 0 ? config.allowedOffices : config?.offices) || []).map((o: any) => (
                    <option key={o.id} value={o.id}>
                      {o.name} {o.city ? `(${o.city})` : ''} {o.gstin ? `• GST: ${o.gstin}` : ''} {o.id === config?.userOffice?.id ? '★ (Your Office)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : config?.companies?.length > 0 ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-secondary font-medium">Issuing Company:</span>
                <select
                  value={formData.companyId}
                  onChange={(e) => {
                    const cId = e.target.value;
                    const c = config.companies.find((item: any) => item.id === cId);
                    setFormData(prev => ({
                      ...prev,
                      companyId: cId,
                      termsConditions: c?.defaultTerms || prev.termsConditions,
                    }));
                  }}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-border bg-surface text-text-primary shadow-2xs"
                >
                  {config.companies.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.id === config?.userCompany?.id ? '★' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {/* Issuing Office GST & Seller Profile Banner */}
          {(() => {
            const availableOffices = (config?.allowedOffices && config.allowedOffices.length > 0 ? config.allowedOffices : config?.offices) || [];
            const activeOffice = availableOffices.find((o: any) => o.id === formData.officeId) || config?.userOffice || availableOffices[0];
            const activeComp = activeOffice?.company || config?.userCompany || config?.companies?.[0];
            const sellerGstin = activeOffice?.gstin || activeComp?.gstin || config?.gstin;
            const sellerState = activeOffice?.stateName || activeComp?.stateName || config?.stateName || 'Rajasthan';
            const sellerStateCd = activeOffice?.stateCode || activeComp?.stateCode || config?.stateCode || '08';
            const sellerAddress = activeOffice?.address || activeComp?.address || config?.companyAddress;
            const godownAddr = activeOffice?.godownAddress || activeComp?.godownAddress || config?.godownAddress;

            return (
              <div className="mx-5 mt-4 p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-text-primary flex items-center gap-2 flex-wrap">
                    <span>{activeOffice?.name || activeComp?.name || config?.companyName}</span>
                    {sellerGstin && (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-900 text-white font-bold tracking-wider">
                        GST: {sellerGstin}
                      </span>
                    )}
                    <span className="text-[11px] px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-semibold">
                      State: {sellerState} ({sellerStateCd})
                    </span>
                  </div>
                  <div className="text-text-secondary text-[11px] space-y-0.5">
                    <div><span className="font-medium text-text-primary">Office:</span> {sellerAddress || 'Address on record'}</div>
                    {godownAddr && (
                      <div className="text-text-muted"><span className="font-medium">Godown:</span> {godownAddr}</div>
                    )}
                  </div>
                </div>
                <div className="sm:text-right text-[11px] text-text-muted space-y-0.5 flex-shrink-0">
                  <div>CIN: <span className="font-mono font-medium text-text-secondary">{activeOffice?.cinNumber || activeComp?.cinNumber || config?.cinNumber || '—'}</span></div>
                  <div>Bank: <span className="font-medium text-text-secondary">{formData.bankName || 'ICICI BANK LTD.'}</span> {formData.bankAccountNo ? `(A/C: ${formData.bankAccountNo})` : ''}</div>
                </div>
              </div>
            );
          })()}

          <div className="p-5 grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className={LABEL_CLS}>Template</label>
              <select
                value={formData.templateId}
                onChange={(e) => setFormData(prev => ({ ...prev, templateId: e.target.value }))}
                className={INPUT_CLS}
              >
                <option value="">Default Standard Template</option>
                {config?.quotationTemplates?.map((t: any) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Voucher / Quote No. *</label>
              <input
                type="text"
                required
                value={formData.voucherNumber}
                onChange={(e) => setFormData(prev => ({ ...prev, voucherNumber: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Quotation Date *</label>
              <input
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Valid Until *</label>
              <input
                type="date"
                required
                value={formData.validUntil}
                onChange={(e) => setFormData(prev => ({ ...prev, validUntil: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Dealer & Customer Selection */}
        <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50/60 dark:bg-slate-800/40 border-b border-border flex items-center justify-between">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              2. Dealer / Buyer Particulars
            </span>
            <div className="flex items-center gap-2 max-w-sm w-full">
              <label className="text-xs text-text-secondary font-medium whitespace-nowrap">Auto-Fill Dealer:</label>
              <div className="flex-1 min-w-0">
                <SearchableDropdown
                  options={dealerOptions}
                  value={selectedDealerId}
                  onChange={(val) => handleDealerChange(val)}
                  placeholder="-- Search Dealer by Name / District --"
                  allowClear
                  className="w-full text-xs font-semibold"
                  buttonClassName="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer shadow-2xs hover:border-primary-400 transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Bill To */}
            <div className="p-4 rounded-xl border border-border/80 bg-slate-50/40 dark:bg-slate-800/20 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-text-primary">Buyer (Bill To)</h3>
                <span className="text-[10px] text-text-muted font-mono">Invoice Recipient</span>
              </div>
              <div>
                <label className={LABEL_CLS}>Firm / Buyer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. M/S Pawan Enterprises"
                  value={formData.buyerName}
                  onChange={(e) => setFormData(prev => ({ ...prev, buyerName: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Billing Address</label>
                <textarea
                  rows={2}
                  placeholder="Plot/Shop No, Area, City, Pin"
                  value={formData.buyerAddress}
                  onChange={(e) => setFormData(prev => ({ ...prev, buyerAddress: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={LABEL_CLS}>GSTIN</label>
                  <input
                    type="text"
                    placeholder="08ABCDE1234F1Z5"
                    value={formData.buyerGst}
                    onChange={(e) => setFormData(prev => ({ ...prev, buyerGst: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Buyer State & Code</label>
                  <div className="flex gap-1.5 items-center">
                    <div className="flex-1">
                      <SearchableDropdown
                        options={stateOptions}
                        value={formData.buyerState}
                        onChange={(val) => {
                          const norm = normalizeStateName(val);
                          setFormData(prev => ({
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
                      value={formData.buyerStateCode}
                      className="w-14 text-center bg-slate-100 dark:bg-slate-800 border border-border rounded-xl px-2 py-2 text-xs font-mono font-bold text-text-secondary"
                      placeholder="08"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Ship To / Consignee */}
            <div className="p-4 rounded-xl border border-border/80 bg-slate-50/40 dark:bg-slate-800/20 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-text-primary">Consignee (Ship To)</h3>
                <button
                  type="button"
                  onClick={() => {
                    setFormData(prev => ({
                      ...prev,
                      consigneeName: prev.buyerName,
                      consigneeAddress: prev.buyerAddress,
                      consigneeGst: prev.buyerGst,
                      consigneeState: prev.buyerState,
                      consigneeStateCode: prev.buyerStateCode,
                    }));
                  }}
                  className="text-[11px] font-semibold text-primary-600 hover:text-primary-500 cursor-pointer"
                >
                  Same as Buyer
                </button>
              </div>
              <div>
                <label className={LABEL_CLS}>Consignee / Site Name</label>
                <input
                  type="text"
                  placeholder="e.g. Site Delivery Point"
                  value={formData.consigneeName}
                  onChange={(e) => setFormData(prev => ({ ...prev, consigneeName: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Delivery Address</label>
                <textarea
                  rows={2}
                  placeholder="Delivery address details"
                  value={formData.consigneeAddress}
                  onChange={(e) => setFormData(prev => ({ ...prev, consigneeAddress: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={LABEL_CLS}>Consignee GSTIN</label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={formData.consigneeGst}
                    onChange={(e) => setFormData(prev => ({ ...prev, consigneeGst: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Consignee State & Code</label>
                  <div className="flex gap-1.5 items-center">
                    <div className="flex-1">
                      <SearchableDropdown
                        options={stateOptions}
                        value={formData.consigneeState}
                        onChange={(val) => {
                          const norm = normalizeStateName(val);
                          setFormData(prev => ({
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
                      value={formData.consigneeStateCode}
                      className="w-14 text-center bg-slate-100 dark:bg-slate-800 border border-border rounded-xl px-2 py-2 text-xs font-mono font-bold text-text-secondary"
                      placeholder="08"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className={LABEL_CLS}>Destination (District/City)</label>
                    {destinationDistricts.length > 0 && (
                      <span className="text-[10px] font-semibold text-primary-600 bg-primary-50 dark:bg-primary-950/40 px-1 py-0.5 rounded border border-primary-200">
                        {destinationDistricts.length} Districts
                      </span>
                    )}
                  </div>
                  {destinationDistricts.length > 0 ? (
                    <SearchableDropdown
                      options={destinationDistricts.map(d => ({ value: d, label: d }))}
                      value={formData.destination}
                      onChange={(val) => setFormData(prev => ({ ...prev, destination: val }))}
                      placeholder="Select District..."
                    />
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. Jaipur"
                      value={formData.destination}
                      onChange={(e) => setFormData(prev => ({ ...prev, destination: e.target.value }))}
                      className={INPUT_CLS}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Line Items Table */}
        <div className="bg-surface rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50/60 dark:bg-slate-800/40 border-b border-border flex items-center justify-between">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <ReceiptIndianRupee className="w-4 h-4 text-amber-600" />
              3. Items & Pricing Schedule
            </span>
            <button
              type="button"
              onClick={addLineItem}
              className="flex items-center gap-1.5 px-3 py-1 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 hover:bg-primary-100 text-primary-700 dark:text-primary-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-slate-100/50 dark:bg-slate-800/50 text-[11px] font-bold text-text-secondary uppercase tracking-wider">
                  <th className="py-3 px-4 w-10">#</th>
                  <th className="py-3 px-4 min-w-[240px]">Item / Product Description</th>
                  <th className="py-3 px-3 w-24">HSN/SAC</th>
                  <th className="py-3 px-3 w-20">Unit</th>
                  <th className="py-3 px-3 w-20 text-right">Qty</th>
                  <th className="py-3 px-3 w-28 text-right">Rate (₹)</th>
                  <th className="py-3 px-3 w-24 text-right">Disc %</th>
                  <th className="py-3 px-3 w-20 text-right">GST %</th>
                  <th className="py-3 px-4 w-32 text-right">Amount (₹)</th>
                  <th className="py-3 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {formData.lineItems.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-mono text-text-muted text-center">{idx + 1}</td>
                    <td className="py-3 px-4 space-y-1.5">
                      {products.length > 0 && (
                        <ProductSearchableDropdown
                          products={products}
                          configuredCategories={config?.itemCategories || []}
                          value={item.productId || (item.productId === '' && item.description && item.description !== 'Solar PV Modules / Inverter System Package' ? 'CUSTOM' : '')}
                          onChange={(productId) => handleProductSelect(idx, productId)}
                          selectedCategory={lastSelectedCategory}
                          onCategoryChange={setLastSelectedCategory}
                        />
                      )}
                      <input
                        type="text"
                        required
                        placeholder="Detailed specifications / system description"
                        value={item.description}
                        onChange={(e) => updateLineItem(idx, 'description', e.target.value)}
                        className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                      />
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-text-secondary">
                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                          Solar Panel Specs
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-text-muted">Watts:</span>
                          <input
                            type="number"
                            placeholder="550"
                            value={item.wattsPerPanel ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              const w = val === '' ? '' : Number(val);
                              const r = item.ratePerWatt;
                              const newRate = (w !== '' && r !== '' && r !== undefined) ? Number(w) * Number(r) : item.unitRate;
                              setFormData(prev => ({
                                ...prev,
                                lineItems: prev.lineItems.map((li, i) => i === idx ? {
                                  ...li,
                                  wattsPerPanel: w,
                                  unitRate: (w !== '' && r !== '' && r !== undefined) ? newRate : li.unitRate,
                                } : li),
                              }));
                            }}
                            className="w-20 bg-surface border border-border rounded px-1.5 py-0.5 text-xs font-mono"
                          />
                          <span className="text-text-muted">W</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-text-muted">Rate/W:</span>
                          <span className="text-text-muted">₹</span>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="24.50"
                            value={item.ratePerWatt ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              const r = val === '' ? '' : Number(val);
                              const w = item.wattsPerPanel;
                              const newRate = (w !== '' && w !== undefined && r !== '') ? Number(w) * Number(r) : item.unitRate;
                              setFormData(prev => ({
                                ...prev,
                                lineItems: prev.lineItems.map((li, i) => i === idx ? {
                                  ...li,
                                  ratePerWatt: r,
                                  unitRate: (w !== '' && w !== undefined && r !== '') ? newRate : li.unitRate,
                                } : li),
                              }));
                            }}
                            className="w-20 bg-surface border border-border rounded px-1.5 py-0.5 text-xs font-mono"
                          />
                        </div>
                        {item.wattsPerPanel && item.ratePerWatt ? (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
                            (= ₹{(Number(item.wattsPerPanel) * Number(item.ratePerWatt)).toFixed(2)}/panel)
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={item.hsnSacCode}
                        onChange={(e) => updateLineItem(idx, 'hsnSacCode', e.target.value)}
                        className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs font-mono"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={item.unit}
                        onChange={(e) => updateLineItem(idx, 'unit', e.target.value)}
                        className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-center"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => updateLineItem(idx, 'quantity', Number(e.target.value))}
                        className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.unitRate}
                        onChange={(e) => updateLineItem(idx, 'unitRate', Number(e.target.value))}
                        className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={item.discountPercentage}
                        onChange={(e) => updateLineItem(idx, 'discountPercentage', Number(e.target.value))}
                        className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={item.taxPercentage}
                        onChange={(e) => updateLineItem(idx, 'taxPercentage', Number(e.target.value))}
                        className="w-full bg-surface border border-border rounded-lg px-1.5 py-1.5 text-xs text-right font-mono"
                      >
                        <option value="0">0%</option>
                        <option value="5">5%</option>
                        <option value="12">12%</option>
                        <option value="18">18%</option>
                        <option value="28">28%</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-text-primary font-mono text-sm">
                      ₹{calcLineTotal(item).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-2 text-center">
                      <button
                        type="button"
                        disabled={formData.lineItems.length === 1}
                        onClick={() => removeLineItem(idx)}
                        className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-20 cursor-pointer"
                        title="Delete item row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Add Item Row Footer directly under the table items */}
          <div className="p-3 bg-slate-50/70 dark:bg-slate-800/40 border-t border-border flex items-center justify-between">
            <button
              type="button"
              onClick={addLineItem}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Another Item</span>
            </button>
            <span className="text-[11px] text-text-muted font-medium">
              Total {formData.lineItems.length} line item{formData.lineItems.length === 1 ? '' : 's'} added
            </span>
          </div>

          {/* Pricing Summary Footers */}
          <div className="p-5 border-t border-border bg-slate-50/40 dark:bg-slate-800/20 flex flex-col md:flex-row justify-between items-start gap-6">
            <div className="w-full md:max-w-md space-y-3">
              {/* Freight Charges Card */}
              <div className="bg-white dark:bg-slate-900/60 p-3.5 rounded-xl border border-border space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-primary-600" />
                    Freight & Transportation Charges
                  </label>
                  {rawFreight > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {freightGstRate > 0 ? `GST ${freightGstRate}%` : 'Without GST'}
                      {isFreightInclusive ? ' (Incl.)' : ''}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      Freight Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={formData.freightCharges || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, freightCharges: parseFloat(e.target.value) || 0 }))}
                      className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                      GST on Freight
                    </label>
                    <select
                      value={formData.freightGstRate}
                      onChange={(e) => setFormData(prev => ({ ...prev, freightGstRate: Number(e.target.value) }))}
                      className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                    >
                      <option value="0">Without GST (0% / Exempt)</option>
                      <option value="5">5% GST (GTA Standard)</option>
                      <option value="12">12% GST (GTA with ITC)</option>
                      <option value="18">18% GST (Standard Freight)</option>
                      <option value="28">28% GST</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-text-secondary hover:text-text-primary select-none">
                    <input
                      type="checkbox"
                      checked={formData.isFreightInclusive}
                      onChange={(e) => setFormData(prev => ({ ...prev, isFreightInclusive: e.target.checked }))}
                      className="rounded text-primary-600 focus:ring-primary-500 w-3.5 h-3.5"
                    />
                    <span>Amount is inclusive of GST</span>
                  </label>

                  {rawFreight > 0 && (
                    <span className="text-[11px] text-text-muted font-mono">
                      Base: ₹{baseFreight.toLocaleString('en-IN', { minimumFractionDigits: 2 })} + GST: ₹{freightGstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  )}
                </div>
              </div>

              {/* GST split note */}
              <div className="text-xs text-text-muted space-y-1 px-1">
                <p className="font-semibold text-text-secondary flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  GST Auto-Split Logic:
                </p>
                <p>
                  {isIntraState 
                    ? 'Intra-State Rajasthan supply detected: GST split equally into 50% CGST and 50% SGST.' 
                    : 'Inter-State supply detected: 100% applied as IGST.'}
                </p>
              </div>
            </div>

            <div className="w-full md:w-80 space-y-2 text-xs">
              <div className="flex justify-between py-1 text-text-secondary">
                <span>Taxable Subtotal (Goods):</span>
                <span className="font-mono font-semibold text-text-primary">
                  ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              {rawFreight > 0 && (
                <div className="flex justify-between py-1 text-text-secondary">
                  <span>
                    Freight ({freightGstRate > 0 ? `GST ${freightGstRate}%` : 'No GST'}
                    {isFreightInclusive ? ', Incl.' : ''}):
                  </span>
                  <span className="font-mono font-semibold text-text-primary">
                    ₹{baseFreight.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {isIntraState ? (
                <>
                  <div className="flex justify-between py-1 text-text-secondary">
                    <span>Central GST (CGST):</span>
                    <span className="font-mono text-text-primary">
                      ₹{cgstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 text-text-secondary">
                    <span>State GST (SGST):</span>
                    <span className="font-mono text-text-primary">
                      ₹{sgstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between py-1 text-text-secondary">
                  <span>Integrated GST (IGST):</span>
                  <span className="font-mono text-text-primary">
                    ₹{igstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {roundOff !== 0 && (
                <div className="flex justify-between py-1 text-text-secondary text-xs">
                  <span className="italic">Round Off:</span>
                  <span className="font-mono font-medium text-text-primary">
                    {roundOff > 0 ? `+₹${roundOff.toFixed(2)}` : `-₹${Math.abs(roundOff).toFixed(2)}`}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t-2 border-border flex justify-between items-baseline">
                <span className="font-bold text-sm text-text-primary">Grand Total:</span>
                <span className="font-black text-lg text-primary-600 font-mono">
                  ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Terms, Logistics & Bank Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Logistics & Payment Terms */}
          <div className="bg-surface rounded-2xl border border-border shadow-xs p-5 space-y-4">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              4. Logistics & Payment Terms
            </span>
            <div>
              <label className={LABEL_CLS}>Payment Terms</label>
              <input
                type="text"
                value={formData.paymentTerms}
                onChange={(e) => setFormData(prev => ({ ...prev, paymentTerms: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Dispatched Through</label>
                <input
                  type="text"
                  value={formData.dispatchedThrough}
                  onChange={(e) => setFormData(prev => ({ ...prev, dispatchedThrough: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Terms of Delivery</label>
                <input
                  type="text"
                  value={formData.termsOfDelivery}
                  onChange={(e) => setFormData(prev => ({ ...prev, termsOfDelivery: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Remarks / Internal Notes</label>
              <input
                type="text"
                placeholder="Internal notes visible only to team"
                value={formData.internalNotes}
                onChange={(e) => setFormData(prev => ({ ...prev, internalNotes: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>

          {/* Bank Account Details */}
          <div className="bg-surface rounded-2xl border border-border shadow-xs p-5 space-y-4">
            <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-purple-600" />
              5. Remittance Bank Details
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Bank Name</label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData(prev => ({ ...prev, bankName: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Account Holder Name</label>
                <input
                  type="text"
                  value={formData.bankHolderName}
                  onChange={(e) => setFormData(prev => ({ ...prev, bankHolderName: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Account Number</label>
                <input
                  type="text"
                  value={formData.bankAccountNo}
                  onChange={(e) => setFormData(prev => ({ ...prev, bankAccountNo: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>IFSC & Branch</label>
                <input
                  type="text"
                  value={formData.bankIfsc}
                  onChange={(e) => setFormData(prev => ({ ...prev, bankIfsc: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>Terms & Conditions (Printed on PDF)</label>
              <textarea
                rows={3}
                value={formData.termsConditions}
                onChange={(e) => setFormData(prev => ({ ...prev, termsConditions: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>
        </div>

        {/* Bottom Floating Bar */}
        <div className="sticky bottom-4 z-20 p-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-border shadow-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="text-xs text-text-secondary">
              Total Quotation Value:
            </div>
            <div className="text-xl font-black text-text-primary font-mono">
              ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={addLineItem}
              className="flex items-center gap-1.5 px-3 py-2 border border-primary-200 dark:border-primary-800 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:hover:bg-primary-900/60 text-primary-700 dark:text-primary-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
              title="Add a new line item without having to scroll up"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="px-4 py-2 border border-border bg-surface hover:bg-surface-hover text-text-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || isLocked}
              className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
            >
              {isLocked ? <Lock className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>
                {submitting
                  ? (isEditMode ? 'Updating Quotation...' : 'Generating Quotation...')
                  : isLocked
                  ? 'Locked (Cannot Edit)'
                  : (isEditMode ? 'Update Quotation' : 'Create & Save Quotation')}
              </span>
            </button>
          </div>
        </div>

      </form>
    </div>
  );
}
