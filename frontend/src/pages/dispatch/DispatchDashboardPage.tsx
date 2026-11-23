import { useState, useEffect, useMemo } from 'react';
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
  FileText,
  Lock,
  CheckCircle,
  ExternalLink,
  Search,
  X,
  UserCheck,
  Eye
} from 'lucide-react';
import api from '../../services/api';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import PeriodSelectorDropdown from '../../components/common/PeriodSelectorDropdown';

interface DashboardData {
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    preparingOrders: number;
    readyOrders: number;
    dispatchedOrders: number;
    deliveredOrders: number;
    unverifiedPaymentOrders?: number;
    verifiedPendingAssignment?: number;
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
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOfficeId, setSelectedOfficeId] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'payment_queue' | 'assign_queue' | 'transit' | 'delivered'>('all');

  // Period Filter State
  const [timeframeFilter, setTimeframeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  const fetchDashboard = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const [dashRes, ordersRes, officesRes] = await Promise.all([
        api.get('/dispatch/dashboard'),
        api.get('/dispatch/orders').catch(() => ({ data: [] })),
        api.get('/dispatch/offices').catch(() => ({ data: [] }))
      ]);

      setData(dashRes.data);
      setAllOrders(ordersRes.data || []);
      setOffices(officesRes.data || []);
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
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">Pending</span>;
      case 'PREPARING':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">Packaging</span>;
      case 'READY_FOR_DISPATCH':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">Ready to Ship</span>;
      case 'DISPATCHED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">In Transit</span>;
      case 'DELIVERED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">Delivered</span>;
      case 'CANCELLED':
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">Cancelled</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-surface text-text-secondary">{status}</span>;
    }
  };

  // Filtered orders for table based on active tab, office, period, search
  const filteredOrders = useMemo(() => {
    return allOrders.filter((o) => {
      // Office / Godown
      if (selectedOfficeId && o.officeId !== selectedOfficeId && o.dispatchOffice?.id !== selectedOfficeId) {
        return false;
      }

      // Functional Tab Filter
      if (activeTab === 'payment_queue' && o.isPaymentVerified) return false;
      if (activeTab === 'assign_queue' && (!o.isPaymentVerified || Boolean(o.assignedToId))) return false;
      if (activeTab === 'transit' && o.status !== 'DISPATCHED') return false;
      if (activeTab === 'delivered' && o.status !== 'DELIVERED') return false;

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

      // Search Query
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchNum = o.orderNumber?.toLowerCase().includes(q);
        const matchQuote = o.quotation?.quotationNumber?.toLowerCase().includes(q);
        const matchBuyer = o.quotation?.buyerName?.toLowerCase().includes(q);
        const matchDealer = o.dealer?.name?.toLowerCase().includes(q);
        if (!matchNum && !matchQuote && !matchBuyer && !matchDealer) return false;
      }

      return true;
    });
  }, [allOrders, selectedOfficeId, activeTab, dateFilter, timeframeFilter, startDateFilter, endDateFilter, searchTerm]);

  // Dynamic tab counts based on current godown & period filters
  const tabCounts = useMemo(() => {
    const base = allOrders.filter((o) => {
      if (selectedOfficeId && o.officeId !== selectedOfficeId && o.dispatchOffice?.id !== selectedOfficeId) {
        return false;
      }
      return true;
    });

    return {
      all: base.length,
      payment_queue: base.filter((o) => !o.isPaymentVerified).length,
      assign_queue: base.filter((o) => o.isPaymentVerified && !o.assignedToId).length,
      transit: base.filter((o) => o.status === 'DISPATCHED').length,
      delivered: base.filter((o) => o.status === 'DELIVERED').length,
    };
  }, [allOrders, selectedOfficeId]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-muted">Loading Dispatch Overview...</p>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis || {
    totalOrders: allOrders.length,
    pendingOrders: allOrders.filter((o) => o.status === 'PENDING').length,
    preparingOrders: allOrders.filter((o) => o.status === 'PREPARING').length,
    readyOrders: allOrders.filter((o) => o.status === 'READY_FOR_DISPATCH').length,
    dispatchedOrders: allOrders.filter((o) => o.status === 'DISPATCHED').length,
    deliveredOrders: allOrders.filter((o) => o.status === 'DELIVERED').length,
    unverifiedPaymentOrders: allOrders.filter((o) => !o.isPaymentVerified).length,
    verifiedPendingAssignment: allOrders.filter((o) => o.isPaymentVerified && !o.assignedToId).length,
    totalOrderValue: allOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0),
    totalPaymentsCollected: allOrders.reduce((sum, o) => sum + (o.totalPaid || 0), 0),
    totalPendingBalance: allOrders.reduce((sum, o) => sum + (o.balanceDue || 0), 0),
    totalSkus: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 rounded-xl border border-primary-100 dark:border-primary-800">
              <Truck size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">Dispatch & Logistics Control Tower</h1>
              <p className="text-xs text-text-muted mt-0.5">
                Multi-tier godown fulfillment, payment verification gate, staff assignment queue, and real-time inventory.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-xl transition-all disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => navigate('/dispatch/inventory')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-text-primary bg-surface hover:bg-surface-hover border border-border rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Boxes size={14} />
            <span>Manage Inventory & Audit</span>
          </button>
          <button
            onClick={() => navigate('/dispatch/orders')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <FileText size={14} />
            <span>View All Orders</span>
          </button>
        </div>
      </div>

      {/* Executive Command Bar (Godown Selector + Period Selector) */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap">
          {/* Godown Searchable Dropdown */}
          <div className="w-56">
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
        </div>

        {/* Quick Search */}
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search order #, quote #, buyer, dealer..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-hidden"
          />
          <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2.5 text-text-muted hover:text-text-primary"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Top 4 Workflow KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Finalized Orders */}
        <div className="bg-surface-card p-4.5 rounded-2xl border border-border shadow-2xs hover:border-border/80 transition-all">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Total Finalized</span>
            <div className="p-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-lg">
              <Package size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-text-primary">{tabCounts.all}</div>
          <p className="text-[11px] text-text-muted mt-1">Accepted CRM quotations in queue</p>
        </div>

        {/* Payment Verification Gate (Locked) */}
        <div 
          onClick={() => setActiveTab('payment_queue')}
          className={`p-4.5 rounded-2xl border shadow-2xs transition-all cursor-pointer ${
            tabCounts.payment_queue > 0 
              ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700' 
              : 'bg-surface-card border-border'
          }`}
        >
          <div className="flex items-center justify-between text-amber-800 dark:text-amber-300 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Awaiting Payment</span>
            <div className="p-1.5 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 rounded-lg">
              <Lock size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-700 dark:text-amber-300">{tabCounts.payment_queue}</div>
          <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">Assignment locked until verified</p>
        </div>

        {/* Ready to Assign (Godown Head Queue) */}
        <div 
          onClick={() => setActiveTab('assign_queue')}
          className="bg-surface-card p-4.5 rounded-2xl border border-border shadow-2xs hover:border-primary-400 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Ready to Assign</span>
            <div className="p-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 rounded-lg">
              <UserCheck size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400">{tabCounts.assign_queue}</div>
          <p className="text-[11px] text-text-muted mt-1">Payment verified; pending floor staff</p>
        </div>

        {/* In Transit / Dispatched */}
        <div 
          onClick={() => setActiveTab('transit')}
          className="bg-surface-card p-4.5 rounded-2xl border border-border shadow-2xs hover:border-primary-400 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">In Transit</span>
            <div className="p-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-lg">
              <Truck size={16} />
            </div>
          </div>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{tabCounts.transit}</div>
          <p className="text-[11px] text-text-muted mt-1">Out for delivery with challan</p>
        </div>
      </div>

      {/* Financials & Workflow Pipeline Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Financial Overview Card */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-5 rounded-2xl text-white shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Order Value & Revenue Settlement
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

        {/* Workflow Pipeline Funnel Card */}
        <div className="lg:col-span-2 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <TrendingUp size={16} className="text-primary-600" />
                Dispatch Pipeline Status
              </h3>
              <span className="text-xs text-text-muted font-medium">
                {kpis.totalOrders} Active Orders
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Packaging */}
              <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800 rounded-xl">
                <div className="flex items-center justify-between text-blue-800 dark:text-blue-300 text-xs font-semibold">
                  <span>Packaging</span>
                  <Package size={14} />
                </div>
                <div className="text-xl font-black text-blue-900 dark:text-blue-200 mt-1.5">{kpis.preparingOrders}</div>
                <span className="text-[10px] text-blue-700 dark:text-blue-400">Floor allocation</span>
              </div>

              {/* Ready to Ship */}
              <div className="p-3 bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800 rounded-xl">
                <div className="flex items-center justify-between text-purple-800 dark:text-purple-300 text-xs font-semibold">
                  <span>Ready to Ship</span>
                  <Clock size={14} />
                </div>
                <div className="text-xl font-black text-purple-900 dark:text-purple-200 mt-1.5">{kpis.readyOrders}</div>
                <span className="text-[10px] text-purple-700 dark:text-purple-400">Challan issued</span>
              </div>

              {/* In Transit */}
              <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800 rounded-xl">
                <div className="flex items-center justify-between text-indigo-800 dark:text-indigo-300 text-xs font-semibold">
                  <span>In Transit</span>
                  <Truck size={14} />
                </div>
                <div className="text-xl font-black text-indigo-900 dark:text-indigo-200 mt-1.5">{kpis.dispatchedOrders}</div>
                <span className="text-[10px] text-indigo-700 dark:text-indigo-400">Stock auto-deducted</span>
              </div>

              {/* Delivered */}
              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800 rounded-xl">
                <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                  <span>Delivered</span>
                  <CheckCircle2 size={14} />
                </div>
                <div className="text-xl font-black text-emerald-900 dark:text-emerald-200 mt-1.5">{kpis.deliveredOrders}</div>
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400">Signed challan in</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border flex items-center justify-between">
            <span className="text-xs text-text-muted">
              Stock automatically deducts from office inventory when status moves to <b>In Transit / Dispatched</b>.
            </span>
            <Link to="/dispatch/orders" className="text-xs font-bold text-primary-600 hover:text-primary-700 flex items-center gap-1">
              Process Orders <ChevronRight size={14} />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Table with Functional Tabs & Low Stock Widget */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Orders Table with Functional Tabs (2 Cols) */}
        <div className="lg:col-span-2 bg-surface-card rounded-2xl border border-border shadow-2xs overflow-hidden flex flex-col">
          {/* Functional Navigation Tabs Bar */}
          <div className="p-3 border-b border-border bg-surface flex items-center gap-1 overflow-x-auto">
            {[
              { id: 'all', label: 'All Shipments', count: tabCounts.all },
              { id: 'payment_queue', label: 'Payment Queue', count: tabCounts.payment_queue, badgeClass: 'bg-amber-100 text-amber-800' },
              { id: 'assign_queue', label: 'Assignment Queue', count: tabCounts.assign_queue, badgeClass: 'bg-purple-100 text-purple-800' },
              { id: 'transit', label: 'In Transit', count: tabCounts.transit },
              { id: 'delivered', label: 'Delivered', count: tabCounts.delivered }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-surface-card text-text-primary shadow-2xs border border-border'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  tab.badgeClass || (activeTab === tab.id ? 'bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300' : 'bg-surface border border-border text-text-muted')
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="overflow-x-auto flex-1">
            {filteredOrders.length === 0 ? (
              <div className="p-10 text-center text-text-muted text-xs flex flex-col items-center gap-2">
                <Truck size={28} className="text-text-muted/60" />
                <p className="font-semibold text-text-primary">No orders in this view</p>
                <p className="text-text-muted">Orders meeting this tab's criteria will display here automatically.</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                  <tr>
                    <th className="px-4 py-3">Order / Quote</th>
                    <th className="px-4 py-3">Customer / Dealer</th>
                    <th className="px-4 py-3">Payment Gate</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredOrders.slice(0, 10).map((order: any) => (
                    <tr key={order.id} className="hover:bg-surface-hover/70 transition-all">
                      <td className="px-4 py-3">
                        <Link
                          to={`/dispatch/orders/${order.id}`}
                          className="font-bold text-text-primary hover:text-primary-600 hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        <div className="text-[11px] text-text-muted mt-0.5">
                          {order.quotationId ? (
                            <Link
                              to={`/sales/quotations/${order.quotationId}`}
                              className="text-primary-600 hover:underline inline-flex items-center gap-0.5"
                            >
                              Quote: {order.quotation?.quotationNumber || 'Open'}
                              <ExternalLink size={9} />
                            </Link>
                          ) : (
                            <span>Quote: {order.quotation?.quotationNumber || 'N/A'}</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-text-primary">
                          {order.quotation?.buyerName || order.dealer?.name || 'Customer'}
                        </div>
                        {order.dealer && (
                          <div className="text-[10.5px] mt-0.5">
                            <Link
                              to={`/sales/dealers/${order.dealer.id}`}
                              className="text-primary-600 hover:underline"
                            >
                              🤝 {order.dealer.name}
                            </Link>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {order.isPaymentVerified ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle size={10} /> Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <Lock size={10} /> Locked
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {getStatusBadge(order.status)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/dispatch/orders/${order.id}`}
                          className="px-2.5 py-1 text-xs font-semibold text-text-primary bg-surface hover:bg-surface-hover border border-border rounded-lg transition-all inline-flex items-center gap-1"
                        >
                          <Eye size={12} />
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="p-3 border-t border-border bg-surface flex items-center justify-between text-xs text-text-muted">
            <span>Showing top {Math.min(filteredOrders.length, 10)} of {filteredOrders.length} orders</span>
            <Link to="/dispatch/orders" className="font-semibold text-primary-600 hover:underline">
              View All Orders Table →
            </Link>
          </div>
        </div>

        {/* Low Stock Watchlist (1 Col) */}
        <div className="bg-surface-card rounded-2xl border border-border shadow-2xs flex flex-col justify-between overflow-hidden">
          <div>
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-500" />
                Low Stock Alert List
              </h3>
              <Link to="/dispatch/inventory?lowStock=true" className="text-xs font-bold text-primary-600 hover:underline">
                View All ({kpis.lowStockCount})
              </Link>
            </div>

            <div className="divide-y divide-border">
              {(!data?.lowStockItems || data.lowStockItems.length === 0) ? (
                <div className="p-8 text-center text-text-muted text-xs flex flex-col items-center gap-2">
                  <CheckCircle2 size={24} className="text-emerald-500" />
                  <span>All product inventory levels are healthy!</span>
                </div>
              ) : (
                data.lowStockItems.map((item: any) => (
                  <div key={item.id} className="p-3.5 flex items-center justify-between hover:bg-surface-hover transition-all">
                    <div>
                      <div className="font-bold text-text-primary text-xs truncate max-w-[180px]">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-text-muted mt-0.5">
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

          <div className="p-3.5 bg-surface border-t border-border text-center">
            <button
              onClick={() => navigate('/dispatch/inventory')}
              className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
