import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Truck, 
  Package, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  IndianRupee, 
  Boxes,
  ChevronRight,
  TrendingUp,
  FileText
} from 'lucide-react';
import api from '../../services/api';

interface DashboardData {
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    preparingOrders: number;
    readyOrders: number;
    dispatchedOrders: number;
    deliveredOrders: number;
    totalOrderValue: number;
    totalPaymentsCollected: number;
    totalPendingBalance: number;
    totalSkus: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  recentOrders: any[];
  lowStockItems: any[];
}

export default function DispatchDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const res = await api.get('/dispatch/dashboard');
      setData(res.data);
    } catch (err) {
      console.error('Failed to load dispatch dashboard:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">Pending</span>;
      case 'PREPARING':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">Packaging</span>;
      case 'READY_FOR_DISPATCH':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">Ready to Ship</span>;
      case 'DISPATCHED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">In Transit</span>;
      case 'DELIVERED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Delivered</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Cancelled</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">{status}</span>;
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Loading Dispatch Overview...</p>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {
    totalOrders: 0,
    pendingOrders: 0,
    preparingOrders: 0,
    readyOrders: 0,
    dispatchedOrders: 0,
    deliveredOrders: 0,
    totalOrderValue: 0,
    totalPaymentsCollected: 0,
    totalPendingBalance: 0,
    totalSkus: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl border border-amber-100">
              <Truck size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Dispatch & Logistics Control Tower</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Monitor accepted orders, fulfillment logistics, delivery challans, and real-time inventory stock.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={() => navigate('/dispatch/inventory')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-all"
          >
            <Boxes size={14} />
            Manage Stock
          </button>
          <button
            onClick={() => navigate('/dispatch/orders')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all"
          >
            <FileText size={14} />
            View All Orders
          </button>
        </div>
      </div>

      {/* Top Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Orders */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Accepted Orders</span>
            <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Package size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">{kpis.totalOrders}</div>
          <p className="text-[11px] text-slate-500 mt-1">Finalized in CRM ready for dispatch</p>
        </div>

        {/* Dispatched / In Transit */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">In Transit</span>
            <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <Truck size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-indigo-600">{kpis.dispatchedOrders}</div>
          <p className="text-[11px] text-slate-500 mt-1">Out for delivery with challan</p>
        </div>

        {/* Delivered */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Delivered</span>
            <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-600">{kpis.deliveredOrders}</div>
          <p className="text-[11px] text-slate-500 mt-1">Successfully fulfilled to customer</p>
        </div>

        {/* Low Stock Alerts */}
        <div className={`p-4.5 rounded-2xl border shadow-xs transition-all ${
          kpis.lowStockCount > 0 
            ? 'bg-amber-50/60 border-amber-200 text-amber-900' 
            : 'bg-white border-slate-200 text-slate-900'
        }`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Low Stock SKUs</span>
            <div className="p-1.5 bg-amber-100 text-amber-700 rounded-lg">
              <AlertTriangle size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-600">{kpis.lowStockCount}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            {kpis.outOfStockCount > 0 ? `${kpis.outOfStockCount} out-of-stock` : 'Requires replenishment'}
          </p>
        </div>
      </div>

      {/* Financials & Fulfillment Pipeline Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Financial Overview Card */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-5 rounded-2xl text-white shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Order Value & Revenue
              </span>
              <div className="p-2 bg-white/10 rounded-xl">
                <IndianRupee size={18} className="text-amber-400" />
              </div>
            </div>

            <div className="mb-4">
              <div className="text-xs text-slate-400">Total Quotation Value</div>
              <div className="text-2xl font-black tracking-tight text-white mt-0.5">
                {formatCurrency(kpis.totalOrderValue)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <div>
                <span className="text-[11px] text-emerald-400 font-semibold block">Collected</span>
                <span className="text-sm font-bold text-emerald-300">
                  {formatCurrency(kpis.totalPaymentsCollected)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-amber-400 font-semibold block">Outstanding</span>
                <span className="text-sm font-bold text-amber-300">
                  {formatCurrency(kpis.totalPendingBalance)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <span>Fulfillment Rate</span>
            <span className="font-bold text-white">
              {kpis.totalOrders > 0 
                ? `${Math.round((kpis.deliveredOrders / kpis.totalOrders) * 100)}%` 
                : '100%'}
            </span>
          </div>
        </div>

        {/* Workflow Funnel Card */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp size={16} className="text-amber-600" />
                Dispatch Pipeline Status
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                {kpis.totalOrders} Active Orders
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Pending */}
              <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl">
                <div className="flex items-center justify-between text-amber-800 text-xs font-semibold">
                  <span>Pending</span>
                  <Clock size={14} />
                </div>
                <div className="text-xl font-black text-amber-900 mt-1.5">{kpis.pendingOrders}</div>
                <span className="text-[10px] text-amber-700">Awaiting processing</span>
              </div>

              {/* Preparing */}
              <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl">
                <div className="flex items-center justify-between text-blue-800 text-xs font-semibold">
                  <span>Preparing</span>
                  <Package size={14} />
                </div>
                <div className="text-xl font-black text-blue-900 mt-1.5">{kpis.preparingOrders}</div>
                <span className="text-[10px] text-blue-700">Packaging in warehouse</span>
              </div>

              {/* In Transit */}
              <div className="p-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl">
                <div className="flex items-center justify-between text-indigo-800 text-xs font-semibold">
                  <span>In Transit</span>
                  <Truck size={14} />
                </div>
                <div className="text-xl font-black text-indigo-900 mt-1.5">{kpis.dispatchedOrders}</div>
                <span className="text-[10px] text-indigo-700">Stock auto-deducted</span>
              </div>

              {/* Delivered */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl">
                <div className="flex items-center justify-between text-emerald-800 text-xs font-semibold">
                  <span>Delivered</span>
                  <CheckCircle2 size={14} />
                </div>
                <div className="text-xl font-black text-emerald-900 mt-1.5">{kpis.deliveredOrders}</div>
                <span className="text-[10px] text-emerald-700">Signed Challan received</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              Stock automatically deducts when status moves to <b>In Transit / Dispatched</b>.
            </span>
            <Link to="/dispatch/orders" className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1">
              Process Orders <ChevronRight size={14} />
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Orders & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Orders Table (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Truck size={16} className="text-slate-600" />
              Recent Dispatch Shipments
            </h3>
            <Link to="/dispatch/orders" className="text-xs font-bold text-amber-600 hover:underline">
              View All ({kpis.totalOrders})
            </Link>
          </div>

          <div className="overflow-x-auto">
            {(!data?.recentOrders || data.recentOrders.length === 0) ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No orders pending dispatch yet. Accepted quotations from CRM will automatically appear here.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Order / Challan</th>
                    <th className="px-4 py-3">Customer / Dealer</th>
                    <th className="px-4 py-3">Total / Paid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentOrders.map((order: any) => (
                    <tr key={order.id} className="hover:bg-slate-50/80 transition-all">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{order.orderNumber}</div>
                        <div className="text-[11px] text-slate-400">
                          Quote: {order.quotation?.quotationNumber || 'N/A'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {order.quotation?.buyerName || order.dealer?.name || 'Customer'}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                          {order.destination || order.shippingAddress || 'No address specified'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">
                          {formatCurrency(order.grandTotal)}
                        </div>
                        <div className="text-[11px] text-emerald-600 font-semibold">
                          Paid: {formatCurrency(order.totalPaid)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {getStatusBadge(order.status)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => navigate(`/dispatch/orders?selected=${order.id}`)}
                          className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-all"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Low Stock Watchlist (1 Col) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between overflow-hidden">
          <div>
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-500" />
                Low Stock Alert List
              </h3>
              <Link to="/dispatch/inventory?lowStock=true" className="text-xs font-bold text-amber-600 hover:underline">
                View All ({kpis.lowStockCount})
              </Link>
            </div>

            <div className="divide-y divide-slate-100">
              {(!data?.lowStockItems || data.lowStockItems.length === 0) ? (
                <div className="p-8 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                  <CheckCircle2 size={24} className="text-emerald-500" />
                  <span>All product inventory levels are healthy!</span>
                </div>
              ) : (
                data.lowStockItems.map((item: any) => (
                  <div key={item.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50 transition-all">
                    <div>
                      <div className="font-bold text-slate-900 text-xs truncate max-w-[180px]">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Min Threshold: {item.minStockLevel || 0} {item.unit}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-black ${
                        item.stockQuantity <= 0 
                          ? 'bg-rose-50 text-rose-700 border border-rose-200' 
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {item.stockQuantity} {item.unit}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border-t border-slate-200 text-center">
            <button
              onClick={() => navigate('/dispatch/inventory')}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-1.5"
            >
              <Boxes size={14} />
              Open Stock In / Inward Ledger
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
