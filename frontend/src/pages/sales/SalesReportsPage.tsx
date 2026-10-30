import { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  Users,
  MapPin,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  RefreshCw,
  Search,
  X,
  Layers,
  Compass
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';
import { INDIAN_STATES, getDistrictsForState } from '../../utils/indiaGeo';

// Color palette helper for dynamic CRM roles in hierarchy
const ROLE_COLOR_PALETTES = [
  { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border border-indigo-200', pillBg: 'bg-indigo-200/80', pillText: 'text-indigo-900' },
  { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border border-purple-200', pillBg: 'bg-purple-200/80', pillText: 'text-purple-900' },
  { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border border-teal-200', pillBg: 'bg-teal-200/80', pillText: 'text-teal-900' },
  { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border border-amber-200', pillBg: 'bg-amber-200/80', pillText: 'text-amber-900' },
  { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border border-sky-200', pillBg: 'bg-sky-200/80', pillText: 'text-sky-900' },
  { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border border-slate-200', pillBg: 'bg-slate-200', pillText: 'text-slate-800' },
  { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border border-rose-200', pillBg: 'bg-rose-200/80', pillText: 'text-rose-900' },
  { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border border-emerald-200', pillBg: 'bg-emerald-200/80', pillText: 'text-emerald-900' }
];

const getRoleColors = (index: number, code?: string) => {
  const upper = (code || '').toUpperCase();
  if (upper === 'GM') return ROLE_COLOR_PALETTES[0];
  if (upper === 'RM') return ROLE_COLOR_PALETTES[1];
  if (upper === 'SM') return ROLE_COLOR_PALETTES[2];
  if (upper === 'COORDINATOR') return ROLE_COLOR_PALETTES[3];
  if (upper === 'ASM') return ROLE_COLOR_PALETTES[4];
  if (upper === 'EXECUTIVE') return ROLE_COLOR_PALETTES[5];
  return ROLE_COLOR_PALETTES[index % ROLE_COLOR_PALETTES.length];
};

type ReportTab = 'person' | 'state' | 'district' | 'pincode';

export default function SalesReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('person');

  // Timeframe filter state
  const [timeframe, setTimeframe] = useState<string>('this_month');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateStr());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );
  const [startDate, setStartDate] = useState<string>(
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = useState<string>(getLocalDateStr());

  // Geographic & Role filter state
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dynamic CRM Roles loaded from tenant database hierarchy
  const [crmRoles, setCrmRoles] = useState<any[]>([]);

  // Fetch CRM Roles on mount
  useEffect(() => {
    api.get('/sales/roles')
      .then(res => {
        const list = Array.isArray(res.data) ? res.data : [];
        if (list.length > 0) {
          setCrmRoles(list.filter((r: any) => r.isActive !== false));
        }
      })
      .catch(err => console.error('Failed to load CRM roles in reports:', err));
  }, []);

  // Resolved CRM Roles sorted strictly by hierarchy level asc
  const effectiveRoles = useMemo(() => {
    if (crmRoles && crmRoles.length > 0) {
      return [...crmRoles].sort((a, b) => (a.level || 0) - (b.level || 0));
    }
    return [
      { code: 'GM', name: 'General Manager', level: 1 },
      { code: 'RM', name: 'Regional Manager', level: 2 },
      { code: 'SM', name: 'Sales Manager', level: 3 },
      { code: 'COORDINATOR', name: 'Coordinator', level: 4 },
      { code: 'ASM', name: 'Area Sales Manager', level: 5 },
      { code: 'EXECUTIVE', name: 'Sales Executive', level: 6 }
    ];
  }, [crmRoles]);

  // Data state
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [reportData, setReportData] = useState<any>(null);

  // Available districts based on selected state
  const availableDistricts = useMemo(() => {
    if (!selectedState) return [];
    return getDistrictsForState(selectedState);
  }, [selectedState]);

  // Fetch report data from API
  const fetchReportData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const params: any = { timeframe };
      if (timeframe === 'date') params.date = selectedDate;
      if (timeframe === 'select_month') params.month = selectedMonth;
      if (timeframe === 'custom') {
        params.startDate = startDate;
        params.endDate = endDate;
      }
      if (selectedState) params.state = selectedState;
      if (selectedDistrict) params.district = selectedDistrict;
      if (pincode.trim()) params.pincode = pincode.trim();
      if (selectedRole !== 'ALL') params.role = selectedRole;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const res = await api.get('/sales/reports', { params });
      setReportData(res.data);
      if (res.data?.crmRoles && Array.isArray(res.data.crmRoles) && res.data.crmRoles.length > 0) {
        setCrmRoles(res.data.crmRoles.filter((r: any) => r.isActive !== false));
      }
    } catch (err) {
      console.error('Failed to fetch sales CRM reports:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchReportData();
  }, [timeframe, selectedDate, selectedMonth, startDate, endDate, selectedState, selectedDistrict, selectedRole]);

  // Handle search with enter or delay
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchReportData();
  };

  // Reset all filters
  const resetFilters = () => {
    setTimeframe('this_month');
    setSelectedDate(getLocalDateStr());
    setSelectedMonth(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
    setStartDate(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`);
    setEndDate(getLocalDateStr());
    setSelectedState('');
    setSelectedDistrict('');
    setPincode('');
    setSelectedRole('ALL');
    setSearchQuery('');
  };

  // Extract report datasets with fallbacks
  const summary = reportData?.summary || {
    totalDealers: 0,
    dealersAddedInPeriod: 0,
    visitsScheduled: 0,
    visitsCompleted: 0,
    visitsCompletionRate: 0,
    quotationsCount: 0,
    quotationsValue: 0,
    quotationsAcceptedCount: 0,
    quotationsAcceptedValue: 0,
    quotationsConversionRate: 0,
    paymentsCollected: 0,
    pendingAmount: 0
  };

  const personWiseList: any[] = reportData?.personWiseReport || [];
  const stateWiseList: any[] = reportData?.stateWiseReport || [];
  const districtWiseList: any[] = reportData?.districtWiseReport || [];
  const pincodeWiseList: any[] = reportData?.pincodeWiseReport || [];

  // Client-side quick filter for active tab based on searchQuery
  const filteredPersonList = useMemo(() => {
    if (!searchQuery.trim()) return personWiseList;
    const q = searchQuery.toLowerCase().trim();
    return personWiseList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.reportingToName && p.reportingToName.toLowerCase().includes(q))
    );
  }, [personWiseList, searchQuery]);

  const filteredStateList = useMemo(() => {
    if (!searchQuery.trim()) return stateWiseList;
    const q = searchQuery.toLowerCase().trim();
    return stateWiseList.filter((s) => s.state.toLowerCase().includes(q));
  }, [stateWiseList, searchQuery]);

  const filteredDistrictList = useMemo(() => {
    if (!searchQuery.trim()) return districtWiseList;
    const q = searchQuery.toLowerCase().trim();
    return districtWiseList.filter(
      (d) => d.district.toLowerCase().includes(q) || d.state.toLowerCase().includes(q)
    );
  }, [districtWiseList, searchQuery]);

  const filteredPincodeList = useMemo(() => {
    if (!searchQuery.trim()) return pincodeWiseList;
    const q = searchQuery.toLowerCase().trim();
    return pincodeWiseList.filter(
      (p) =>
        p.pincode.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.state.toLowerCase().includes(q) ||
        p.areas.some((a: string) => a.toLowerCase().includes(q))
    );
  }, [pincodeWiseList, searchQuery]);

  // Export current table to CSV
  const exportToCsv = () => {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let filename = `sales_report_${activeTab}_${timeframe}_${getLocalDateStr()}.csv`;

    if (activeTab === 'person') {
      headers = [
        'Staff Name',
        'Email',
        'CRM Role',
        'Reports To',
        'Subordinates',
        'Assigned Dealers',
        'Dealers Added (Period)',
        'Visits Completed',
        'Visits Scheduled',
        'Visit Completion %',
        'Quotes Issued',
        'Quotes Issued Value (₹)',
        'Quotes Accepted',
        'Quotes Accepted Value (₹)',
        'Conversion %',
        'Payments Collected (₹)'
      ];
      rows = filteredPersonList.map((p) => [
        `"${p.name}"`,
        `"${p.email}"`,
        `"${p.crmRole}"`,
        `"${p.reportingToName || 'None'}"`,
        p.teamMembersCount || 0,
        p.dealersAssigned || 0,
        p.dealersAdded || 0,
        p.visitsCompleted || 0,
        p.visitsScheduled || 0,
        `${p.visitsCompletionRate || 0}%`,
        p.quotationsIssued || 0,
        p.quotationsIssuedValue || 0,
        p.quotationsAccepted || 0,
        p.quotationsAcceptedValue || 0,
        `${p.quotationsConversionRate || 0}%`,
        p.paymentsCollected || 0
      ]);
    } else if (activeTab === 'state') {
      headers = [
        'State',
        'Total Dealers',
        'Dealers Added (Period)',
        'Visits Completed',
        'Visits Scheduled',
        'Visit Completion %',
        'Quotes Issued',
        'Quotes Issued Value (₹)',
        'Quotes Accepted',
        'Quotes Accepted Value (₹)',
        'Conversion %',
        'Payments Collected (₹)',
        'Pending Balance (₹)',
        ...effectiveRoles.map((r) => `Assigned ${r.name} (${r.code})`)
      ];
      rows = filteredStateList.map((s) => [
        `"${s.state}"`,
        s.totalDealers || 0,
        s.dealersAdded || 0,
        s.visitsCompleted || 0,
        s.visitsScheduled || 0,
        `${s.visitsCompletionRate || 0}%`,
        s.quotationsCount || 0,
        s.quotationsValue || 0,
        s.quotationsAcceptedCount || 0,
        s.quotationsAcceptedValue || 0,
        `${s.quotationsConversionRate || 0}%`,
        s.paymentsCollected || 0,
        s.pendingBalance || 0,
        ...effectiveRoles.map((r) => {
          const list = s.assignedLeadersByRole?.[r.code] || (r.code === 'GM' ? s.assignedGms : r.code === 'RM' ? s.assignedRms : r.code === 'ASM' ? s.assignedAsms : []);
          return `"${(list || []).join(', ')}"`;
        })
      ]);
    } else if (activeTab === 'district') {
      headers = [
        'District',
        'State',
        'Total Dealers',
        'Dealers Added (Period)',
        'Visits Completed',
        'Visits Scheduled',
        'Visit Completion %',
        'Quotes Issued',
        'Quotes Issued Value (₹)',
        'Quotes Accepted',
        'Quotes Accepted Value (₹)',
        'Conversion %',
        'Payments Collected (₹)',
        'Assigned ASMs',
        'Assigned Executives'
      ];
      rows = filteredDistrictList.map((d) => [
        `"${d.district}"`,
        `"${d.state}"`,
        d.totalDealers || 0,
        d.dealersAdded || 0,
        d.visitsCompleted || 0,
        d.visitsScheduled || 0,
        `${d.visitsCompletionRate || 0}%`,
        d.quotationsCount || 0,
        d.quotationsValue || 0,
        d.quotationsAcceptedCount || 0,
        d.quotationsAcceptedValue || 0,
        `${d.quotationsConversionRate || 0}%`,
        d.paymentsCollected || 0,
        `"${(d.assignedAsms || []).join(', ')}"`,
        `"${(d.assignedExecutives || []).join(', ')}"`
      ]);
    } else if (activeTab === 'pincode') {
      headers = [
        'Pincode',
        'District',
        'State',
        'Localities / Areas',
        'Total Dealers',
        'Dealers Added (Period)',
        'Visits Completed',
        'Visits Scheduled',
        'Quotes Accepted',
        'Accepted Value (₹)',
        'Payments Collected (₹)'
      ];
      rows = filteredPincodeList.map((pin) => [
        `"${pin.pincode}"`,
        `"${pin.district}"`,
        `"${pin.state}"`,
        `"${(pin.areas || []).join(', ')}"`,
        pin.totalDealers || 0,
        pin.dealersAdded || 0,
        pin.visitsCompleted || 0,
        pin.visitsScheduled || 0,
        pin.quotationsAcceptedCount || 0,
        pin.quotationsAcceptedValue || 0,
        pin.paymentsCollected || 0
      ]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto py-3">
      {/* ─── Top Header & Universal Controls ─── */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Sales CRM Reports & Analytics</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                5-Tier Territory Intelligence
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Comprehensive performance reports grouped by sales personnel hierarchy, states, districts, and postal pincodes
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportToCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs transition-colors cursor-pointer"
              title="Download CSV export for active report view"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => fetchReportData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh report"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* ─── Filter Bar: Timeframe & Geospatial Cascade ─── */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
          {/* Timeframe Presets */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'this_quarter', label: 'Quarter' },
              { id: 'this_year', label: 'Year' },
              { id: 'select_month', label: 'Month...' },
              { id: 'custom', label: 'Custom Range' },
              { id: 'all_time', label: 'All Time' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTimeframe(t.id)}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  timeframe === t.id
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Conditional Month Picker */}
          {timeframe === 'select_month' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700"
            />
          )}

          {/* Conditional Custom Range Picker */}
          {timeframe === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700"
              />
              <span className="text-slate-400 text-xs">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700"
              />
            </div>
          )}

          {/* State Selector */}
          <select
            value={selectedState}
            onChange={(e) => {
              setSelectedState(e.target.value);
              setSelectedDistrict('');
            }}
            className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:border-indigo-500"
          >
            <option value="">All States</option>
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Cascading District Selector */}
          <select
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            disabled={!selectedState}
            className="px-2.5 py-1 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="">{selectedState ? 'All Districts' : 'Select State First'}</option>
            {availableDistricts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          {/* Search Input Form */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter names, areas, pins..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-7 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:border-indigo-500 focus:bg-white transition-all placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </form>

          {/* Clear Filters Button */}
          {(selectedState || selectedDistrict || pincode || searchQuery || selectedRole !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* ─── High-Level Summary Stat Cards ─── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Card 1: Accepted Quotations & Value */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Accepted Commercial Value</span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-black text-teal-700">
              ₹{((summary.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
            </span>
            <span className="text-[11px] font-extrabold text-teal-600 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
              {summary.quotationsAcceptedCount || 0} quotes
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Conversion: <span className="font-bold text-slate-700">{summary.quotationsConversionRate || 0}%</span> of {summary.quotationsCount} total issued
          </p>
        </div>

        {/* Card 2: Field Visits Done */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Field Visits Completed</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-black text-emerald-700">
              {summary.visitsCompleted?.toLocaleString('en-IN') || 0}
            </span>
            <span className="text-[11px] font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              {summary.visitsCompletionRate || 0}% rate
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Out of <span className="font-bold text-slate-700">{summary.visitsScheduled || 0}</span> scheduled meetings
          </p>
        </div>

        {/* Card 3: Dealers Onboarded */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Dealers Added (Period)</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-black text-blue-700">
              +{summary.dealersAddedInPeriod?.toLocaleString('en-IN') || 0}
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              {summary.totalDealers || 0} Total Network
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Active retail dealers & distributors in scope
          </p>
        </div>

        {/* Card 4: Payments Collected & Outstanding */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Payments Collected</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-black text-indigo-700">
              ₹{((summary.paymentsCollected || 0) / 100000).toFixed(2)}L
            </span>
            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
              ₹{((summary.pendingAmount || 0) / 100000).toFixed(2)}L pending
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Collections against delivered orders
          </p>
        </div>
      </div>

      {/* ─── Primary Report View Navigation Tabs ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('person')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'person'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" />
            Person-Wise Hierarchy Report
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${activeTab === 'person' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {filteredPersonList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('state')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'state'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Compass className="w-4 h-4" />
            State-Wise Report
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${activeTab === 'state' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {filteredStateList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('district')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'district'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <MapPin className="w-4 h-4" />
            District-Wise Report
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${activeTab === 'district' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {filteredDistrictList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pincode')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'pincode'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            Pincode-Wise Report
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${activeTab === 'pincode' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {filteredPincodeList.length}
            </span>
          </button>
        </div>

        {/* When on person tab, show sub-role filter pills */}
        {activeTab === 'person' && (
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-bold text-slate-400 mr-1">Hierarchy:</span>
            <button
              type="button"
              onClick={() => setSelectedRole('ALL')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                selectedRole === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Roles
            </button>
            {effectiveRoles.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => setSelectedRole(r.code)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedRole === r.code
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {r.name} ({r.code})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ─── DATA TABLES SECTION ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="py-20 text-center">
            <RefreshCw className="w-8 h-8 animate-spin text-indigo-500 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-600">Generating analytical sales report...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* 1. PERSON-WISE TABLE */}
            {activeTab === 'person' && (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-3 text-center">#</th>
                    <th className="py-3 px-4">Sales Representative</th>
                    <th className="py-3 px-3 text-center">CRM Role</th>
                    <th className="py-3 px-3">Reports To (Manager)</th>
                    <th className="py-3 px-3 text-center">Dealers Assigned</th>
                    <th className="py-3 px-3 text-center bg-blue-50/70 text-blue-800">Dealers Added</th>
                    <th className="py-3 px-3 text-center bg-emerald-50/70 text-emerald-800">Visits Done / All</th>
                    <th className="py-3 px-3 text-center">Completion %</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Quotes Accepted</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Accepted Value (₹)</th>
                    <th className="py-3 px-3 text-center">Payments (₹)</th>
                    <th className="py-3 px-4 text-center">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPersonList.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-400">
                        No sales personnel records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredPersonList.map((person, idx) => (
                      <tr key={person.userId} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3 text-center font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <Link
                            to={`/sales/meetings?userId=${person.userId}&view=all`}
                            className="font-bold text-slate-900 hover:text-indigo-600 hover:underline block leading-tight"
                          >
                            {person.name}
                          </Link>
                          <span className="text-[10px] text-slate-400">{person.email}</span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {(() => {
                            const rIdx = effectiveRoles.findIndex(r => r.code === person.crmRole);
                            const palette = getRoleColors(rIdx >= 0 ? rIdx : 5, person.crmRole);
                            return (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-block ${palette.bg} ${palette.text} ${palette.border}`}
                              >
                                {person.crmRole || 'EXECUTIVE'}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3">
                          {person.reportingToName ? (
                            <div>
                              <span className="font-semibold text-slate-800 block text-xs leading-tight">
                                {person.reportingToName}
                              </span>
                              {person.reportingToRole && (
                                <span className="text-[10px] font-bold text-indigo-600">
                                  {person.reportingToRole}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Direct / Head</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-700">
                          <Link
                            to={`/sales/dealers?assignedToId=${person.userId}`}
                            className="hover:underline hover:text-indigo-600"
                          >
                            {person.dealersAssigned || 0}
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-center bg-blue-50/40 font-black text-blue-700">
                          +{person.dealersAdded || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-emerald-50/40 font-bold text-emerald-800">
                          <Link
                            to={`/sales/meetings?userId=${person.userId}&view=all&status=COMPLETED`}
                            className="hover:underline"
                          >
                            {person.visitsCompleted || 0}
                          </Link>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="text-slate-500 font-normal">{person.visitsScheduled || 0}</span>
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold text-slate-700">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] border ${
                            person.visitsCompletionRate >= 70
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}>
                            {person.visitsCompletionRate || 0}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-teal-800">
                          <Link
                            to={`/sales/quotations?userId=${person.userId}&status=ACCEPTED`}
                            className="hover:underline"
                          >
                            {person.quotationsAccepted || 0}
                          </Link>
                          <span className="text-slate-400 font-normal mx-1 text-[10px]">({person.quotationsConversionRate || 0}%)</span>
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-emerald-700">
                          ₹{((person.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          ₹{((person.paymentsCollected || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Link
                              to={`/sales/meetings?userId=${person.userId}&view=all`}
                              className="px-2 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded text-[11px] font-bold transition-colors"
                              title="View rep visits"
                            >
                              Visits
                            </Link>
                            <Link
                              to={`/sales/quotations?userId=${person.userId}`}
                              className="px-2 py-1 bg-slate-100 hover:bg-teal-50 hover:text-teal-700 rounded text-[11px] font-bold transition-colors"
                              title="View rep quotations"
                            >
                              Quotes
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {/* 2. STATE-WISE TABLE */}
            {activeTab === 'state' && (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-3 text-center">#</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-3">State Leadership</th>
                    <th className="py-3 px-3 text-center">Total Network Dealers</th>
                    <th className="py-3 px-3 text-center bg-blue-50/70 text-blue-800">Dealers Added (Period)</th>
                    <th className="py-3 px-3 text-center bg-emerald-50/70 text-emerald-800">Visits (Done / Sched)</th>
                    <th className="py-3 px-3 text-center">Visit Rate</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Quotes Accepted</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Accepted Value (₹)</th>
                    <th className="py-3 px-3 text-center">Payments Collected</th>
                    <th className="py-3 px-3 text-center text-amber-700">Pending Balance</th>
                    <th className="py-3 px-4 text-center">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStateList.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-400">
                        No state records found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredStateList.map((state, idx) => (
                      <tr key={state.state} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3 text-center font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-black text-slate-900 text-sm">
                          <Link
                            to={`/sales/dealers?state=${encodeURIComponent(state.state)}`}
                            className="hover:text-indigo-600 hover:underline"
                          >
                            {state.state}
                          </Link>
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-1">
                            {effectiveRoles.slice(0, 3).map((r, rIdx) => {
                              const leaders = state.assignedLeadersByRole?.[r.code] || (r.code === 'GM' ? state.assignedGms : r.code === 'RM' ? state.assignedRms : r.code === 'ASM' ? state.assignedAsms : []);
                              if (!leaders || leaders.length === 0) return null;
                              const colors = getRoleColors(rIdx, r.code);
                              return (
                                <div key={r.code} className={`text-[10px] font-bold ${colors.text}`}>
                                  <span className="font-semibold text-slate-500 mr-1">{r.code}:</span>
                                  {leaders.join(', ')}
                                </div>
                              );
                            })}
                            {!Object.values(state.assignedLeadersByRole || {}).some((l: any) => l && l.length > 0) &&
                              (!state.assignedGms || state.assignedGms.length === 0) &&
                              (!state.assignedRms || state.assignedRms.length === 0) && (
                                <span className="text-[10px] text-slate-400 italic">Unassigned Leadership</span>
                              )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          <Link
                            to={`/sales/dealers?state=${encodeURIComponent(state.state)}`}
                            className="hover:underline hover:text-indigo-600"
                          >
                            {state.totalDealers || 0}
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-center bg-blue-50/40 font-black text-blue-700">
                          +{state.dealersAdded || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-emerald-50/40 font-bold text-emerald-800">
                          <Link
                            to={`/sales/meetings?state=${encodeURIComponent(state.state)}&view=all&status=COMPLETED`}
                            className="hover:underline"
                          >
                            {state.visitsCompleted || 0}
                          </Link>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="text-slate-500 font-normal">{state.visitsScheduled || 0}</span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-700">
                          {state.visitsCompletionRate || 0}%
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-teal-800">
                          {state.quotationsAcceptedCount || 0}
                          <span className="text-slate-400 font-normal mx-1 text-[10px]">({state.quotationsConversionRate || 0}%)</span>
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-emerald-700">
                          ₹{((state.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          ₹{((state.paymentsCollected || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-amber-700">
                          ₹{((state.pendingBalance || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Link
                              to={`/sales/meetings?state=${encodeURIComponent(state.state)}&view=all`}
                              className="px-2 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded text-[11px] font-bold"
                            >
                              Visits
                            </Link>
                            <Link
                              to={`/sales/dealers?state=${encodeURIComponent(state.state)}`}
                              className="px-2 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded text-[11px] font-bold"
                            >
                              Dealers
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {/* 3. DISTRICT-WISE TABLE */}
            {activeTab === 'district' && (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-3 text-center">#</th>
                    <th className="py-3 px-4">District</th>
                    <th className="py-3 px-3">State</th>
                    <th className="py-3 px-3">Assigned ASM / Execs</th>
                    <th className="py-3 px-3 text-center">Total Dealers</th>
                    <th className="py-3 px-3 text-center bg-blue-50/70 text-blue-800">Dealers Added</th>
                    <th className="py-3 px-3 text-center bg-emerald-50/70 text-emerald-800">Visits Done</th>
                    <th className="py-3 px-3 text-center">Visit Rate</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Quotes Accepted</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Accepted Value (₹)</th>
                    <th className="py-3 px-3 text-center">Payments Collected</th>
                    <th className="py-3 px-4 text-center">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDistrictList.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-400">
                        No district records found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredDistrictList.map((district, idx) => (
                      <tr key={`${district.state}-${district.district}`} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3 text-center font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                          <Link
                            to={`/sales/dealers?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}`}
                            className="hover:text-indigo-600 hover:underline"
                          >
                            {district.district}
                          </Link>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-600">
                          {district.state}
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-0.5">
                            {district.assignedAsms && district.assignedAsms.length > 0 ? (
                              <div className="text-[11px] font-bold text-blue-700">
                                ASM: {district.assignedAsms.slice(0, 2).join(', ')}
                              </div>
                            ) : null}
                            {district.assignedExecutives && district.assignedExecutives.length > 0 ? (
                              <div className="text-[10px] text-slate-500 truncate max-w-44">
                                Exec: {district.assignedExecutives.slice(0, 2).join(', ')}
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          <Link
                            to={`/sales/dealers?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}`}
                            className="hover:underline hover:text-indigo-600"
                          >
                            {district.totalDealers || 0}
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-center bg-blue-50/40 font-black text-blue-700">
                          +{district.dealersAdded || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-emerald-50/40 font-bold text-emerald-800">
                          <Link
                            to={`/sales/meetings?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}&view=all&status=COMPLETED`}
                            className="hover:underline"
                          >
                            {district.visitsCompleted || 0}
                          </Link>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="text-slate-500 font-normal">{district.visitsScheduled || 0}</span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-700">
                          {district.visitsCompletionRate || 0}%
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-teal-800">
                          {district.quotationsAcceptedCount || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-emerald-700">
                          ₹{((district.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          ₹{((district.paymentsCollected || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Link
                              to={`/sales/meetings?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}&view=all`}
                              className="px-2 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded text-[11px] font-bold"
                            >
                              Visits
                            </Link>
                            <Link
                              to={`/sales/dealers?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}`}
                              className="px-2 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded text-[11px] font-bold"
                            >
                              Dealers
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {/* 4. PINCODE-WISE TABLE */}
            {activeTab === 'pincode' && (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-3 text-center">#</th>
                    <th className="py-3 px-4">Pincode</th>
                    <th className="py-3 px-3">District</th>
                    <th className="py-3 px-3">State</th>
                    <th className="py-3 px-4">Localities / Areas Covered</th>
                    <th className="py-3 px-3 text-center">Dealers</th>
                    <th className="py-3 px-3 text-center bg-blue-50/70 text-blue-800">Dealers Added</th>
                    <th className="py-3 px-3 text-center bg-emerald-50/70 text-emerald-800">Visits Done</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Quotes Accepted</th>
                    <th className="py-3 px-3 text-center bg-teal-50/70 text-teal-800">Accepted Value (₹)</th>
                    <th className="py-3 px-3 text-center">Payments Collected</th>
                    <th className="py-3 px-4 text-center">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPincodeList.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-slate-400">
                        No pincode records found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredPincodeList.map((pin, idx) => (
                      <tr key={pin.pincode} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-3 text-center font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-black text-slate-900 text-sm">
                          <span className="font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {pin.pincode}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-700">
                          {pin.district}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-600">
                          {pin.state}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {pin.areas && pin.areas.length > 0 ? (
                              pin.areas.slice(0, 3).map((a: string, aIdx: number) => (
                                <span
                                  key={aIdx}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-700 border border-slate-200/60"
                                >
                                  {a}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">General Area</span>
                            )}
                            {pin.areas && pin.areas.length > 3 && (
                              <span className="text-[10px] text-slate-400 font-bold self-center">
                                +{pin.areas.length - 3} more
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          <Link
                            to={`/sales/dealers?pincode=${encodeURIComponent(pin.pincode)}`}
                            className="hover:underline hover:text-indigo-600"
                          >
                            {pin.totalDealers || 0}
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-center bg-blue-50/40 font-black text-blue-700">
                          +{pin.dealersAdded || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-emerald-50/40 font-bold text-emerald-800">
                          {pin.visitsCompleted || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-teal-800">
                          {pin.quotationsAcceptedCount || 0}
                        </td>
                        <td className="py-3 px-3 text-center bg-teal-50/40 font-black text-emerald-700">
                          ₹{((pin.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">
                          ₹{((pin.paymentsCollected || 0) / 100000).toFixed(2)}L
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Link
                            to={`/sales/dealers?pincode=${encodeURIComponent(pin.pincode)}`}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded text-[11px] font-bold transition-colors inline-block"
                          >
                            Dealers
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
