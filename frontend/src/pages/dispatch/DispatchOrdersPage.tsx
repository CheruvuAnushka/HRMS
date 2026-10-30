import { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  Truck, 
  Search, 
  FileText, 
  AlertCircle,
  X,
  Printer,
  Eye
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

export default function DispatchOrdersPage() {
  const [searchParams] = useSearchParams();
  const selectedOrderIdParam = searchParams.get('selected');

  const { isSuperAdmin } = useAuthStore();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');

  // Modals state
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [selectedChallanOffice, setSelectedChallanOffice] = useState<any | null>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [challanModalOpen, setChallanModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Assignable staff
  const [assignableUsers, setAssignableUsers] = useState<any[]>([]);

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

  const challanPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchOrders();
    fetchAssignableUsers();
  }, []);

  useEffect(() => {
    if (selectedOrderIdParam && orders.length > 0) {
      const found = orders.find(o => o.id === selectedOrderIdParam);
      if (found) {
        handleOpenStatusModal(found);
      }
    }
  }, [selectedOrderIdParam, orders]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await api.get('/dispatch/orders');
      setOrders(res.data);
    } catch (err) {
      console.error('Failed to load dispatch orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAssignableUsers = async () => {
    try {
      const res = await api.get('/dispatch/assignable-users');
      setAssignableUsers(res.data);
    } catch (err) {
      console.error('Failed to load assignable users:', err);
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  // Status Handlers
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

      // Update status
      await api.put(`/dispatch/orders/${selectedOrder.id}/status`, {
        status: statusForm.status,
        transporterName: statusForm.transporterName,
        vehicleNumber: statusForm.vehicleNumber,
        driverName: statusForm.driverName,
        driverPhone: statusForm.driverPhone,
        invoiceNumber: statusForm.invoiceNumber,
        deliveryChallanNumber: statusForm.deliveryChallanNumber,
      });

      // Update remaining logistics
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

  // Assign Handlers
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

  // Payment Handlers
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

  // Filtering
  const filteredOrders = orders.filter(o => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (paymentFilter === 'PAID' && !o.isFullyPaid) return false;
    if (paymentFilter === 'PARTIAL' && (o.totalPaid <= 0 || o.isFullyPaid)) return false;
    if (paymentFilter === 'UNPAID' && o.totalPaid > 0) return false;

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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">Pending</span>;
      case 'PREPARING':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">Packaging</span>;
      case 'READY_FOR_DISPATCH':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">Ready to Ship</span>;
      case 'DISPATCHED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">In Transit</span>;
      case 'DELIVERED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Delivered</span>;
      case 'CANCELLED':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Cancelled</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Title & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Truck size={22} className="text-amber-600" />
            Dispatch Orders & Delivery Challans
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage fulfillment lifecycle, assign drivers, generate delivery notes, and record payments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            Showing <b>{filteredOrders.length}</b> of {orders.length} orders
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by order #, quote #, buyer, vehicle, challan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto overflow-x-auto">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800 font-medium"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PREPARING">Packaging</option>
              <option value="READY_FOR_DISPATCH">Ready to Ship</option>
              <option value="DISPATCHED">In Transit (Dispatched)</option>
              <option value="DELIVERED">Delivered</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {/* Payment Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">Payment:</span>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800 font-medium"
            >
              <option value="ALL">All Payments</option>
              <option value="PAID">Fully Paid</option>
              <option value="PARTIAL">Partially Paid</option>
              <option value="UNPAID">Unpaid</option>
            </select>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading dispatch orders...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <Truck size={32} className="text-slate-300" />
            <p className="font-semibold text-slate-600">No dispatch orders found matching criteria</p>
            <p className="text-slate-400">Accepted CRM quotations will automatically appear here for fulfillment.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">Dispatch Order #</th>
                  <th className="px-4 py-3.5">Buyer / Consignee</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Assigned Dispatcher</th>
                  <th className="px-4 py-3.5">Logistics & Transporter</th>
                  <th className="px-4 py-3.5">Financials & Balance</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/80 transition-all">
                    {/* Order # */}
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/dispatch/orders/${order.id}`}
                        className="font-extrabold text-slate-900 text-[13px] hover:text-amber-600 hover:underline inline-flex items-center gap-1"
                      >
                        {order.orderNumber}
                      </Link>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Quote: <span className="font-semibold text-slate-700">{order.quotation?.quotationNumber || 'N/A'}</span>
                      </div>
                      {order.isStockDeducted && (
                        <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ✓ Stock Deducted
                        </span>
                      )}
                      {order.dispatchOffice && (
                        <div className="text-[10.5px] text-slate-500 font-medium mt-1 flex items-center gap-1">
                          <span className="text-amber-500 text-xs">📍</span>
                          <span className="truncate max-w-[150px]" title={order.dispatchOffice.name}>
                            {order.dispatchOffice.name}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Buyer / Dealer */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-800">
                        {order.quotation?.buyerName || order.dealer?.name || 'Customer'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[200px]">
                        {order.destination || order.shippingAddress || 'No destination set'}
                      </div>
                      {order.dealer && (
                        <div className="text-[10px] text-amber-600 font-medium mt-0.5">
                          Dealer: {order.dealer.name} ({order.dealer.district})
                        </div>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3.5">
                      {getStatusBadge(order.status)}
                    </td>

                    {/* Assigned */}
                    <td className="px-4 py-3.5">
                      {order.assignedTo ? (
                        <div>
                          <div className="font-semibold text-slate-800">
                            {order.assignedTo.firstName} {order.assignedTo.lastName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Role: {order.assignedTo.dispatchRole || 'Field Agent'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-amber-600 italic font-medium">
                          Unassigned
                        </span>
                      )}
                      {order.coordinator && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Coord: {order.coordinator.firstName} {order.coordinator.lastName}
                        </div>
                      )}
                    </td>

                    {/* Logistics */}
                    <td className="px-4 py-3.5">
                      {order.transporterName ? (
                        <div>
                          <div className="font-medium text-slate-800">{order.transporterName}</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                            {order.vehicleNumber || 'No vehicle #'}
                          </div>
                          {order.driverPhone && (
                            <div className="text-[10px] text-slate-400">📞 {order.driverPhone}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Logistics not set</span>
                      )}
                    </td>

                    {/* Financials */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">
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
                    <td className="px-4 py-3.5 text-right space-x-1.5">
                      <Link
                        to={`/dispatch/orders/${order.id}`}
                        title="View Full Order Details, Stock & Payment Proofs"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-all"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </Link>
                      <button
                        onClick={() => handleOpenStatusModal(order)}
                        title="Update Logistics & Status"
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-all"
                      >
                        Status
                      </button>
                      <button
                        onClick={() => handleOpenAssignModal(order)}
                        title="Assign Dispatcher"
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-all"
                      >
                        Assign
                      </button>
                      <button
                        onClick={() => handleOpenPaymentModal(order)}
                        title="Record Payment"
                        className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-all"
                      >
                        + Payment
                      </button>
                      <button
                        onClick={() => handleOpenChallanModal(order)}
                        title="Print Delivery Challan"
                        className="px-2.5 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-all"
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
      {/* MODAL 1: STATUS & LOGISTICS UPDATE */}
      {/* ========================================================================= */}
      {statusModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setStatusModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Update Dispatch Status & Logistics: {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Customer: <b>{selectedOrder.quotation?.buyerName || selectedOrder.dealer?.name || 'Customer'}</b>
                </p>
              </div>
              <button onClick={() => setStatusModalOpen(false)} className="text-slate-400 hover:text-slate-600">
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
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dispatch Lifecycle Status *
                </label>
                <select
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                >
                  <option value="PENDING">Pending (Received from CRM)</option>
                  <option value="PREPARING">Packaging / Warehouse Allocation</option>
                  <option value="READY_FOR_DISPATCH">Ready for Dispatch (Challan Issued)</option>
                  <option value="DISPATCHED">In Transit / Dispatched (Auto-Deducts Stock)</option>
                  <option value="DELIVERED">Delivered (Completed Delivery)</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                {(statusForm.status === 'DISPATCHED' || statusForm.status === 'DELIVERED') && !selectedOrder.isStockDeducted && (
                  <p className="text-[11px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
                    <AlertCircle size={13} />
                    Note: Moving status to {statusForm.status} will immediately reduce warehouse stock for all items in this order.
                  </p>
                )}
              </div>

              {/* Transporter & Logistics Details */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                  Logistics & Transporter
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Transporter Name</label>
                    <input
                      type="text"
                      placeholder="e.g. V-Trans, City Logistics"
                      value={statusForm.transporterName}
                      onChange={(e) => setStatusForm({ ...statusForm, transporterName: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vehicle Number</label>
                    <input
                      type="text"
                      placeholder="e.g. RJ-14-GA-1234"
                      value={statusForm.vehicleNumber}
                      onChange={(e) => setStatusForm({ ...statusForm, vehicleNumber: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Driver Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Kumar"
                      value={statusForm.driverName}
                      onChange={(e) => setStatusForm({ ...statusForm, driverName: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Driver Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. 9876543210"
                      value={statusForm.driverPhone}
                      onChange={(e) => setStatusForm({ ...statusForm, driverPhone: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">LR / Tracking Number</label>
                  <input
                    type="text"
                    placeholder="e.g. LR-908129"
                    value={statusForm.trackingNumber}
                    onChange={(e) => setStatusForm({ ...statusForm, trackingNumber: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                  />
                </div>
              </div>

              {/* Documentation */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                  Documents & Numbers
                </span>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Invoice Number</label>
                    <input
                      type="text"
                      placeholder="e.g. INV-2026-001"
                      value={statusForm.invoiceNumber}
                      onChange={(e) => setStatusForm({ ...statusForm, invoiceNumber: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Delivery Challan #</label>
                    <input
                      type="text"
                      placeholder="e.g. DC-2026-001"
                      value={statusForm.deliveryChallanNumber}
                      onChange={(e) => setStatusForm({ ...statusForm, deliveryChallanNumber: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dispatch Notes / Remarks</label>
                  <textarea
                    rows={2}
                    placeholder="Instructions for delivery driver or customer..."
                    value={statusForm.dispatchNotes}
                    onChange={(e) => setStatusForm({ ...statusForm, dispatchNotes: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Updating...' : 'Save Logistics & Status'}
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
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Assign Dispatch Staff: {selectedOrder.orderNumber}
              </h3>
              <button onClick={() => setAssignModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveAssignment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Primary Delivery Agent / Field Driver
                </label>
                <select
                  value={assignForm.assignedToId}
                  onChange={(e) => setAssignForm({ ...assignForm, assignedToId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                >
                  <option value="">-- Unassigned --</option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} ({u.dispatchRole || 'Staff'})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Assigned driver will see this shipment on their field dispatch queue.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dispatch Coordinator
                </label>
                <select
                  value={assignForm.coordinatorId}
                  onChange={(e) => setAssignForm({ ...assignForm, coordinatorId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                >
                  <option value="">-- No Coordinator --</option>
                  {assignableUsers
                    .filter(u => u.dispatchRole === 'DISPATCH_COORDINATOR' || u.dispatchRole === 'DISPATCH_MANAGER' || isSuperAdmin())
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.firstName} {u.lastName} ({u.dispatchRole || 'Staff'})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: RECORD PAYMENT */}
      {/* ========================================================================= */}
      {paymentModalOpen && selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setPaymentModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Record Payment for {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Total: <b>{formatCurrency(selectedOrder.grandTotal)}</b> | Outstanding: <b className="text-amber-600">{formatCurrency(selectedOrder.balanceDue)}</b>
                </p>
              </div>
              <button onClick={() => setPaymentModalOpen(false)} className="text-slate-400 hover:text-slate-600">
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
                <label className="block text-xs font-bold text-slate-700 mb-1">Payment Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="e.g. 50000"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode *</label>
                  <select
                    value={paymentForm.paymentMode}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  >
                    <option value="UPI">UPI / QR</option>
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">NEFT / RTGS</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UTR / Transaction / Cheque #</label>
                <input
                  type="text"
                  placeholder="e.g. UTR12389472"
                  value={paymentForm.referenceNumber}
                  onChange={(e) => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Remarks</label>
                <textarea
                  rows={2}
                  placeholder="Optional remarks..."
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: PRINTABLE OFFICIAL DELIVERY CHALLAN */}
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
            <div className="bg-white rounded-2xl w-full max-w-3xl p-6 sm:p-8 shadow-2xl my-6" onClick={(e) => e.stopPropagation()}>
              {/* Modal Top Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 print:hidden">
                <div className="flex items-center gap-2">
                  <FileText size={20} className="text-amber-600 flex-shrink-0" />
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      Official Delivery Challan & Dispatch Note
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                      <span>Dispatch Office:</span>
                      {selectedOrder.availableOffices && selectedOrder.availableOffices.length > 1 ? (
                        <select
                          value={challanOffice.id || ''}
                          onChange={(e) => {
                            const chosen = selectedOrder.availableOffices.find((o: any) => o.id === e.target.value);
                            if (chosen) setSelectedChallanOffice(chosen);
                          }}
                          className="font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded px-2 py-0.5 text-xs focus:ring-1 focus:ring-amber-500 cursor-pointer"
                        >
                          {selectedOrder.availableOffices.map((off: any) => (
                            <option key={off.id} value={off.id}>
                              {off.name} {off.id === selectedOrder.dispatchOffice?.id ? '(Assigned)' : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {challanOffice.name}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    onClick={handlePrintChallan}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-all shadow-xs"
                  >
                    <Printer size={14} />
                    Print Challan
                  </button>
                  <button onClick={() => setChallanModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Printable Document Sheet */}
              <div 
                ref={challanPrintRef} 
                id="printable-challan"
                className="p-6 bg-white text-slate-900 border border-slate-300 mt-4 rounded-xl space-y-6"
              >
                {/* Header */}
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                  <div className="flex-1 pr-4">
                    <h2 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                      {challanOffice.name}
                    </h2>
                    {challanOffice.companyName && challanOffice.name !== challanOffice.companyName && (
                      <p className="text-xs font-bold text-slate-700">
                        {challanOffice.companyName}
                      </p>
                    )}
                    <p className="text-xs text-slate-600 mt-1 leading-snug">
                      {challanOffice.address}
                    </p>
                    {challanOffice.godownAddress && (
                      <p className="text-[11px] text-slate-500 mt-0.5 italic">
                        Dispatch Godown: {challanOffice.godownAddress}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {challanOffice.city ? `${challanOffice.city}, ` : ''}{challanOffice.state || 'Rajasthan'} | Phone: {challanOffice.phone || '+91 141-2800000'} | Email: {challanOffice.email || 'sksolarenergy87@gmail.com'}
                    </p>
                    <p className="text-[11px] font-bold text-slate-800 mt-0.5">
                      GSTIN: {challanOffice.gstin || '08ABNCS8715P1ZC'} {challanOffice.cinNumber ? ` | CIN: ${challanOffice.cinNumber}` : ''}
                    </p>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <div className="inline-block px-3 py-1 bg-slate-900 text-white font-black text-xs uppercase tracking-wider rounded">
                      DELIVERY CHALLAN
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-2">
                      Challan No: <span className="font-mono">{selectedOrder.deliveryChallanNumber || selectedOrder.orderNumber}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Date: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Quotation Ref: <b>{selectedOrder.quotation?.quotationNumber || 'N/A'}</b>
                    </div>
                    {selectedOrder.invoiceNumber && (
                      <div className="text-[11px] text-slate-500">
                        Invoice Ref: <b className="font-mono">{selectedOrder.invoiceNumber}</b>
                      </div>
                    )}
                  </div>
                </div>

                {/* Consignee & Logistics Row */}
                <div className="grid grid-cols-2 gap-6 text-xs">
                  {/* Consignee */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                      Consignee / Deliver To:
                    </div>
                    <div className="font-extrabold text-slate-900 text-sm">
                      {selectedOrder.quotation?.consigneeName || selectedOrder.quotation?.buyerName || selectedOrder.dealer?.name || 'Customer'}
                    </div>
                    <div className="text-slate-600 mt-1 leading-relaxed">
                      {selectedOrder.shippingAddress || selectedOrder.destination || 'On-site Delivery Address'}
                    </div>
                    {selectedOrder.quotation?.buyerGst && (
                      <div className="font-mono font-bold text-slate-700 mt-1">
                        GSTIN: {selectedOrder.quotation.buyerGst}
                      </div>
                    )}
                    {selectedOrder.dealer?.phone && (
                      <div className="text-slate-600 mt-0.5">
                        Contact: {selectedOrder.dealer.phone}
                      </div>
                    )}
                  </div>

                  {/* Logistics */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                      Transport & Dispatch Details:
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <div>
                        <span className="text-slate-500 block text-[10px]">Transporter:</span>
                        <span className="font-bold text-slate-800">{selectedOrder.transporterName || 'Fleet / Own'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Vehicle No:</span>
                        <span className="font-bold text-slate-800 font-mono">{selectedOrder.vehicleNumber || 'Pending'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Driver Name:</span>
                        <span className="font-bold text-slate-800">{selectedOrder.driverName || 'N/A'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Driver Phone:</span>
                        <span className="font-bold text-slate-800">{selectedOrder.driverPhone || 'N/A'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">LR / Docket No:</span>
                        <span className="font-bold text-slate-800 font-mono">{selectedOrder.trackingNumber || 'N/A'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">Invoice Ref:</span>
                        <span className="font-bold text-slate-800 font-mono">{selectedOrder.invoiceNumber || 'Attached'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Items Table */}
                <div className="border border-slate-300 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                      <tr>
                        <th className="px-3 py-2 text-center w-12">#</th>
                        <th className="px-3 py-2">Item Description & Specifications</th>
                        <th className="px-3 py-2 text-center">Unit</th>
                        <th className="px-3 py-2 text-right">Ordered Qty</th>
                        <th className="px-3 py-2 text-right">Dispatched Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedOrder.items?.map((item: any, idx: number) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2">
                            <div className="font-bold text-slate-900">{item.description}</div>
                          </td>
                          <td className="px-3 py-2 text-center font-medium text-slate-600">{item.unit || 'Nos'}</td>
                          <td className="px-3 py-2 text-right font-medium text-slate-700">{item.orderedQuantity}</td>
                          <td className="px-3 py-2 text-right font-black text-slate-900">{item.dispatchedQuantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Declaration & Signatures */}
                <div className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-4">
                  <p>
                    <b>Terms & Conditions:</b> Goods once dispatched must be verified against this challan at the time of unloading. Any transit shortages or physical damages must be endorsed on this copy immediately. All disputes subject to {challanOffice.city || 'Jaipur'} jurisdiction.
                  </p>

                  <div className="grid grid-cols-3 gap-6 pt-12 text-center text-xs font-bold text-slate-800">
                    <div className="border-t border-slate-400 pt-2">
                      Prepared By ({challanOffice.name})
                    </div>
                    <div className="border-t border-slate-400 pt-2">
                      Transporter / Driver Acknowledgment
                    </div>
                    <div className="border-t border-slate-400 pt-2">
                      Receiver's Signature & Stamp
                    </div>
                  </div>
                </div>
              </div>

              {/* Strict A4 Print Stylesheet */}
              <style>{`
                @media print {
                  @page {
                    size: A4 portrait;
                    margin: 8mm 10mm;
                  }
                  body {
                    background: white !important;
                    color: black !important;
                  }
                  body * {
                    visibility: hidden;
                  }
                  #printable-challan, #printable-challan * {
                    visibility: visible;
                  }
                  #printable-challan {
                    position: absolute;
                    left: 0;
                    top: 0;
                    width: 100% !important;
                    margin: 0 !important;
                    padding: 16px !important;
                    box-shadow: none !important;
                    border: 1.5px solid black !important;
                  }
                  .print\\:hidden {
                    display: none !important;
                  }
                }
              `}</style>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
