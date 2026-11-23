import { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  Truck, 
  Search, 
  FileText, 
  AlertCircle,
  X,
  Printer,
  Eye,
  CheckCircle,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  ChevronDown,
  Download,
  Building2,
  ExternalLink,
  Phone,
  UserCheck
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import PeriodSelectorDropdown from '../../components/common/PeriodSelectorDropdown';
import { exportToExcelWithFilterHeader } from '../../utils/export';

export default function DispatchOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedOrderIdParam = searchParams.get('selected');

  const { isSuperAdmin } = useAuthStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter State (initialized from URL search parameters)
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search') || '');
  const [selectedOfficeId, setSelectedOfficeId] = useState(() => searchParams.get('officeId') || '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'ALL');
  const [paymentVerificationFilter, setPaymentVerificationFilter] = useState(() => {
    const pv = searchParams.get('paymentVerified');
    if (pv === 'false') return 'UNVERIFIED';
    if (pv === 'true') return 'VERIFIED';
    return searchParams.get('paymentStatus') || 'ALL';
  });
  const [paymentFilter, setPaymentFilter] = useState(() => searchParams.get('payment') || 'ALL');
  const [assignedToFilter, setAssignedToFilter] = useState(() => searchParams.get('assignedToId') || '');
  const [coordinatorFilter, setCoordinatorFilter] = useState(() => searchParams.get('coordinatorId') || '');
  const [assignedStatusFilter, setAssignedStatusFilter] = useState<'ALL' | 'UNASSIGNED' | 'ASSIGNED'>(() => {
    const a = searchParams.get('assigned');
    if (a === 'false') return 'UNASSIGNED';
    if (a === 'true') return 'ASSIGNED';
    return 'ALL';
  });

  // Period Filter State (initialized from URL search parameters)
  const [timeframeFilter, setTimeframeFilter] = useState(() => searchParams.get('timeframe') || '');
  const [dateFilter, setDateFilter] = useState(() => searchParams.get('date') || '');
  const [startDateFilter, setStartDateFilter] = useState(() => searchParams.get('startDate') || '');
  const [endDateFilter, setEndDateFilter] = useState(() => searchParams.get('endDate') || '');

  // Popover State
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'workflow' | 'payment' | 'staff'>('workflow');
  const popoverRef = useRef<HTMLDivElement>(null);

  // Modals state
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [selectedChallanOffice, setSelectedChallanOffice] = useState<any | null>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [verifyPaymentModalOpen, setVerifyPaymentModalOpen] = useState(false);
  const [challanModalOpen, setChallanModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Status & Logistics Form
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

  const challanPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Sync state dynamically when URL search parameters change
  useEffect(() => {
    const qSearch = searchParams.get('search');
    if (qSearch !== null) setSearchTerm(qSearch);

    const qOffice = searchParams.get('officeId');
    if (qOffice !== null) setSelectedOfficeId(qOffice);

    const qStatus = searchParams.get('status');
    if (qStatus !== null) setStatusFilter(qStatus);

    const qPv = searchParams.get('paymentVerified');
    const qPs = searchParams.get('paymentStatus');
    if (qPv === 'false') {
      setPaymentVerificationFilter('UNVERIFIED');
    } else if (qPv === 'true') {
      setPaymentVerificationFilter('VERIFIED');
    } else if (qPs) {
      setPaymentVerificationFilter(qPs);
    }

    const qPayment = searchParams.get('payment');
    if (qPayment !== null) setPaymentFilter(qPayment);

    const qAssignedTo = searchParams.get('assignedToId');
    if (qAssignedTo !== null) setAssignedToFilter(qAssignedTo);

    const qCoord = searchParams.get('coordinatorId');
    if (qCoord !== null) setCoordinatorFilter(qCoord);

    const qAssigned = searchParams.get('assigned');
    if (qAssigned === 'false') {
      setAssignedStatusFilter('UNASSIGNED');
    } else if (qAssigned === 'true') {
      setAssignedStatusFilter('ASSIGNED');
    }

    const qTf = searchParams.get('timeframe');
    if (qTf !== null) setTimeframeFilter(qTf);

    const qDate = searchParams.get('date');
    if (qDate !== null) setDateFilter(qDate);

    const qStart = searchParams.get('startDate');
    if (qStart !== null) setStartDateFilter(qStart);

    const qEnd = searchParams.get('endDate');
    if (qEnd !== null) setEndDateFilter(qEnd);
  }, [searchParams]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('.fixed') || target.closest('[data-portal]'))) {
        return;
      }
      if (popoverRef.current && !popoverRef.current.contains(target as Node)) {
        setFilterPopoverOpen(false);
      }
    }
    if (filterPopoverOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [filterPopoverOpen]);

  useEffect(() => {
    if (selectedOrderIdParam && orders.length > 0) {
      const found = orders.find((o) => o.id === selectedOrderIdParam);
      if (found) {
        handleOpenStatusModal(found);
      }
    }
  }, [selectedOrderIdParam, orders]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const [ordersRes, officesRes, usersRes] = await Promise.all([
        api.get('/dispatch/orders'),
        api.get('/dispatch/offices').catch(() => ({ data: [] })),
        api.get('/dispatch/assignable-users').catch(() => ({ data: [] }))
      ]);
      setOrders(ordersRes.data || []);
      setOffices(officesRes.data || []);
      setAssignableUsers(usersRes.data || []);
    } catch (err) {
      console.error('Failed to load dispatch orders data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrders = async () => {
    try {
      const res = await api.get('/dispatch/orders');
      setOrders(res.data || []);
    } catch (err) {
      console.error('Failed to refresh orders:', err);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  // Status Modal Handlers
  const handleOpenStatusModal = (order: any) => {
    setSelectedOrder(order);
    setStatusForm({
      status: order.status || 'PENDING',
      transporterName: order.transporterName || '',
      vehicleNumber: order.vehicleNumber || '',
      driverName: order.driverName || '',
      driverPhone: order.driverPhone || '',
      trackingNumber: order.trackingNumber || '',
      invoiceNumber: order.invoiceNumber || '',
      deliveryChallanNumber: order.deliveryChallanNumber || order.orderNumber || '',
      deliveryNoteNumber: order.deliveryNoteNumber || '',
      dispatchNotes: order.dispatchNotes || '',
    });
    setModalError(null);
    setStatusModalOpen(true);
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      setSubmitting(true);
      setModalError(null);

      await api.put(`/dispatch/orders/${selectedOrder.id}/status`, {
        status: statusForm.status,
        transporterName: statusForm.transporterName,
        vehicleNumber: statusForm.vehicleNumber,
        driverName: statusForm.driverName,
        driverPhone: statusForm.driverPhone,
        invoiceNumber: statusForm.invoiceNumber,
        deliveryChallanNumber: statusForm.deliveryChallanNumber,
      });

      await api.put(`/dispatch/orders/${selectedOrder.id}`, {
        trackingNumber: statusForm.trackingNumber,
        deliveryNoteNumber: statusForm.deliveryNoteNumber,
        dispatchNotes: statusForm.dispatchNotes,
      });

      setStatusModalOpen(false);
      fetchOrders();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to update order status');
    } finally {
      setSubmitting(false);
    }
  };

  // Assignment Modal Handlers
  const handleOpenAssignModal = (order: any) => {
    setSelectedOrder(order);
    setAssignForm({
      assignedToId: order.assignedToId || '',
      coordinatorId: order.coordinatorId || '',
    });
    setModalError(null);
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      setSubmitting(true);
      setModalError(null);
      await api.put(`/dispatch/orders/${selectedOrder.id}/assign`, {
        assignedToId: assignForm.assignedToId || null,
        coordinatorId: assignForm.coordinatorId || null,
      });
      setAssignModalOpen(false);
      fetchOrders();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to save assignments');
    } finally {
      setSubmitting(false);
    }
  };

  // Payment Verification Modal Handlers
  const handleOpenVerifyPaymentModal = (order: any) => {
    setSelectedOrder(order);
    setVerifyPaymentForm({
      isPaymentVerified: true,
      paymentNotes: order.paymentNotes || '',
      amount: order.balanceDue > 0 ? String(order.balanceDue) : '',
      paymentMode: 'BANK_TRANSFER',
      referenceNumber: '',
    });
    setModalError(null);
    setVerifyPaymentModalOpen(true);
  };

  const handleSaveVerifyPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      setSubmitting(true);
      setModalError(null);
      await api.put(`/dispatch/orders/${selectedOrder.id}/verify-payment`, {
        isPaymentVerified: verifyPaymentForm.isPaymentVerified,
        paymentNotes: verifyPaymentForm.paymentNotes,
        amount: verifyPaymentForm.amount ? Number(verifyPaymentForm.amount) : undefined,
        paymentMode: verifyPaymentForm.paymentMode,
        referenceNumber: verifyPaymentForm.referenceNumber,
      });
      setVerifyPaymentModalOpen(false);
      fetchOrders();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to verify order payment');
    } finally {
      setSubmitting(false);
    }
  };

  // Payment Recording Modal Handlers
  const handleOpenPaymentModal = (order: any) => {
    setSelectedOrder(order);
    setPaymentForm({
      amount: order.balanceDue > 0 ? String(order.balanceDue) : '',
      paymentMode: 'UPI',
      referenceNumber: '',
      paymentDate: new Date().toISOString().split('T')[0],
      notes: '',
    });
    setModalError(null);
    setPaymentModalOpen(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    if (!paymentForm.amount || Number(paymentForm.amount) <= 0) {
      setModalError('Valid payment amount is required');
      return;
    }
    try {
      setSubmitting(true);
      setModalError(null);
      await api.post(`/dispatch/orders/${selectedOrder.id}/payments`, {
        amount: Number(paymentForm.amount),
        paymentMode: paymentForm.paymentMode,
        referenceNumber: paymentForm.referenceNumber,
        paymentDate: paymentForm.paymentDate,
        notes: paymentForm.notes,
      });
      setPaymentModalOpen(false);
      fetchOrders();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  // Print Delivery Challan
  const handleOpenChallanModal = (order: any) => {
    setSelectedOrder(order);
    setSelectedChallanOffice(order.dispatchOffice || null);
    setChallanModalOpen(true);
  };

  const handlePrintChallan = () => {
    window.print();
  };

  // Active Filter Count Calculation
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (statusFilter !== 'ALL') count++;
    if (paymentVerificationFilter !== 'ALL') count++;
    if (paymentFilter !== 'ALL') count++;
    if (selectedOfficeId) count++;
    if (assignedToFilter) count++;
    if (coordinatorFilter) count++;
    if (assignedStatusFilter !== 'ALL') count++;
    if (timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) count++;
    return count;
  }, [
    statusFilter,
    paymentVerificationFilter,
    paymentFilter,
    selectedOfficeId,
    assignedToFilter,
    coordinatorFilter,
    assignedStatusFilter,
    timeframeFilter,
    dateFilter,
    startDateFilter,
    endDateFilter
  ]);

  const handleClearAllFilters = () => {
    setStatusFilter('ALL');
    setPaymentVerificationFilter('ALL');
    setPaymentFilter('ALL');
    setSelectedOfficeId('');
    setAssignedToFilter('');
    setCoordinatorFilter('');
    setAssignedStatusFilter('ALL');
    setTimeframeFilter('');
    setDateFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setSearchTerm('');
    setSearchParams({});
  };

  // Filter Orders List
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Office / Godown filter
      if (selectedOfficeId && o.officeId !== selectedOfficeId && o.dispatchOffice?.id !== selectedOfficeId) {
        return false;
      }

      // Lifecycle status filter
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;

      // Payment verification filter
      if (paymentVerificationFilter === 'VERIFIED' && !o.isPaymentVerified) return false;
      if (paymentVerificationFilter === 'UNVERIFIED' && o.isPaymentVerified) return false;

      // Quotation payment balance filter
      if (paymentFilter === 'PAID' && !o.isFullyPaid) return false;
      if (paymentFilter === 'PARTIAL' && (o.totalPaid <= 0 || o.isFullyPaid)) return false;
      if (paymentFilter === 'UNPAID' && o.totalPaid > 0) return false;

      // Staff filters
      if (assignedToFilter && o.assignedToId !== assignedToFilter) return false;
      if (coordinatorFilter && o.coordinatorId !== coordinatorFilter) return false;

      // Assignment status filter (assigned / unassigned)
      if (assignedStatusFilter === 'UNASSIGNED' && Boolean(o.assignedToId)) return false;
      if (assignedStatusFilter === 'ASSIGNED' && !o.assignedToId) return false;

      // Date / Period Filter
      if (dateFilter || timeframeFilter || (startDateFilter && endDateFilter)) {
        const orderDateStr = o.createdAt || o.dispatchDate;
        if (orderDateStr) {
          const itemDate = new Date(orderDateStr);
          const now = new Date();

          if (dateFilter) {
            const filterDate = new Date(dateFilter);
            if (itemDate.toDateString() !== filterDate.toDateString()) return false;
          } else if (timeframeFilter === 'today') {
            if (itemDate.toDateString() !== now.toDateString()) return false;
          } else if (timeframeFilter === 'week' || timeframeFilter === '7day') {
            const weekAgo = new Date();
            weekAgo.setDate(now.getDate() - 7);
            if (itemDate < weekAgo) return false;
          } else if (timeframeFilter === 'month') {
            const monthAgo = new Date();
            monthAgo.setMonth(now.getMonth() - 1);
            if (itemDate < monthAgo) return false;
          } else if (startDateFilter && endDateFilter) {
            const start = new Date(startDateFilter);
            start.setHours(0, 0, 0, 0);
            const end = new Date(endDateFilter);
            end.setHours(23, 59, 59, 999);
            if (itemDate < start || itemDate > end) return false;
          }
        }
      }

      // Search Term query
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchNum = o.orderNumber?.toLowerCase().includes(q);
        const matchQuote = o.quotation?.quotationNumber?.toLowerCase().includes(q);
        const matchBuyer = o.quotation?.buyerName?.toLowerCase().includes(q);
        const matchDealer = o.dealer?.name?.toLowerCase().includes(q);
        const matchInv = o.invoiceNumber?.toLowerCase().includes(q);
        const matchChallan = o.deliveryChallanNumber?.toLowerCase().includes(q);
        const matchVeh = o.vehicleNumber?.toLowerCase().includes(q);
        if (!matchNum && !matchQuote && !matchBuyer && !matchDealer && !matchInv && !matchChallan && !matchVeh) {
          return false;
        }
      }

      return true;
    });
  }, [
    orders,
    selectedOfficeId,
    statusFilter,
    paymentVerificationFilter,
    paymentFilter,
    assignedToFilter,
    coordinatorFilter,
    timeframeFilter,
    dateFilter,
    startDateFilter,
    endDateFilter,
    searchTerm
  ]);

  // Excel Export Handler
  const handleExportToExcel = () => {
    if (filteredOrders.length === 0) return;

    const dataToExport = filteredOrders.map((o) => ({
      'Order Number': o.orderNumber,
      'Quotation Number': o.quotation?.quotationNumber || 'N/A',
      'Buyer / Consignee': o.quotation?.buyerName || o.dealer?.name || 'Customer',
      'Dealer Name': o.dealer?.name || 'N/A',
      'Dealer District': o.dealer?.district || 'N/A',
      'Fulfillment Godown': o.dispatchOffice?.name || 'Main Office',
      'Lifecycle Status': o.status,
      'Payment Verification': o.isPaymentVerified ? 'Verified' : 'Pending Verification',
      'Grand Total (₹)': o.grandTotal,
      'Total Paid (₹)': o.totalPaid,
      'Balance Due (₹)': o.balanceDue,
      'Assigned Dispatcher': o.assignedTo ? `${o.assignedTo.firstName} ${o.assignedTo.lastName}` : 'Unassigned',
      'Coordinator': o.coordinator ? `${o.coordinator.firstName} ${o.coordinator.lastName}` : 'N/A',
      'Transporter': o.transporterName || 'N/A',
      'Vehicle Number': o.vehicleNumber || 'N/A',
      'Driver Name': o.driverName || 'N/A',
      'Driver Phone': o.driverPhone || 'N/A',
      'Invoice Number': o.invoiceNumber || 'N/A',
      'Challan Number': o.deliveryChallanNumber || 'N/A',
      'Stock Deducted': o.isStockDeducted ? 'Yes' : 'No',
      'Order Date': o.createdAt ? new Date(o.createdAt).toLocaleString('en-IN') : 'N/A'
    }));

    const godownName = offices.find((off) => off.id === selectedOfficeId)?.name || 'All Godowns';

    exportToExcelWithFilterHeader(
      dataToExport,
      `Dispatch_Orders_${new Date().toISOString().split('T')[0]}`,
      {
        title: 'Dispatch Orders & Fulfillment Report',
        generatedAt: new Date().toLocaleString('en-IN'),
        filters: {
          'Godown / Office': selectedOfficeId ? godownName : undefined,
          'Lifecycle Status': statusFilter !== 'ALL' ? statusFilter : undefined,
          'Payment Verification': paymentVerificationFilter !== 'ALL' ? paymentVerificationFilter : undefined,
          'Payment Status': paymentFilter !== 'ALL' ? paymentFilter : undefined,
          'Period': timeframeFilter || dateFilter || (startDateFilter ? `${startDateFilter} to ${endDateFilter}` : undefined),
          'Assigned Staff': assignedToFilter ? assignableUsers.find((u) => u.id === assignedToFilter)?.firstName : undefined,
          'Search Query': searchTerm || undefined,
        }
      },
      'Dispatch Orders'
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            Pending
          </span>
        );
      case 'PREPARING':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            Packaging
          </span>
        );
      case 'READY_FOR_DISPATCH':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            Ready to Ship
          </span>
        );
      case 'DISPATCHED':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            In Transit
          </span>
        );
      case 'DELIVERED':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            Delivered
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            Cancelled
          </span>
        );
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-surface text-text-secondary">{status}</span>;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Title & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-text-primary flex items-center gap-2">
            <Truck size={22} className="text-primary-600 dark:text-primary-400" />
            Dispatch Orders & Fulfillment
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Manage multi-tier fulfillment, payment verification gate, assign floor dispatchers, and generate delivery challans.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleExportToExcel}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-primary rounded-xl transition-all cursor-pointer disabled:opacity-50"
            title="Export filtered dispatch orders with active filter header"
          >
            <Download size={14} className="text-emerald-600" />
            <span>Export Excel (.xlsx)</span>
          </button>
          <span className="text-xs text-text-secondary font-medium px-3 py-1.5 bg-surface border border-border rounded-xl">
            Showing <b className="text-text-primary">{filteredOrders.length}</b> of {orders.length}
          </span>
        </div>
      </div>

      {/* Executive Unified Command Bar */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Search by order #, quote #, buyer, vehicle, challan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-9 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-hidden transition-all"
            />
            <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-2.5 text-text-muted hover:text-text-primary cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Controls: Godown Dropdown + Period Selector + Filter Popover */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* Godown / Office Searchable Dropdown */}
            <div className="w-48 sm:w-56">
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

            {/* Comprehensive Filter Popover */}
            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setFilterPopoverOpen(!filterPopoverOpen)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  activeFilterCount > 0
                    ? 'bg-primary-50 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300 shadow-2xs'
                    : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                }`}
              >
                <SlidersHorizontal size={13} className={activeFilterCount > 0 ? 'text-primary-600 dark:text-primary-400' : 'text-text-muted'} />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-primary-600 text-white font-bold text-[10px] flex items-center justify-center">
                    {activeFilterCount}
                  </span>
                )}
                <ChevronDown size={13} className={`transition-transform duration-150 ${filterPopoverOpen ? 'rotate-180' : ''}`} />
              </button>

              {filterPopoverOpen && (
                <div className="absolute right-0 mt-2 w-[340px] sm:w-[420px] max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-2xl z-50 p-4 space-y-4 animate-in fade-in zoom-in-95 duration-100 max-h-[85vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-text-primary">Dispatch Filters</span>
                      {activeFilterCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300 font-bold text-[10px]">
                          {activeFilterCount} active
                        </span>
                      )}
                    </div>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllFilters}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                      >
                        Clear all
                      </button>
                    )}
                  </div>

                  {/* Section Tabs */}
                  <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-border">
                    {[
                      { id: 'workflow', label: 'Workflow & Status' },
                      { id: 'payment', label: 'Payment Gate' },
                      { id: 'staff', label: 'Staff & Assignment' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center ${
                          activeTab === tab.id
                            ? 'bg-surface-card text-text-primary shadow-2xs border border-border'
                            : 'text-text-muted hover:text-text-primary'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Tab 1: Workflow & Lifecycle */}
                  {activeTab === 'workflow' && (
                    <div className="space-y-3 animate-in fade-in duration-100">
                      <div>
                        <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                          Lifecycle Status
                        </label>
                        <SearchableDropdown
                          options={[
                            { value: 'ALL', label: 'All Lifecycle Statuses' },
                            { value: 'PENDING', label: 'Pending (Received from CRM)' },
                            { value: 'PREPARING', label: 'Packaging / Allocation' },
                            { value: 'READY_FOR_DISPATCH', label: 'Ready for Dispatch' },
                            { value: 'DISPATCHED', label: 'In Transit / Dispatched' },
                            { value: 'DELIVERED', label: 'Delivered' },
                            { value: 'CANCELLED', label: 'Cancelled' },
                          ]}
                          value={statusFilter}
                          onChange={setStatusFilter}
                          placeholder="Select Status"
                          buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Payment Gate & Balances */}
                  {activeTab === 'payment' && (
                    <div className="space-y-3 animate-in fade-in duration-100">
                      <div>
                        <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                          Payment Verification Gate
                        </label>
                        <SearchableDropdown
                          options={[
                            { value: 'ALL', label: 'All (Verified & Pending)' },
                            { value: 'VERIFIED', label: 'Verified Only (Unlocked for Assignment) ✅' },
                            { value: 'UNVERIFIED', label: 'Pending Verification (Locked) 🔒' },
                          ]}
                          value={paymentVerificationFilter}
                          onChange={setPaymentVerificationFilter}
                          placeholder="Select Verification Status"
                          buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                        />
                        <p className="text-[10px] text-text-muted mt-1">
                          Orders must be verified by Office Coordinator or Admin before Godown Head can assign floor staff.
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                          Quotation Payment Settlement
                        </label>
                        <SearchableDropdown
                          options={[
                            { value: 'ALL', label: 'All Payment States' },
                            { value: 'PAID', label: 'Fully Paid' },
                            { value: 'PARTIAL', label: 'Partially Paid' },
                            { value: 'UNPAID', label: 'Unpaid (Full Balance Due)' },
                          ]}
                          value={paymentFilter}
                          onChange={setPaymentFilter}
                          placeholder="Select Settlement Status"
                          buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {/* Tab 3: Staff & Assignment */}
                  {activeTab === 'staff' && (
                    <div className="space-y-3 animate-in fade-in duration-100">
                      <div>
                        <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                          Assigned Dispatch Staff
                        </label>
                        <SearchableDropdown
                          options={[
                            { value: '', label: 'All Floor Dispatchers' },
                            ...assignableUsers.map((u) => ({
                              value: u.id,
                              label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Staff'})`
                            }))
                          ]}
                          value={assignedToFilter}
                          onChange={setAssignedToFilter}
                          placeholder="All Floor Staff"
                          allowClear={true}
                          buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                          Godown Coordinator
                        </label>
                        <SearchableDropdown
                          options={[
                            { value: '', label: 'All Coordinators' },
                            ...assignableUsers
                              .filter((u) => u.dispatchRole === 'DISPATCH_COORDINATOR' || u.dispatchRole === 'DISPATCH_MANAGER' || isSuperAdmin())
                              .map((u) => ({
                                value: u.id,
                                label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Coordinator'})`
                              }))
                          ]}
                          value={coordinatorFilter}
                          onChange={setCoordinatorFilter}
                          placeholder="All Coordinators"
                          allowClear={true}
                          buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dismissible Active Filter Chips Row */}
        {activeFilterCount > 0 && (
          <div className="flex items-center gap-2 pt-2 border-t border-border flex-wrap">
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">Active:</span>

            {selectedOfficeId && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Godown: <b>{offices.find((o) => o.id === selectedOfficeId)?.name || selectedOfficeId}</b></span>
                <button type="button" onClick={() => setSelectedOfficeId('')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {statusFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Status: <b>{statusFilter}</b></span>
                <button type="button" onClick={() => setStatusFilter('ALL')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {paymentVerificationFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Gate: <b>{paymentVerificationFilter === 'VERIFIED' ? 'Verified ✅' : 'Pending Lock 🔒'}</b></span>
                <button type="button" onClick={() => setPaymentVerificationFilter('ALL')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {paymentFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Settlement: <b>{paymentFilter}</b></span>
                <button type="button" onClick={() => setPaymentFilter('ALL')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {assignedToFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Staff: <b>{assignableUsers.find((u) => u.id === assignedToFilter)?.firstName || assignedToFilter}</b></span>
                <button type="button" onClick={() => setAssignedToFilter('')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {assignedStatusFilter !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Assignment: <b>{assignedStatusFilter === 'UNASSIGNED' ? 'Unassigned Orders' : 'Assigned Orders'}</b></span>
                <button type="button" onClick={() => setAssignedStatusFilter('ALL')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {coordinatorFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Coordinator: <b>{assignableUsers.find((u) => u.id === coordinatorFilter)?.firstName || coordinatorFilter}</b></span>
                <button type="button" onClick={() => setCoordinatorFilter('')} className="text-text-muted hover:text-text-primary">
                  <X size={12} />
                </button>
              </span>
            )}

            {(timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-primary">
                <span>Period Active</span>
                <button
                  type="button"
                  onClick={() => {
                    setTimeframeFilter('');
                    setDateFilter('');
                    setStartDateFilter('');
                    setEndDateFilter('');
                  }}
                  className="text-text-muted hover:text-text-primary"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline ml-auto cursor-pointer"
            >
              Clear All Filters
            </button>
          </div>
        )}
      </div>

      {/* Orders Table */}
      <div className="bg-surface-card rounded-2xl border border-border shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-text-muted text-xs">
            <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading dispatch orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-text-muted text-xs flex flex-col items-center gap-2">
            <Truck size={32} className="text-text-muted/60" />
            <p className="font-semibold text-text-primary">No dispatch orders found matching criteria</p>
            <p className="text-text-muted">Accepted CRM quotations will automatically appear here for fulfillment.</p>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="mt-2 px-3 py-1.5 bg-primary-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                <tr>
                  <th className="px-4 py-3.5">Dispatch Order #</th>
                  <th className="px-4 py-3.5">Buyer / Dealer</th>
                  <th className="px-4 py-3.5">Payment Gate</th>
                  <th className="px-4 py-3.5">Lifecycle Status</th>
                  <th className="px-4 py-3.5">Assigned Staff</th>
                  <th className="px-4 py-3.5">Logistics & Transporter</th>
                  <th className="px-4 py-3.5">Financials</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-surface-hover/70 transition-all">
                    {/* Order # and Quotation link */}
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/dispatch/orders/${order.id}`}
                        className="font-extrabold text-text-primary text-[13px] hover:text-primary-600 hover:underline inline-flex items-center gap-1"
                      >
                        {order.orderNumber}
                      </Link>
                      
                      <div className="text-[11px] text-text-muted mt-0.5 flex items-center gap-1">
                        <span>Quote:</span>
                        {order.quotationId || order.quotation?.id ? (
                          <Link
                            to={`/sales/quotations/${order.quotationId || order.quotation?.id}`}
                            className="font-bold text-primary-600 hover:text-primary-700 hover:underline inline-flex items-center gap-0.5"
                            title="Open quotation in Sales CRM"
                          >
                            <span>{order.quotation?.quotationNumber || 'Open Quote'}</span>
                            <ExternalLink size={10} />
                          </Link>
                        ) : (
                          <span className="font-semibold text-text-secondary">{order.quotation?.quotationNumber || 'N/A'}</span>
                        )}
                      </div>

                      {order.isStockDeducted && (
                        <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          ✓ Stock Deducted
                        </span>
                      )}

                      {order.dispatchOffice && (
                        <div className="text-[10.5px] text-text-secondary font-medium mt-1 flex items-center gap-1">
                          <Building2 size={11} className="text-primary-500" />
                          <span className="truncate max-w-[150px]" title={order.dispatchOffice.name}>
                            {order.dispatchOffice.name}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Buyer / Dealer */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-text-primary">
                        {order.quotation?.buyerName || order.dealer?.name || 'Customer'}
                      </div>
                      <div className="text-[11px] text-text-muted mt-0.5 truncate max-w-[200px]" title={order.destination || order.shippingAddress}>
                        {order.destination || order.shippingAddress || 'No destination set'}
                      </div>
                      {order.dealer && (
                        <div className="text-[11px] mt-1">
                          <Link
                            to={`/sales/dealers/${order.dealerId || order.dealer.id}`}
                            className="text-primary-600 hover:text-primary-700 hover:underline font-medium inline-flex items-center gap-1"
                            title="Open dealer profile in Sales CRM"
                          >
                            <span>🤝 {order.dealer.name} ({order.dealer.district})</span>
                            <ExternalLink size={10} />
                          </Link>
                        </div>
                      )}
                    </td>

                    {/* Payment Gate */}
                    <td className="px-4 py-3.5">
                      {order.isPaymentVerified ? (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle size={11} /> Verified
                          </span>
                          <div className="text-[10px] text-text-muted mt-0.5">
                            by {order.paymentVerifiedBy ? `${order.paymentVerifiedBy.firstName} ${order.paymentVerifiedBy.lastName}` : 'Coordinator'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <Lock size={11} /> Pending Lock
                          </span>
                          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                            Assign Locked
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Lifecycle Status */}
                    <td className="px-4 py-3.5">
                      {getStatusBadge(order.status)}
                    </td>

                    {/* Assigned Dispatcher */}
                    <td className="px-4 py-3.5">
                      {order.assignedTo ? (
                        <div>
                          <div className="font-semibold text-text-primary">
                            {order.assignedTo.firstName} {order.assignedTo.lastName}
                          </div>
                          <div className="text-[10px] text-text-muted">
                            Role: {order.assignedTo.dispatchRole || 'Floor Staff'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 italic font-medium">
                          Unassigned
                        </span>
                      )}
                      {order.coordinator && (
                        <div className="text-[10px] text-text-muted mt-0.5">
                          Coord: {order.coordinator.firstName} {order.coordinator.lastName}
                        </div>
                      )}
                    </td>

                    {/* Logistics */}
                    <td className="px-4 py-3.5">
                      {order.transporterName ? (
                        <div>
                          <div className="font-medium text-text-primary">{order.transporterName}</div>
                          <div className="text-[10px] text-text-secondary font-mono mt-0.5">
                            {order.vehicleNumber || 'No vehicle #'}
                          </div>
                          {order.driverPhone && (
                            <div className="text-[10px] text-text-muted flex items-center gap-1">
                              <Phone size={10} /> {order.driverPhone}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-text-muted">Logistics not set</span>
                      )}
                    </td>

                    {/* Financials */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-text-primary">
                        {formatCurrency(order.grandTotal)}
                      </div>
                      <div className="text-[11px] text-emerald-600 font-medium">
                        Paid: {formatCurrency(order.totalPaid)}
                      </div>
                      {order.balanceDue > 0 ? (
                        <div className="text-[11px] text-amber-600 font-bold">
                          Bal: {formatCurrency(order.balanceDue)}
                        </div>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-black bg-emerald-100 text-emerald-800">
                          FULLY PAID
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                      <Link
                        to={`/dispatch/orders/${order.id}`}
                        title="View Full Order Details, Stock & Payment Proofs"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:text-primary-300 border border-primary-200 dark:border-primary-800 rounded-lg transition-all"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </Link>

                      {/* Verify Payment Button (if unverified) */}
                      {!order.isPaymentVerified && (
                        <button
                          type="button"
                          onClick={() => handleOpenVerifyPaymentModal(order)}
                          title="Verify customer payment to unlock floor assignment"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-all cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verify
                        </button>
                      )}

                      {/* Assign Floor Staff Button */}
                      <button
                        type="button"
                        onClick={() => handleOpenAssignModal(order)}
                        title="Assign Floor Staff"
                        className="px-2.5 py-1.5 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-lg transition-all cursor-pointer"
                      >
                        Assign
                      </button>

                      {/* Status / Logistics */}
                      <button
                        type="button"
                        onClick={() => handleOpenStatusModal(order)}
                        title="Update Logistics & Status"
                        className="px-2.5 py-1.5 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-lg transition-all cursor-pointer"
                      >
                        Status
                      </button>

                      {/* Record Payment */}
                      <button
                        type="button"
                        onClick={() => handleOpenPaymentModal(order)}
                        title="Record Payment"
                        className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-all cursor-pointer"
                      >
                        + Payment
                      </button>

                      {/* Challan Modal */}
                      <button
                        type="button"
                        onClick={() => handleOpenChallanModal(order)}
                        title="Print Delivery Challan"
                        className="px-2.5 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-lg transition-all cursor-pointer"
                      >
                        Challan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: VERIFY PAYMENT GATE */}
      {/* ========================================================================= */}
      {verifyPaymentModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setVerifyPaymentModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-md p-6 shadow-2xl border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-emerald-600" />
                <h3 className="text-base font-bold text-text-primary">
                  Verify Customer Payment
                </h3>
              </div>
              <button onClick={() => setVerifyPaymentModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-surface border border-border space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-text-muted">Order Number:</span>
                <span className="font-bold text-text-primary">{selectedOrder.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Buyer:</span>
                <span className="font-bold text-text-primary">{selectedOrder.quotation?.buyerName || selectedOrder.dealer?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Grand Total:</span>
                <span className="font-bold text-text-primary">{formatCurrency(selectedOrder.grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Current Paid:</span>
                <span className="font-bold text-emerald-600">{formatCurrency(selectedOrder.totalPaid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Balance Due:</span>
                <span className="font-bold text-amber-600">{formatCurrency(selectedOrder.balanceDue)}</span>
              </div>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveVerifyPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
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
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-semibold flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Coordinator / Admin Verification Remarks
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Verified 100% advance received via bank NEFT."
                  value={verifyPaymentForm.paymentNotes}
                  onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, paymentNotes: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-xl text-text-primary focus:ring-1 focus:ring-primary-500"
                />
              </div>

              <div className="pt-2 border-t border-border space-y-3">
                <span className="text-[11px] font-bold text-text-secondary uppercase tracking-wider block">
                  Optional: Record Payment Simultaneously
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-text-muted mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 50000"
                      value={verifyPaymentForm.amount}
                      onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, amount: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-text-muted mb-1">Payment Mode</label>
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
                      buttonClassName="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-text-muted mb-1">Transaction Ref / UTR #</label>
                  <input
                    type="text"
                    placeholder="e.g. UTR-98234823"
                    value={verifyPaymentForm.referenceNumber}
                    onChange={(e) => setVerifyPaymentForm({ ...verifyPaymentForm, referenceNumber: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setVerifyPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Verifying...' : 'Confirm Verification & Unlock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: HIERARCHICAL ASSIGNMENT */}
      {/* ========================================================================= */}
      {assignModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setAssignModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-md p-6 shadow-2xl border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                <UserCheck size={18} className="text-primary-600" />
                Assign Floor Staff: {selectedOrder.orderNumber}
              </h3>
              <button onClick={() => setAssignModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {/* Warning if payment unverified */}
            {!selectedOrder.isPaymentVerified && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                <AlertCircle size={16} className="text-amber-600 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-bold">Payment Not Verified!</span>
                  <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                    Coordinator or Admin must verify customer payment before this order can be assigned to floor staff.
                  </p>
                </div>
              </div>
            )}

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveAssignment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
                  Primary Floor Dispatcher / Delivery Agent
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- Unassigned --' },
                    ...assignableUsers.map((u) => ({
                      value: u.id,
                      label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Staff'})`
                    }))
                  ]}
                  value={assignForm.assignedToId}
                  onChange={(val) => setAssignForm({ ...assignForm, assignedToId: val })}
                  placeholder="Select Floor Dispatcher"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                />
                <p className="text-[11px] text-text-muted mt-1">
                  Assigned dispatcher will see this shipment on their dispatch queue.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
                  Dispatch Coordinator
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: '-- No Coordinator --' },
                    ...assignableUsers
                      .filter((u) => u.dispatchRole === 'DISPATCH_COORDINATOR' || u.dispatchRole === 'DISPATCH_MANAGER' || isSuperAdmin())
                      .map((u) => ({
                        value: u.id,
                        label: `${u.firstName} ${u.lastName} (${u.dispatchRole || 'Coordinator'})`
                      }))
                  ]}
                  value={assignForm.coordinatorId}
                  onChange={(val) => setAssignForm({ ...assignForm, coordinatorId: val })}
                  placeholder="Select Coordinator"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: STATUS & LOGISTICS UPDATE */}
      {/* ========================================================================= */}
      {statusModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setStatusModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-xl p-6 shadow-2xl border border-border max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Update Dispatch Status & Logistics: {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-text-muted">
                  Customer: <b>{selectedOrder.quotation?.buyerName || selectedOrder.dealer?.name || 'Customer'}</b>
                </p>
              </div>
              <button onClick={() => setStatusModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveStatus} className="mt-4 space-y-4">
              {/* Status Selector */}
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
                  Dispatch Lifecycle Status *
                </label>
                <SearchableDropdown
                  options={[
                    { value: 'PENDING', label: 'Pending (Received from CRM)' },
                    { value: 'PREPARING', label: 'Packaging / Warehouse Allocation' },
                    { value: 'READY_FOR_DISPATCH', label: 'Ready for Dispatch (Challan Issued)' },
                    { value: 'DISPATCHED', label: 'In Transit / Dispatched (Auto-Deducts Stock)' },
                    { value: 'DELIVERED', label: 'Delivered (Completed Delivery)' },
                    { value: 'CANCELLED', label: 'Cancelled' },
                  ]}
                  value={statusForm.status}
                  onChange={(val) => setStatusForm({ ...statusForm, status: val })}
                  placeholder="Select Status"
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-semibold flex items-center justify-between cursor-pointer"
                />
                {(statusForm.status === 'DISPATCHED' || statusForm.status === 'DELIVERED') && !selectedOrder.isStockDeducted && (
                  <p className="text-[11px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
                    <AlertCircle size={13} />
                    Note: Moving status to {statusForm.status} will immediately reduce godown inventory for all items in this order.
                  </p>
                )}
              </div>

              {/* Transporter & Logistics Details */}
              <div className="p-3.5 bg-surface border border-border rounded-xl space-y-3">
                <span className="text-xs font-bold text-text-primary uppercase tracking-wider block">
                  Logistics & Transporter
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">Transporter Name</label>
                    <input
                      type="text"
                      placeholder="e.g. V-Trans, City Logistics"
                      value={statusForm.transporterName}
                      onChange={(e) => setStatusForm({ ...statusForm, transporterName: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">Vehicle Number</label>
                    <input
                      type="text"
                      placeholder="e.g. RJ-14-GA-1234"
                      value={statusForm.vehicleNumber}
                      onChange={(e) => setStatusForm({ ...statusForm, vehicleNumber: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">Driver Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Kumar"
                      value={statusForm.driverName}
                      onChange={(e) => setStatusForm({ ...statusForm, driverName: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-secondary mb-1">Driver Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. 9876543210"
                      value={statusForm.driverPhone}
                      onChange={(e) => setStatusForm({ ...statusForm, driverPhone: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">LR / Tracking Number</label>
                  <input
                    type="text"
                    placeholder="e.g. LR-908129"
                    value={statusForm.trackingNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, trackingNumber: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                  />
                </div>
              </div>

              {/* Documentation */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">Invoice Number</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-2026-001"
                    value={statusForm.invoiceNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">Delivery Challan Number</label>
                  <input
                    type="text"
                    placeholder="e.g. DC-2026-001"
                    value={statusForm.deliveryChallanNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, deliveryChallanNumber: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Dispatch / Handling Notes</label>
                <textarea
                  rows={2}
                  placeholder="Special unloading or transit instructions..."
                  value={statusForm.dispatchNotes}
                  onChange={(e) => setStatusForm({ ...statusForm, dispatchNotes: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Updating...' : 'Save Logistics & Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: RECORD PAYMENT */}
      {/* ========================================================================= */}
      {paymentModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setPaymentModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-md p-6 shadow-2xl border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Record Payment: {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-text-muted">
                  Total: <b>{formatCurrency(selectedOrder.grandTotal)}</b> | Outstanding: <b className="text-amber-600">{formatCurrency(selectedOrder.balanceDue)}</b>
                </p>
              </div>
              <button onClick={() => setPaymentModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSavePayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">Payment Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="e.g. 50000"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl font-bold text-text-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Payment Mode *</label>
                  <SearchableDropdown
                    options={[
                      { value: 'UPI', label: 'UPI / QR' },
                      { value: 'CASH', label: 'Cash' },
                      { value: 'BANK_TRANSFER', label: 'NEFT / RTGS' },
                      { value: 'CHEQUE', label: 'Cheque' },
                      { value: 'OTHER', label: 'Other' },
                    ]}
                    value={paymentForm.paymentMode}
                    onChange={(val) => setPaymentForm({ ...paymentForm, paymentMode: val })}
                    placeholder="Mode"
                    buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl text-text-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">UTR / Transaction / Cheque #</label>
                <input
                  type="text"
                  placeholder="e.g. UTR12389472"
                  value={paymentForm.referenceNumber}
                  onChange={(e) => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl text-text-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">Notes / Remarks</label>
                <textarea
                  rows={2}
                  placeholder="Optional remarks..."
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-xl text-text-primary"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: PRINTABLE DELIVERY CHALLAN */}
      {/* ========================================================================= */}
      {challanModalOpen && selectedOrder && (() => {
        const challanOffice = selectedChallanOffice || selectedOrder.dispatchOffice || {
          name: 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED (Jaipur Office)',
          companyName: 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
          address: 'S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041',
          godownAddress: 'Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012',
          city: 'Jaipur',
          state: 'Rajasthan',
          stateCode: '08',
          gstin: '08ABNCS8715P1ZC',
          phone: '+91 141-2800000',
          email: 'sksolarenergy87@gmail.com',
          cinNumber: 'U43222RJ2024PTC095938',
        };

        return (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={() => setChallanModalOpen(false)}>
            <div className="bg-surface-card rounded-2xl w-full max-w-3xl p-6 sm:p-8 shadow-2xl my-6 border border-border" onClick={(e) => e.stopPropagation()}>
              {/* Modal Top Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border print:hidden">
                <div className="flex items-center gap-2">
                  <FileText size={20} className="text-primary-600 flex-shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-text-primary leading-tight">
                      Official Delivery Challan & Dispatch Note
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-text-muted mt-1">
                      <span>Dispatch Office:</span>
                      {selectedOrder.availableOffices && selectedOrder.availableOffices.length > 1 ? (
                        <div className="w-64">
                          <SearchableDropdown
                            options={selectedOrder.availableOffices.map((o: any) => ({
                              value: o.id,
                              label: o.name
                            }))}
                            value={challanOffice.id || ''}
                            onChange={(val) => {
                              const chosen = selectedOrder.availableOffices.find((o: any) => o.id === val);
                              if (chosen) setSelectedChallanOffice(chosen);
                            }}
                            placeholder="Select Office"
                            buttonClassName="w-full px-2 py-1 bg-surface border border-border rounded-lg text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                          />
                        </div>
                      ) : (
                        <span className="font-semibold text-text-primary">{challanOffice.name}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintChallan}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    <Printer size={15} />
                    <span>Print Challan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChallanModalOpen(false)}
                    className="p-2 text-text-muted hover:text-text-primary rounded-xl hover:bg-surface-hover cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Printable Body */}
              <div ref={challanPrintRef} className="pt-6 font-sans text-slate-900 bg-white p-4 rounded-xl">
                {/* Header */}
                <div className="border-b-2 border-slate-900 pb-4 text-center">
                  <h2 className="text-lg font-black uppercase tracking-wide text-slate-900">
                    {challanOffice.companyName || challanOffice.name || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED'}
                  </h2>
                  <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                    {challanOffice.address || 'Office Address'}
                  </p>
                  {challanOffice.godownAddress && (
                    <p className="text-[10.5px] text-slate-700 font-bold mt-0.5">
                      {challanOffice.godownAddress}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-700 mt-1">
                    <span>GSTIN: <b>{challanOffice.gstin || '08ABNCS8715P1ZC'}</b></span>
                    <span>State: <b>{challanOffice.state || 'Rajasthan'} ({challanOffice.stateCode || '08'})</b></span>
                    <span>CIN: <b>{challanOffice.cinNumber || 'U43222RJ2024PTC095938'}</b></span>
                  </div>
                </div>

                {/* Document Title Banner */}
                <div className="bg-slate-100 border border-slate-300 py-1.5 px-3 my-3 text-center">
                  <span className="text-xs font-black uppercase tracking-widest text-slate-800">
                    DELIVERY CHALLAN / DISPATCH PASS
                  </span>
                  <span className="text-[10px] text-slate-500 block font-medium">
                    (Issued under Rule 55 of CGST Rules, 2017)
                  </span>
                </div>

                {/* Challan Meta & Consignee */}
                <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 p-3 rounded-lg mb-4">
                  <div>
                    <span className="font-bold text-slate-500 uppercase text-[10px] block">Consignee / Recipient:</span>
                    <div className="font-black text-sm text-slate-900 mt-0.5">
                      {selectedOrder.quotation?.buyerName || selectedOrder.dealer?.name || 'Customer'}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {selectedOrder.destination || selectedOrder.shippingAddress || 'No destination address'}
                    </div>
                    {selectedOrder.dealer && (
                      <div className="text-[11px] font-semibold text-amber-700 mt-1">
                        Dealer Partner: {selectedOrder.dealer.name} ({selectedOrder.dealer.district})
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 text-right">
                    <div>
                      <span className="text-slate-500">Challan / Order #:</span>{' '}
                      <b className="text-slate-900">{selectedOrder.deliveryChallanNumber || selectedOrder.orderNumber}</b>
                    </div>
                    <div>
                      <span className="text-slate-500">Date:</span>{' '}
                      <b className="text-slate-900">{new Date().toLocaleDateString('en-IN')}</b>
                    </div>
                    <div>
                      <span className="text-slate-500">Linked Quotation:</span>{' '}
                      <b className="text-slate-900">{selectedOrder.quotation?.quotationNumber || 'N/A'}</b>
                    </div>
                    <div>
                      <span className="text-slate-500">Vehicle Number:</span>{' '}
                      <b className="text-slate-900">{selectedOrder.vehicleNumber || 'Pending'}</b>
                    </div>
                    <div>
                      <span className="text-slate-500">Driver:</span>{' '}
                      <b className="text-slate-900">{selectedOrder.driverName || 'N/A'} {selectedOrder.driverPhone ? `(${selectedOrder.driverPhone})` : ''}</b>
                    </div>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full text-xs text-left border border-slate-200 mb-4">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="p-2 border-r border-slate-200">#</th>
                      <th className="p-2 border-r border-slate-200">Item Description</th>
                      <th className="p-2 border-r border-slate-200">HSN</th>
                      <th className="p-2 text-right border-r border-slate-200">Quantity</th>
                      <th className="p-2 text-right">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedOrder.items || []).map((it: any, idx: number) => (
                      <tr key={it.id || idx}>
                        <td className="p-2 border-r border-slate-200 text-slate-500">{idx + 1}</td>
                        <td className="p-2 border-r border-slate-200 font-semibold text-slate-800">
                          {it.productName || it.catalogItem?.name || 'Product'}
                        </td>
                        <td className="p-2 border-r border-slate-200 text-slate-500">
                          {it.catalogItem?.hsnCode || '8541'}
                        </td>
                        <td className="p-2 text-right border-r border-slate-200 font-bold text-slate-900">
                          {it.quantity}
                        </td>
                        <td className="p-2 text-right text-slate-500">
                          {it.catalogItem?.unit || 'Nos'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-8 pt-8 mt-6 border-t border-slate-200 text-xs">
                  <div>
                    <div className="h-10 border-b border-slate-300"></div>
                    <span className="block text-center mt-1 font-semibold text-slate-600">
                      Receiver's Signature & Stamp
                    </span>
                  </div>
                  <div>
                    <div className="h-10 border-b border-slate-300"></div>
                    <span className="block text-center mt-1 font-semibold text-slate-600">
                      Authorized Signatory (Godown Dispatch)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
