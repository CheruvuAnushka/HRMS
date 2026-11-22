import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BarChart3,
  Users,
  MapPin,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Search,
  X,
  Layers,
  ChevronDown,
  FileSpreadsheet
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { getLocalDateStr } from '../../utils/date';
import { INDIAN_STATES, getDistrictsForState } from '../../utils/indiaGeo';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { exportToExcelWithFilterHeader } from '../../utils/export';

// Executive Color palette helper for dynamic CRM roles in hierarchy
const ROLE_COLOR_PALETTES = [
  // GM - Slate / Indigo
  { bg: 'bg-slate-100', text: 'text-slate-800', border: 'border-slate-300', pillBg: 'bg-slate-200', pillText: 'text-slate-900' },
  // RM - Violet
  { bg: 'bg-violet-50', text: 'text-violet-800', border: 'border-violet-200', pillBg: 'bg-violet-200/70', pillText: 'text-violet-900' },
  // SM - Teal
  { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', pillBg: 'bg-teal-200/70', pillText: 'text-teal-900' },
  // Coordinator - Amber
  { bg: 'bg-amber-50', text: 'text-amber-900', border: 'border-amber-200', pillBg: 'bg-amber-200/70', pillText: 'text-amber-900' },
  // ASM - Sky
  { bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200', pillBg: 'bg-sky-200/70', pillText: 'text-sky-900' },
  // Executive - Zinc
  { bg: 'bg-zinc-100', text: 'text-zinc-800', border: 'border-zinc-200', pillBg: 'bg-zinc-200', pillText: 'text-zinc-900' },
  // Fallbacks
  { bg: 'bg-slate-50', text: 'text-slate-800', border: 'border-slate-200', pillBg: 'bg-slate-200/80', pillText: 'text-slate-900' },
  { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', pillBg: 'bg-emerald-200/70', pillText: 'text-emerald-900' }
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

type ReportTab = 'rep_performance' | 'commercial' | 'territory';
type TerritorySubView = 'district' | 'pincode';

/**
 * PeriodSelectorDropdown component for Reports page
 * Provides clean preset buttons (Today, Yesterday, This Week, This Month, Quarter, Year, All Time)
 * plus Month and Custom Range selectors.
 */
function PeriodSelectorDropdown({
  timeframe,
  selectedMonth,
  startDate,
  endDate,
  onChange,
  onReset
}: {
  timeframe: string;
  selectedMonth: string;
  startDate: string;
  endDate: string;
  onChange: (val: { timeframe: string; selectedMonth?: string; startDate?: string; endDate?: string }) => void;
  onReset: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const activeLabel = useMemo(() => {
    if (timeframe === 'today') return 'Today';
    if (timeframe === 'yesterday') return 'Yesterday';
    if (timeframe === 'this_week') return 'This Week';
    if (timeframe === 'this_month') return 'This Month';
    if (timeframe === 'this_quarter') return 'This Quarter';
    if (timeframe === 'this_year') return 'This Year';
    if (timeframe === 'select_month' && selectedMonth) return `Month: ${selectedMonth}`;
    if (timeframe === 'custom' && startDate && endDate) return `${startDate} → ${endDate}`;
    if (timeframe === 'all_time') return 'All Time';
    return 'This Month';
  }, [timeframe, selectedMonth, startDate, endDate]);

  const isCustomActive = timeframe !== 'this_month';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          isCustomActive
            ? 'bg-indigo-50 border-indigo-300 text-indigo-700 shadow-2xs'
            : 'bg-white border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50'
        }`}
      >
        <Calendar size={13} className={isCustomActive ? 'text-indigo-600' : 'text-slate-400'} />
        <span>Period: {activeLabel}</span>
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-4 space-y-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 text-xs font-bold text-slate-900">
            <span>Filter Report Period</span>
            {isCustomActive && (
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setIsOpen(false);
                }}
                className="text-[11px] text-indigo-600 hover:underline cursor-pointer"
              >
                Reset Default
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'this_quarter', label: 'This Quarter' },
              { id: 'this_year', label: 'This Year' },
              { id: 'all_time', label: 'All Time' }
            ].map((p) => {
              const active = timeframe === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange({ timeframe: p.id });
                    setIsOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="block text-[11px] font-semibold text-slate-500">Specific Month</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) {
                  onChange({ timeframe: 'select_month', selectedMonth: e.target.value });
                  setIsOpen(false);
                }
              }}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="block text-[11px] font-semibold text-slate-500">Custom Date Range</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => onChange({ timeframe: 'custom', startDate: e.target.value, endDate })}
                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => onChange({ timeframe: 'custom', startDate, endDate: e.target.value })}
                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onChange({ timeframe: 'custom', startDate, endDate });
                setIsOpen(false);
              }}
              className="w-full mt-1 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-xs transition-colors cursor-pointer"
            >
              Apply Custom Range
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SalesReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('rep_performance');
  const [territorySubView, setTerritorySubView] = useState<TerritorySubView>('district');

  // Timeframe filter state
  const [timeframe, setTimeframe] = useState<string>('this_month');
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
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        if (list.length > 0) {
          setCrmRoles(list.filter((r: any) => r.isActive !== false));
        }
      })
      .catch((err) => console.error('Failed to load CRM roles in reports:', err));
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
  }, [timeframe, selectedMonth, startDate, endDate, selectedState, selectedDistrict, selectedRole]);

  // Handle search with enter
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchReportData();
  };

  // Reset all filters
  const resetFilters = () => {
    setTimeframe('this_month');
    setSelectedMonth(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
    setStartDate(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`);
    setEndDate(getLocalDateStr());
    setSelectedState('');
    setSelectedDistrict('');
    setPincode('');
    setSelectedRole('ALL');
    setSearchQuery('');
  };

  // Extract report datasets with safe fallbacks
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
    pendingAmount: 0,
    paymentRealizationRate: 0,
    avgOrderValue: 0
  };

  const personWiseList: any[] = reportData?.personWiseReport || [];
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
        (Array.isArray(p.areas) && p.areas.some((a: string) => a.toLowerCase().includes(q)))
    );
  }, [pincodeWiseList, searchQuery]);

  // Active filter count and details for dismissible chips
  const activeFilters = useMemo(() => {
    const list: Array<{ id: string; label: string; clear: () => void }> = [];
    if (timeframe !== 'this_month') {
      const label =
        timeframe === 'select_month'
          ? `Month: ${selectedMonth}`
          : timeframe === 'custom'
          ? `${startDate} → ${endDate}`
          : `Period: ${timeframe.replace('_', ' ')}`;
      list.push({
        id: 'timeframe',
        label,
        clear: () => setTimeframe('this_month')
      });
    }
    if (selectedState) {
      list.push({
        id: 'state',
        label: `State: ${selectedState}`,
        clear: () => {
          setSelectedState('');
          setSelectedDistrict('');
        }
      });
    }
    if (selectedDistrict) {
      list.push({
        id: 'district',
        label: `District: ${selectedDistrict}`,
        clear: () => setSelectedDistrict('')
      });
    }
    if (selectedRole !== 'ALL') {
      list.push({
        id: 'role',
        label: `Role: ${selectedRole}`,
        clear: () => setSelectedRole('ALL')
      });
    }
    if (searchQuery.trim()) {
      list.push({
        id: 'search',
        label: `Search: "${searchQuery}"`,
        clear: () => setSearchQuery('')
      });
    }
    return list;
  }, [timeframe, selectedMonth, startDate, endDate, selectedState, selectedDistrict, selectedRole, searchQuery]);

  // Export current table to Excel with filter metadata header
  const handleExportExcel = () => {
    const periodStr =
      timeframe === 'select_month'
        ? selectedMonth
        : timeframe === 'custom'
        ? `${startDate} to ${endDate}`
        : timeframe.replace('_', ' ');

    const filterMeta = {
      'Active Report View':
        activeTab === 'rep_performance'
          ? 'Staff Performance & Conversion Audit'
          : activeTab === 'commercial'
          ? 'Commercial & Collections Realization Ledger'
          : territorySubView === 'district'
          ? 'District Market Penetration'
          : 'Pincode Market Intelligence',
      Period: periodStr,
      State: selectedState || undefined,
      District: selectedDistrict || undefined,
      'CRM Role': selectedRole !== 'ALL' ? selectedRole : undefined,
      Search: searchQuery || undefined
    };

    if (activeTab === 'rep_performance') {
      const data = filteredPersonList.map((p, idx) => ({
        '#': idx + 1,
        'Staff Name': p.name,
        Email: p.email,
        'CRM Role': p.crmRole,
        'Reports To': p.reportingToName || 'Direct / Head',
        'Dealers Assigned': p.dealersAssigned || 0,
        'Dealers Added (Period)': p.dealersAdded || 0,
        'Visits Completed': p.visitsCompleted || 0,
        'Visits Scheduled': p.visitsScheduled || 0,
        'Visit Execution Rate (%)': p.visitsCompletionRate || 0,
        'Quotes Issued': p.quotationsIssued || 0,
        'Quotes Issued Value (₹)': p.quotationsIssuedValue || 0,
        'Quotes Accepted': p.quotationsAccepted || 0,
        'Accepted Value (₹)': p.quotationsAcceptedValue || 0,
        'Win Rate (%)': p.quotationsConversionRate || 0,
        'Payments Collected (₹)': p.paymentsCollected || 0,
        'Pending Balance (₹)': p.pendingBalance ?? Math.max(0, (p.quotationsAcceptedValue || 0) - (p.paymentsCollected || 0)),
        'Realization Rate (%)': p.realizationRate ?? (p.quotationsAcceptedValue > 0 ? Math.round((p.paymentsCollected / p.quotationsAcceptedValue) * 100) : 0),
        'Avg Deal Value (₹)': p.avgDealValue ?? (p.quotationsAccepted > 0 ? Math.round(p.quotationsAcceptedValue / p.quotationsAccepted) : 0)
      }));

      exportToExcelWithFilterHeader(
        data,
        `Sales_Staff_Performance_Audit_${getLocalDateStr()}`,
        {
          title: 'Sales CRM Staff Performance & Conversion Audit Report',
          filters: filterMeta
        },
        'Staff Performance'
      );
    } else if (activeTab === 'commercial') {
      const data = filteredPersonList.map((p, idx) => ({
        '#': idx + 1,
        'Sales Representative': p.name,
        'CRM Role': p.crmRole,
        'Reporting Manager': p.reportingToName || 'Direct / Head',
        'Quotations Issued': p.quotationsIssued || 0,
        'Quoted Value (₹)': p.quotationsIssuedValue || 0,
        'Accepted Orders': p.quotationsAccepted || 0,
        'Accepted Order Value (₹)': p.quotationsAcceptedValue || 0,
        'Win Rate (%)': p.quotationsConversionRate || 0,
        'Cash Collections Received (₹)': p.paymentsCollected || 0,
        'Collection Realization (%)': p.realizationRate ?? (p.quotationsAcceptedValue > 0 ? Math.round((p.paymentsCollected / p.quotationsAcceptedValue) * 100) : 0),
        'Outstanding Pending Balance (₹)': p.pendingBalance ?? Math.max(0, (p.quotationsAcceptedValue || 0) - (p.paymentsCollected || 0)),
        'Payment Health':
          (p.pendingBalance ?? Math.max(0, (p.quotationsAcceptedValue || 0) - (p.paymentsCollected || 0))) === 0 && (p.quotationsAcceptedValue || 0) > 0
            ? 'Fully Collected'
            : (p.paymentsCollected || 0) > 0
            ? 'Partially Realized'
            : (p.quotationsAcceptedValue || 0) > 0
            ? 'Pending Full Payment'
            : 'No Commercial Orders'
      }));

      exportToExcelWithFilterHeader(
        data,
        `Sales_Commercial_Realization_Ledger_${getLocalDateStr()}`,
        {
          title: 'Sales CRM Commercial & Collections Realization Ledger',
          filters: filterMeta
        },
        'Commercial Realization'
      );
    } else if (activeTab === 'territory' && territorySubView === 'district') {
      const data = filteredDistrictList.map((d, idx) => ({
        '#': idx + 1,
        District: d.district,
        State: d.state,
        'Total Dealers': d.totalDealers || 0,
        'Dealers Added (Period)': d.dealersAdded || 0,
        'Visits Completed': d.visitsCompleted || 0,
        'Visits Scheduled': d.visitsScheduled || 0,
        'Visit Coverage Rate (%)': d.visitsCompletionRate || 0,
        'Quotes Accepted': d.quotationsAcceptedCount || 0,
        'Accepted Value (₹)': d.quotationsAcceptedValue || 0,
        'Collections Realized (₹)': d.paymentsCollected || 0,
        'Pending Dues (₹)': d.pendingBalance ?? Math.max(0, (d.quotationsAcceptedValue || 0) - (d.paymentsCollected || 0)),
        'Assigned ASMs': Array.isArray(d.assignedAsms) ? d.assignedAsms.join(', ') : '',
        'Assigned Executives': Array.isArray(d.assignedExecutives) ? d.assignedExecutives.join(', ') : ''
      }));

      exportToExcelWithFilterHeader(
        data,
        `Sales_District_Market_Intelligence_${getLocalDateStr()}`,
        {
          title: 'Sales CRM District Market Penetration Intelligence',
          filters: filterMeta
        },
        'District Intelligence'
      );
    } else if (activeTab === 'territory' && territorySubView === 'pincode') {
      const data = filteredPincodeList.map((pin, idx) => ({
        '#': idx + 1,
        Pincode: pin.pincode,
        District: pin.district,
        State: pin.state,
        'Areas / Localities': Array.isArray(pin.areas) ? pin.areas.join(', ') : '',
        'Total Dealers': pin.totalDealers || 0,
        'Dealers Added': pin.dealersAdded || 0,
        'Visits Completed': pin.visitsCompleted || 0,
        'Quotes Accepted': pin.quotationsAcceptedCount || 0,
        'Accepted Value (₹)': pin.quotationsAcceptedValue || 0,
        'Collections Received (₹)': pin.paymentsCollected || 0
      }));

      exportToExcelWithFilterHeader(
        data,
        `Sales_Pincode_Market_Intelligence_${getLocalDateStr()}`,
        {
          title: 'Sales CRM Postal Pincode Market Intelligence',
          filters: filterMeta
        },
        'Pincode Intelligence'
      );
    }
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto py-3">
      {/* ─── Top Executive Command & Universal Filter Bar ─── */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        {/* Row 1: Title, Subtitle, and Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shadow-2xs">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">Sales CRM Reports & Analytics</h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                    Executive Intelligence
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Deep analytics across staff execution, commercial realization, and granular postal territory coverage
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
              title="Download formatted Excel (.xlsx) report with active filters header"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => fetchReportData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh report data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Row 2: Clean Standardized Filter Controls (SearchableDropdown & PeriodSelector) */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
          {/* 1. Period Selector Dropdown */}
          <PeriodSelectorDropdown
            timeframe={timeframe}
            selectedMonth={selectedMonth}
            startDate={startDate}
            endDate={endDate}
            onChange={(val) => {
              setTimeframe(val.timeframe);
              if (val.selectedMonth) setSelectedMonth(val.selectedMonth);
              if (val.startDate) setStartDate(val.startDate);
              if (val.endDate) setEndDate(val.endDate);
            }}
            onReset={() => setTimeframe('this_month')}
          />

          {/* 2. State Selector (SearchableDropdown) */}
          <div className="w-44">
            <SearchableDropdown
              options={[
                { value: '', label: 'All States' },
                ...INDIAN_STATES.map((s) => ({ value: s.name, label: s.name }))
              ]}
              value={selectedState}
              onChange={(val) => {
                setSelectedState(val);
                setSelectedDistrict('');
              }}
              placeholder="All States"
              allowClear={Boolean(selectedState)}
            />
          </div>

          {/* 3. District Selector (Cascading SearchableDropdown) */}
          <div className="w-44">
            <SearchableDropdown
              options={[
                { value: '', label: selectedState ? 'All Districts' : 'Select State First' },
                ...availableDistricts.map((d) => ({ value: d, label: d }))
              ]}
              value={selectedDistrict}
              onChange={(val) => setSelectedDistrict(val)}
              placeholder={selectedState ? 'All Districts' : 'Select State First'}
              disabled={!selectedState}
              allowClear={Boolean(selectedDistrict)}
            />
          </div>

          {/* 4. CRM Hierarchy Role Selector (SearchableDropdown) */}
          <div className="w-44">
            <SearchableDropdown
              options={[
                { value: 'ALL', label: 'All CRM Roles' },
                ...effectiveRoles.map((r) => ({ value: r.code, label: `${r.name} (${r.code})` }))
              ]}
              value={selectedRole}
              onChange={(val) => setSelectedRole(val)}
              placeholder="All CRM Roles"
              allowClear={selectedRole !== 'ALL'}
            />
          </div>

          {/* 5. Live Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search sales rep, district, or pincode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white transition-all placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {/* 6. Reset All Button */}
          {activeFilters.length > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer px-2 py-1.5 rounded-lg hover:bg-rose-50 transition-colors"
            >
              <X className="w-3.5 h-3.5" /> Reset All
            </button>
          )}
        </div>

        {/* Row 3: Dismissible Active Filter Chips */}
        {activeFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-400">Active Filters:</span>
            {activeFilters.map((f) => (
              <span
                key={f.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/70 shadow-2xs"
              >
                {f.label}
                <button
                  type="button"
                  onClick={f.clear}
                  className="w-3.5 h-3.5 rounded-full hover:bg-indigo-200/70 flex items-center justify-center cursor-pointer text-indigo-700"
                  title="Remove filter"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={resetFilters}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline ml-1 cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* ─── High-Impact Analytical KPI Cards ─── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Card 1: Commercial Acceptance & Pipeline */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Accepted Commercial Value</span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 border border-teal-200/60 flex items-center justify-center shadow-2xs">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-black text-teal-700 tracking-tight">
              ₹{((summary.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
            </span>
            <span className="text-[11px] font-extrabold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
              {summary.quotationsAcceptedCount || 0} orders
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span>Win Rate: <strong className="text-slate-800">{summary.quotationsConversionRate || 0}%</strong></span>
            <span>Issued: ₹{((summary.quotationsValue || 0) / 100000).toFixed(2)}L</span>
          </div>
        </div>

        {/* Card 2: Cash Realization & Collections */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Realized Collections</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shadow-2xs">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-700 tracking-tight">
              ₹{((summary.paymentsCollected || 0) / 100000).toFixed(2)}L
            </span>
            <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              {summary.paymentRealizationRate || (summary.quotationsAcceptedValue > 0 ? Math.round((summary.paymentsCollected / summary.quotationsAcceptedValue) * 100) : 0)}% collected
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span className="text-amber-700 font-semibold">Pending Dues:</span>
            <span className="font-bold text-amber-800">₹{((summary.pendingAmount || 0) / 100000).toFixed(2)}L</span>
          </div>
        </div>

        {/* Card 3: Field Visits Execution Discipline */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Field Visits Completed</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shadow-2xs">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-black text-indigo-700 tracking-tight">
              {summary.visitsCompleted?.toLocaleString('en-IN') || 0}
            </span>
            <span className="text-[11px] font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
              {summary.visitsCompletionRate || 0}% rate
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span>Scheduled: <strong className="text-slate-800">{summary.visitsScheduled || 0}</strong></span>
            <span>Pending: <strong className="text-slate-800">{Math.max(0, (summary.visitsScheduled || 0) - (summary.visitsCompleted || 0))}</strong></span>
          </div>
        </div>

        {/* Card 4: Dealers Network Growth */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Dealers Added (Period)</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center shadow-2xs">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="text-2xl font-black text-blue-700 tracking-tight">
              +{summary.dealersAddedInPeriod?.toLocaleString('en-IN') || 0}
            </span>
            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
              {summary.totalDealers || 0} Total Network
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span>Active Retailers & Distributors</span>
            <span className="font-bold text-blue-600">Verified</span>
          </div>
        </div>
      </div>

      {/* ─── Primary Analytical Report Tabs Navigation ─── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-2 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('rep_performance')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'rep_performance'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" />
            Staff Performance & Conversion Audit
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                activeTab === 'rep_performance' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {filteredPersonList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('commercial')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'commercial'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            Commercial & Realization Ledger
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                activeTab === 'commercial' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {filteredPersonList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('territory')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'territory'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <MapPin className="w-4 h-4" />
            Territory & Postal Intelligence
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                activeTab === 'territory' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {territorySubView === 'district' ? filteredDistrictList.length : filteredPincodeList.length}
            </span>
          </button>
        </div>

        {/* Tab-Specific Contextual Sub-Toggles */}
        {activeTab === 'rep_performance' && (
          <div className="flex items-center gap-1 px-2">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">Hierarchy:</span>
            <button
              type="button"
              onClick={() => setSelectedRole('ALL')}
              className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                selectedRole === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All
            </button>
            {effectiveRoles.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => setSelectedRole(r.code)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedRole === r.code ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {r.code}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'territory' && (
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setTerritorySubView('district')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                territorySubView === 'district'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              District Breakdown ({filteredDistrictList.length})
            </button>
            <button
              type="button"
              onClick={() => setTerritorySubView('pincode')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                territorySubView === 'pincode'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Postal Pincode Breakdown ({filteredPincodeList.length})
            </button>
          </div>
        )}
      </div>

      {/* ─── DATA TABLES SECTION ─── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="py-20 text-center space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin text-indigo-500 mx-auto" />
            <p className="text-sm font-bold text-slate-700">Compiling Executive Sales Intelligence...</p>
            <p className="text-xs text-slate-400">Aggregating hierarchy portfolios, visits execution, and commercial cash ledger</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* ═══════════════════════════════════════════════════════════════════════
                TAB 1: STAFF PERFORMANCE & CONVERSION AUDIT
               ═══════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'rep_performance' && (
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-3 text-center">#</th>
                    <th className="py-3 px-4">Sales Representative</th>
                    <th className="py-3 px-3 text-center">CRM Role</th>
                    <th className="py-3 px-3">Hierarchy Manager</th>
                    <th className="py-3 px-3 text-center">Dealers Portfolio</th>
                    <th className="py-3 px-3 text-center bg-blue-50/60 text-blue-800">New Dealers</th>
                    <th className="py-3 px-3 text-center bg-emerald-50/60 text-emerald-800">Visits Done / Sched</th>
                    <th className="py-3 px-3 text-center">Visit Rate</th>
                    <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Quotes Accepted</th>
                    <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Accepted Value</th>
                    <th className="py-3 px-3 text-center bg-indigo-50/50 text-indigo-800">Collections (₹)</th>
                    <th className="py-3 px-3 text-center">Avg Deal</th>
                    <th className="py-3 px-4 text-center">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPersonList.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="py-16 text-center text-slate-400">
                        <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="font-semibold text-slate-600">No sales personnel records match the selected filters.</p>
                        <p className="text-xs text-slate-400 mt-1">Try resetting the role tier or widening your date range.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredPersonList.map((person, idx) => {
                      const rIdx = effectiveRoles.findIndex((r) => r.code === person.crmRole);
                      const palette = getRoleColors(rIdx >= 0 ? rIdx : 5, person.crmRole);

                      return (
                        <tr key={person.userId} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-3 text-center font-bold text-slate-400 text-xs">
                            {idx + 1}
                          </td>

                          {/* Rep Name & Email */}
                          <td className="py-3.5 px-4">
                            <Link
                              to={`/sales/meetings?userId=${person.userId}&view=all`}
                              className="font-bold text-slate-900 hover:text-indigo-600 hover:underline block leading-tight text-xs"
                            >
                              {person.name}
                            </Link>
                            <span className="text-[10px] text-slate-400">{person.email}</span>
                          </td>

                          {/* Dynamic CRM Role Badge */}
                          <td className="py-3.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-block ${palette.bg} ${palette.text} ${palette.border}`}
                            >
                              {person.crmRole || 'EXECUTIVE'}
                            </span>
                          </td>

                          {/* Hierarchy Manager */}
                          <td className="py-3.5 px-3">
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

                          {/* Dealers Portfolio */}
                          <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                            <Link
                              to={`/sales/dealers?assignedToId=${person.userId}`}
                              className="hover:underline hover:text-indigo-600"
                              title="View assigned dealers"
                            >
                              {person.dealersAssigned || 0}
                            </Link>
                          </td>

                          {/* New Dealers Added */}
                          <td className="py-3.5 px-3 text-center bg-blue-50/30 font-black text-blue-700">
                            +{person.dealersAdded || 0}
                          </td>

                          {/* Visits Done / Scheduled */}
                          <td className="py-3.5 px-3 text-center bg-emerald-50/30 font-bold text-emerald-800">
                            <Link
                              to={`/sales/meetings?userId=${person.userId}&view=all&status=COMPLETED`}
                              className="hover:underline"
                              title="View completed visits"
                            >
                              {person.visitsCompleted || 0}
                            </Link>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className="text-slate-500 font-normal">{person.visitsScheduled || 0}</span>
                          </td>

                          {/* Visits Completion Rate */}
                          <td className="py-3.5 px-3 text-center">
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                  person.visitsCompletionRate >= 70
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : person.visitsCompletionRate >= 40
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {person.visitsCompletionRate || 0}%
                              </span>
                            </div>
                          </td>

                          {/* Quotes Accepted & Win Rate */}
                          <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-800">
                            <Link
                              to={`/sales/quotations?userId=${person.userId}&status=ACCEPTED`}
                              className="hover:underline"
                              title="View accepted quotations"
                            >
                              {person.quotationsAccepted || 0}
                            </Link>
                            <span className="text-slate-400 font-normal mx-1 text-[10px]">
                              ({person.quotationsConversionRate || 0}%)
                            </span>
                          </td>

                          {/* Accepted Value */}
                          <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-700">
                            ₹{((person.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                          </td>

                          {/* Payments Collected */}
                          <td className="py-3.5 px-3 text-center bg-indigo-50/20 font-bold text-slate-800">
                            ₹{((person.paymentsCollected || 0) / 100000).toFixed(2)}L
                          </td>

                          {/* Avg Deal Size */}
                          <td className="py-3.5 px-3 text-center font-semibold text-slate-600 text-[11px]">
                            {person.quotationsAccepted > 0
                              ? `₹${Math.round((person.quotationsAcceptedValue || 0) / person.quotationsAccepted).toLocaleString('en-IN')}`
                              : '—'}
                          </td>

                          {/* Quick Drilldown */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <Link
                                to={`/sales/meetings?userId=${person.userId}&view=all`}
                                className="px-2 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg text-[11px] font-bold transition-colors"
                                title="View rep visits"
                              >
                                Visits
                              </Link>
                              <Link
                                to={`/sales/quotations?userId=${person.userId}`}
                                className="px-2 py-1 bg-slate-100 hover:bg-teal-50 hover:text-teal-700 rounded-lg text-[11px] font-bold transition-colors"
                                title="View rep quotations"
                              >
                                Quotes
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* ═══════════════════════════════════════════════════════════════════════
                TAB 2: COMMERCIAL & REALIZATION LEDGER
               ═══════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'commercial' && (
              <div>
                {/* Financial Pipeline Strip */}
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-6">
                    <div>
                      <span className="text-slate-500 font-semibold block text-[11px]">Total Pipeline Quoted:</span>
                      <span className="font-extrabold text-slate-900 text-sm">
                        ₹{((summary.quotationsValue || 0) / 100000).toFixed(2)}L
                      </span>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div>
                      <span className="text-slate-500 font-semibold block text-[11px]">Accepted Orders:</span>
                      <span className="font-extrabold text-teal-700 text-sm">
                        ₹{((summary.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                      </span>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div>
                      <span className="text-slate-500 font-semibold block text-[11px]">Cash Collected:</span>
                      <span className="font-extrabold text-emerald-700 text-sm">
                        ₹{((summary.paymentsCollected || 0) / 100000).toFixed(2)}L
                      </span>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div>
                      <span className="text-slate-500 font-semibold block text-[11px]">Outstanding Receivable:</span>
                      <span className="font-extrabold text-amber-700 text-sm">
                        ₹{((summary.pendingAmount || 0) / 100000).toFixed(2)}L
                      </span>
                    </div>
                  </div>

                  <span className="text-[11px] font-bold text-slate-500">
                    Realization Rate:{' '}
                    <strong className="text-emerald-700">
                      {summary.quotationsAcceptedValue > 0
                        ? Math.round((summary.paymentsCollected / summary.quotationsAcceptedValue) * 100)
                        : 0}
                      %
                    </strong>
                  </span>
                </div>

                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-3 text-center">#</th>
                      <th className="py-3 px-4">Sales Representative</th>
                      <th className="py-3 px-3 text-center">CRM Role</th>
                      <th className="py-3 px-3 text-center">Quotes Issued</th>
                      <th className="py-3 px-3 text-center">Quoted Value</th>
                      <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Accepted Orders</th>
                      <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Accepted Value</th>
                      <th className="py-3 px-3 text-center">Win Rate %</th>
                      <th className="py-3 px-3 text-center bg-emerald-50/60 text-emerald-800">Cash Collected</th>
                      <th className="py-3 px-3 text-center text-amber-800 bg-amber-50/60">Outstanding Dues</th>
                      <th className="py-3 px-3 text-center">Collection Status</th>
                      <th className="py-3 px-4 text-center">Quotations Ledger</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPersonList.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-16 text-center text-slate-400">
                          <CreditCard className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                          <p className="font-semibold text-slate-600">No commercial records match the selected filters.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredPersonList.map((person, idx) => {
                        const acceptedVal = person.quotationsAcceptedValue || 0;
                        const collectedVal = person.paymentsCollected || 0;
                        const pendingDue = Math.max(0, acceptedVal - collectedVal);
                        const realizationPct = acceptedVal > 0 ? Math.round((collectedVal / acceptedVal) * 100) : 0;

                        return (
                          <tr key={person.userId} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-3 text-center font-bold text-slate-400">
                              {idx + 1}
                            </td>

                            <td className="py-3.5 px-4 font-bold text-slate-900">
                              <Link
                                to={`/sales/quotations?userId=${person.userId}`}
                                className="hover:text-indigo-600 hover:underline block leading-tight"
                              >
                                {person.name}
                              </Link>
                              <span className="text-[10px] text-slate-400">{person.email}</span>
                            </td>

                            <td className="py-3.5 px-3 text-center">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                {person.crmRole}
                              </span>
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                              {person.quotationsIssued || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                              ₹{((person.quotationsIssuedValue || 0) / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-800">
                              {person.quotationsAccepted || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-700">
                              ₹{((acceptedVal) / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold">
                                {person.quotationsConversionRate || 0}%
                              </span>
                            </td>

                            <td className="py-3.5 px-3 text-center bg-emerald-50/30 font-black text-emerald-700">
                              ₹{((collectedVal) / 100000).toFixed(2)}L
                              <div className="text-[10px] font-normal text-emerald-600">
                                ({realizationPct}% realized)
                              </div>
                            </td>

                            <td className="py-3.5 px-3 text-center bg-amber-50/30 font-black text-amber-800">
                              ₹{(pendingDue / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-3 text-center">
                              {acceptedVal === 0 ? (
                                <span className="text-[10px] text-slate-400 italic">No Orders</span>
                              ) : pendingDue === 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Fully Realized
                                </span>
                              ) : collectedVal > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-50 text-sky-700 border border-sky-200">
                                  Partially Paid
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">
                                  Pending Full
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-center">
                              <Link
                                to={`/sales/quotations?userId=${person.userId}`}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-teal-50 hover:text-teal-700 rounded-lg text-[11px] font-bold transition-colors inline-block"
                              >
                                View Quotes
                              </Link>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════════════
                TAB 3: TERRITORY & POSTAL MARKET INTELLIGENCE
               ═══════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'territory' && (
              <div>
                {/* 3A: DISTRICT VIEW */}
                {territorySubView === 'district' && (
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="py-3 px-3 text-center">#</th>
                        <th className="py-3 px-4">District</th>
                        <th className="py-3 px-3">State</th>
                        <th className="py-3 px-3">Assigned Leaders (ASM / Execs)</th>
                        <th className="py-3 px-3 text-center">Total Dealers</th>
                        <th className="py-3 px-3 text-center bg-blue-50/60 text-blue-800">Dealers Added</th>
                        <th className="py-3 px-3 text-center bg-emerald-50/60 text-emerald-800">Visits Completed</th>
                        <th className="py-3 px-3 text-center">Visit Rate</th>
                        <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Quotes Accepted</th>
                        <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Accepted Value</th>
                        <th className="py-3 px-3 text-center">Cash Collected</th>
                        <th className="py-3 px-4 text-center">Drilldown</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDistrictList.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-16 text-center text-slate-400">
                            <MapPin className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                            <p className="font-semibold text-slate-600">No district records found matching your filters.</p>
                          </td>
                        </tr>
                      ) : (
                        filteredDistrictList.map((district, idx) => (
                          <tr key={`${district.state}-${district.district}`} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-3 text-center font-bold text-slate-400">
                              {idx + 1}
                            </td>

                            <td className="py-3.5 px-4 font-bold text-slate-900 text-xs">
                              <Link
                                to={`/sales/dealers?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}`}
                                className="hover:text-indigo-600 hover:underline"
                              >
                                {district.district}
                              </Link>
                            </td>

                            <td className="py-3.5 px-3 font-semibold text-slate-600">
                              {district.state}
                            </td>

                            <td className="py-3.5 px-3">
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
                                {(!district.assignedAsms || district.assignedAsms.length === 0) &&
                                  (!district.assignedExecutives || district.assignedExecutives.length === 0) && (
                                    <span className="text-[10px] text-slate-400 italic">Unassigned Coverage</span>
                                  )}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                              <Link
                                to={`/sales/dealers?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}`}
                                className="hover:underline hover:text-indigo-600"
                              >
                                {district.totalDealers || 0}
                              </Link>
                            </td>

                            <td className="py-3.5 px-3 text-center bg-blue-50/30 font-black text-blue-700">
                              +{district.dealersAdded || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center bg-emerald-50/30 font-bold text-emerald-800">
                              <Link
                                to={`/sales/meetings?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}&view=all&status=COMPLETED`}
                                className="hover:underline"
                              >
                                {district.visitsCompleted || 0}
                              </Link>
                              <span className="text-slate-400 mx-1">/</span>
                              <span className="text-slate-500 font-normal">{district.visitsScheduled || 0}</span>
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold">
                                {district.visitsCompletionRate || 0}%
                              </span>
                            </td>

                            <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-800">
                              {district.quotationsAcceptedCount || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-700">
                              ₹{((district.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                              ₹{((district.paymentsCollected || 0) / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <Link
                                  to={`/sales/meetings?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}&view=all`}
                                  className="px-2 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded-lg text-[11px] font-bold transition-colors"
                                >
                                  Visits
                                </Link>
                                <Link
                                  to={`/sales/dealers?state=${encodeURIComponent(district.state)}&district=${encodeURIComponent(district.district)}`}
                                  className="px-2 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-lg text-[11px] font-bold transition-colors"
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

                {/* 3B: PINCODE VIEW */}
                {territorySubView === 'pincode' && (
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="py-3 px-3 text-center">#</th>
                        <th className="py-3 px-4">Pincode</th>
                        <th className="py-3 px-3">District</th>
                        <th className="py-3 px-3">State</th>
                        <th className="py-3 px-4">Localities / Areas Covered</th>
                        <th className="py-3 px-3 text-center">Dealers</th>
                        <th className="py-3 px-3 text-center bg-blue-50/60 text-blue-800">Dealers Added</th>
                        <th className="py-3 px-3 text-center bg-emerald-50/60 text-emerald-800">Visits Done</th>
                        <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Quotes Accepted</th>
                        <th className="py-3 px-3 text-center bg-teal-50/60 text-teal-800">Accepted Value</th>
                        <th className="py-3 px-3 text-center">Cash Collected</th>
                        <th className="py-3 px-4 text-center">Dealers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPincodeList.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-16 text-center text-slate-400">
                            <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                            <p className="font-semibold text-slate-600">No postal pincode records match the selected filters.</p>
                          </td>
                        </tr>
                      ) : (
                        filteredPincodeList.map((pin, idx) => (
                          <tr key={pin.pincode} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-3 text-center font-bold text-slate-400">
                              {idx + 1}
                            </td>

                            <td className="py-3.5 px-4 font-black text-slate-900 text-xs">
                              <span className="font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                {pin.pincode}
                              </span>
                            </td>

                            <td className="py-3.5 px-3 font-semibold text-slate-700">
                              {pin.district}
                            </td>

                            <td className="py-3.5 px-3 font-medium text-slate-600">
                              {pin.state}
                            </td>

                            <td className="py-3.5 px-4">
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

                            <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                              <Link
                                to={`/sales/dealers?pincode=${encodeURIComponent(pin.pincode)}`}
                                className="hover:underline hover:text-indigo-600"
                              >
                                {pin.totalDealers || 0}
                              </Link>
                            </td>

                            <td className="py-3.5 px-3 text-center bg-blue-50/30 font-black text-blue-700">
                              +{pin.dealersAdded || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center bg-emerald-50/30 font-bold text-emerald-800">
                              {pin.visitsCompleted || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-800">
                              {pin.quotationsAcceptedCount || 0}
                            </td>

                            <td className="py-3.5 px-3 text-center bg-teal-50/30 font-black text-teal-700">
                              ₹{((pin.quotationsAcceptedValue || 0) / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-800">
                              ₹{((pin.paymentsCollected || 0) / 100000).toFixed(2)}L
                            </td>

                            <td className="py-3.5 px-4 text-center">
                              <Link
                                to={`/sales/dealers?pincode=${encodeURIComponent(pin.pincode)}`}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-lg text-[11px] font-bold transition-colors inline-block"
                              >
                                View Dealers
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
        )}
      </div>
    </div>
  );
}
