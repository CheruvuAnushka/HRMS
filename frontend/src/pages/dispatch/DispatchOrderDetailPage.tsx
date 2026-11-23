import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Building2,
  User,
  CreditCard,
  FileText,
  ShieldCheck,
  Percent,
  ExternalLink,
  Upload,
  RefreshCw,
  Phone,
  MapPin,
  X,
  PackageCheck,
  AlertCircle,
  Lock,
  CheckCircle,
  Calendar,
  Layers,
  FileUp,
  Clock
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import QuotationQuickViewModal from '../../components/dispatch/QuotationQuickViewModal';
import DealerQuickViewModal from '../../components/dispatch/DealerQuickViewModal';

export default function DispatchOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuthStore();
  const hasSuperAdmin = isSuperAdmin();

  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User and Role Scoping
  const { user } = useAuthStore();
  const userRoleCode = user?.dispatchRole?.toUpperCase() || '';
  const canVerifyPayment = hasSuperAdmin || ['DISPATCH_RM', 'REGIONAL_MANAGER', 'DISPATCH_HEAD', 'HEAD', 'DISPATCH_COORDINATOR', 'COORDINATOR'].includes(userRoleCode);
  const canTransferOffice = hasSuperAdmin || ['DISPATCH_RM', 'REGIONAL_MANAGER', 'DISPATCH_HEAD', 'HEAD'].includes(userRoleCode);
  const canUploadPi = hasSuperAdmin || ['DISPATCH_RM', 'REGIONAL_MANAGER', 'DISPATCH_HEAD', 'HEAD', 'DISPATCH_COORDINATOR', 'COORDINATOR'].includes(userRoleCode);

  // Modals
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [verifyPaymentModalOpen, setVerifyPaymentModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<{ url: string; title: string } | null>(null);

  // In-Dispatch Quick View Modals
  const [quotationModalOpen, setQuotationModalOpen] = useState(false);
  const [dealerModalOpen, setDealerModalOpen] = useState(false);

  // PI Upload Modal State
  const [piModalOpen, setPiModalOpen] = useState(false);
  const [piForm, setPiForm] = useState({
    invoiceNumber: '',
    invoiceDate: new Date().toISOString().split('T')[0],
  });
  const [piFile, setPiFile] = useState<File | null>(null);
  const [uploadingPi, setUploadingPi] = useState(false);

  // Payment Verification Gate Mode
  const [verifyMode, setVerifyMode] = useState<'PAYMENT' | 'CREDIT'>('PAYMENT');
  const [creditTerms, setCreditTerms] = useState('Net 15 Days');

  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  // Assignable users & tenant offices
  const [assignableUsers, setAssignableUsers] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);

  // Status Form
  const [statusForm, setStatusForm] = useState({
    status: 'PENDING',
    transporterName: '',
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    trackingNumber: '',
    invoiceNumber: '',
    deliveryChallanNumber: '',
    deliveryNoteNumber: '',
    dispatchNotes: '',
  });

  // Assign Form
  const [assignForm, setAssignForm] = useState({
    assignedToId: '',
    coordinatorId: '',
  });

  // Payment Form
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMode: 'UPI',
    referenceNumber: '',
    paymentDate: new Date().toISOString().split('T')[0],
    receiptUrl: '',
    notes: '',
  });

  // Verify Payment Form
  const [verifyPaymentForm, setVerifyPaymentForm] = useState({
    isPaymentVerified: true,
    paymentNotes: '',
    amount: '',
    paymentMode: 'BANK_TRANSFER',
    referenceNumber: '',
  });

  // Transfer Office Form (Super Admin)
  const [transferForm, setTransferForm] = useState({
    toOfficeId: '',
    assignedToId: '',
    coordinatorId: '',
    notes: '',
  });

  useEffect(() => {
    if (id) {
      fetchOrderDetails();
      fetchAuxiliaryData();
    }
  }, [id]);

  const fetchOrderDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/dispatch/orders/${id}`);
      setOrder(res.data);
      initForms(res.data);
    } catch (err: any) {
      console.error('Failed to load dispatch order:', err);
      setError(err.response?.data?.message || 'Failed to load dispatch order details.');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuxiliaryData = async () => {
    try {
      const [usersRes, officesRes] = await Promise.all([
        api.get('/dispatch/assignable-users').catch(() => ({ data: [] })),
        api.get('/dispatch/offices').catch(() => ({ data: [] })),
      ]);
      setAssignableUsers(usersRes.data || []);
      setOffices(officesRes.data || []);
    } catch (err) {
      console.error('Error fetching auxiliary data:', err);
    }
  };

  const initForms = (ord: any) => {
    setStatusForm({
      status: ord.status || 'PENDING',
      transporterName: ord.transporterName || '',
      vehicleNumber: ord.vehicleNumber || '',
      driverName: ord.driverName || '',
      driverPhone: ord.driverPhone || '',
      trackingNumber: ord.trackingNumber || '',
      invoiceNumber: ord.invoiceNumber || '',
      deliveryChallanNumber: ord.deliveryChallanNumber || '',
      deliveryNoteNumber: ord.deliveryNoteNumber || '',
      dispatchNotes: ord.dispatchNotes || '',
    });

    setAssignForm({
      assignedToId: ord.assignedToId || '',
      coordinatorId: ord.coordinatorId || '',
    });

    setTransferForm({
      toOfficeId: ord.officeId || ord.quotation?.officeId || '',
      assignedToId: ord.assignedToId || '',
      coordinatorId: ord.coordinatorId || '',
      notes: '',
    });
  };

  const formatINR = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-slate-100 text-slate-700 border border-slate-300">Pending</span>;
      case 'PREPARING':
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-300">Preparing</span>;
      case 'READY_FOR_DISPATCH':
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-blue-100 text-blue-800 border border-blue-300">Ready for Dispatch</span>;
      case 'DISPATCHED':
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">Dispatched</span>;
      case 'DELIVERED':
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">Delivered</span>;
      case 'CANCELLED':
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-rose-100 text-rose-800 border border-rose-300">Cancelled</span>;
      default:
        return <span className="px-3 py-1 text-xs font-bold rounded-full bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  // Status Update Submit
  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setModalError(null);
      await api.put(`/dispatch/orders/${id}/status`, statusForm);
      setStatusModalOpen(false);
      await fetchOrderDetails();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to update order status');
    } finally {
      setSubmitting(false);
    }
  };

  // Assign Submit
  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setModalError(null);
      await api.put(`/dispatch/orders/${id}/assign`, assignForm);
      setAssignModalOpen(false);
      await fetchOrderDetails();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to assign personnel');
    } finally {
      setSubmitting(false);
    }
  };

  // Payment Verification Submit (Supports upfront payment or Credit Gate authorization)
  const handleVerifyPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setModalError(null);
      await api.put(`/dispatch/orders/${id}/verify-payment`, {
        isCreditApproved: verifyMode === 'CREDIT',
        creditTerms: verifyMode === 'CREDIT' ? creditTerms : undefined,
        notes: verifyPaymentForm.paymentNotes,
        amount: verifyMode === 'PAYMENT' && verifyPaymentForm.amount ? Number(verifyPaymentForm.amount) : undefined,
        paymentMode: verifyMode === 'PAYMENT' ? verifyPaymentForm.paymentMode : undefined,
        referenceNumber: verifyMode === 'PAYMENT' ? verifyPaymentForm.referenceNumber : undefined,
      });
      setVerifyPaymentModalOpen(false);
      await fetchOrderDetails();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to verify payment / authorize credit');
    } finally {
      setSubmitting(false);
    }
  };

  // Proforma Invoice (PI) Upload / Update Submit
  const handlePiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setUploadingPi(true);
      setModalError(null);
      if (piFile) {
        const formData = new FormData();
        formData.append('file', piFile);
        formData.append('invoiceNumber', piForm.invoiceNumber);
        formData.append('invoiceDate', piForm.invoiceDate);
        await api.post(`/dispatch/orders/${id}/upload-pi`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        await api.put(`/dispatch/orders/${id}/proforma-invoice`, piForm);
      }
      setPiModalOpen(false);
      setPiFile(null);
      await fetchOrderDetails();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to upload proforma invoice');
    } finally {
      setUploadingPi(false);
    }
  };

  // Receipt Upload
  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      setUploadingReceipt(true);
      const res = await api.post('/sales/quotations/payments/upload-receipt', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.url) {
        setPaymentForm((prev) => ({ ...prev, receiptUrl: res.data.url }));
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to upload receipt proof');
    } finally {
      setUploadingReceipt(false);
    }
  };

  // Payment Submit
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentForm.amount || Number(paymentForm.amount) <= 0) {
      setModalError('Please enter a valid payment amount.');
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      await api.post(`/dispatch/orders/${id}/payments`, {
        ...paymentForm,
        amount: Number(paymentForm.amount),
      });
      setPaymentModalOpen(false);
      setPaymentForm({
        amount: '',
        paymentMode: 'UPI',
        referenceNumber: '',
        paymentDate: new Date().toISOString().split('T')[0],
        receiptUrl: '',
        notes: '',
      });
      await fetchOrderDetails();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  // Office Transfer Submit (Super Admin)
  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.toOfficeId) {
      setModalError('Please select a destination office.');
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      await api.put(`/dispatch/orders/${id}/transfer-office`, transferForm);
      setTransferModalOpen(false);
      await fetchOrderDetails();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to transfer order to another office');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8">
        <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading order dispatch details...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="p-8 max-w-2xl mx-auto text-center">
        <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Order Not Found</h2>
        <p className="text-sm text-slate-500 mb-6">{error || 'This dispatch order could not be located.'}</p>
        <button
          onClick={() => navigate('/dispatch/orders')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-sm font-semibold rounded-xl hover:bg-slate-900 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Orders
        </button>
      </div>
    );
  }

  const fulfillmentOfficeName = order.office?.name || order.dispatchOffice?.name || 'Main Office';
  const hasInsufficientStock = order.items?.some((it: any) => !it.hasSufficientStock);

  return (
    <div className="space-y-6 pb-16">
      {/* Top Navigation & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/dispatch/orders')}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all"
            title="Back to Orders List"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-extrabold text-slate-900">
                Order #{order.orderNumber}
              </h1>
              {getStatusBadge(order.status)}
              {order.isStockDeducted ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  ✓ Stock Deducted
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
                  Stock Reserved
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
              <span>Linked Quotation:</span>
              <button
                type="button"
                onClick={() => setQuotationModalOpen(true)}
                className="font-bold text-primary-600 hover:text-primary-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                title="Quick view quotation items & pricing (no sales permission required)"
              >
                <span>{order.quotation?.quotationNumber || 'Quick View Quote'}</span>
                <ExternalLink size={11} />
              </button>
              <span>•</span>
              <span>Fulfillment Godown:</span>
              <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                🏢 {fulfillmentOfficeName}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {canVerifyPayment && !order.isPaymentVerified && (
            <button
              onClick={() => {
                setVerifyPaymentForm({
                  isPaymentVerified: true,
                  paymentNotes: order.paymentNotes || '',
                  amount: order.balanceDue > 0 ? String(order.balanceDue) : '',
                  paymentMode: 'BANK_TRANSFER',
                  referenceNumber: '',
                });
                setVerifyMode('PAYMENT');
                setModalError(null);
                setVerifyPaymentModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Verify Payment / Credit
            </button>
          )}

          <button
            onClick={() => setStatusModalOpen(true)}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-slate-600" />
            Update Status & Logistics
          </button>

          <button
            onClick={() => setAssignModalOpen(true)}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
          >
            {order.isPaymentVerified ? (
              <User className="w-3.5 h-3.5 text-slate-600" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            )}
            Assign Staff
          </button>

          <button
            onClick={() => setPaymentModalOpen(true)}
            className="px-3.5 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
            + Record Payment
          </button>

          {canUploadPi && (
            <button
              onClick={() => {
                setPiForm({
                  invoiceNumber: order.invoiceNumber || '',
                  invoiceDate: order.invoiceDate ? new Date(order.invoiceDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
                });
                setPiFile(null);
                setModalError(null);
                setPiModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              title="Upload Proforma Invoice document"
            >
              <FileUp className="w-3.5 h-3.5 text-indigo-600" />
              Upload PI
            </button>
          )}

          {canTransferOffice && (
            <button
              onClick={() => setTransferModalOpen(true)}
              className="px-3.5 py-2 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              title="Transfer this order to another branch office"
            >
              <Building2 className="w-3.5 h-3.5 text-purple-600" />
              Transfer Office
            </button>
          )}
        </div>
      </div>

      {/* Payment Verification Gate Banner */}
      {!order.isPaymentVerified ? (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-700 rounded-2xl flex items-start justify-between gap-4 text-amber-900 dark:text-amber-100 shadow-2xs">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-extrabold text-sm block mb-0.5 text-amber-900 dark:text-amber-200">
                Payment Verification Gate: Order Fulfillment Locked
              </span>
              <span className="text-amber-800 dark:text-amber-300">
                This order is visible to the Godown Head, but lower-level floor dispatchers cannot be assigned and no shipment can proceed until payment is verified by the Office Coordinator or Admin.
              </span>
              {order.paymentNotes && (
                <div className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  Verification Remark: {order.paymentNotes}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setVerifyPaymentForm({
                isPaymentVerified: true,
                paymentNotes: order.paymentNotes || '',
                amount: order.balanceDue > 0 ? String(order.balanceDue) : '',
                paymentMode: 'BANK_TRANSFER',
                referenceNumber: '',
              });
              setModalError(null);
              setVerifyPaymentModalOpen(true);
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
          >
            <ShieldCheck size={15} />
            <span>Verify Payment & Unlock</span>
          </button>
        </div>
      ) : (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 rounded-2xl flex items-center justify-between gap-3 text-emerald-900 dark:text-emerald-100 shadow-2xs">
          <div className="flex items-center gap-2.5 text-xs">
            <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <span className="font-bold text-emerald-800 dark:text-emerald-200">
                Payment Verified & Gate Unlocked
              </span>
              <span className="text-emerald-700 dark:text-emerald-300 ml-1.5">
                Verified by <b>{order.paymentVerifiedBy ? `${order.paymentVerifiedBy.firstName} ${order.paymentVerifiedBy.lastName}` : 'Office Coordinator / Admin'}</b>
                {order.paymentVerifiedAt && ` on ${new Date(order.paymentVerifiedAt).toLocaleString('en-IN')}`}. Order is unlocked for Godown Head to assign floor dispatch staff.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setVerifyPaymentForm({
                isPaymentVerified: true,
                paymentNotes: order.paymentNotes || '',
                amount: '',
                paymentMode: 'BANK_TRANSFER',
                referenceNumber: '',
              });
              setModalError(null);
              setVerifyPaymentModalOpen(true);
            }}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Edit Verification
          </button>
        </div>
      )}

      {/* Low-stock blocker alert banner if any item stock is insufficient */}
      {hasInsufficientStock && !order.isStockDeducted && (
        <div className="p-4 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-start gap-3 text-rose-900">
          <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-extrabold text-sm block mb-0.5">
              Fulfillment Warning: Insufficient Stock at {fulfillmentOfficeName}
            </span>
            <span>
              One or more items in this order do not have enough stock in the selected office.
              The dispatch engine will strictly block marking this order as <b>Dispatched</b> or <b>Delivered</b> until stock is inwarded manually or transferred from another office by Super Admin.
            </span>
          </div>
        </div>
      )}

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Grand Total</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{formatINR(order.grandTotal)}</div>
          <div className="text-[11px] text-slate-400 mt-1">Invoice Value with Taxes</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Total Received</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{formatINR(order.totalPaid)}</div>
          <div className="text-[11px] text-emerald-600/80 mt-1">
            {order.isFullyPaid ? '✓ 100% Paid in Full' : `${Math.round((order.totalPaid / (order.grandTotal || 1)) * 100)}% Collected`}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="text-xs font-bold text-amber-600 uppercase tracking-wider">Pending Balance</div>
          <div className="text-2xl font-black text-amber-700 mt-1">{formatINR(order.balanceDue)}</div>
          <div className="text-[11px] text-amber-600/80 mt-1">
            {order.balanceDue > 0 ? 'Remaining to Collect' : 'Zero Pending Balance'}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Fulfillment Godown</div>
          <div className="text-base font-extrabold text-slate-900 mt-1 truncate" title={fulfillmentOfficeName}>
            🏢 {fulfillmentOfficeName}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {order.office?.city ? `${order.office.city}, ${order.office.state}` : 'Default Warehouse'}
          </div>
        </div>
      </div>

      {/* Discount & Approval Info Banner (Only shown prior to payment verification) */}
      {!order.isPaymentVerified && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-200 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0 font-bold">
                <Percent className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Quotation Pricing & Discount Approval</h3>
                  <span className="px-2 py-0.5 text-[10px] font-black rounded bg-amber-100 text-amber-900 border border-amber-300">
                    {order.totalDiscount > 0 ? `Discount: ${formatINR(order.totalDiscount)}` : 'Catalog Standard Price'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {order.totalDiscount > 0 ? (
                    <>
                      A total discount of <b>{formatINR(order.totalDiscount)}</b> was approved and locked on this quotation.
                    </>
                  ) : (
                    'No special discount was applied. Standard catalog pricing was accepted.'
                  )}
                </p>
              </div>
            </div>

            <div className="bg-white/90 backdrop-blur px-4 py-2.5 rounded-xl border border-amber-200/80 text-xs">
              <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                Approved & Accepted By
              </span>
              <div className="font-extrabold text-slate-800 flex items-center gap-1.5 mt-0.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>
                  {order.discountAcceptedBy
                    ? `${order.discountAcceptedBy.firstName} ${order.discountAcceptedBy.lastName}`
                    : (order.quotation?.updatedBy ? `${order.quotation.updatedBy.firstName} ${order.quotation.updatedBy.lastName}` : 'System Administrator')}
                </span>
                {order.discountAcceptedBy?.crmRole && (
                  <span className="px-1.5 py-0.2 text-[9px] font-bold rounded bg-slate-100 text-slate-700">
                    {order.discountAcceptedBy.crmRole}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {order.quotation?.updatedAt ? new Date(order.quotation.updatedAt).toLocaleString('en-IN') : 'At Quotation Finalization'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Order Fulfillment & Lifecycle Action Audit Chain (Name, Mobile, Role, Date & Time, TAT) ─── */}
      {(() => {
        const acceptedTime = order.quotation?.updatedAt ? new Date(order.quotation.updatedAt).getTime() : (order.createdAt ? new Date(order.createdAt).getTime() : Date.now());
        const isDelivered = order.status === 'DELIVERED' && Boolean(order.deliveredAt);
        const deliveredTime = isDelivered ? new Date(order.deliveredAt).getTime() : Date.now();
        const diffMs = Math.max(0, deliveredTime - acceptedTime);
        const tatDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        const tatHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const tatMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

        const chainRows = [
          // 1. Quotation Drafted
          {
            key: 'quote',
            milestone: 'Quotation Drafted',
            icon: FileText,
            color: 'text-blue-600 bg-blue-50 border-blue-200',
            name: order.quotation?.createdBy ? `${order.quotation.createdBy.firstName} ${order.quotation.createdBy.lastName}` : 'Sales Representative',
            mobile: order.quotation?.createdBy?.employee?.phone || 'N/A',
            role: order.quotation?.createdBy?.crmRole || 'Sales Executive',
            dateTime: order.quotation?.date ? new Date(order.quotation.date).toLocaleString('en-IN') : (order.quotation?.createdAt ? new Date(order.quotation.createdAt).toLocaleString('en-IN') : 'N/A'),
            artifact: `Quote #${order.quotation?.quotationNumber || 'N/A'}`,
            isDone: true,
          },
          // 2. Quotation Accepted
          {
            key: 'accepted',
            milestone: 'Quotation Accepted & Order Created',
            icon: CheckCircle2,
            color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
            name: order.quotation?.updatedBy 
              ? `${order.quotation.updatedBy.firstName} ${order.quotation.updatedBy.lastName}` 
              : (order.discountAcceptedBy ? `${order.discountAcceptedBy.firstName} ${order.discountAcceptedBy.lastName}` : (order.quotation?.createdBy ? `${order.quotation.createdBy.firstName} ${order.quotation.createdBy.lastName}` : 'Sales Management')),
            mobile: order.quotation?.updatedBy?.employee?.phone || order.discountAcceptedBy?.employee?.phone || 'N/A',
            role: order.quotation?.updatedBy?.crmRole || order.discountAcceptedBy?.crmRole || 'Sales Lead / Admin',
            dateTime: order.quotation?.updatedAt ? new Date(order.quotation.updatedAt).toLocaleString('en-IN') : 'N/A',
            artifact: `Order Value: ${formatINR(order.grandTotal)}`,
            isDone: true,
          },
          // 3. Payment Verified / Credit Gate
          {
            key: 'payment_gate',
            milestone: 'Payment Verified / Credit Gate',
            icon: ShieldCheck,
            color: order.isPaymentVerified ? (order.paymentNotes?.includes('CREDIT') ? 'text-purple-600 bg-purple-50 border-purple-200' : 'text-emerald-600 bg-emerald-50 border-emerald-200') : 'text-amber-600 bg-amber-50 border-amber-200',
            name: order.paymentVerifiedBy ? `${order.paymentVerifiedBy.firstName} ${order.paymentVerifiedBy.lastName}` : 'Coordinator / Admin',
            mobile: order.paymentVerifiedBy?.employee?.phone || 'N/A',
            role: order.paymentVerifiedBy?.dispatchRole || 'Dispatch Coordinator',
            dateTime: order.paymentVerifiedAt ? new Date(order.paymentVerifiedAt).toLocaleString('en-IN') : 'Awaiting Verification',
            artifact: order.isPaymentVerified ? (order.paymentNotes || 'Gate Cleared & Unlocked') : 'Fulfillment Locked',
            isDone: Boolean(order.isPaymentVerified),
          },
          // 4. Proforma Invoice (PI) Uploaded
          {
            key: 'pi',
            milestone: 'Proforma Invoice (PI) Uploaded',
            icon: FileUp,
            color: order.invoiceNumber ? 'text-indigo-600 bg-indigo-50 border-indigo-200' : 'text-slate-500 bg-slate-50 border-slate-200',
            name: order.coordinator ? `${order.coordinator.firstName} ${order.coordinator.lastName}` : (order.paymentVerifiedBy ? `${order.paymentVerifiedBy.firstName} ${order.paymentVerifiedBy.lastName}` : 'Dispatch Coordinator'),
            mobile: order.coordinator?.employee?.phone || order.paymentVerifiedBy?.employee?.phone || 'N/A',
            role: order.coordinator?.dispatchRole || 'Dispatch Coordinator',
            dateTime: order.invoiceDate ? new Date(order.invoiceDate).toLocaleDateString('en-IN') : (order.invoiceNumber ? new Date(order.updatedAt).toLocaleDateString('en-IN') : 'Pending PI Upload'),
            artifact: order.invoiceNumber ? `PI #${order.invoiceNumber}` : 'Pending Coordinator Upload',
            docUrl: order.invoiceUrl || null,
            isDone: Boolean(order.invoiceNumber),
          },
          // 5. Floor Staff Assigned
          {
            key: 'staff',
            milestone: 'Floor Staff Staging & Packing',
            icon: User,
            color: order.assignedTo ? 'text-purple-600 bg-purple-50 border-purple-200' : 'text-slate-500 bg-slate-50 border-slate-200',
            name: order.assignedTo ? `${order.assignedTo.firstName} ${order.assignedTo.lastName}` : 'Unassigned',
            mobile: order.assignedTo?.employee?.phone || 'N/A',
            role: order.assignedTo?.dispatchRole || 'Floor Dispatch Staff',
            dateTime: order.assignedTo ? new Date(order.updatedAt).toLocaleString('en-IN') : 'Pending Queue',
            artifact: `Godown: ${fulfillmentOfficeName}`,
            isDone: Boolean(order.assignedTo),
          },
          // 6. Dispatched / In Transit
          {
            key: 'dispatch',
            milestone: 'Dispatched & Handed to Logistics',
            icon: Truck,
            color: ['DISPATCHED', 'DELIVERED'].includes(order.status) ? 'text-amber-600 bg-amber-50 border-amber-200' : 'text-slate-500 bg-slate-50 border-slate-200',
            name: order.driverName || 'Transport Driver',
            mobile: order.driverPhone || 'N/A',
            role: order.transporterName ? `${order.transporterName} Driver` : 'Logistics Driver',
            dateTime: order.dispatchedAt ? new Date(order.dispatchedAt).toLocaleString('en-IN') : 'Pending Departure',
            artifact: order.vehicleNumber ? `Vehicle: ${order.vehicleNumber}` : 'Pending Transport',
            isDone: ['DISPATCHED', 'DELIVERED'].includes(order.status),
          },
          // 7. Last Delivered
          {
            key: 'delivered',
            milestone: 'Last Delivered to Customer',
            icon: PackageCheck,
            color: order.status === 'DELIVERED' ? 'text-emerald-600 bg-emerald-50 border-emerald-200' : 'text-slate-500 bg-slate-50 border-slate-200',
            name: order.quotation?.buyerName || order.dealer?.name || 'Customer / Consignee',
            mobile: order.quotation?.buyerPhone || order.dealer?.phone || 'N/A',
            role: 'Recipient Client',
            dateTime: order.deliveredAt ? new Date(order.deliveredAt).toLocaleString('en-IN') : 'In Transit / Pending',
            artifact: order.status === 'DELIVERED' ? 'Confirmed Delivered' : `Current: ${order.status}`,
            isDone: order.status === 'DELIVERED',
          },
        ];

        return (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-primary-600" />
                  Order Fulfillment & Lifecycle Audit Chain
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time chronological timeline tracking every team member, role, mobile contact, and timestamp from quotation to final delivery.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                  {chainRows.filter(r => r.isDone).length} of {chainRows.length} Stages Completed
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider font-bold text-[10px] border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3">Stage / Milestone</th>
                    <th className="px-4 py-3">Action By (Name)</th>
                    <th className="px-4 py-3">Mobile Number</th>
                    <th className="px-4 py-3">Functional Role</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3 text-right">Details / Artifact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {chainRows.map((row) => {
                    const Icon = row.icon;
                    return (
                      <tr key={row.key} className={`hover:bg-slate-50/60 transition-colors ${!row.isDone ? 'opacity-60 bg-slate-50/30' : ''}`}>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded-lg border ${row.color}`}>
                              <Icon size={14} />
                            </div>
                            <span className="font-bold text-slate-900">{row.milestone}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-slate-800">
                          {row.name}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {row.mobile && row.mobile !== 'N/A' ? (
                            <a
                              href={`tel:${row.mobile}`}
                              className="text-primary-600 hover:underline font-mono text-xs font-semibold flex items-center gap-1"
                            >
                              <Phone size={11} className="text-slate-400" />
                              <span>{row.mobile}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">N/A</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {row.role}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                          <div className="flex items-center gap-1 text-[11px]">
                            <Calendar size={12} className="text-slate-400" />
                            <span>{row.dateTime}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {row.docUrl ? (
                            <a
                              href={row.docUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-all"
                            >
                              <FileUp size={11} />
                              <span>View PI Doc</span>
                            </a>
                          ) : (
                            <span className="font-bold text-slate-700 text-[11px]">
                              {row.artifact}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Turnaround Time (TAT) Summary Footer */}
            <div className={`p-4 rounded-b-2xl border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isDelivered
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${isDelivered ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                  <Clock size={22} />
                </div>
                <div>
                  <div className={`text-xs font-bold uppercase tracking-wider ${isDelivered ? 'text-emerald-800' : 'text-blue-800'}`}>
                    {isDelivered 
                      ? 'Total Fulfillment Turnaround Time (Quotation Accepted ➔ Delivered)' 
                      : 'Current Fulfillment Elapsed Time (Since Quotation Acceptance)'}
                  </div>
                  <div className="text-lg font-black text-slate-900 mt-0.5">
                    {tatDays} Days, {tatHours} Hours, {tatMins} Minutes
                  </div>
                </div>
              </div>
              <div>
                {isDelivered ? (
                  <span className="px-3 py-1.5 bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> Full Turnaround Completed
                  </span>
                ) : (
                  <span className="px-3 py-1.5 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5">
                    <RefreshCw size={14} className="animate-spin" /> In Progress ({order.status})
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols wide): Ordered Items with Office Stock & Payments History */}
        <div className="lg:col-span-2 space-y-6">
          {/* Section 1: Ordered Items & Office Stock Availability */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-amber-500" />
                  Ordered Items & Fulfillment Office Stock
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Checking real-time inventory at <b>{fulfillmentOfficeName}</b>
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                {order.items?.length || 0} Items
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider font-bold text-[10px] border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3">Item / SKU</th>
                    <th className="px-4 py-3 text-center">Ordered Qty</th>
                    <th className="px-4 py-3 text-center">Available in Office</th>
                    <th className="px-4 py-3 text-right">Office Stock Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {order.items?.map((item: any) => (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{item.itemDescription || item.product?.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Code: {item.product?.itemCode || 'N/A'} • Unit: {item.product?.unit || 'Nos'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center font-extrabold text-slate-800 text-sm">
                        {item.dispatchedQuantity}
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold text-slate-700">
                        {item.availableAtOffice ?? (item.product?.stockQuantity || 0)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {item.hasSufficientStock ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Sufficient Stock
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            Shortage ({item.dispatchedQuantity - (item.availableAtOffice || 0)} needed)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2: Complete Payments History with Receipts */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  Payments & Installments History
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete ledger of payments received via Quotation CRM and Dispatch
                </p>
              </div>
              <button
                onClick={() => setPaymentModalOpen(true)}
                className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-all"
              >
                + Record Payment
              </button>
            </div>

            {(!order.quotation?.payments || order.quotation.payments.length === 0) ? (
              <div className="p-8 text-center text-slate-400 text-xs font-medium">
                No payments have been recorded yet for this order.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider font-bold text-[10px] border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3">Ref / UTR #</th>
                      <th className="px-4 py-3">Received By</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Proof Document</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {order.quotation.payments.map((p: any) => (
                      <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                          {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString('en-IN') : 'N/A'}
                        </td>
                        <td className="px-4 py-3.5 font-extrabold text-emerald-700">
                          {formatINR(p.amount)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {p.paymentMode || 'UPI'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600">
                          {p.referenceNumber || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {p.receivedBy ? `${p.receivedBy.firstName} ${p.receivedBy.lastName}` : 'CRM / Portal'}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 max-w-[150px] truncate" title={p.notes || ''}>
                          {p.notes || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {p.receiptUrl ? (
                            <button
                              onClick={() => setPreviewReceipt({ url: p.receiptUrl, title: `Payment Receipt: ${formatINR(p.amount)}` })}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-all"
                            >
                              <FileText className="w-3 h-3" />
                              View Receipt
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">No proof</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Customer & Logistics Info, PI Documents, Hierarchy */}
        <div className="space-y-6">
          {/* Proforma Invoice (PI) & Tax Documents Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <FileUp className="w-4 h-4 text-indigo-600" />
                Proforma Invoice (PI)
              </h3>
              {canUploadPi && (
                <button
                  type="button"
                  onClick={() => {
                    setPiForm({
                      invoiceNumber: order.invoiceNumber || '',
                      invoiceDate: order.invoiceDate ? new Date(order.invoiceDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
                    });
                    setPiFile(null);
                    setModalError(null);
                    setPiModalOpen(true);
                  }}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer"
                >
                  {order.invoiceNumber ? 'Edit PI' : '+ Upload PI'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">PI / Invoice #</span>
                <span className="font-extrabold text-slate-800 font-mono text-sm">
                  {order.invoiceNumber || 'Not Uploaded'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">PI Date</span>
                <span className="font-bold text-slate-700">
                  {order.invoiceDate ? new Date(order.invoiceDate).toLocaleDateString('en-IN') : '—'}
                </span>
              </div>
            </div>

            {order.invoiceUrl ? (
              <div className="pt-2 border-t border-slate-100">
                <a
                  href={order.invoiceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-all"
                >
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Download / View Proforma Invoice</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 italic">
                No Proforma Invoice PDF uploaded yet. Dispatch Coordinator can upload it.
              </div>
            )}
          </div>

          {/* Customer & Destination Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Building2 className="w-4 h-4 text-blue-600" />
              Customer & Delivery Destination
            </h3>

            <div>
              <div className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Buyer / Client Name</div>
              <div className="font-extrabold text-slate-800 text-sm mt-0.5">
                {order.quotation?.buyerName || order.dealer?.name || 'Customer'}
              </div>
              {order.quotation?.buyerPhone && (
                <div className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {order.quotation.buyerPhone}
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Shipping Address</div>
              <div className="text-xs text-slate-700 mt-0.5 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                <span>{order.destination || order.shippingAddress || 'No shipping address provided'}</span>
              </div>
            </div>

            {/* Dealer details shown prior to payment verification or in quick view */}
            {!order.isPaymentVerified && order.dealer && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] text-amber-700 font-bold uppercase tracking-wider">Assigned Dealer Partner</div>
                <div className="text-xs font-bold text-slate-800 mt-0.5">
                  <button
                    type="button"
                    onClick={() => setDealerModalOpen(true)}
                    className="text-primary-600 hover:text-primary-700 hover:underline inline-flex items-center gap-1 font-bold cursor-pointer"
                    title="Quick view dealer partner profile"
                  >
                    <span>{order.dealer.name}</span>
                    <ExternalLink size={11} />
                  </button>
                </div>
                <div className="text-[11px] text-slate-500">
                  {order.dealer.district}, {order.dealer.state}
                </div>
              </div>
            )}
          </div>

          {/* Logistics & Transporter Details Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3.5">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Truck className="w-4 h-4 text-amber-500" />
              Logistics & Delivery Notes
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Transporter</span>
                <span className="font-bold text-slate-800">{order.transporterName || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Vehicle Number</span>
                <span className="font-bold text-slate-800 font-mono">{order.vehicleNumber || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Driver Name</span>
                <span className="font-bold text-slate-800">{order.driverName || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Driver Phone</span>
                <span className="font-bold text-slate-800">{order.driverPhone || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Invoice #</span>
                <span className="font-bold text-slate-800 font-mono">{order.invoiceNumber || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Docket / Ref #</span>
                <span className="font-bold text-slate-800 font-mono">{order.deliveryChallanNumber || '—'}</span>
              </div>
            </div>

            {order.dispatchNotes && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-400 block text-[10px] font-bold uppercase mb-1">Dispatch Notes</span>
                <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 whitespace-pre-line">
                  {order.dispatchNotes}
                </div>
              </div>
            )}
          </div>

          {/* Dispatch Hierarchy & Team Assignment Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3.5">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <User className="w-4 h-4 text-purple-600" />
              Dispatch Team Hierarchy
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Field Dispatcher</span>
                  <span className="font-extrabold text-slate-800">
                    {order.assignedTo ? `${order.assignedTo.firstName} ${order.assignedTo.lastName}` : 'Unassigned'}
                  </span>
                </div>
                {order.assignedTo?.dispatchRole && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800">
                    {order.assignedTo.dispatchRole}
                  </span>
                )}
              </div>

              {order.coordinator && (
                <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Coordinator</span>
                    <span className="font-bold text-slate-800">
                      {order.coordinator.firstName} {order.coordinator.lastName}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                    Coordinator
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: STATUS & LOGISTICS UPDATE */}
      {/* ========================================================================= */}
      {statusModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setStatusModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Update Order Status & Logistics</h3>
              <button onClick={() => setStatusModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleStatusSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status *</label>
                <SearchableDropdown
                  options={[
                    { value: 'PENDING', label: 'PENDING' },
                    { value: 'PREPARING', label: 'PREPARING' },
                    { value: 'READY_FOR_DISPATCH', label: 'READY_FOR_DISPATCH' },
                    { value: 'DISPATCHED', label: 'DISPATCHED (Deducts Warehouse Stock)' },
                    { value: 'DELIVERED', label: 'DELIVERED' },
                    { value: 'CANCELLED', label: 'CANCELLED' },
                  ]}
                  value={statusForm.status}
                  onChange={(val) => setStatusForm({ ...statusForm, status: val })}
                  placeholder="Select Status"
                  buttonClassName="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-semibold flex items-center justify-between cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Transporter Name</label>
                  <input
                    type="text"
                    value={statusForm.transporterName}
                    onChange={(e) => setStatusForm({ ...statusForm, transporterName: e.target.value })}
                    placeholder="e.g. VRL Logistics"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Number</label>
                  <input
                    type="text"
                    value={statusForm.vehicleNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, vehicleNumber: e.target.value })}
                    placeholder="e.g. RJ-14-GA-1234"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Driver Name</label>
                  <input
                    type="text"
                    value={statusForm.driverName}
                    onChange={(e) => setStatusForm({ ...statusForm, driverName: e.target.value })}
                    placeholder="Driver's Full Name"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Driver Phone</label>
                  <input
                    type="text"
                    value={statusForm.driverPhone}
                    onChange={(e) => setStatusForm({ ...statusForm, driverPhone: e.target.value })}
                    placeholder="10 digit phone number"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number</label>
                  <input
                    type="text"
                    value={statusForm.invoiceNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, invoiceNumber: e.target.value })}
                    placeholder="Tax Invoice #"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Challan Number</label>
                  <input
                    type="text"
                    value={statusForm.deliveryChallanNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, deliveryChallanNumber: e.target.value })}
                    placeholder="DC-2026-..."
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dispatch Notes</label>
                <textarea
                  rows={2}
                  value={statusForm.dispatchNotes}
                  onChange={(e) => setStatusForm({ ...statusForm, dispatchNotes: e.target.value })}
                  placeholder="Notes regarding packing, transport, or client request..."
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 rounded-xl disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ASSIGN STAFF */}
      {/* ========================================================================= */}
      {assignModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setAssignModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Assign Dispatch Personnel</h3>
              <button onClick={() => setAssignModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Payment verification lock alert */}
            {!order.isPaymentVerified && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                <AlertCircle size={16} className="text-amber-600 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-bold">Payment Not Verified!</span>
                  <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                    Coordinator or Admin must verify customer payment before floor dispatchers can be assigned.
                  </p>
                </div>
              </div>
            )}

            {modalError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Field Dispatcher *</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- Select Dispatch Agent --' },
                    ...assignableUsers.map((u: any) => ({
                      value: u.id,
                      label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Staff'})`
                    }))
                  ]}
                  value={assignForm.assignedToId}
                  onChange={(val) => setAssignForm({ ...assignForm, assignedToId: val })}
                  placeholder="Select Dispatch Agent"
                  allowClear={true}
                  buttonClassName="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dispatch Coordinator</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- None / Direct --' },
                    ...assignableUsers
                      .filter((u: any) => u.dispatchRole === 'DISPATCH_COORDINATOR' || hasSuperAdmin)
                      .map((u: any) => ({
                        value: u.id,
                        label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Coordinator'})`
                      }))
                  ]}
                  value={assignForm.coordinatorId}
                  onChange={(val) => setAssignForm({ ...assignForm, coordinatorId: val })}
                  placeholder="Select Coordinator"
                  allowClear={true}
                  buttonClassName="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl disabled:opacity-50"
                >
                  {submitting ? 'Assigning...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: RECORD PAYMENT WITH RECEIPT UPLOAD */}
      {/* ========================================================================= */}
      {paymentModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setPaymentModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Payment for Order #{order.orderNumber}</h3>
                <p className="text-xs text-slate-500 mt-0.5">Pending Balance: <b className="text-amber-700">{formatINR(order.balanceDue)}</b></p>
              </div>
              <button onClick={() => setPaymentModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handlePaymentSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    placeholder="Enter amount"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode *</label>
                  <SearchableDropdown
                    options={[
                      { value: 'UPI', label: 'UPI / QR Code' },
                      { value: 'BANK_TRANSFER', label: 'Bank Transfer (NEFT/RTGS/IMPS)' },
                      { value: 'CASH', label: 'Cash on Delivery / Godown' },
                      { value: 'CHEQUE', label: 'Cheque / Demand Draft' },
                      { value: 'CREDIT_CARD', label: 'Credit / Debit Card' },
                      { value: 'OTHER', label: 'Other' },
                    ]}
                    value={paymentForm.paymentMode}
                    onChange={(val) => setPaymentForm({ ...paymentForm, paymentMode: val })}
                    placeholder="Select Mode"
                    buttonClassName="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-semibold flex items-center justify-between cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">UTR / Ref Number</label>
                  <input
                    type="text"
                    value={paymentForm.referenceNumber}
                    onChange={(e) => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })}
                    placeholder="e.g. UPI Ref / Bank UTR"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Receipt Upload */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Receipt Proof / Voucher (Image or PDF)
                </label>
                {paymentForm.receiptUrl ? (
                  <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <span className="text-xs font-bold text-emerald-800 truncate">
                      ✓ Document Attached
                    </span>
                    <button
                      type="button"
                      onClick={() => setPaymentForm({ ...paymentForm, receiptUrl: '' })}
                      className="text-xs text-rose-600 font-bold hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-200 hover:border-emerald-400 rounded-xl cursor-pointer text-xs text-slate-600 bg-slate-50 hover:bg-emerald-50/50 transition-colors">
                    <Upload className="w-4 h-4 text-slate-400" />
                    <span>{uploadingReceipt ? 'Uploading receipt...' : 'Click to Upload Payment Proof'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleReceiptFileChange}
                      className="hidden"
                      disabled={uploadingReceipt}
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  placeholder="e.g. Advance paid at dispatch warehouse"
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: SUPER ADMIN TRANSFER ORDER OFFICE */}
      {/* ========================================================================= */}
      {transferModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setTransferModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">Transfer Order to Another Office</h3>
                <p className="text-xs text-slate-500 mt-0.5">Super Admin Office Reassignment</p>
              </div>
              <button onClick={() => setTransferModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleTransferSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Fulfillment Office *</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- Select Target Office --' },
                    ...offices.map((off: any) => ({
                      value: off.id,
                      label: `${off.name} (${off.city}, ${off.state})`
                    }))
                  ]}
                  value={transferForm.toOfficeId}
                  onChange={(val) => setTransferForm({ ...transferForm, toOfficeId: val })}
                  placeholder="Select Target Office"
                  buttonClassName="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl font-bold flex items-center justify-between cursor-pointer"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Once transferred, stock deduction and challan generation will resolve from this new branch.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reassign Dispatcher (Optional)</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- Keep Current / Clear --' },
                    ...assignableUsers.map((u: any) => ({
                      value: u.id,
                      label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Staff'})`
                    }))
                  ]}
                  value={transferForm.assignedToId}
                  onChange={(val) => setTransferForm({ ...transferForm, assignedToId: val })}
                  placeholder="Keep Current / Clear"
                  allowClear={true}
                  buttonClassName="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transfer Justification / Reason *</label>
                <textarea
                  required
                  rows={2}
                  value={transferForm.notes}
                  onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                  placeholder="Why is this order being routed to a different branch office?"
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Transferring...' : 'Transfer Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: VERIFY PAYMENT / CREDIT APPROVAL MODAL */}
      {/* ========================================================================= */}
      {verifyPaymentModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setVerifyPaymentModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Authorize & Unlock Dispatch Gate
                </h3>
              </div>
              <button onClick={() => setVerifyPaymentModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {/* Financial Overview Card */}
            <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Order Number:</span>
                <span className="font-bold text-slate-800">{order.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Buyer:</span>
                <span className="font-bold text-slate-800">{order.quotation?.buyerName || order.dealer?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Grand Total:</span>
                <span className="font-bold text-slate-900">{formatINR(order.grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Paid:</span>
                <span className="font-bold text-emerald-600">{formatINR(order.totalPaid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pending Balance:</span>
                <span className="font-bold text-amber-600">{formatINR(order.balanceDue)}</span>
              </div>
            </div>

            {/* Mode Switcher: Upfront Payment vs Credit Approval */}
            <div className="mt-4 flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setVerifyMode('PAYMENT')}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  verifyMode === 'PAYMENT'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upfront Payment Received
              </button>
              <button
                type="button"
                onClick={() => setVerifyMode('CREDIT')}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  verifyMode === 'CREDIT'
                    ? 'bg-white text-purple-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Authorize on Credit (Dispatch Gate Unlock)
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleVerifyPaymentSubmit} className="mt-4 space-y-4">
              {verifyMode === 'CREDIT' ? (
                <>
                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900">
                    <p className="font-bold flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-purple-700" />
                      Credit Dispatch Policy
                    </p>
                    <p className="text-[11px] text-purple-700 mt-1 leading-relaxed">
                      This will unlock the dispatch gate immediately for staging, packing, and fleet delivery under corporate credit approval. Payment can be collected post-dispatch according to agreed credit terms.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Agreed Credit Terms *
                    </label>
                    <SearchableDropdown
                      options={[
                        { value: 'Net 15 Days', label: 'Net 15 Days Credit' },
                        { value: 'Net 30 Days', label: 'Net 30 Days Credit' },
                        { value: 'Net 45 Days', label: 'Net 45 Days Credit' },
                        { value: 'Net 60 Days', label: 'Net 60 Days Credit' },
                        { value: 'Post-Dated Cheque (PDC)', label: 'Post-Dated Cheque (PDC Attached)' },
                        { value: 'Corporate Guarantee', label: 'Corporate Credit Guarantee' },
                        { value: 'Special Credit Facility', label: 'Special Credit Facility (See Remarks)' },
                      ]}
                      value={creditTerms}
                      onChange={setCreditTerms}
                      placeholder="Select Credit Terms"
                      buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-bold flex items-center justify-between cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Credit Approval Remarks / Justification *
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="e.g. Approved 30-day credit as per MoU / Director signoff."
                      value={verifyPaymentForm.paymentNotes}
                      onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, paymentNotes: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:ring-1 focus:ring-purple-500"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Payment Verification Status *
                    </label>
                    <SearchableDropdown
                      options={[
                        { value: 'true', label: 'Payment Verified & Approved (Unlock Order) ✅' },
                        { value: 'false', label: 'Hold / Unverified (Keep Locked) 🔒' },
                      ]}
                      value={String(verifyPaymentForm.isPaymentVerified)}
                      onChange={(val) => setVerifyPaymentForm({ ...verifyPaymentForm, isPaymentVerified: val === 'true' })}
                      placeholder="Select verification status"
                      buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold flex items-center justify-between cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Coordinator / Admin Remarks
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Verified 100% advance received via bank NEFT."
                      value={verifyPaymentForm.paymentNotes}
                      onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, paymentNotes: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:ring-1 focus:ring-primary-500"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-3">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                      Optional: Record Payment Simultaneously
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Amount (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="e.g. 50000"
                          value={verifyPaymentForm.amount}
                          onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, amount: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Payment Mode</label>
                        <SearchableDropdown
                          options={[
                            { value: 'BANK_TRANSFER', label: 'NEFT / RTGS' },
                            { value: 'UPI', label: 'UPI / QR' },
                            { value: 'CHEQUE', label: 'Cheque' },
                            { value: 'CASH', label: 'Cash' },
                            { value: 'OTHER', label: 'Other' },
                          ]}
                          value={verifyPaymentForm.paymentMode}
                          onChange={(val) => setVerifyPaymentForm({ ...verifyPaymentForm, paymentMode: val })}
                          placeholder="Payment Mode"
                          buttonClassName="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 font-medium flex items-center justify-between cursor-pointer"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Transaction Ref / UTR #</label>
                      <input
                        type="text"
                        placeholder="e.g. UTR-98234823"
                        value={verifyPaymentForm.referenceNumber}
                        onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, referenceNumber: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setVerifyPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer ${
                    verifyMode === 'CREDIT' ? 'bg-purple-600 hover:bg-purple-700' : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {submitting 
                    ? (verifyMode === 'CREDIT' ? 'Authorizing Credit...' : 'Verifying...') 
                    : (verifyMode === 'CREDIT' ? 'Authorize on Credit & Unlock Gate' : 'Confirm Verification & Unlock')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 6: PROFORMA INVOICE (PI) UPLOAD / EDIT MODAL */}
      {/* ========================================================================= */}
      {piModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setPiModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-slate-200" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileUp size={20} className="text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Proforma Invoice (PI) Document
                </h3>
              </div>
              <button onClick={() => setPiModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handlePiSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Proforma Invoice (PI) Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PI-2026-SK092"
                  value={piForm.invoiceNumber}
                  onChange={(e) => setPiForm({ ...piForm, invoiceNumber: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Invoice Date *
                </label>
                <input
                  type="date"
                  required
                  value={piForm.invoiceDate}
                  onChange={(e) => setPiForm({ ...piForm, invoiceDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Attach Proforma Invoice PDF / Image (Optional)
                </label>
                {order.invoiceUrl && !piFile ? (
                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-800 truncate">
                      ✓ Existing PI File Attached
                    </span>
                    <label className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        onChange={(e) => {
                          if (e.target.files?.[0]) setPiFile(e.target.files[0]);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : piFile ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800 truncate">
                      ✓ {piFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPiFile(null)}
                      className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 p-4 border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-xl cursor-pointer text-xs text-slate-600 bg-slate-50 hover:bg-indigo-50/50 transition-colors">
                    <Upload className="w-4 h-4 text-slate-400" />
                    <span>Click to Upload PI File (PDF or Image)</span>
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      onChange={(e) => {
                        if (e.target.files?.[0]) setPiFile(e.target.files[0]);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPiModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingPi}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {uploadingPi ? 'Saving PI...' : 'Save Proforma Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 7: RECEIPT PREVIEW MODAL */}
      {/* ========================================================================= */}
      {previewReceipt && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setPreviewReceipt(null)}>
          <div className="bg-white rounded-2xl w-full max-w-3xl p-5 shadow-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-800">{previewReceipt.title}</h3>
              <div className="flex items-center gap-2">
                <a
                  href={previewReceipt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in New Tab
                </a>
                <button onClick={() => setPreviewReceipt(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-slate-50 rounded-xl mt-3">
              {previewReceipt.url.endsWith('.pdf') ? (
                <iframe src={previewReceipt.url} className="w-full h-[600px] rounded-lg border border-slate-200" title="Receipt PDF" />
              ) : (
                <img src={previewReceipt.url} alt="Receipt Proof" className="max-w-full max-h-[600px] object-contain rounded-lg shadow-sm" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* QUICK VIEW MODALS (Quotations & Dealer Partner Profiles without CRM Perms) */}
      {/* ========================================================================= */}
      {quotationModalOpen && (order.quotationId || order.quotation?.id) && (
        <QuotationQuickViewModal
          quotationId={order.quotationId || order.quotation?.id}
          isOpen={quotationModalOpen}
          onClose={() => setQuotationModalOpen(false)}
        />
      )}

      {dealerModalOpen && (order.dealerId || order.dealer?.id) && (
        <DealerQuickViewModal
          dealerId={order.dealerId || order.dealer?.id}
          isOpen={dealerModalOpen}
          onClose={() => setDealerModalOpen(false)}
        />
      )}
    </div>
  );
}