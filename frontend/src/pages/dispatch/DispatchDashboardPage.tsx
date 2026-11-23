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
  Eye,
  Building2,
  MapPin,
  Users,
  ArrowUpRight,
  ShieldCheck,
  ArrowLeft,
  Filter,
  Check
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
  const [teamUsers, setTeamUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOfficeId, setSelectedOfficeId] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'payment_queue' | 'assign_queue' | 'transit' | 'delivered' | 'balance_due'>('all');
  const [godownViewMode, setGodownViewMode] = useState<'cards' | 'table'>('cards');

  // Period Filter State
  const [timeframeFilter, setTimeframeFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  // Payment Verification Quick Modal State
  const [paymentModalOrder, setPaymentModalOrder] = useState<any | null>(null);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const fetchDashboard = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      const [dashRes, ordersRes, officesRes, teamRes] = await Promise.all([
        api.get('/dispatch/dashboard'),
        api.get('/dispatch/orders').catch(() => ({ data: [] })),
        api.get('/dispatch/offices').catch(() => ({ data: [] })),
        api.get('/dispatch/team-users').catch(() => ({ data: [] }))
      ]);

      setData(dashRes.data);
      setAllOrders(ordersRes.data || []);
      setOffices(officesRes.data || []);
      setTeamUsers(teamRes.data || []);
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

  // Determine timeframe label for KPI cards (matching CRM Sales Overview pattern)
  const timeframeLabel = useMemo(() => {
    if (dateFilter) return `on ${dateFilter}`;
    if (timeframeFilter === 'today') return 'Today';
    if (timeframeFilter === 'week' || timeframeFilter === '7day') return 'This Week';
    if (timeframeFilter === 'month') return 'This Month';
    if (startDateFilter && endDateFilter) return `${startDateFilter} to ${endDateFilter}`;
    return 'Total Network';
  }, [dateFilter, timeframeFilter, startDateFilter, endDateFilter]);

  // URL search params helper for deep links
  const buildOrdersQuery = (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams();
    if (selectedOfficeId) params.set('officeId', selectedOfficeId);
    if (timeframeFilter) params.set('timeframe', timeframeFilter);
    if (dateFilter) params.set('date', dateFilter);
    if (startDateFilter) params.set('startDate', startDateFilter);
    if (endDateFilter) params.set('endDate', endDateFilter);
    Object.entries(extra).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    return params.toString();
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
      if (activeTab === 'balance_due' && (!o.balanceDue || o.balanceDue <= 0)) return false;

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
        const matchOffice = o.dispatchOffice?.name?.toLowerCase().includes(q) || o.office?.name?.toLowerCase().includes(q);
        const matchStaff = o.assignedTo ? `${o.assignedTo.firstName} ${o.assignedTo.lastName}`.toLowerCase().includes(q) : false;
        if (!matchNum && !matchQuote && !matchBuyer && !matchDealer && !matchOffice && !matchStaff) return false;
      }

      return true;
    });
  }, [allOrders, selectedOfficeId, activeTab, dateFilter, timeframeFilter, startDateFilter, endDateFilter, searchTerm]);

  // Tab counts based on current godown & period filters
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
      balance_due: base.filter((o) => (o.balanceDue || 0) > 0).length,
    };
  }, [allOrders, selectedOfficeId]);

  // Orders added in selected period (for top counter)
  const periodOrdersCount = useMemo(() => {
    if (!timeframeFilter && !dateFilter && (!startDateFilter || !endDateFilter)) {
      return allOrders.length;
    }
    return allOrders.filter((o) => {
      const orderDateStr = o.createdAt || o.dispatchDate;
      if (!orderDateStr) return false;
      const itemDate = new Date(orderDateStr);
      const now = new Date();

      if (dateFilter) {
        return itemDate.toDateString() === new Date(dateFilter).toDateString();
      } else if (timeframeFilter === 'today') {
        return itemDate.toDateString() === now.toDateString();
      } else if (timeframeFilter === 'week' || timeframeFilter === '7day') {
        const weekAgo = new Date();
        weekAgo.setDate(now.getDate() - 7);
        return itemDate >= weekAgo;
      } else if (timeframeFilter === 'month') {
        const monthAgo = new Date();
        monthAgo.setMonth(now.getMonth() - 1);
        return itemDate >= monthAgo;
      } else if (startDateFilter && endDateFilter) {
        const start = new Date(startDateFilter);
        start.setHours(0, 0, 0, 0);
        const end = new Date(endDateFilter);
        end.setHours(23, 59, 59, 999);
        return itemDate >= start && itemDate <= end;
      }
      return true;
    }).length;
  }, [allOrders, timeframeFilter, dateFilter, startDateFilter, endDateFilter]);

  // Area / Godown-Wise Distribution Breakdown (matching Sales CRM territory pattern)
  const godownBreakdown = useMemo(() => {
    return offices.map((off) => {
      const offOrders = allOrders.filter(
        (o) => o.officeId === off.id || o.dispatchOffice?.id === off.id
      );

      const offUsers = teamUsers.filter(
        (u) => u.employee?.officeId === off.id || u.employee?.office?.id === off.id
      );

      const godownHead = offUsers.find(
        (u) => u.dispatchRole?.toUpperCase() === 'DISPATCH_HEAD' || u.dispatchRole?.toUpperCase() === 'HEAD'
      );

      const coordinator = offUsers.find(
        (u) => u.dispatchRole?.toUpperCase() === 'DISPATCH_COORDINATOR' || u.dispatchRole?.toUpperCase() === 'COORDINATOR'
      );

      const totalValue = offOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
      const collected = offOrders.reduce((sum, o) => sum + (o.totalPaid || 0), 0);
      const balanceDue = offOrders.reduce((sum, o) => sum + (o.balanceDue || 0), 0);

      return {
        id: off.id,
        name: off.name,
        code: off.code,
        city: off.city,
        state: off.state || off.stateName,
        godownAddress: off.godownAddress || off.address,
        totalOrders: offOrders.length,
        awaitingPayment: offOrders.filter((o) => !o.isPaymentVerified).length,
        readyToAssign: offOrders.filter((o) => o.isPaymentVerified && !o.assignedToId).length,
        preparing: offOrders.filter((o) => o.status === 'PREPARING').length,
        inTransit: offOrders.filter((o) => o.status === 'DISPATCHED').length,
        delivered: offOrders.filter((o) => o.status === 'DELIVERED').length,
        totalValue,
        collected,
        balanceDue,
        staffCount: offUsers.length,
        headName: godownHead ? `${godownHead.firstName} ${godownHead.lastName}` : null,
        coordinatorName: coordinator ? `${coordinator.firstName} ${coordinator.lastName}` : null,
        isSelected: selectedOfficeId === off.id
      };
    });
  }, [offices, allOrders, teamUsers, selectedOfficeId]);

  // Selected Office Object
  const selectedOfficeObj = useMemo(() => {
    if (!selectedOfficeId) return null;
    return godownBreakdown.find((g) => g.id === selectedOfficeId) || null;
  }, [godownBreakdown, selectedOfficeId]);

  // Handle Verify Payment Action
  const handleVerifyPayment = async () => {
    if (!paymentModalOrder) return;
    try {
      setVerifyingPayment(true);
      await api.put(`/dispatch/orders/${paymentModalOrder.id}/verify-payment`, {
        notes: paymentNotes
      });
      setPaymentModalOrder(null);
      setPaymentNotes('');
      await fetchDashboard(true);
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to verify payment');
    } finally {
      setVerifyingPayment(false);
    }
  };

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

  const hasActiveFilters = Boolean(
    selectedOfficeId || 
    activeTab !== 'all' || 
    timeframeFilter || 
    dateFilter || 
    startDateFilter || 
    endDateFilter || 
    searchTerm.trim()
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* ─── Executive Header & Actions ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 rounded-xl border border-primary-100 dark:border-primary-800">
              <Truck size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">Dispatch & Logistics Control Tower</h1>
              <p className="text-xs text-text-muted mt-0.5">
                Area-wise godown fulfillment, payment verification gate, staff assignment queue, and live inventory.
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

      {/* ─── Command Filter Bar (Godown Selector + Period Selector + Search) ─── */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap">
          {/* Godown Searchable Dropdown */}
          <div className="w-64">
            <SearchableDropdown
              options={[
                { value: '', label: 'All Godowns & Areas (Overview)' },
                ...offices.map((off) => ({
                  value: off.id,
                  label: `${off.name} (${off.city || off.stateName || 'Godown'})`,
                }))
              ]}
              value={selectedOfficeId}
              onChange={setSelectedOfficeId}
              placeholder="All Godowns & Areas"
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
            placeholder="Search order #, quote #, buyer, dealer, staff..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-hidden"
          />
          <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2.5 text-text-muted hover:text-text-primary cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ─── Active Filter Pills (Dismissible) ─── */}
      {hasActiveFilters && (
        <div className="flex items-center gap-2 flex-wrap text-xs bg-surface-card p-3 rounded-xl border border-border animate-in fade-in duration-100">
          <span className="font-semibold text-text-muted flex items-center gap-1">
            <Filter size={12} /> Active Filters:
          </span>

          {selectedOfficeObj && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-semibold">
              <Building2 size={12} />
              Godown: {selectedOfficeObj.name}
              <button
                onClick={() => setSelectedOfficeId('')}
                className="hover:text-indigo-900 cursor-pointer ml-0.5"
                title="Clear godown filter"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {activeTab !== 'all' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
              Queue: {
                activeTab === 'payment_queue' ? 'Payment Locked' :
                activeTab === 'assign_queue' ? 'Ready to Assign' :
                activeTab === 'transit' ? 'In Transit' :
                activeTab === 'delivered' ? 'Delivered' : 'Balance Due'
              }
              <button
                onClick={() => setActiveTab('all')}
                className="hover:text-amber-900 cursor-pointer ml-0.5"
                title="Reset queue tab"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {(timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-semibold">
              <Clock size={12} />
              Period: {timeframeLabel}
              <button
                onClick={() => {
                  setTimeframeFilter('');
                  setDateFilter('');
                  setStartDateFilter('');
                  setEndDateFilter('');
                }}
                className="hover:text-blue-900 cursor-pointer ml-0.5"
                title="Clear date filter"
              >
                <X size={12} />
              </button>
            </span>
          )}

          {searchTerm.trim() && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-text-primary border border-border font-semibold">
              Search: "{searchTerm}"
              <button
                onClick={() => setSearchTerm('')}
                className="hover:text-text-primary cursor-pointer ml-0.5"
              >
                <X size={12} />
              </button>
            </span>
          )}

          <button
            onClick={() => {
              setSelectedOfficeId('');
              setActiveTab('all');
              setTimeframeFilter('');
              setDateFilter('');
              setStartDateFilter('');
              setEndDateFilter('');
              setSearchTerm('');
            }}
            className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer ml-auto"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* ─── Primary Interactive KPI Cards (Clickable: Period vs Total Network, matching Sales CRM) ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* 1. Total Finalized Orders Card */}
        <div className={`rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${
          activeTab === 'all' && !selectedOfficeId
            ? 'bg-surface-card border-blue-400 dark:border-blue-600 shadow-md ring-1 ring-blue-400'
            : 'bg-surface-card border-border hover:border-blue-300 hover:shadow-xs'
        }`}>
          {/* Top Counter: In Period */}
          <Link
            to={`/dispatch/orders?${buildOrdersQuery()}`}
            className="p-4 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-colors block group cursor-pointer"
            title={`View orders in ${timeframeLabel}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-secondary group-hover:text-blue-600 transition-colors">
                Total Finalized Orders
              </span>
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-text-primary group-hover:text-blue-600 transition-colors">
                  {periodOrdersCount}
                </span>
                <span className="text-[11px] font-bold text-blue-600 ml-1.5">
                  {timeframeLabel}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-blue-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Open <ArrowUpRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </Link>

          {/* Bottom Counter: Total Network All-Time (Navigates to all orders without timeframe filter) */}
          <Link
            to={selectedOfficeId ? `/dispatch/orders?officeId=${selectedOfficeId}` : "/dispatch/orders"}
            className="px-4 py-2.5 bg-surface hover:bg-blue-100/60 dark:hover:bg-blue-950/40 border-t border-border flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="Open all orders in orders manager"
          >
            <span className="text-text-muted font-medium group-hover:text-blue-900">Total in System:</span>
            <span className="font-extrabold text-text-primary group-hover:text-blue-700 flex items-center gap-1">
              {allOrders.length} orders
              <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </Link>
        </div>

        {/* 2. Awaiting Payment Verification (Locked Gate) */}
        <div className={`rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${
          activeTab === 'payment_queue'
            ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600 shadow-md ring-1 ring-amber-400'
            : tabCounts.payment_queue > 0
              ? 'bg-surface-card border-amber-300 dark:border-amber-800 hover:border-amber-400 hover:shadow-xs'
              : 'bg-surface-card border-border hover:border-amber-300'
        }`}>
          {/* Top Counter: Click sets activeTab to payment_queue */}
          <div
            onClick={() => setActiveTab('payment_queue')}
            className="p-4 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 transition-colors block group cursor-pointer"
            title="Filter table below to orders awaiting payment verification"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400 group-hover:text-amber-800 transition-colors flex items-center gap-1">
                <Lock size={12} /> Awaiting Payment Gate
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-amber-700 dark:text-amber-300 group-hover:text-amber-800 transition-colors">
                  {tabCounts.payment_queue}
                </span>
                <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 ml-1.5">
                  Locked
                </span>
              </div>
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center group-hover:translate-x-0.5 transition-transform">
                Filter Below <ChevronRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>

          {/* Bottom Counter: Deep Link to Orders Page */}
          <Link
            to={`/dispatch/orders?${buildOrdersQuery({ paymentVerified: 'false' })}`}
            className="px-4 py-2.5 bg-amber-50/40 dark:bg-amber-950/30 hover:bg-amber-100/70 border-t border-amber-200/60 dark:border-amber-800 flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="Open all unverified orders in orders manager"
          >
            <span className="text-amber-800 dark:text-amber-300 font-medium">Assignment locked</span>
            <span className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1">
              Verify Queue <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </Link>
        </div>

        {/* 3. Ready to Assign (Godown Head Queue) */}
        <div className={`rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${
          activeTab === 'assign_queue'
            ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-400 dark:border-purple-600 shadow-md ring-1 ring-purple-400'
            : 'bg-surface-card border-border hover:border-purple-300 hover:shadow-xs'
        }`}>
          {/* Top Counter */}
          <div
            onClick={() => setActiveTab('assign_queue')}
            className="p-4 hover:bg-purple-50/50 dark:hover:bg-purple-950/20 transition-colors block group cursor-pointer"
            title="Filter table below to orders ready for godown head assignment"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-secondary group-hover:text-purple-600 transition-colors flex items-center gap-1">
                <UserCheck size={12} /> Ready to Assign
              </span>
              <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-purple-700 dark:text-purple-300 group-hover:text-purple-800 transition-colors">
                  {tabCounts.assign_queue}
                </span>
                <span className="text-[11px] font-bold text-purple-600 ml-1.5">
                  Payment Verified
                </span>
              </div>
              <span className="text-[11px] font-semibold text-purple-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Filter Below <ChevronRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>

          {/* Bottom Counter */}
          <Link
            to={`/dispatch/orders?${buildOrdersQuery({ assigned: 'false', paymentVerified: 'true' })}`}
            className="px-4 py-2.5 bg-surface hover:bg-purple-100/60 dark:hover:bg-purple-950/40 border-t border-border flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="Open verified unassigned orders"
          >
            <span className="text-text-muted font-medium group-hover:text-purple-900">Godown Head Queue</span>
            <span className="font-extrabold text-purple-700 dark:text-purple-300 flex items-center gap-1">
              Assign Staff <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </Link>
        </div>

        {/* 4. In Transit / Active Road Dispatches */}
        <div className={`rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${
          activeTab === 'transit'
            ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-600 shadow-md ring-1 ring-indigo-400'
            : 'bg-surface-card border-border hover:border-indigo-300 hover:shadow-xs'
        }`}>
          {/* Top Counter */}
          <div
            onClick={() => setActiveTab('transit')}
            className="p-4 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 transition-colors block group cursor-pointer"
            title="Filter table below to active in-transit shipments"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-secondary group-hover:text-indigo-600 transition-colors flex items-center gap-1">
                <Truck size={12} /> In Transit (Active)
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-black text-indigo-700 dark:text-indigo-300 group-hover:text-indigo-800 transition-colors">
                  {tabCounts.transit}
                </span>
                <span className="text-[11px] font-bold text-indigo-600 ml-1.5">
                  Shipments on Road
                </span>
              </div>
              <span className="text-[11px] font-semibold text-indigo-600 flex items-center group-hover:translate-x-0.5 transition-transform">
                Filter Below <ChevronRight className="w-3 h-3 ml-0.5" />
              </span>
            </div>
          </div>

          {/* Bottom Counter */}
          <Link
            to={`/dispatch/orders?${buildOrdersQuery({ status: 'DISPATCHED' })}`}
            className="px-4 py-2.5 bg-surface hover:bg-indigo-100/60 dark:hover:bg-indigo-950/40 border-t border-border flex items-center justify-between text-[11px] transition-colors group cursor-pointer"
            title="Open in-transit shipments with challans"
          >
            <span className="text-text-muted font-medium group-hover:text-indigo-900">Stock Deducted</span>
            <span className="font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
              Challans <ArrowUpRight className="w-3 h-3 ml-0.5" />
            </span>
          </Link>
        </div>
      </div>

      {/* ─── Financials, Workflow Funnel, and Inventory Alert Row ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Financial Settlement Card (Interactive) */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-5 rounded-2xl text-white shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <IndianRupee size={14} className="text-amber-400" />
                Revenue & Settlement
              </span>
              <button
                onClick={() => setActiveTab('balance_due')}
                className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 hover:underline cursor-pointer flex items-center gap-1"
                title="Filter table below to orders with outstanding balance"
              >
                <span>Filter Pending</span>
                <ChevronRight size={12} />
              </button>
            </div>

            <div className="mb-4">
              <div className="text-xs text-slate-400">Total Quotation Value</div>
              <div className="text-2xl font-black tracking-tight text-white mt-0.5">
                {formatCurrency(kpis.totalOrderValue)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <div 
                onClick={() => setActiveTab('all')}
                className="hover:bg-white/5 p-2 rounded-xl transition-colors cursor-pointer"
                title="Click to view all paid orders"
              >
                <span className="text-[11px] text-emerald-400 font-semibold block">Collected</span>
                <span className="text-sm font-bold text-emerald-300">
                  {formatCurrency(kpis.totalPaymentsCollected)}
                </span>
              </div>
              <div 
                onClick={() => setActiveTab('balance_due')}
                className="hover:bg-white/5 p-2 rounded-xl transition-colors cursor-pointer"
                title="Click to filter orders with outstanding balance"
              >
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

        {/* Workflow Pipeline Funnel Card (Interactive Clickable Stages) */}
        <div className="lg:col-span-2 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <TrendingUp size={16} className="text-primary-600" />
                Dispatch Pipeline Stages (Click any stage to filter)
              </h3>
              <span className="text-xs text-text-muted font-medium">
                {kpis.totalOrders} Active Orders
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Packaging / Floor Allocation */}
              <Link
                to={`/dispatch/orders?${buildOrdersQuery({ status: 'PREPARING' })}`}
                className="p-3 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 border border-blue-200/80 dark:border-blue-800 rounded-xl transition-all block group cursor-pointer"
                title="Click to view packaging orders"
              >
                <div className="flex items-center justify-between text-blue-800 dark:text-blue-300 text-xs font-semibold">
                  <span>Packaging</span>
                  <Package size={14} className="group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-xl font-black text-blue-900 dark:text-blue-200 mt-1.5">{kpis.preparingOrders}</div>
                <span className="text-[10px] text-blue-700 dark:text-blue-400 flex items-center justify-between">
                  <span>Floor allocation</span>
                  <ArrowUpRight size={10} />
                </span>
              </Link>

              {/* Ready to Ship */}
              <Link
                to={`/dispatch/orders?${buildOrdersQuery({ status: 'READY_FOR_DISPATCH' })}`}
                className="p-3 bg-purple-50/70 dark:bg-purple-950/30 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 border border-purple-200/80 dark:border-purple-800 rounded-xl transition-all block group cursor-pointer"
                title="Click to view ready to ship orders"
              >
                <div className="flex items-center justify-between text-purple-800 dark:text-purple-300 text-xs font-semibold">
                  <span>Ready to Ship</span>
                  <Clock size={14} className="group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-xl font-black text-purple-900 dark:text-purple-200 mt-1.5">{kpis.readyOrders}</div>
                <span className="text-[10px] text-purple-700 dark:text-purple-400 flex items-center justify-between">
                  <span>Challan issued</span>
                  <ArrowUpRight size={10} />
                </span>
              </Link>

              {/* In Transit */}
              <Link
                to={`/dispatch/orders?${buildOrdersQuery({ status: 'DISPATCHED' })}`}
                className="p-3 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/40 border border-indigo-200/80 dark:border-indigo-800 rounded-xl transition-all block group cursor-pointer"
                title="Click to view orders in transit"
              >
                <div className="flex items-center justify-between text-indigo-800 dark:text-indigo-300 text-xs font-semibold">
                  <span>In Transit</span>
                  <Truck size={14} className="group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-xl font-black text-indigo-900 dark:text-indigo-200 mt-1.5">{kpis.dispatchedOrders}</div>
                <span className="text-[10px] text-indigo-700 dark:text-indigo-400 flex items-center justify-between">
                  <span>Stock auto-deducted</span>
                  <ArrowUpRight size={10} />
                </span>
              </Link>

              {/* Delivered */}
              <Link
                to={`/dispatch/orders?${buildOrdersQuery({ status: 'DELIVERED' })}`}
                className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-800 rounded-xl transition-all block group cursor-pointer"
                title="Click to view delivered orders"
              >
                <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                  <span>Delivered</span>
                  <CheckCircle2 size={14} className="group-hover:scale-110 transition-transform" />
                </div>
                <div className="text-xl font-black text-emerald-900 dark:text-emerald-200 mt-1.5">{kpis.deliveredOrders}</div>
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center justify-between">
                  <span>Signed challan</span>
                  <ArrowUpRight size={10} />
                </span>
              </Link>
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

      {/* ─── Area & Godown-Wise Fulfillment Grid (EXACT CRM SALES PATTERN) ─── */}
      <div className="bg-surface-card rounded-2xl border border-border shadow-2xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
          <div>
            <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
              <Building2 className="w-5 h-5 text-indigo-600" />
              Area & Godown Fulfillment Distribution
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Click any Godown card to focus and filter the entire dashboard by that specific office/warehouse.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {selectedOfficeId && (
              <button
                type="button"
                onClick={() => setSelectedOfficeId('')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-surface hover:bg-surface-hover border border-border rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Show All Godowns</span>
              </button>
            )}

            <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-border">
              <button
                type="button"
                onClick={() => setGodownViewMode('cards')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  godownViewMode === 'cards'
                    ? 'bg-surface-card text-text-primary shadow-2xs border border-border'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Cards View
              </button>
              <button
                type="button"
                onClick={() => setGodownViewMode('table')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  godownViewMode === 'table'
                    ? 'bg-surface-card text-text-primary shadow-2xs border border-border'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Table View
              </button>
            </div>
          </div>
        </div>

        {/* Selected Godown Active Banner */}
        {selectedOfficeObj && (
          <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
                <Check size={14} />
              </div>
              <div>
                <span className="text-indigo-950 dark:text-indigo-200 font-bold block text-sm">
                  Active Area Focus: {selectedOfficeObj.name} ({selectedOfficeObj.city || selectedOfficeObj.state})
                </span>
                <span className="text-indigo-700 dark:text-indigo-300 text-[11px]">
                  All metrics, pipeline counts, and shipment tables below are currently filtered for this godown.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to={`/dispatch/orders?officeId=${selectedOfficeObj.id}`}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1 transition-colors"
              >
                <span>Open All {selectedOfficeObj.name} Orders</span>
                <ArrowUpRight size={13} />
              </Link>
              <button
                onClick={() => setSelectedOfficeId('')}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-surface border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold text-xs hover:bg-indigo-50 cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          </div>
        )}

        {/* Cards Mode */}
        {godownViewMode === 'cards' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {godownBreakdown.map((g) => {
              const isSelected = selectedOfficeId === g.id;

              return (
                <div
                  key={g.id}
                  className={`rounded-2xl border transition-all p-4.5 flex flex-col justify-between ${
                    isSelected
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-500 shadow-md ring-2 ring-indigo-400'
                      : 'bg-surface hover:bg-surface-hover/70 border-border hover:border-indigo-300 hover:shadow-xs'
                  }`}
                >
                  <div>
                    {/* Header with Title & Click Toggle */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-text-primary hover:text-indigo-600 transition-colors">
                            {g.name}
                          </h3>
                          {isSelected && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-600 text-white">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                          <MapPin size={11} className="text-text-muted flex-shrink-0" />
                          <span className="truncate">{g.city ? `${g.city}, ` : ''}{g.state || 'Main Hub'}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedOfficeId(isSelected ? '' : g.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                            : 'bg-surface-card hover:bg-indigo-50 text-indigo-600 border border-border hover:border-indigo-200'
                        }`}
                      >
                        {isSelected ? 'Clear Focus' : 'Focus Area'}
                      </button>
                    </div>

                    {/* Godown In-Charge Staff Chips */}
                    <div className="flex items-center gap-2 mb-3.5 flex-wrap text-[11px]">
                      {g.headName ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-semibold">
                          <UserCheck size={11} /> Head: {g.headName}
                        </span>
                      ) : (
                        <span className="text-text-muted">Head: Unassigned</span>
                      )}

                      {g.coordinatorName && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
                          <ShieldCheck size={11} /> Coord: {g.coordinatorName}
                        </span>
                      )}
                    </div>

                    {/* Clickable 4-Stage Mini Grid */}
                    <div className="grid grid-cols-4 gap-1.5 py-2.5 px-3 bg-surface-card rounded-xl border border-border text-center mb-3">
                      <div 
                        onClick={() => {
                          setSelectedOfficeId(g.id);
                          setActiveTab('all');
                        }}
                        className="hover:bg-surface rounded-lg p-1 transition-colors cursor-pointer"
                        title="Filter dashboard to all orders in this godown"
                      >
                        <span className="text-[10px] text-text-muted font-bold block">Orders</span>
                        <span className="text-sm font-black text-text-primary">{g.totalOrders}</span>
                      </div>

                      <div 
                        onClick={() => {
                          setSelectedOfficeId(g.id);
                          setActiveTab('payment_queue');
                        }}
                        className="hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg p-1 transition-colors cursor-pointer"
                        title="Filter dashboard to payment locked orders in this godown"
                      >
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold block">Locked</span>
                        <span className="text-sm font-black text-amber-700 dark:text-amber-300">{g.awaitingPayment}</span>
                      </div>

                      <div 
                        onClick={() => {
                          setSelectedOfficeId(g.id);
                          setActiveTab('assign_queue');
                        }}
                        className="hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg p-1 transition-colors cursor-pointer"
                        title="Filter dashboard to ready to assign orders in this godown"
                      >
                        <span className="text-[10px] text-purple-700 dark:text-purple-400 font-bold block">Ready</span>
                        <span className="text-sm font-black text-purple-700 dark:text-purple-300">{g.readyToAssign}</span>
                      </div>

                      <div 
                        onClick={() => {
                          setSelectedOfficeId(g.id);
                          setActiveTab('transit');
                        }}
                        className="hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg p-1 transition-colors cursor-pointer"
                        title="Filter dashboard to in-transit orders in this godown"
                      >
                        <span className="text-[10px] text-indigo-700 dark:text-indigo-400 font-bold block">Transit</span>
                        <span className="text-sm font-black text-indigo-700 dark:text-indigo-300">{g.inTransit}</span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Footer with Revenue & Deep-Link */}
                  <div className="pt-2.5 border-t border-border flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-text-muted block">Total Order Value</span>
                      <span className="font-extrabold text-text-primary">{formatCurrency(g.totalValue)}</span>
                    </div>

                    <Link
                      to={`/dispatch/orders?officeId=${g.id}`}
                      className="font-bold text-primary-600 hover:text-primary-700 flex items-center gap-0.5 text-xs hover:underline"
                    >
                      <span>View Orders</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Table Mode */}
        {godownViewMode === 'table' && (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                <tr>
                  <th className="px-4 py-3">Godown / Office Area</th>
                  <th className="px-4 py-3">In-Charge Staff</th>
                  <th className="px-4 py-3 text-center">Total Orders</th>
                  <th className="px-4 py-3 text-center">Locked Payment</th>
                  <th className="px-4 py-3 text-center">Ready to Assign</th>
                  <th className="px-4 py-3 text-center">In Transit</th>
                  <th className="px-4 py-3 text-center">Delivered</th>
                  <th className="px-4 py-3 text-right">Total Revenue</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {godownBreakdown.map((g) => {
                  const isSelected = selectedOfficeId === g.id;
                  return (
                    <tr 
                      key={g.id}
                      className={`hover:bg-surface-hover/70 transition-all ${
                        isSelected ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-text-primary flex items-center gap-1.5">
                          <Building2 size={13} className="text-indigo-600" />
                          <span>{g.name}</span>
                          {isSelected && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-indigo-600 text-white">
                              Active Focus
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-text-muted mt-0.5">
                          {g.city ? `${g.city}, ` : ''}{g.state || 'Main Hub'}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {g.headName ? (
                          <div className="font-semibold text-text-primary">
                            Head: {g.headName}
                          </div>
                        ) : (
                          <span className="text-text-muted">Unassigned</span>
                        )}
                        {g.coordinatorName && (
                          <div className="text-[10.5px] text-amber-700 dark:text-amber-400 mt-0.5">
                            Coord: {g.coordinatorName}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center font-bold text-text-primary">
                        {g.totalOrders}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {g.awaitingPayment > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200">
                            {g.awaitingPayment}
                          </span>
                        ) : (
                          <span className="text-text-muted">0</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {g.readyToAssign > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200">
                            {g.readyToAssign}
                          </span>
                        ) : (
                          <span className="text-text-muted">0</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center font-bold text-indigo-600">
                        {g.inTransit}
                      </td>

                      <td className="px-4 py-3 text-center font-bold text-emerald-600">
                        {g.delivered}
                      </td>

                      <td className="px-4 py-3 text-right font-black text-text-primary">
                        {formatCurrency(g.totalValue)}
                      </td>

                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedOfficeId(isSelected ? '' : g.id)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-surface hover:bg-surface-hover text-text-secondary border border-border'
                          }`}
                        >
                          {isSelected ? 'Clear Focus' : 'Focus'}
                        </button>
                        <Link
                          to={`/dispatch/orders?officeId=${g.id}`}
                          className="px-2.5 py-1 text-xs font-semibold text-primary-600 hover:text-primary-700 hover:underline inline-flex items-center gap-0.5"
                        >
                          <span>Open</span>
                          <ArrowUpRight size={11} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Main Actionable Orders Table with Functional Tabs & Low Stock Watchlist ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Orders Table with Functional Tabs (2 Cols) */}
        <div className="lg:col-span-2 bg-surface-card rounded-2xl border border-border shadow-2xs overflow-hidden flex flex-col">
          {/* Functional Navigation Tabs Bar */}
          <div className="p-3 border-b border-border bg-surface flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: 'All Shipments', count: tabCounts.all },
                { id: 'payment_queue', label: 'Payment Queue', count: tabCounts.payment_queue, badgeClass: 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300' },
                { id: 'assign_queue', label: 'Assignment Queue', count: tabCounts.assign_queue, badgeClass: 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300' },
                { id: 'transit', label: 'In Transit', count: tabCounts.transit, badgeClass: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300' },
                { id: 'delivered', label: 'Delivered', count: tabCounts.delivered, badgeClass: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300' },
                { id: 'balance_due', label: 'Balance Due', count: tabCounts.balance_due, badgeClass: 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-surface-card text-text-primary shadow-2xs border border-border font-bold'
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

            <Link
              to={`/dispatch/orders?${buildOrdersQuery()}`}
              className="text-xs font-bold text-primary-600 hover:text-primary-700 flex items-center gap-1 whitespace-nowrap flex-shrink-0 hover:underline"
            >
              <span>Full Orders View</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            {filteredOrders.length === 0 ? (
              <div className="p-12 text-center text-text-muted text-xs flex flex-col items-center gap-2">
                <Truck size={32} className="text-text-muted/60" />
                <p className="font-semibold text-text-primary text-sm">No orders matching this view</p>
                <p className="text-text-muted">
                  {selectedOfficeId ? 'Try resetting the Godown filter or changing the queue tab.' : 'Orders meeting this criteria will appear here in real-time.'}
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={() => {
                      setSelectedOfficeId('');
                      setActiveTab('all');
                      setSearchTerm('');
                    }}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-surface border border-border text-text-primary font-semibold text-xs hover:bg-surface-hover cursor-pointer"
                  >
                    Clear Active Filters
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                  <tr>
                    <th className="px-4 py-3">Order / Date</th>
                    <th className="px-4 py-3">Quotation Ref</th>
                    <th className="px-4 py-3">Customer / Dealer</th>
                    <th className="px-4 py-3">Godown / Area</th>
                    <th className="px-4 py-3">Assigned Staff</th>
                    <th className="px-4 py-3">Payment Gate</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Value</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredOrders.slice(0, 15).map((order: any) => {
                    const officeName = order.dispatchOffice?.name || order.office?.name || 'Main Godown';
                    const officeId = order.officeId || order.dispatchOffice?.id;
                    const isUnverified = !order.isPaymentVerified;

                    return (
                      <tr key={order.id} className="hover:bg-surface-hover/70 transition-all">
                        {/* 1. Order Number & Date */}
                        <td className="px-4 py-3">
                          <Link
                            to={`/dispatch/orders/${order.id}`}
                            className="font-bold text-text-primary hover:text-primary-600 hover:underline flex items-center gap-1"
                            title="Open Dispatch Order details"
                          >
                            <span>{order.orderNumber}</span>
                            <ExternalLink size={10} className="text-text-muted" />
                          </Link>
                          <div className="text-[10.5px] text-text-muted mt-0.5">
                            {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : 'N/A'}
                          </div>
                          {order.deliveryChallanNumber && (
                            <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">
                              DC: {order.deliveryChallanNumber}
                            </div>
                          )}
                        </td>

                        {/* 2. Quotation Cross-Reference (Deep Link) */}
                        <td className="px-4 py-3">
                          {order.quotationId ? (
                            <Link
                              to={`/sales/quotations/${order.quotationId}`}
                              className="font-bold text-primary-600 hover:underline inline-flex items-center gap-1"
                              title="Open Quotation in Sales CRM"
                            >
                              <span>{order.quotation?.quotationNumber || 'Quote'}</span>
                              <ExternalLink size={10} />
                            </Link>
                          ) : (
                            <span className="text-text-muted">Direct Order</span>
                          )}
                        </td>

                        {/* 3. Dealer / Customer Partner */}
                        <td className="px-4 py-3">
                          {order.dealer ? (
                            <div>
                              <Link
                                to={`/sales/dealers/${order.dealer.id}`}
                                className="font-semibold text-text-primary hover:text-primary-600 hover:underline flex items-center gap-1"
                                title="Open Dealer Profile in Sales CRM"
                              >
                                <span>🤝 {order.dealer.name}</span>
                              </Link>
                              <div className="text-[10.5px] text-text-muted mt-0.5">
                                {order.dealer.city || order.dealer.district || order.dealer.phone || 'Dealer Partner'}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="font-semibold text-text-primary">
                                {order.quotation?.buyerName || 'Customer'}
                              </div>
                              <div className="text-[10.5px] text-text-muted mt-0.5">
                                {order.quotation?.buyerAddress ? `${order.quotation.buyerAddress.slice(0, 24)}...` : 'Direct Customer'}
                              </div>
                            </div>
                          )}
                        </td>

                        {/* 4. Godown / Office Badge (Clickable to Filter by Godown) */}
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedOfficeId(officeId || '')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-surface hover:bg-indigo-50 border border-border hover:border-indigo-200 text-text-secondary hover:text-indigo-700 transition-colors cursor-pointer"
                            title={`Filter dashboard by ${officeName}`}
                          >
                            <Building2 size={11} className="text-indigo-600" />
                            <span className="truncate max-w-[110px]">{officeName}</span>
                          </button>
                        </td>

                        {/* 5. Assigned Staff */}
                        <td className="px-4 py-3">
                          {order.assignedTo ? (
                            <div>
                              <span className="font-semibold text-text-primary block">
                                {order.assignedTo.firstName} {order.assignedTo.lastName}
                              </span>
                              <span className="text-[10px] text-text-muted font-medium">
                                {order.assignedTo.dispatchRole || 'Floor Staff'}
                              </span>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80">
                              Unassigned
                            </span>
                          )}
                        </td>

                        {/* 6. Payment Gate Status */}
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

                        {/* 7. Dispatch Status */}
                        <td className="px-4 py-3">
                          {getStatusBadge(order.status)}
                        </td>

                        {/* 8. Value */}
                        <td className="px-4 py-3 text-right">
                          <span className="font-bold text-text-primary block">
                            {formatCurrency(order.grandTotal)}
                          </span>
                          {(order.balanceDue || 0) > 0 && (
                            <span className="text-[10px] text-amber-600 font-bold block">
                              Due: {formatCurrency(order.balanceDue)}
                            </span>
                          )}
                        </td>

                        {/* 9. Action Buttons */}
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          {isUnverified && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModalOrder(order);
                                setPaymentNotes('');
                              }}
                              className="px-2 py-1 text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                              title="Verify Payment Gate"
                            >
                              <ShieldCheck size={11} />
                              Verify
                            </button>
                          )}

                          <Link
                            to={`/dispatch/orders/${order.id}`}
                            className="px-2.5 py-1 text-xs font-semibold text-text-primary bg-surface hover:bg-surface-hover border border-border rounded-lg transition-all inline-flex items-center gap-1"
                          >
                            <Eye size={12} />
                            View
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="p-3 border-t border-border bg-surface flex items-center justify-between text-xs text-text-muted">
            <span>Showing top {Math.min(filteredOrders.length, 15)} of {filteredOrders.length} orders</span>
            <Link to={`/dispatch/orders?${buildOrdersQuery()}`} className="font-semibold text-primary-600 hover:underline flex items-center gap-1">
              View All Orders Table <ChevronRight size={14} />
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
                  <span className="font-semibold text-text-primary">All stock levels healthy!</span>
                  <p className="text-text-muted">No items are currently below minimum safety thresholds.</p>
                </div>
              ) : (
                data.lowStockItems.map((item: any) => (
                  <Link
                    key={item.id}
                    to={`/dispatch/inventory?search=${encodeURIComponent(item.name)}`}
                    className="p-3.5 flex items-center justify-between hover:bg-surface-hover transition-all block group"
                    title="Click to view item ledger in Inventory"
                  >
                    <div>
                      <div className="font-bold text-text-primary text-xs truncate max-w-[180px] group-hover:text-primary-600 transition-colors">
                        {item.name}
                      </div>
                      <div className="text-[10px] text-text-muted mt-0.5">
                        Min Threshold: {item.minStockLevel || 0} {item.unit || 'units'}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-black ${
                        item.stockQuantity <= 0 
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200' 
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200'
                      }`}>
                        {item.stockQuantity} {item.unit || 'units'}
                      </span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="p-3.5 bg-surface border-t border-border space-y-2">
            <button
              onClick={() => navigate('/dispatch/inventory')}
              className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Boxes size={14} />
              Open Stock In / Inward Ledger
            </button>
            <button
              onClick={() => navigate('/dispatch/inventory?tab=audit')}
              className="w-full py-2 bg-surface hover:bg-surface-hover border border-border text-text-primary rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck size={14} className="text-indigo-600" />
              Daily Physical Inventory Audit
            </button>
          </div>
        </div>
      </div>

      {/* ─── Quick Payment Verification Modal ─── */}
      {paymentModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-surface-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-text-primary">Verify Order Payment</h3>
                  <p className="text-xs text-text-muted">Order #{paymentModalOrder.orderNumber}</p>
                </div>
              </div>
              <button
                onClick={() => setPaymentModalOrder(null)}
                className="text-text-muted hover:text-text-primary cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-surface rounded-xl border border-border space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-text-muted">Buyer / Customer:</span>
                  <span className="font-bold text-text-primary">
                    {paymentModalOrder.quotation?.buyerName || paymentModalOrder.dealer?.name || 'Customer'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Total Order Value:</span>
                  <span className="font-black text-text-primary">{formatCurrency(paymentModalOrder.grandTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Collected so far:</span>
                  <span className="font-bold text-emerald-600">{formatCurrency(paymentModalOrder.totalPaid)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Balance Due:</span>
                  <span className="font-bold text-amber-600">{formatCurrency(paymentModalOrder.balanceDue)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">
                  Verification Note / Transaction Reference (Optional)
                </label>
                <textarea
                  rows={3}
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="e.g. 50% advance received via NEFT #98765; approved for godown dispatch."
                  className="w-full p-2.5 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-hidden"
                />
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-800 dark:text-amber-300 text-[11px]">
                Approving this payment unlocks the order in the Godown Head queue for floor staff assignment and packaging.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-xl transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleVerifyPayment}
                disabled={verifyingPayment}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle size={14} />
                <span>{verifyingPayment ? 'Verifying...' : 'Confirm Payment & Unlock'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
