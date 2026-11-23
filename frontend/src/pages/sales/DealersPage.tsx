import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  Plus,
  Upload,
  CalendarPlus,
  MapPin,
  Phone,
  Building2,
  ExternalLink,
  CheckSquare,
  Square,
  X,
  FileSpreadsheet,
  FileText,
  UserCheck,
  Navigation,
  Compass,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Edit2,
  Info,
  CreditCard,
  Camera,
  Trash2,
  UserMinus,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  Layers,
  User,
  SlidersHorizontal,
  Calendar,
  ChevronDown,
  Download
} from 'lucide-react';
import api from '../../services/api';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import StateDistrictSelector from '../../components/common/StateDistrictSelector';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { exportToExcelWithFilterHeader } from '../../utils/export';
import { normalizeStateName, normalizeDistrictName } from '../../utils/indiaGeo';
import { useAuthStore } from '../../stores/authStore';
import { getImageUrl } from '../../utils/image';

interface DealerUserSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  crmRole?: string;
}

interface Dealer {
  id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  altPhone?: string;
  email?: string;
  gstin?: string;
  address?: string;
  state: string;
  district: string;
  area?: string;
  pincode?: string;
  category?: string;
  isActive: boolean;
  notes?: string;
  latitude?: number;
  longitude?: number;
  locationAccuracy?: number;
  locationTag?: 'ORIGINAL' | 'OTHER' | string;
  locationAddress?: string;
  visitingCardUrl?: string;
  shopPhotoUrl?: string;
  createdById?: string;
  assignedToId?: string;
  assignedTo?: DealerUserSummary;
  gmId?: string;
  gm?: DealerUserSummary;
  rmId?: string;
  rm?: DealerUserSummary;
  smId?: string;
  sm?: DealerUserSummary;
  coordinatorId?: string;
  coordinator?: DealerUserSummary;
  asmId?: string;
  asm?: DealerUserSummary;
  createdAt?: string;
  createdBy?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    crmRole?: string;
    employee?: {
      designation?: {
        name?: string;
      };
    };
  };
  _count?: { meetings: number; quotations: number };
}

interface GeoHierarchy {
  state: string;
  districts: Array<{
    district: string;
    areas: string[];
    pincodes?: string[];
  }>;
}

interface AssignableUser {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  crmRole?: string;
  employeeCode?: string;
  designation?: string;
  isReportee: boolean;
  isSelf: boolean;
}

function PeriodSelectorDropdown({
  timeframe,
  date,
  startDate,
  endDate,
  onChange,
  onClear
}: {
  timeframe: string;
  date: string;
  startDate: string;
  endDate: string;
  onChange: (val: { timeframe?: string; date?: string; startDate?: string; endDate?: string }) => void;
  onClear: () => void;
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
    if (timeframe === 'week' || timeframe === '7day') return 'This Week';
    if (timeframe === 'month') return 'This Month';
    if (date) return `Date: ${date}`;
    if (startDate && endDate) return `${startDate} → ${endDate}`;
    return 'All Time';
  }, [timeframe, date, startDate, endDate]);

  const isCustomActive = Boolean(timeframe || date || (startDate && endDate));

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          isCustomActive
            ? 'bg-primary-50 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300 shadow-2xs'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
        }`}
      >
        <Calendar size={13} className={isCustomActive ? 'text-primary-600 dark:text-primary-400' : 'text-text-muted'} />
        <span>Period: {activeLabel}</span>
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-xl z-50 p-4 space-y-3 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-bold text-text-primary">
            <span>Filter by Added Date</span>
            {isCustomActive && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setIsOpen(false);
                }}
                className="text-[11px] text-primary-600 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'all', label: 'All Time', action: () => onChange({}) },
              { id: 'today', label: 'Today', action: () => onChange({ timeframe: 'today' }) },
              { id: 'week', label: 'This Week', action: () => onChange({ timeframe: 'week' }) },
              { id: 'month', label: 'This Month', action: () => onChange({ timeframe: 'month' }) }
            ].map((p) => {
              const active = p.id === 'all' ? !isCustomActive : timeframe === p.id && !date && !startDate;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    p.action();
                    setIsOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary-600 text-white font-semibold'
                      : 'hover:bg-surface-hover text-text-primary'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="block text-[11px] font-semibold text-text-secondary">Single Date</label>
            <input
              type="date"
              value={date || ''}
              onChange={(e) => {
                if (e.target.value) {
                  onChange({ date: e.target.value });
                  setIsOpen(false);
                }
              }}
              className="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary focus:ring-1 focus:ring-primary-500"
            />
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="block text-[11px] font-semibold text-text-secondary">Custom Range</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={startDate || ''}
                placeholder="Start"
                onChange={(e) => onChange({ startDate: e.target.value, endDate })}
                className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
              />
              <input
                type="date"
                value={endDate || ''}
                placeholder="End"
                onChange={(e) => onChange({ startDate, endDate: e.target.value })}
                className="w-full px-2 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary"
              />
            </div>
            {startDate && endDate && (
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full mt-1 px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              >
                Apply Range
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DealerFilterDropdown({
  activeCount,
  scope,
  onScopeChange,
  state,
  onStateChange,
  zoneId,
  onZoneChange,
  zones,
  district,
  onDistrictChange,
  availableDistricts,
  area,
  onAreaChange,
  availableAreas,
  assignedTo,
  onAssignedToChange,
  createdById,
  onCreatedByIdChange,
  category,
  onCategoryChange,
  isActive,
  onIsActiveChange,
  roleTier,
  onRoleTierChange,
  roleUserId,
  onRoleUserChange,
  sortBy,
  sortOrder,
  onSortChange,
  salesTeamUsers,
  allPortalUsers,
  crmRoles,
  geoHierarchy,
  onClearAll
}: {
  activeCount: number;
  scope: string;
  onScopeChange: (val: any) => void;
  state: string;
  onStateChange: (val: string) => void;
  zoneId: string;
  onZoneChange: (val: string) => void;
  zones: any[];
  district: string;
  onDistrictChange: (val: string) => void;
  availableDistricts: string[];
  area: string;
  onAreaChange: (val: string) => void;
  availableAreas: string[];
  assignedTo: string;
  onAssignedToChange: (val: string) => void;
  createdById: string;
  onCreatedByIdChange: (val: string) => void;
  category: string;
  onCategoryChange: (val: string) => void;
  isActive: string;
  onIsActiveChange: (val: string) => void;
  roleTier: string;
  onRoleTierChange: (val: string) => void;
  roleUserId: string;
  onRoleUserChange: (val: string) => void;
  sortBy: string;
  sortOrder: string;
  onSortChange: (sb: string, so: string) => void;
  salesTeamUsers: any[];
  allPortalUsers: any[];
  crmRoles: any[];
  geoHierarchy: any[];
  onClearAll: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'assignees' | 'territory' | 'attributes'>('assignees');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('.fixed') || target.closest('[data-portal]'))) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const filteredTierUsers = useMemo(() => {
    if (!roleTier) return [];
    return salesTeamUsers.filter((u) => u.crmRole?.toUpperCase() === roleTier.toUpperCase());
  }, [salesTeamUsers, roleTier]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
          activeCount > 0
            ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
            : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
        }`}
      >
        <SlidersHorizontal size={13} className={activeCount > 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-text-muted'} />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
            {activeCount}
          </span>
        )}
        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[420px] max-w-[calc(100vw-2rem)] bg-surface-card border border-border rounded-2xl shadow-2xl z-50 p-4 space-y-4 animate-in fade-in zoom-in-95 duration-100 max-h-[85vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-text-primary">Dealer Filters</span>
              {activeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                  {activeCount} active
                </span>
              )}
            </div>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Section Tabs */}
          <div className="flex items-center gap-1 p-1 bg-surface rounded-xl border border-border">
            {[
              { id: 'assignees', label: 'Assignees & Team' },
              { id: 'territory', label: 'Territory' },
              { id: 'attributes', label: 'Category & Status' }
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

          {/* Tab 1: Assignees & Team */}
          {activeTab === 'assignees' && (
            <div className="space-y-3 animate-in fade-in duration-100">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  View Scope
                </label>
                <SearchableDropdown
                  options={[
                    { value: 'all', label: 'All Visible Dealers' },
                    { value: 'my', label: 'Assigned to Me' },
                    { value: 'team', label: "My Team's Dealers" },
                    { value: 'unassigned', label: 'Unassigned Pool' }
                  ]}
                  value={scope}
                  onChange={onScopeChange}
                  placeholder="Select View Scope"
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Sales Rep / Assignee (Any Hierarchy Tier)
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Sales Representatives' },
                    ...salesTeamUsers.map((u) => ({
                      value: u.id,
                      label: `${u.firstName} ${u.lastName} (${u.crmRole || 'Sales Rep'})`
                    }))
                  ]}
                  value={assignedTo}
                  onChange={onAssignedToChange}
                  placeholder="All Sales Representatives"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Specific Role Tier
                  </label>
                  <SearchableDropdown
                    options={[
                      { value: '', label: 'Select Tier...' },
                      ...crmRoles.map((r) => ({
                        value: r.code,
                        label: `${r.name} (${r.code})`
                      }))
                    ]}
                    value={roleTier}
                    onChange={(val) => {
                      onRoleTierChange(val);
                      onRoleUserChange('');
                    }}
                    placeholder="Select Tier..."
                    allowClear={true}
                    buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Manager / User
                  </label>
                  <SearchableDropdown
                    options={[
                      { value: '', label: 'All in Tier' },
                      ...filteredTierUsers.map((u) => ({
                        value: u.id,
                        label: `${u.firstName} ${u.lastName}`
                      }))
                    ]}
                    value={roleUserId}
                    disabled={!roleTier}
                    onChange={onRoleUserChange}
                    placeholder="All in Tier"
                    allowClear={true}
                    buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Added By / Created By User
                </label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'Any Creator' },
                    ...allPortalUsers.map((u) => ({
                      value: u.id,
                      label: `${u.firstName} ${u.lastName}${u.email ? ` (${u.email})` : ''}`
                    }))
                  ]}
                  value={createdById}
                  onChange={onCreatedByIdChange}
                  placeholder="Any Creator"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Tab 2: Territory */}
          {activeTab === 'territory' && (
            <div className="space-y-3 animate-in fade-in duration-100">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">State</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All States' },
                    ...geoHierarchy.map((s) => ({ value: s.state, label: s.state }))
                  ]}
                  value={state}
                  onChange={(val) => {
                    onStateChange(val);
                    onZoneChange('');
                    onDistrictChange('');
                    onAreaChange('');
                  }}
                  placeholder="All States"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              {state && (
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">Zone</label>
                  <SearchableDropdown
                    options={[
                      { value: '', label: 'All Zones' },
                      ...zones
                        .filter((z) => z.state.toLowerCase() === state.toLowerCase() && z.isActive !== false)
                        .map((z) => ({ value: z.id, label: z.name }))
                    ]}
                    value={zoneId}
                    onChange={(val) => {
                      onZoneChange(val);
                      onDistrictChange('');
                      onAreaChange('');
                    }}
                    placeholder="All Zones"
                    allowClear={true}
                    buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">District</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Districts' },
                    ...availableDistricts.map((d: string) => ({ value: d, label: d }))
                  ]}
                  value={district}
                  onChange={(val) => {
                    onDistrictChange(val);
                    onAreaChange('');
                  }}
                  placeholder="All Districts"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">Area / Tehsil</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Areas' },
                    ...availableAreas.map((a: string) => ({ value: a, label: a }))
                  ]}
                  value={area}
                  onChange={onAreaChange}
                  placeholder="All Areas"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Tab 3: Attributes & Status */}
          {activeTab === 'attributes' && (
            <div className="space-y-3 animate-in fade-in duration-100">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">Dealer Category</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Categories' },
                    { value: 'Dealer', label: 'Dealer' },
                    { value: 'Solar Dealer', label: 'Solar Dealer' },
                    { value: 'Distributor', label: 'Distributor' },
                    { value: 'Retailer', label: 'Retailer' },
                    { value: 'EPC Contractor', label: 'EPC Contractor' }
                  ]}
                  value={category}
                  onChange={onCategoryChange}
                  placeholder="All Categories"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">Active Status</label>
                <SearchableDropdown
                  options={[
                    { value: '', label: 'All Statuses' },
                    { value: 'true', label: 'Active Only' },
                    { value: 'false', label: 'Inactive Only' }
                  ]}
                  value={isActive}
                  onChange={onIsActiveChange}
                  placeholder="All Statuses"
                  allowClear={true}
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">Sort Dealers By</label>
                <SearchableDropdown
                  options={[
                    { value: 'state:asc', label: '📍 Location (State / Dist)' },
                    { value: 'name:asc', label: '🔤 Name: A to Z' },
                    { value: 'name:desc', label: '🔤 Name: Z to A' },
                    { value: 'createdAt:asc', label: '⏱️ Earliest to Last (Oldest)' },
                    { value: 'createdAt:desc', label: '✨ Newest First (Recent)' }
                  ]}
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(val) => {
                    const [sb, so] = val.split(':');
                    onSortChange(sb, so);
                  }}
                  placeholder="Sort By..."
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-1 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-border flex justify-end">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-4 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DealerListSkeleton() {
  return (
    <div className="divide-y divide-border animate-pulse">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 flex-1">
            <div className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-700 mt-1" />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/2" />
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/4" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-6 w-16 bg-slate-200 dark:bg-slate-700 rounded-lg" />
            <div className="h-6 w-20 bg-slate-200 dark:bg-slate-700 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function DealersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlAssignedToId = searchParams.get('assignedToId') || searchParams.get('employeeId') || '';
  const urlState = searchParams.get('state') || '';
  const urlDistrict = searchParams.get('district') || '';
  const urlArea = searchParams.get('area') || '';
  const urlZoneId = searchParams.get('zoneId') || '';
  const urlScope = (searchParams.get('scope') as any) || 'all';
  const urlTimeframe = searchParams.get('timeframe') || '';
  const urlStartDate = searchParams.get('startDate') || '';
  const urlEndDate = searchParams.get('endDate') || '';
  const urlDate = searchParams.get('date') || '';
  const urlCreatedById = searchParams.get('createdById') || '';
  const urlCategory = searchParams.get('category') || '';
  const urlIsActive = searchParams.get('isActive') || '';

  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [geoHierarchy, setGeoHierarchy] = useState<GeoHierarchy[]>([]);

  // Filter States
  const [selectedState, setSelectedState] = useState(urlState);
  const [selectedZone, setSelectedZone] = useState(urlZoneId);
  const [zones, setZones] = useState<any[]>([]);
  const [selectedDistrict, setSelectedDistrict] = useState(urlDistrict);
  const [selectedArea, setSelectedArea] = useState(urlArea);
  const [assignedToFilter, setAssignedToFilter] = useState(urlAssignedToId);
  const [createdByIdFilter, setCreatedByIdFilter] = useState(urlCreatedById);
  const [categoryFilter, setCategoryFilter] = useState(urlCategory);
  const [isActiveFilter, setIsActiveFilter] = useState(urlIsActive);
  const [roleTierFilter, setRoleTierFilter] = useState('');
  const [roleUserFilter, setRoleUserFilter] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'my' | 'team' | 'unassigned'>(urlScope);
  const [timeframeFilter, setTimeframeFilter] = useState(urlTimeframe);
  const [startDateFilter, setStartDateFilter] = useState(urlStartDate);
  const [endDateFilter, setEndDateFilter] = useState(urlEndDate);
  const [dateFilter, setDateFilter] = useState(urlDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('state');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(250);

  // Portal & Team Users for Dropdown Filters
  const [salesTeamUsers, setSalesTeamUsers] = useState<any[]>([]);
  const [allPortalUsers, setAllPortalUsers] = useState<any[]>([]);

  // Sync state if URL query params change (e.g. navigation from dashboard facts)
  useEffect(() => {
    const sState = searchParams.get('state');
    const sZone = searchParams.get('zoneId');
    const sDistrict = searchParams.get('district');
    const sAssigned = searchParams.get('assignedToId') || searchParams.get('employeeId');
    const sCreated = searchParams.get('createdById');
    const sCat = searchParams.get('category');
    const sAct = searchParams.get('isActive');
    const sScope = searchParams.get('scope');
    const sArea = searchParams.get('area');
    const sTimeframe = searchParams.get('timeframe');
    const sStartDate = searchParams.get('startDate');
    const sEndDate = searchParams.get('endDate');
    const sDate = searchParams.get('date');

    if (sState !== null) setSelectedState(sState);
    if (sZone !== null) setSelectedZone(sZone);
    if (sDistrict !== null) setSelectedDistrict(sDistrict);
    if (sAssigned !== null) setAssignedToFilter(sAssigned);
    if (sCreated !== null) setCreatedByIdFilter(sCreated);
    if (sCat !== null) setCategoryFilter(sCat);
    if (sAct !== null) setIsActiveFilter(sAct);
    if (sScope !== null) setScopeFilter(sScope as any);
    if (sArea !== null) setSelectedArea(sArea);
    if (sTimeframe !== null) setTimeframeFilter(sTimeframe);
    if (sStartDate !== null) setStartDateFilter(sStartDate);
    if (sEndDate !== null) setEndDateFilter(sEndDate);
    if (sDate !== null) setDateFilter(sDate);
  }, [searchParams]);

  useEffect(() => {
    api.get('/sales/team/users')
      .then((res) => {
        if (res.data?.teamUsers && Array.isArray(res.data.teamUsers)) {
          setSalesTeamUsers(res.data.teamUsers);
        }
        if (res.data?.allUsers && Array.isArray(res.data.allUsers)) {
          setAllPortalUsers(res.data.allUsers);
        }
      })
      .catch((err) => console.error('Failed to load team users for filters:', err));
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (scopeFilter !== 'all') count++;
    if (selectedState) count++;
    if (selectedZone) count++;
    if (selectedDistrict) count++;
    if (selectedArea) count++;
    if (assignedToFilter) count++;
    if (createdByIdFilter) count++;
    if (categoryFilter) count++;
    if (isActiveFilter) count++;
    if (roleTierFilter && roleUserFilter) count++;
    if (sortBy !== 'state' || sortOrder !== 'asc') count++;
    return count;
  }, [
    scopeFilter,
    selectedState,
    selectedZone,
    selectedDistrict,
    selectedArea,
    assignedToFilter,
    createdByIdFilter,
    categoryFilter,
    isActiveFilter,
    roleTierFilter,
    roleUserFilter,
    sortBy,
    sortOrder
  ]);

  const hasAnyFilterActive = Boolean(
    activeFilterCount > 0 ||
    timeframeFilter ||
    dateFilter ||
    (startDateFilter && endDateFilter) ||
    searchQuery
  );

  const handleClearAllFilters = () => {
    setSelectedState('');
    setSelectedZone('');
    setSelectedDistrict('');
    setSelectedArea('');
    setAssignedToFilter('');
    setCreatedByIdFilter('');
    setCategoryFilter('');
    setIsActiveFilter('');
    setRoleTierFilter('');
    setRoleUserFilter('');
    setScopeFilter('all');
    setTimeframeFilter('');
    setStartDateFilter('');
    setEndDateFilter('');
    setDateFilter('');
    setSearchQuery('');
    setSortBy('state');
    setSortOrder('asc');
    setPage(1);
    setSearchParams({});
  };

  // Selected Dealers for Batch Actions
  const [selectedDealerIds, setSelectedDealerIds] = useState<Set<string>>(new Set());
  const [isSelectingAllMatching, setIsSelectingAllMatching] = useState(false);

  const { user, isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : Boolean(isSuperAdmin);

  // CRM Roles loaded dynamically from tenant configuration
  const [crmRoles, setCrmRoles] = useState<any[]>([]);

  useEffect(() => {
    api.get('/sales/roles')
      .then((res) => {
        const rolesArray = Array.isArray(res.data) ? res.data : (res.data?.crmRoles || []);
        if (rolesArray.length > 0) {
          setCrmRoles(rolesArray.filter((r: any) => r.isActive !== false));
        }
      })
      .catch((err) => console.error('Failed to load CRM roles:', err));
  }, []);

  const effectiveRoles = useMemo(() => {
    if (crmRoles && crmRoles.length > 0) {
      return [...crmRoles].sort((a, b) => (a.level || 0) - (b.level || 0));
    }
    return [
      { code: 'GM', name: 'General Manager', level: 1 },
      { code: 'RM', name: 'Regional Manager', level: 2 },
      { code: 'COORDINATOR', name: 'Sales Coordinator', level: 3 },
      { code: 'SM', name: 'Sales Manager', level: 4 },
      { code: 'ASM', name: 'Area Sales Manager', level: 5 },
      { code: 'EXECUTIVE', name: 'Sales Executive', level: 6 }
    ];
  }, [crmRoles]);

  const lowestLevel = useMemo(() => {
    return effectiveRoles.length > 0 ? Math.max(...effectiveRoles.map((r) => r.level)) : 6;
  }, [effectiveRoles]);

  const viewerLevel = useMemo(() => {
    if (isAdmin) return 0;
    const roleCode = (user?.crmRole || '').toUpperCase();
    const matched = effectiveRoles.find((r) => r.code.toUpperCase() === roleCode);
    if (matched) return matched.level;
    return lowestLevel;
  }, [user, isAdmin, effectiveRoles, lowestLevel]);

  const isLowestLevelUser = !isAdmin && viewerLevel >= lowestLevel;

  const getDealerHierarchyPills = (d: Dealer) => {
    if (isLowestLevelUser) return [];

    const pills: Array<{
      roleCode: string;
      label: string;
      fullName: string;
      userName: string;
      badgeClass: string;
    }> = [];

    for (const r of effectiveRoles) {
      if (r.level <= viewerLevel) continue;

      const code = r.code.toUpperCase();
      let person: any = null;
      let badgeClass = '';
      let label = code;

      if (code === 'GM' && d.gm) {
        person = d.gm;
        badgeClass = 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      } else if (code === 'RM' && d.rm) {
        person = d.rm;
        badgeClass = 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      } else if (code === 'COORDINATOR' && d.coordinator) {
        person = d.coordinator;
        label = 'Coord';
        badgeClass = 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      } else if (code === 'SM' && d.sm) {
        person = d.sm;
        badgeClass = 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800';
      } else if (code === 'ASM' && d.asm) {
        person = d.asm;
        badgeClass = 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800';
      } else if (code === 'EXECUTIVE' && d.assignedTo) {
        const isAlreadyShown =
          (d.gm && d.assignedTo.id === d.gm.id) ||
          (d.rm && d.assignedTo.id === d.rm.id) ||
          (d.coordinator && d.assignedTo.id === d.coordinator.id) ||
          (d.sm && d.assignedTo.id === d.sm.id) ||
          (d.asm && d.assignedTo.id === d.asm.id);
        if (!isAlreadyShown) {
          person = d.assignedTo;
          label = 'Rep';
          badgeClass = 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
        }
      }

      if (person) {
        pills.push({
          roleCode: code,
          label,
          fullName: r.name,
          userName: `${person.firstName || ''} ${person.lastName || ''}`.trim(),
          badgeClass
        });
      }
    }

    return pills;
  };

  // Modals & Assignment State
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignModalInitialTab, setAssignModalInitialTab] = useState<'assign' | 'unassign'>('assign');
  const [assigningDealerSingle, setAssigningDealerSingle] = useState<Dealer | null>(null);
  const [editingDealer, setEditingDealer] = useState<Dealer | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  
  // Assignment permission state
  const [canAssign, setCanAssign] = useState(false);

  // Load Geographic Hierarchy for cascading dropdowns
  const fetchGeoHierarchy = async () => {
    try {
      const res = await api.get('/sales/dealers/geo-hierarchy');
      setGeoHierarchy(res.data || []);
    } catch (err) {
      console.error('Failed to load geo hierarchy', err);
    }
  };

  // Load Dealers List
  const fetchDealers = async () => {
    setLoading(true);
    try {
      const params: any = { page };
      if (pageSize === 'all') {
        params.limit = 'all';
        params.all = 'true';
      } else {
        params.limit = pageSize;
      }
      if (selectedState) params.state = selectedState;
      if (selectedZone) params.zoneId = selectedZone;
      if (selectedDistrict) params.district = selectedDistrict;
      if (selectedArea) params.area = selectedArea;
      if (assignedToFilter) params.assignedToId = assignedToFilter;
      if (createdByIdFilter) params.createdById = createdByIdFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (isActiveFilter) params.isActive = isActiveFilter;
      if (roleTierFilter && roleUserFilter) {
        if (roleTierFilter === 'SM') params.smId = roleUserFilter;
        else if (roleTierFilter === 'ASM') params.asmId = roleUserFilter;
        else if (roleTierFilter === 'COORDINATOR') params.coordinatorId = roleUserFilter;
        else if (roleTierFilter === 'RM') params.rmId = roleUserFilter;
        else if (roleTierFilter === 'GM') params.gmId = roleUserFilter;
        else if (roleTierFilter === 'EXECUTIVE') params.fieldAssigneeId = roleUserFilter;
      }
      if (scopeFilter && scopeFilter !== 'all') params.scope = scopeFilter;
      if (timeframeFilter) params.timeframe = timeframeFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;
      if (dateFilter) params.date = dateFilter;
      if (searchQuery) params.search = searchQuery;
      if (sortBy) params.sortBy = sortBy;
      if (sortOrder) params.sortOrder = sortOrder;

      const res = await api.get('/sales/dealers', { params });
      setDealers(res.data?.dealers || []);
      setTotal(res.data?.pagination?.total || 0);
    } catch (err) {
      console.error('Failed to fetch dealers', err);
    } finally {
      setLoading(false);
    }
  };

  // Select all matching dealers across all pages
  const handleSelectAllMatchingDealers = async () => {
    setIsSelectingAllMatching(true);
    try {
      const params: any = { all: 'true', limit: 10000 };
      if (selectedState) params.state = selectedState;
      if (selectedZone) params.zoneId = selectedZone;
      if (selectedDistrict) params.district = selectedDistrict;
      if (selectedArea) params.area = selectedArea;
      if (assignedToFilter) params.assignedToId = assignedToFilter;
      if (createdByIdFilter) params.createdById = createdByIdFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (isActiveFilter) params.isActive = isActiveFilter;
      if (roleTierFilter && roleUserFilter) {
        if (roleTierFilter === 'SM') params.smId = roleUserFilter;
        else if (roleTierFilter === 'ASM') params.asmId = roleUserFilter;
        else if (roleTierFilter === 'COORDINATOR') params.coordinatorId = roleUserFilter;
        else if (roleTierFilter === 'RM') params.rmId = roleUserFilter;
        else if (roleTierFilter === 'GM') params.gmId = roleUserFilter;
        else if (roleTierFilter === 'EXECUTIVE') params.fieldAssigneeId = roleUserFilter;
      }
      if (scopeFilter && scopeFilter !== 'all') params.scope = scopeFilter;
      if (timeframeFilter) params.timeframe = timeframeFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;
      if (dateFilter) params.date = dateFilter;
      if (searchQuery) params.search = searchQuery;
      const res = await api.get('/sales/dealers', { params });
      const allList = res.data?.dealers || [];
      setSelectedDealerIds(new Set(allList.map((d: any) => d.id)));
    } catch (err) {
      console.error('Failed to select all matching dealers', err);
    } finally {
      setIsSelectingAllMatching(false);
    }
  };

  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      const params: any = { all: 'true', limit: 10000 };
      if (selectedState) params.state = selectedState;
      if (selectedZone) params.zoneId = selectedZone;
      if (selectedDistrict) params.district = selectedDistrict;
      if (selectedArea) params.area = selectedArea;
      if (assignedToFilter) params.assignedToId = assignedToFilter;
      if (createdByIdFilter) params.createdById = createdByIdFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (isActiveFilter) params.isActive = isActiveFilter;
      if (roleTierFilter && roleUserFilter) {
        if (roleTierFilter === 'SM') params.smId = roleUserFilter;
        else if (roleTierFilter === 'ASM') params.asmId = roleUserFilter;
        else if (roleTierFilter === 'COORDINATOR') params.coordinatorId = roleUserFilter;
        else if (roleTierFilter === 'RM') params.rmId = roleUserFilter;
        else if (roleTierFilter === 'GM') params.gmId = roleUserFilter;
        else if (roleTierFilter === 'EXECUTIVE') params.fieldAssigneeId = roleUserFilter;
      }
      if (scopeFilter && scopeFilter !== 'all') params.scope = scopeFilter;
      if (timeframeFilter) params.timeframe = timeframeFilter;
      if (startDateFilter) params.startDate = startDateFilter;
      if (endDateFilter) params.endDate = endDateFilter;
      if (dateFilter) params.date = dateFilter;
      if (searchQuery) params.search = searchQuery;

      const res = await api.get('/sales/dealers', { params });
      const exportList = res.data?.dealers || dealers;

      if (!exportList.length) return;

      const exportData = exportList.map((d: any) => {
        const addedByName = d.createdByUser
          ? `${d.createdByUser.firstName || ''} ${d.createdByUser.lastName || ''}`.trim()
          : '';
        const repName = d.assignedTo
          ? `${d.assignedTo.firstName || ''} ${d.assignedTo.lastName || ''}`.trim()
          : '';
        const asmName = d.asm
          ? `${d.asm.firstName || ''} ${d.asm.lastName || ''}`.trim()
          : '';
        const smName = d.sm
          ? `${d.sm.firstName || ''} ${d.sm.lastName || ''}`.trim()
          : '';
        const coordName = d.coordinator
          ? `${d.coordinator.firstName || ''} ${d.coordinator.lastName || ''}`.trim()
          : '';
        const rmName = d.rm
          ? `${d.rm.firstName || ''} ${d.rm.lastName || ''}`.trim()
          : '';
        const gmName = d.gm
          ? `${d.gm.firstName || ''} ${d.gm.lastName || ''}`.trim()
          : '';

        return {
          'Firm Name': d.name || '',
          'Legal / Trade Name': d.legalName || '',
          'Contact Person': d.contactPerson || '',
          'Primary Phone': d.phone || '',
          'Alt Phone': d.altPhone || '',
          'Email': d.email || '',
          'GSTIN': d.gstin || '',
          'State': d.state || '',
          'District': d.district || '',
          'Area / Tehsil': d.area || '',
          'Address': d.address || '',
          'Pincode': d.pincode || '',
          'Category': d.category || 'Dealer',
          'Status': d.isActive ? 'Active' : 'Inactive',
          'Added Date': d.createdAt ? new Date(d.createdAt).toLocaleDateString('en-IN') : '',
          'Added By': addedByName,
          'Field Sales Rep': repName,
          'Area Sales Manager (ASM)': asmName,
          'Sales Manager (SM)': smName,
          'Sales Coordinator': coordName,
          'Regional Manager (RM)': rmName,
          'General Manager (GM)': gmName,
          'Visits Count': d._count?.meetings || 0,
          'Quotations Count': d._count?.quotations || 0,
        };
      });

      const repLabel = assignedToFilter
        ? `${salesTeamUsers.find((u) => u.id === assignedToFilter)?.firstName || ''} ${salesTeamUsers.find((u) => u.id === assignedToFilter)?.lastName || ''}`.trim()
        : undefined;
      const authorLabel = createdByIdFilter
        ? `${allPortalUsers.find((u) => u.id === createdByIdFilter)?.firstName || ''} ${allPortalUsers.find((u) => u.id === createdByIdFilter)?.lastName || ''}`.trim()
        : undefined;
      const tierUserLabel = roleTierFilter && roleUserFilter
        ? `${roleTierFilter}: ${salesTeamUsers.find((u) => u.id === roleUserFilter)?.firstName || ''} ${salesTeamUsers.find((u) => u.id === roleUserFilter)?.lastName || ''}`.trim()
        : undefined;
      const zoneLabel = selectedZone
        ? zones.find((z) => z.id === selectedZone)?.name || selectedZone
        : undefined;

      exportToExcelWithFilterHeader(
        exportData,
        `Dealers_Export_${new Date().toISOString().slice(0, 10)}`,
        {
          title: 'Dealers & Partners Registry Report',
          filters: {
            'Search': searchQuery || undefined,
            'Period': timeframeFilter || (startDateFilter && endDateFilter ? `${startDateFilter} to ${endDateFilter}` : dateFilter || undefined),
            'Scope': scopeFilter !== 'all' ? (scopeFilter === 'my' ? 'Assigned to Me' : scopeFilter === 'team' ? "My Team's Dealers" : 'Unassigned Pool') : undefined,
            'State': selectedState || undefined,
            'Zone': zoneLabel,
            'District': selectedDistrict || undefined,
            'Area': selectedArea || undefined,
            'Category': categoryFilter || undefined,
            'Status': isActiveFilter === 'true' ? 'Active' : isActiveFilter === 'false' ? 'Inactive' : undefined,
            'Sales Rep': repLabel,
            'Hierarchy Tier': tierUserLabel,
            'Added By': authorLabel
          }
        },
        'Dealers'
      );
    } catch (err) {
      console.error('Failed to export dealers to excel', err);
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Check if current user can assign dealers
  const checkAssignmentPermission = async () => {
    try {
      const res = await api.get('/sales/dealers/assignable-users');
      setCanAssign(res.data?.canAssign || false);
    } catch (err) {
      console.error('Failed to check assignment permissions', err);
    }
  };

  // Load CRM Zones for State/Zone drilldown
  const fetchZones = async () => {
    try {
      const res = await api.get('/sales/zones');
      setZones(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load CRM zones', err);
    }
  };

  useEffect(() => {
    fetchGeoHierarchy();
    fetchZones();
    checkAssignmentPermission();
  }, []);

  useEffect(() => {
    fetchDealers();
  }, [
    selectedState,
    selectedZone,
    selectedDistrict,
    selectedArea,
    assignedToFilter,
    createdByIdFilter,
    categoryFilter,
    isActiveFilter,
    roleTierFilter,
    roleUserFilter,
    scopeFilter,
    timeframeFilter,
    startDateFilter,
    endDateFilter,
    dateFilter,
    page,
    pageSize,
    sortBy,
    sortOrder
  ]);

  // Handle Search on Enter or debounced
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchDealers();
  };

  // Available districts based on selected state & zone
  const availableDistricts = useMemo(() => {
    if (!selectedState) {
      const set = new Set<string>();
      geoHierarchy.forEach((s) => s.districts.forEach((d) => set.add(d.district)));
      return Array.from(set).sort();
    }
    if (selectedZone) {
      const z = zones.find((item) => item.id === selectedZone);
      if (z && z.districts && z.districts.length > 0) {
        return z.districts.slice().sort();
      }
    }
    const stateObj = geoHierarchy.find((s) => s.state.toLowerCase() === selectedState.toLowerCase());
    return (stateObj?.districts || []).map((d) => d.district).sort();
  }, [geoHierarchy, selectedState, selectedZone, zones]);

  // Available areas based on selected district
  const availableAreas = useMemo(() => {
    if (!selectedDistrict) return [];
    for (const s of geoHierarchy) {
      const d = s.districts.find((item) => item.district.toLowerCase() === selectedDistrict.toLowerCase());
      if (d) return d.areas.sort();
    }
    return [];
  }, [geoHierarchy, selectedDistrict]);

  // Toggle selection
  const toggleSelectAll = () => {
    if (selectedDealerIds.size === dealers.length && dealers.length > 0) {
      setSelectedDealerIds(new Set());
    } else {
      setSelectedDealerIds(new Set(dealers.map((d) => d.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedDealerIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedDealerIds(next);
  };

  const selectedDealersList = useMemo(() => {
    return dealers.filter((d) => selectedDealerIds.has(d.id));
  }, [dealers, selectedDealerIds]);

  return (
    <div className="space-y-6 max-w-full overflow-x-hidden">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary flex items-center gap-2">
            <Building2 className="text-primary-500" />
            <span>Dealers & Partners Registry</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Browse verified solar dealers, assign territories to sales executives, and schedule field routes.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExportingExcel || dealers.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-border rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
            title="Export filtered dealers to Excel (.xlsx)"
          >
            <Download size={14} className={isExportingExcel ? 'animate-bounce text-primary-500' : 'text-text-muted'} />
            <span>{isExportingExcel ? 'Exporting...' : 'Export Excel'}</span>
          </button>
          <button
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-border rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors shadow-2xs cursor-pointer"
          >
            <Upload size={14} />
            <span>Import Excel</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-xl transition-all shadow-sm shadow-primary-500/20 cursor-pointer"
          >
            <Plus size={15} />
            <span>Add Manual Dealer</span>
          </button>
        </div>
      </div>

      {/* Unified Executive Command Bar */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          
          {/* Search Box */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search firm name, contact person, phone, GSTIN, city..."
              className="w-full pl-9 pr-9 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-primary-500 focus:outline-hidden transition-all"
            />
            <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                className="absolute right-3 top-2.5 text-text-muted hover:text-text-primary"
              >
                <X size={14} />
              </button>
            )}
          </form>

          {/* Controls: Period Popover + Filter Popover + Clear Button */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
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
                setPage(1);
              }}
              onClear={() => {
                setTimeframeFilter('');
                setDateFilter('');
                setStartDateFilter('');
                setEndDateFilter('');
                setPage(1);
              }}
            />

            <DealerFilterDropdown
              activeCount={activeFilterCount}
              scope={scopeFilter}
              onScopeChange={(val) => { setScopeFilter(val); setPage(1); }}
              state={selectedState}
              onStateChange={(val) => { setSelectedState(val); setPage(1); }}
              zoneId={selectedZone}
              onZoneChange={(val) => { setSelectedZone(val); setPage(1); }}
              zones={zones}
              district={selectedDistrict}
              onDistrictChange={(val) => { setSelectedDistrict(val); setPage(1); }}
              availableDistricts={availableDistricts}
              area={selectedArea}
              onAreaChange={(val) => { setSelectedArea(val); setPage(1); }}
              availableAreas={availableAreas}
              assignedTo={assignedToFilter}
              onAssignedToChange={(val) => { setAssignedToFilter(val); setPage(1); }}
              createdById={createdByIdFilter}
              onCreatedByIdChange={(val) => { setCreatedByIdFilter(val); setPage(1); }}
              category={categoryFilter}
              onCategoryChange={(val) => { setCategoryFilter(val); setPage(1); }}
              isActive={isActiveFilter}
              onIsActiveChange={(val) => { setIsActiveFilter(val); setPage(1); }}
              roleTier={roleTierFilter}
              onRoleTierChange={(val) => { setRoleTierFilter(val); setPage(1); }}
              roleUserId={roleUserFilter}
              onRoleUserChange={(val) => { setRoleUserFilter(val); setPage(1); }}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSortChange={(sb, so) => { setSortBy(sb); setSortOrder(so as any); setPage(1); }}
              salesTeamUsers={salesTeamUsers}
              allPortalUsers={allPortalUsers}
              crmRoles={effectiveRoles}
              geoHierarchy={geoHierarchy}
              onClearAll={handleClearAllFilters}
            />

            {hasAnyFilterActive && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
                title="Reset All Filters"
              >
                <X size={13} />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Pills Bar */}
        {hasAnyFilterActive && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 text-xs">
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider">
              Active:
            </span>

            {/* Timeframe pill */}
            {(timeframeFilter || dateFilter || (startDateFilter && endDateFilter)) && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-medium">
                <span>Period: {timeframeFilter === 'today' ? 'Today' : timeframeFilter === 'week' ? 'This Week' : timeframeFilter === 'month' ? 'This Month' : dateFilter ? `Date ${dateFilter}` : `${startDateFilter} → ${endDateFilter}`}</span>
                <button
                  type="button"
                  onClick={() => {
                    setTimeframeFilter('');
                    setDateFilter('');
                    setStartDateFilter('');
                    setEndDateFilter('');
                    setPage(1);
                  }}
                  className="hover:text-blue-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Scope pill */}
            {scopeFilter !== 'all' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-medium">
                <span>Scope: {scopeFilter === 'my' ? 'My Dealers' : scopeFilter === 'team' ? "My Team's Dealers" : 'Unassigned Pool'}</span>
                <button
                  type="button"
                  onClick={() => { setScopeFilter('all'); setPage(1); }}
                  className="hover:text-indigo-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* State pill */}
            {selectedState && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium">
                <span>State: {selectedState}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedState('');
                    setSelectedZone('');
                    setSelectedDistrict('');
                    setSelectedArea('');
                    setPage(1);
                  }}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Zone pill */}
            {selectedZone && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium">
                <span>Zone: {zones.find((z) => z.id === selectedZone)?.name || selectedZone}</span>
                <button
                  type="button"
                  onClick={() => { setSelectedZone(''); setPage(1); }}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* District pill */}
            {selectedDistrict && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium">
                <span>District: {selectedDistrict}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDistrict('');
                    setSelectedArea('');
                    setPage(1);
                  }}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Area pill */}
            {selectedArea && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium">
                <span>Area: {selectedArea}</span>
                <button
                  type="button"
                  onClick={() => { setSelectedArea(''); setPage(1); }}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Assignee pill */}
            {assignedToFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 font-medium">
                <span>
                  Assignee: {salesTeamUsers.find((u) => u.id === assignedToFilter)?.firstName || ''} {salesTeamUsers.find((u) => u.id === assignedToFilter)?.lastName || assignedToFilter}
                </span>
                <button
                  type="button"
                  onClick={() => { setAssignedToFilter(''); setPage(1); }}
                  className="hover:text-violet-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Specific Tier Assignee pill */}
            {roleTierFilter && roleUserFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 font-medium">
                <span>
                  {roleTierFilter}: {salesTeamUsers.find((u) => u.id === roleUserFilter)?.firstName || ''} {salesTeamUsers.find((u) => u.id === roleUserFilter)?.lastName || roleUserFilter}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRoleTierFilter('');
                    setRoleUserFilter('');
                    setPage(1);
                  }}
                  className="hover:text-teal-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Added By / Created By pill */}
            {createdByIdFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-medium">
                <span>
                  Added By: {allPortalUsers.find((u) => u.id === createdByIdFilter)?.firstName || ''} {allPortalUsers.find((u) => u.id === createdByIdFilter)?.lastName || createdByIdFilter}
                </span>
                <button
                  type="button"
                  onClick={() => { setCreatedByIdFilter(''); setPage(1); }}
                  className="hover:text-amber-950 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Category pill */}
            {categoryFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-medium">
                <span>Category: {categoryFilter}</span>
                <button
                  type="button"
                  onClick={() => { setCategoryFilter(''); setPage(1); }}
                  className="hover:text-emerald-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Active Status pill */}
            {isActiveFilter && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-medium">
                <span>Status: {isActiveFilter === 'true' ? 'Active' : 'Inactive'}</span>
                <button
                  type="button"
                  onClick={() => { setIsActiveFilter(''); setPage(1); }}
                  className="hover:text-sky-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {/* Search query pill */}
            {searchQuery && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-medium">
                <span>Query: "{searchQuery}"</span>
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setPage(1); }}
                  className="hover:text-slate-900 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer ml-auto"
            >
              Reset all
            </button>
          </div>
        )}
      </div>

      {/* Floating Batch Action Bar when dealers are selected */}
      {selectedDealerIds.size > 0 && (
        <div className="sticky top-16 z-20 bg-slate-900 text-white p-3 sm:px-5 rounded-2xl shadow-xl flex items-center justify-between gap-4 animate-in slide-in-from-top-4 duration-200">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-xl bg-primary-500 text-white font-bold text-xs flex items-center justify-center">
              {selectedDealerIds.size}
            </span>
            <div className="text-xs">
              <span className="font-bold">{selectedDealerIds.size} Dealers Selected</span>
              <span className="text-slate-400 hidden sm:inline"> — Ready for assignment or visit scheduling</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setSelectedDealerIds(new Set())}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              Deselect All
            </button>

            {/* Assign Dealers Button (Managers only) */}
            {canAssign && (
              <button
                onClick={() => {
                  setAssigningDealerSingle(null);
                  setAssignModalInitialTab('assign');
                  setShowAssignModal(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-md cursor-pointer"
              >
                <UserCheck size={15} />
                <span>Assign to Sales Rep</span>
              </button>
            )}

            {/* Unassign Dealers Button (Managers only) */}
            {canAssign && (
              <button
                onClick={() => {
                  setAssigningDealerSingle(null);
                  setAssignModalInitialTab('unassign');
                  setShowAssignModal(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl transition-all shadow-md cursor-pointer"
              >
                <UserMinus size={15} />
                <span>Unassign</span>
              </button>
            )}

            {/* Schedule Meetings Button */}
            <button
              onClick={() => {
                const ids = Array.from(selectedDealerIds).join(',');
                navigate(`/sales/meetings/schedule?dealerIds=${ids}`, {
                  state: { dealers: selectedDealersList }
                });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-primary-500 hover:bg-primary-400 text-white rounded-xl transition-all shadow-md cursor-pointer"
            >
              <CalendarPlus size={15} />
              <span>Schedule Meetings</span>
            </button>
          </div>
        </div>
      )}

      {/* Dealers List */}
      <div className="bg-surface-card border border-border rounded-2xl overflow-hidden shadow-2xs">
        
        {/* Select All Matching Dealers across all pages banner */}
        {selectedDealerIds.size > 0 && selectedDealerIds.size === dealers.length && total > dealers.length && (
          <div className="px-5 py-2.5 bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              All <span className="font-bold">{dealers.length}</span> dealers on this page are selected.
            </div>
            <button
              onClick={handleSelectAllMatchingDealers}
              disabled={isSelectingAllMatching}
              className="font-bold text-indigo-700 dark:text-indigo-300 underline hover:text-indigo-900 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSelectingAllMatching && <Loader2 size={13} className="animate-spin" />}
              <span>Select all {total} dealers matching this filter</span>
            </button>
          </div>
        )}

        {/* Table Controls Header */}
        <div className="px-5 py-3 border-b border-border bg-slate-50/50 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-3 text-xs text-text-secondary">
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-2 font-semibold text-text-primary hover:text-primary-600 transition-colors cursor-pointer"
            >
              {selectedDealerIds.size > 0 && selectedDealerIds.size === dealers.length ? (
                <CheckSquare size={16} className="text-primary-600" />
              ) : (
                <Square size={16} className="text-text-muted" />
              )}
              <span>Select All in this View ({dealers.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-xs text-text-secondary">
              <span className="font-medium">Rows per page:</span>
              <SearchableDropdown
                options={[
                  { value: '100', label: '100' },
                  { value: '250', label: '250 (Default)' },
                  { value: '500', label: '500' },
                  { value: '1000', label: '1000' },
                  { value: 'all', label: `All (${total})` }
                ]}
                value={String(pageSize)}
                onChange={(val) => {
                  const parsed = val === 'all' ? 'all' : Number(val);
                  setPageSize(parsed);
                  setPage(1);
                }}
                className="w-32"
                buttonClassName="px-2.5 py-1 bg-surface border border-border rounded-lg text-xs font-semibold text-text-primary focus:outline-hidden focus:ring-1 focus:ring-primary-500 cursor-pointer flex items-center justify-between"
              />
            </div>

            <div>
              Showing <span className="font-semibold text-text-primary">{dealers.length}</span> of <span className="font-bold text-text-primary">{total}</span> dealers
            </div>
          </div>
        </div>

        {loading && dealers.length === 0 ? (
          <DealerListSkeleton />
        ) : dealers.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Building2 size={36} className="mx-auto text-text-muted" />
            <h3 className="text-sm font-bold text-text-primary">No Dealers Found</h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto">
              No dealers match your current geographic or search filters. Try selecting a different area or click "Add Manual Dealer".
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {dealers.map((d) => {
              const isSelected = selectedDealerIds.has(d.id);
              const isOriginalLocation = (d.locationTag || 'ORIGINAL').toUpperCase() === 'ORIGINAL';

              return (
                <div
                  key={d.id}
                  onClick={() => toggleSelectOne(d.id)}
                  className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-primary-50/40 dark:bg-primary-950/20' : 'hover:bg-surface-hover'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectOne(d.id);
                      }}
                      className="mt-0.5 text-text-muted hover:text-primary-600"
                    >
                      {isSelected ? (
                        <CheckSquare size={18} className="text-primary-600" />
                      ) : (
                        <Square size={18} />
                      )}
                    </button>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/sales/dealers/${d.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold text-sm text-text-primary hover:text-primary-600 transition-colors inline-flex items-center gap-1.5 group"
                          title="View Dealer Details"
                        >
                          <span>{d.name}</span>
                          <ExternalLink size={12} className="opacity-0 group-hover:opacity-100 transition-opacity text-primary-500" />
                        </Link>
                        
                        {d.category && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-text-secondary border border-border">
                            {d.category}
                          </span>
                        )}

                        {/* Location Tag Badge */}
                        {isOriginalLocation ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300"
                            title={d.latitude ? `GPS: ${d.latitude.toFixed(4)}, ${d.longitude?.toFixed(4)}` : 'On-Site Location'}
                          >
                            <Navigation size={10} />
                            <span>Original Site</span>
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300"
                            title="Location tagged as Somewhere Else / Office / Remote"
                          >
                            <Compass size={10} />
                            <span>Somewhere Else</span>
                          </span>
                        )}

                        {/* GSTIN Badge */}
                        {d.gstin && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-900 text-white shadow-2xs">
                            <ShieldCheck size={11} className="text-emerald-400" />
                            <span>GST: {d.gstin}</span>
                          </span>
                        )}

                        {/* Visiting Card Badge */}
                        {d.visitingCardUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewImage({
                                url: getImageUrl(d.visitingCardUrl),
                                title: `${d.name} — Visiting Card`
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer shadow-2xs"
                            title="View Visiting Card"
                          >
                            <CreditCard size={10} className="text-blue-600 dark:text-blue-400" />
                            <span>Visiting Card</span>
                          </button>
                        )}

                        {/* Shop Photo Badge */}
                        {d.shopPhotoUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewImage({
                                url: getImageUrl(d.shopPhotoUrl),
                                title: `${d.name} — Shop Photo`
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-colors cursor-pointer shadow-2xs"
                            title="View Shop Photo"
                          >
                            <Camera size={10} className="text-purple-600 dark:text-purple-400" />
                            <span>Shop Photo</span>
                          </button>
                        )}
                      </div>

                      <div className="text-xs text-text-secondary flex items-center gap-3 flex-wrap">
                        {d.contactPerson && (
                          <span className="font-medium text-text-primary">
                            {d.contactPerson}
                          </span>
                        )}
                        <a
                          href={`tel:${d.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-semibold text-primary-600 dark:text-primary-400 hover:underline"
                        >
                          <Phone size={12} />
                          <span>{d.phone}</span>
                        </a>
                        {d.altPhone && <span className="text-text-muted">/ {d.altPhone}</span>}
                      </div>

                      <div className="text-xs text-text-muted flex items-center gap-1.5 flex-wrap">
                        <MapPin size={12} className="flex-shrink-0 text-slate-400" />
                        <span>
                          {d.area ? `${d.area}, ` : ''}{d.district}, {d.state} {d.pincode ? `— PIN: ${d.pincode}` : ''}
                        </span>
                        {d.address && <span className="truncate max-w-xs text-slate-500"> · {d.address}</span>}
                      </div>

                      {/* Added By & Created Date Badge */}
                      <div className="text-[11px] text-text-muted flex items-center gap-2 flex-wrap pt-0.5">
                        {d.createdBy && (
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 text-[11px] font-medium"
                            title={`Added by ${d.createdBy.firstName} ${d.createdBy.lastName}${d.createdBy.email ? ` (${d.createdBy.email})` : ''}`}
                          >
                            <UserPlus size={11} className="text-teal-600 dark:text-teal-400" />
                            <span className="text-text-muted">Added by:</span>
                            <span className="font-semibold text-text-primary">
                              {d.createdBy.firstName} {d.createdBy.lastName}
                            </span>
                            {(d.createdBy.crmRole || d.createdBy.employee?.designation?.name) && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-teal-200/60 dark:bg-teal-900/60 text-teal-900 dark:text-teal-200 ml-0.5">
                                {d.createdBy.crmRole || d.createdBy.employee?.designation?.name}
                              </span>
                            )}
                          </span>
                        )}
                        {d.createdAt && (
                          <span className="text-[10px] text-text-muted font-normal">
                            on {new Date(d.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>

                      {/* Dynamic Sales Hierarchy Chain (Hidden for lowest level; top-to-bottom only for managers) */}
                      {!isLowestLevelUser && (
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
                          <span className="text-[11px] text-text-muted font-medium flex items-center gap-1">
                            <UserCheck size={12} className="text-indigo-500" />
                            <span>Hierarchy:</span>
                          </span>
                          {(() => {
                            const pills = getDealerHierarchyPills(d);
                            if (pills.length === 0) {
                              return <span className="text-amber-600 dark:text-amber-400 text-[11px] font-medium italic">Unassigned</span>;
                            }
                            return pills.map((p, idx) => (
                              <React.Fragment key={p.roleCode}>
                                {idx > 0 && <span className="text-slate-400 text-[10px]">→</span>}
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] font-medium ${p.badgeClass}`}
                                  title={`${p.fullName}: ${p.userName}`}
                                >
                                  <span className="font-bold text-[9px] uppercase tracking-wider opacity-80">{p.label}</span>
                                  <span>{p.userName}</span>
                                </span>
                              </React.Fragment>
                            ));
                          })()}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Meta & Actions */}
                  <div className="flex items-center gap-3 pl-8 sm:pl-0 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    <div className="text-right text-[11px] text-text-muted hidden md:block">
                      <div>{d._count?.meetings || 0} Visits Logged</div>
                      {d.assignedTo ? (
                        <div className="text-indigo-600 dark:text-indigo-400 font-semibold flex items-center justify-end gap-1">
                          <UserCheck size={11} />
                          <span>{d.assignedTo.firstName || ''} {d.assignedTo.lastName || ''}</span>
                          {d.assignedTo.crmRole && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 ml-0.5">
                              {d.assignedTo.crmRole}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-amber-600 dark:text-amber-400 font-medium">Unassigned</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => navigate(`/sales/dealers/${d.id}`)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-secondary hover:text-primary-600 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        title="View Dealer Details"
                      >
                        <ExternalLink size={13} className="text-primary-500" />
                        <span>View</span>
                      </button>

                      {/* Edit Dealer Button (Only Creator or Super Admin) */}
                      {(isAdmin || d.createdById === user?.id || d.createdBy?.id === user?.id) && (
                        <button
                          onClick={() => setEditingDealer(d)}
                          className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-secondary hover:text-amber-600 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                          title="Edit dealer information"
                        >
                          <Edit2 size={13} className="text-amber-500" />
                          <span>Edit</span>
                        </button>
                      )}

                      {canAssign && (
                        <button
                          onClick={() => {
                            setAssigningDealerSingle(d);
                            setAssignModalInitialTab('assign');
                            setShowAssignModal(true);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-secondary hover:text-indigo-600 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                          title="Assign or reassign sales representative"
                        >
                          <UserCheck size={13} className="text-indigo-500" />
                          <span className="hidden sm:inline">Assign</span>
                        </button>
                      )}

                      {canAssign && (d.assignedTo || d.asm || d.sm || d.rm || d.gm) && (
                        <button
                          onClick={() => {
                            setAssigningDealerSingle(d);
                            setAssignModalInitialTab('unassign');
                            setShowAssignModal(true);
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                          title="Unassign or remove sales representative"
                        >
                          <UserMinus size={13} />
                          <span className="hidden sm:inline">Unassign</span>
                        </button>
                      )}

                      <button
                        onClick={() => navigate(`/sales/quotations/new?dealerId=${d.id}`)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-secondary hover:text-primary-600 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                        title="Create quotation for this dealer"
                      >
                        <FileText size={13} className="text-primary-500" />
                        <span>Quote</span>
                      </button>

                      <button
                        onClick={() => {
                          navigate(`/sales/meetings/schedule?dealerIds=${d.id}`, {
                            state: { dealers: [d] }
                          });
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-primary rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <CalendarPlus size={13} className="text-primary-500" />
                        <span>Schedule</span>
                      </button>

                      {isAdmin && (
                        <button
                          onClick={async () => {
                            if (window.confirm(`Are you sure you want to permanently delete dealer "${d.name}"? This action cannot be undone.`)) {
                              try {
                                await api.delete(`/sales/dealers/${d.id}`);
                                fetchDealers();
                              } catch (err: any) {
                                alert(err.response?.data?.message || 'Failed to delete dealer');
                              }
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-red-200 hover:bg-red-50 text-red-600 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                          title="Delete dealer (Admin only)"
                        >
                          <Trash2 size={13} />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        <div className="px-5 py-3 border-t border-border bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-secondary">
          <div>
            Showing <span className="font-semibold text-text-primary">{dealers.length === 0 ? 0 : (pageSize === 'all' ? 1 : (page - 1) * Number(pageSize) + 1)}</span> to{' '}
            <span className="font-semibold text-text-primary">{pageSize === 'all' ? total : Math.min(page * Number(pageSize), total)}</span> of{' '}
            <span className="font-bold text-text-primary">{total}</span> dealers
          </div>
          {pageSize !== 'all' && Math.ceil(total / Number(pageSize)) > 1 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 border border-border rounded-xl text-xs font-semibold disabled:opacity-40 hover:bg-surface-hover transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed bg-surface text-text-primary"
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>
              <span className="font-semibold text-text-primary px-2">
                Page {page} of {Math.ceil(total / Number(pageSize))}
              </span>
              <button
                onClick={() => setPage(p => Math.min(Math.ceil(total / Number(pageSize)), p + 1))}
                disabled={page >= Math.ceil(total / Number(pageSize))}
                className="px-3 py-1.5 border border-border rounded-xl text-xs font-semibold disabled:opacity-40 hover:bg-surface-hover transition-colors flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed bg-surface text-text-primary"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add Dealer Modal */}
      {showAddModal && (
        <AddDealerModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            fetchGeoHierarchy();
            fetchDealers();
          }}
        />
      )}

      {/* Assign Dealers Modal */}
      {showAssignModal && (
        <AssignDealersModal
          isOpen={showAssignModal}
          initialTab={assignModalInitialTab}
          onClose={() => {
            setShowAssignModal(false);
            setAssigningDealerSingle(null);
            setAssignModalInitialTab('assign');
          }}
          dealerIds={assigningDealerSingle ? [assigningDealerSingle.id] : Array.from(selectedDealerIds)}
          dealerName={assigningDealerSingle ? assigningDealerSingle.name : `${selectedDealerIds.size} Dealers`}
          singleDealer={assigningDealerSingle}
          roles={effectiveRoles}
          onSuccess={() => {
            setSelectedDealerIds(new Set());
            setAssigningDealerSingle(null);
            fetchDealers();
          }}
        />
      )}

      {/* Import Excel/CSV Modal */}
      {showImportModal && (
        <ImportDealersModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          onSuccess={() => {
            fetchGeoHierarchy();
            fetchDealers();
          }}
        />
      )}

      {/* Edit Dealer Modal */}
      {editingDealer && (
        <EditDealerModal
          key={editingDealer.id}
          isOpen={Boolean(editingDealer)}
          dealer={editingDealer}
          onClose={() => setEditingDealer(null)}
          onSuccess={(updated) => {
            setDealers(prev => prev.map(d => d.id === updated.id ? { ...d, ...updated } : d));
            setEditingDealer(null);
            fetchGeoHierarchy();
          }}
          onDeleted={() => {
            setEditingDealer(null);
            fetchDealers();
            fetchGeoHierarchy();
          }}
        />
      )}

      {/* Lightbox / Image Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] bg-surface rounded-2xl overflow-hidden shadow-2xl border border-border flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between px-4 py-3 border-b border-border bg-surface-hover">
              <span className="text-xs font-bold text-text-primary">{previewImage.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-surface transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-3 overflow-auto max-h-[78vh] flex items-center justify-center bg-black/5 dark:bg-black/40">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-md"
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ─── ASSIGN / UNASSIGN DEALERS MODAL ──────────────────────────────────
function AssignDealersModal({
  isOpen,
  initialTab = 'assign',
  onClose,
  dealerIds,
  dealerName,
  singleDealer,
  roles,
  onSuccess
}: {
  isOpen: boolean;
  initialTab?: 'assign' | 'unassign';
  onClose: () => void;
  dealerIds: string[];
  dealerName: string;
  singleDealer?: Dealer | null;
  roles?: Array<{ code: string; name: string; level: number }>;
  onSuccess: () => void;
}) {
  const [activeTab, setActiveTab] = useState<'assign' | 'unassign'>(initialTab);
  const [unassignMode, setUnassignMode] = useState<
    'ALL' | 'EXECUTIVE_ONLY' | 'ASM_ONLY' | 'COORDINATOR_ONLY' | 'SM_ONLY' | 'RM_ONLY' | 'GM_ONLY' | 'ASM_AND_BELOW' | 'COORDINATOR_AND_BELOW' | 'SM_AND_BELOW' | 'RM_AND_BELOW'
  >('ALL');
  const [users, setUsers] = useState<AssignableUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [chainLoading, setChainLoading] = useState(false);
  const [hierarchyChain, setHierarchyChain] = useState<{
    gm?: { id: string; name: string; role: string } | null;
    rm?: { id: string; name: string; role: string } | null;
    sm?: { id: string; name: string; role: string } | null;
    coordinator?: { id: string; name: string; role: string } | null;
    asm?: { id: string; name: string; role: string } | null;
    assignedTo?: { id: string; name: string; role: string } | null;
  } | null>(null);

  const effectiveRoles = useMemo(() => {
    if (roles && roles.length > 0) {
      return [...roles].sort((a, b) => (a.level || 0) - (b.level || 0));
    }
    return [
      { code: 'GM', name: 'General Manager', level: 1 },
      { code: 'RM', name: 'Regional Manager', level: 2 },
      { code: 'COORDINATOR', name: 'Sales Coordinator', level: 3 },
      { code: 'SM', name: 'Sales Manager', level: 4 },
      { code: 'ASM', name: 'Area Sales Manager', level: 5 },
      { code: 'EXECUTIVE', name: 'Sales Executive', level: 6 }
    ];
  }, [roles]);

  const currentPills = useMemo(() => {
    if (!singleDealer) return [];
    const pills: Array<{ code: string; label: string; name: string; badgeClass: string }> = [];
    for (const r of effectiveRoles) {
      const code = r.code.toUpperCase();
      let person: any = null;
      let badgeClass = '';
      let label = code;
      if (code === 'GM' && singleDealer.gm) {
        person = singleDealer.gm;
        badgeClass = 'bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300';
      } else if (code === 'RM' && singleDealer.rm) {
        person = singleDealer.rm;
        badgeClass = 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300';
      } else if (code === 'COORDINATOR' && singleDealer.coordinator) {
        person = singleDealer.coordinator;
        label = 'Coord';
        badgeClass = 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300';
      } else if (code === 'SM' && singleDealer.sm) {
        person = singleDealer.sm;
        badgeClass = 'bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-300';
      } else if (code === 'ASM' && singleDealer.asm) {
        person = singleDealer.asm;
        badgeClass = 'bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300';
      } else if (code === 'EXECUTIVE' && singleDealer.assignedTo) {
        const isAlreadyShown =
          (singleDealer.gm && singleDealer.assignedTo.id === singleDealer.gm.id) ||
          (singleDealer.rm && singleDealer.assignedTo.id === singleDealer.rm.id) ||
          (singleDealer.coordinator && singleDealer.assignedTo.id === singleDealer.coordinator.id) ||
          (singleDealer.sm && singleDealer.assignedTo.id === singleDealer.sm.id) ||
          (singleDealer.asm && singleDealer.assignedTo.id === singleDealer.asm.id);
        if (!isAlreadyShown) {
          person = singleDealer.assignedTo;
          label = 'Rep';
          badgeClass = 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-300 font-bold';
        }
      }
      if (person) {
        pills.push({
          code,
          label,
          name: `${person.firstName || ''} ${person.lastName || ''}`.trim(),
          badgeClass
        });
      }
    }
    return pills;
  }, [singleDealer, effectiveRoles]);

  const previewPills = useMemo(() => {
    if (!hierarchyChain) return [];
    const pills: Array<{ code: string; label: string; name: string; badgeClass: string }> = [];
    for (const r of effectiveRoles) {
      const code = r.code.toUpperCase();
      let person: any = null;
      let badgeClass = '';
      let label = code;
      if (code === 'GM' && hierarchyChain.gm) {
        person = hierarchyChain.gm;
        badgeClass = 'bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300';
      } else if (code === 'RM' && hierarchyChain.rm) {
        person = hierarchyChain.rm;
        badgeClass = 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300';
      } else if (code === 'COORDINATOR' && hierarchyChain.coordinator) {
        person = hierarchyChain.coordinator;
        label = 'Coord';
        badgeClass = 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300';
      } else if (code === 'SM' && hierarchyChain.sm) {
        person = hierarchyChain.sm;
        badgeClass = 'bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-300';
      } else if (code === 'ASM' && hierarchyChain.asm) {
        person = hierarchyChain.asm;
        badgeClass = 'bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300';
      } else if (code === 'EXECUTIVE' && hierarchyChain.assignedTo) {
        person = hierarchyChain.assignedTo;
        label = 'Rep';
        badgeClass = 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-bold';
      }
      if (person) {
        pills.push({
          code,
          label,
          name: person.name,
          badgeClass
        });
      }
    }
    return pills;
  }, [hierarchyChain, effectiveRoles]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!selectedUserId || activeTab !== 'assign') {
      setHierarchyChain(null);
      return;
    }
    let isCurrent = true;
    const fetchChain = async () => {
      setChainLoading(true);
      try {
        const res = await api.get(`/sales/dealers/hierarchy-chain/${selectedUserId}`);
        if (isCurrent) {
          if (res.data?.chainMap) {
            setHierarchyChain(res.data.chainMap);
          } else if (res.data?.chain && !Array.isArray(res.data.chain)) {
            setHierarchyChain(res.data.chain);
          } else if (Array.isArray(res.data?.chain)) {
            const arr = res.data.chain;
            const selUser = users.find((u) => u.id === selectedUserId);
            setHierarchyChain({
              gm: arr.find((u: any) => u.crmRole === 'GM') ? { ...arr.find((u: any) => u.crmRole === 'GM'), role: 'GM' } : null,
              rm: arr.find((u: any) => u.crmRole === 'RM') ? { ...arr.find((u: any) => u.crmRole === 'RM'), role: 'RM' } : null,
              sm: arr.find((u: any) => u.crmRole === 'SM') ? { ...arr.find((u: any) => u.crmRole === 'SM'), role: 'SM' } : null,
              coordinator: arr.find((u: any) => u.crmRole === 'COORDINATOR') ? { ...arr.find((u: any) => u.crmRole === 'COORDINATOR'), role: 'Coordinator' } : null,
              asm: arr.find((u: any) => u.crmRole === 'ASM') ? { ...arr.find((u: any) => u.crmRole === 'ASM'), role: 'ASM' } : null,
              assignedTo: { id: res.data.assignedToId, name: selUser ? `${selUser.firstName} ${selUser.lastName}` : '', role: selUser?.crmRole || 'Executive' }
            });
          }
        }
      } catch (err) {
        console.error('Failed to load hierarchy chain', err);
      } finally {
        if (isCurrent) setChainLoading(false);
      }
    };
    fetchChain();
    return () => {
      isCurrent = false;
    };
  }, [selectedUserId, activeTab]);

  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/sales/dealers/assignable-users');
        const list: AssignableUser[] = res.data?.users || [];
        setUsers(list);
        if (list.length > 0) {
          setSelectedUserId(list[0].id);
        }
      } catch (err: any) {
        setError(err.response?.data?.message || 'Failed to load assignable sales representatives');
      } finally {
        setLoading(false);
      }
    };
    if (isOpen) {
      fetchUsers();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (activeTab === 'assign') {
      if (!selectedUserId) {
        setError('Please select a sales representative.');
        return;
      }

      setSubmitting(true);
      try {
        await api.post('/sales/dealers/assign', {
          dealerIds,
          assignedToId: selectedUserId
        });
        onSuccess();
        onClose();
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || 'Failed to assign dealer(s)');
      } finally {
        setSubmitting(false);
      }
    } else {
      setSubmitting(true);
      try {
        await api.post('/sales/dealers/unassign', {
          dealerIds,
          mode: unassignMode
        });
        onSuccess();
        onClose();
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || 'Failed to unassign dealer(s)');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150 overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2">
            {activeTab === 'assign' ? (
              <UserCheck className="text-indigo-600" size={18} />
            ) : (
              <UserMinus className="text-rose-600" size={18} />
            )}
            <h3 className="font-bold text-base text-text-primary">
              {activeTab === 'assign' ? 'Assign Sales Hierarchy' : 'Unassign / Remove Assignees'}
            </h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary">
            <X size={18} />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-border bg-slate-50/50 dark:bg-slate-800/30 px-6 pt-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => { setActiveTab('assign'); setError(''); }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'assign'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <UserCheck size={14} />
            <span>Assign Representative</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('unassign'); setError(''); }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'unassign'
                ? 'border-rose-600 text-rose-600 dark:text-rose-400'
                : 'border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <UserMinus size={14} />
            <span>Unassign / Clear Assignee</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-4 flex-1 overflow-y-auto">
            {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg">{error}</div>}

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-border text-xs space-y-1">
              <span className="text-text-secondary font-medium">Target:</span>
              <div className="font-bold text-text-primary">{dealerName}</div>
              <div className="text-text-muted">{dealerIds.length} dealer(s) selected.</div>
            </div>

            {/* Current Hierarchy Box (if editing single dealer) */}
            {singleDealer && (singleDealer.gm || singleDealer.rm || singleDealer.sm || singleDealer.asm || singleDealer.assignedTo) && (
              <div className="p-3 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-xl border border-indigo-100 dark:border-indigo-900/50 text-xs space-y-1.5">
                <span className="text-indigo-900 dark:text-indigo-300 font-semibold flex items-center gap-1.5">
                  <ShieldCheck size={13} className="text-indigo-600" />
                  <span>Current Hierarchy Chain:</span>
                </span>
                <div className="flex flex-wrap items-center gap-1 text-[11px] pt-0.5">
                  {currentPills.map((p, idx) => (
                    <React.Fragment key={p.code}>
                      {idx > 0 && <span className="text-slate-400">→</span>}
                      <span className={`px-1.5 py-0.5 rounded font-medium ${p.badgeClass}`}>
                        {p.label}: {p.name}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
                <p className="text-[10px] text-text-muted mt-1 leading-relaxed">
                  Choose a single role to remove or select cascade options to remove a manager and all subordinates.
                </p>
              </div>
            )}

            {activeTab === 'assign' ? (
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                  Select Sales Team Member to Assign
                </label>
                {loading ? (
                  <div className="py-4 text-center text-xs text-text-muted flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin text-primary-500" />
                    <span>Loading team members...</span>
                  </div>
                ) : users.length === 0 ? (
                  <p className="text-xs text-amber-600">No assignable sales representatives found.</p>
                ) : (
                  <SearchableEmployeeSelect
                    employees={users.map(u => ({
                      id: u.id,
                      firstName: u.firstName,
                      lastName: u.lastName,
                      employeeCode: u.crmRole ? `[${u.crmRole}]` : (u.designation || u.email)
                    }))}
                    value={selectedUserId}
                    onChange={setSelectedUserId}
                    placeholder="Search Team Member by Name or Role..."
                  />
                )}

                {chainLoading ? (
                  <div className="mt-2.5 py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-[11px] text-text-muted flex items-center gap-2">
                    <Loader2 size={13} className="animate-spin text-indigo-500" />
                    <span>Tracing upline management chain...</span>
                  </div>
                ) : hierarchyChain && (
                  <div className="mt-2.5 p-3 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-800/60 text-xs space-y-1.5 animate-in fade-in">
                    <div className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-300 font-bold text-[11px]">
                      <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                      <span>Auto-Assigns Management Chain (from reporting hierarchy):</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 pt-1 text-[11px]">
                      {previewPills.map((p, idx) => (
                        <React.Fragment key={p.code}>
                          {idx > 0 && <span className="text-slate-400">→</span>}
                          <span className={`px-1.5 py-0.5 rounded font-medium ${p.badgeClass}`}>
                            {p.label}: {p.name}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* 1. Single Role Removal */}
                <div>
                  <div className="text-xs font-bold text-text-primary flex items-center gap-1.5 mb-2">
                    <User size={13} className="text-indigo-600" />
                    <span>Single Role Removal (Leaves other roles untouched)</span>
                  </div>
                  <div className="space-y-1.5">
                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'EXECUTIVE_ONLY'
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20 shadow-2xs ring-1 ring-indigo-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="EXECUTIVE_ONLY"
                          checked={unassignMode === 'EXECUTIVE_ONLY'}
                          onChange={() => setUnassignMode('EXECUTIVE_ONLY')}
                          className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove Field Representative Only</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Clears only the assigned field executive. All managers (ASM, SM, RM, GM) remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'ASM_ONLY'
                        ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/20 shadow-2xs ring-1 ring-sky-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="ASM_ONLY"
                          checked={unassignMode === 'ASM_ONLY'}
                          onChange={() => setUnassignMode('ASM_ONLY')}
                          className="mt-0.5 text-sky-600 focus:ring-sky-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove Area Sales Manager (ASM) Only</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Clears only the ASM. Coordinator, SM, RM, GM, and field representative remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'COORDINATOR_ONLY'
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-2xs ring-1 ring-amber-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="COORDINATOR_ONLY"
                          checked={unassignMode === 'COORDINATOR_ONLY'}
                          onChange={() => setUnassignMode('COORDINATOR_ONLY')}
                          className="mt-0.5 text-amber-600 focus:ring-amber-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove Sales Coordinator Only</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Clears only the Coordinator. ASM, SM, RM, GM, and field representative remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'SM_ONLY'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 shadow-2xs ring-1 ring-teal-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="SM_ONLY"
                          checked={unassignMode === 'SM_ONLY'}
                          onChange={() => setUnassignMode('SM_ONLY')}
                          className="mt-0.5 text-teal-600 focus:ring-teal-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove Sales Manager (SM) Only</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Clears only the SM. Coordinator, ASM, RM, GM, and field representative remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'RM_ONLY'
                        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 shadow-2xs ring-1 ring-blue-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="RM_ONLY"
                          checked={unassignMode === 'RM_ONLY'}
                          onChange={() => setUnassignMode('RM_ONLY')}
                          className="mt-0.5 text-blue-600 focus:ring-blue-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove Regional Manager (RM) Only</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Clears only the RM. GM, SM, Coordinator, ASM, and field representative remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'GM_ONLY'
                        ? 'border-purple-500 bg-purple-50/50 dark:bg-purple-950/20 shadow-2xs ring-1 ring-purple-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="GM_ONLY"
                          checked={unassignMode === 'GM_ONLY'}
                          onChange={() => setUnassignMode('GM_ONLY')}
                          className="mt-0.5 text-purple-600 focus:ring-purple-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove General Manager (GM) Only</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Clears only the GM. RM, SM, Coordinator, ASM, and field representative remain intact.
                          </p>
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                {/* 2. Cascade Removal */}
                <div>
                  <div className="text-xs font-bold text-text-primary flex items-center gap-1.5 mb-2">
                    <Layers size={13} className="text-rose-600" />
                    <span>Cascade Removal (Remove role and subordinate team)</span>
                  </div>
                  <div className="space-y-1.5">
                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'ASM_AND_BELOW'
                        ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/20 shadow-2xs ring-1 ring-sky-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="ASM_AND_BELOW"
                          checked={unassignMode === 'ASM_AND_BELOW'}
                          onChange={() => setUnassignMode('ASM_AND_BELOW')}
                          className="mt-0.5 text-sky-600 focus:ring-sky-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove ASM & Field Executive</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Removes ASM and field executive. Coordinator, SM, RM, and GM upline remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'COORDINATOR_AND_BELOW'
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-2xs ring-1 ring-amber-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="COORDINATOR_AND_BELOW"
                          checked={unassignMode === 'COORDINATOR_AND_BELOW'}
                          onChange={() => setUnassignMode('COORDINATOR_AND_BELOW')}
                          className="mt-0.5 text-amber-600 focus:ring-amber-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove Coordinator, ASM & Field Executive</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Removes Coordinator, ASM, and field executive. SM, RM, and GM upline remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'SM_AND_BELOW'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 shadow-2xs ring-1 ring-teal-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="SM_AND_BELOW"
                          checked={unassignMode === 'SM_AND_BELOW'}
                          onChange={() => setUnassignMode('SM_AND_BELOW')}
                          className="mt-0.5 text-teal-600 focus:ring-teal-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove SM, Coordinator, ASM & Field Executive</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Removes SM, Coordinator, ASM, and field executive. RM and GM upline remain intact.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'RM_AND_BELOW'
                        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 shadow-2xs ring-1 ring-blue-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="RM_AND_BELOW"
                          checked={unassignMode === 'RM_AND_BELOW'}
                          onChange={() => setUnassignMode('RM_AND_BELOW')}
                          className="mt-0.5 text-blue-600 focus:ring-blue-500"
                        />
                        <div>
                          <div className="font-bold text-text-primary">Remove RM, SM, Coordinator, ASM & Field Executive</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Removes RM, SM, Coordinator, ASM, and field executive. GM remains assigned.
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className={`block p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                      unassignMode === 'ALL'
                        ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/20 shadow-2xs ring-1 ring-rose-500/30'
                        : 'border-border hover:bg-surface-hover'
                    }`}>
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="unassignMode"
                          value="ALL"
                          checked={unassignMode === 'ALL'}
                          onChange={() => setUnassignMode('ALL')}
                          className="mt-0.5 text-rose-600 focus:ring-rose-500"
                        />
                        <div>
                          <div className="font-bold text-rose-700 dark:text-rose-400">Clear Entire Hierarchy (Move to Unassigned Pool)</div>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            Removes all assigned sales representatives, ASM, SM, RM, and GM. Dealers return to the unassigned pool.
                          </p>
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 flex justify-end gap-3 border-t border-border bg-slate-50/70 dark:bg-slate-800/40 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border text-text-secondary hover:bg-surface-hover rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (activeTab === 'assign' && (loading || users.length === 0))}
              className={`px-5 py-2 text-white rounded-xl text-xs font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5 ${
                activeTab === 'assign'
                  ? 'bg-indigo-600 hover:bg-indigo-500'
                  : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              {submitting && <Loader2 size={13} className="animate-spin" />}
              <span>{activeTab === 'assign' ? 'Confirm Assignment' : 'Confirm Unassignment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const isCorporateName = (str?: string | null) => {
  if (!str) return false;
  return /\b(ltd|limited|pvt|private|llp|inc|corp|corporation|enterprises|infra|industries)\b/i.test(str);
};

// ─── ADD MANUAL DEALER MODAL (GST + PIN + EXACT GPS LOCATION) ────────────────
function AddDealerModal({
  isOpen,
  onClose,
  onSuccess
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { user, isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : false;
  const isAdminOrGm = isAdmin || (user as any)?.crmRole === 'GM' || (user as any)?.userRoles?.some((ur: any) => ur.role?.name?.toLowerCase().includes('admin'));

  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [state, setState] = useState('Rajasthan');
  const [district, setDistrict] = useState('Jaipur');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('Solar Dealer');

  // Exact Location & Tagging (Requirement 1 & 2)
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [locationTag, setLocationTag] = useState<'ORIGINAL' | 'OTHER'>('ORIGINAL');

  // Visiting Card & Shop Photo Attachments
  const [visitingCardFile, setVisitingCardFile] = useState<File | null>(null);
  const [visitingCardPreview, setVisitingCardPreview] = useState<string | null>(null);
  const [shopPhotoFile, setShopPhotoFile] = useState<File | null>(null);
  const [shopPhotoPreview, setShopPhotoPreview] = useState<string | null>(null);

  // GST Verification States
  const [verifyingGst, setVerifyingGst] = useState(false);
  const [gstFeedback, setGstFeedback] = useState<{
    success: boolean;
    online: boolean;
    message: string;
  } | null>(null);

  // Early Duplicate Validation States
  const [phoneError, setPhoneError] = useState('');
  const [gstinError, setGstinError] = useState('');
  const [, setCheckingPhone] = useState(false);
  const [, setCheckingGstin] = useState(false);

  // GPS Detection State
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleVisitingCardChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Visiting Card image must be under 10MB.');
      return;
    }
    setVisitingCardFile(file);
    setVisitingCardPreview(URL.createObjectURL(file));
  };

  const handleShopPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Shop Photo must be under 10MB.');
      return;
    }
    setShopPhotoFile(file);
    setShopPhotoPreview(URL.createObjectURL(file));
  };

  // Trigger GPS Geolocation
  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setDetectingGps(true);
    setGpsError('');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocationAccuracy(Math.round(pos.coords.accuracy));
        setDetectingGps(false);
      },
      (err) => {
        setDetectingGps(false);
        setGpsError(err.message || 'Failed to retrieve current GPS location.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Early check for duplicate Phone
  const handlePhoneBlur = async () => {
    const clean = phone.trim().replace(/\D/g, '');
    if (!clean) {
      setPhoneError('');
      return;
    }
    if (clean.length !== 10) {
      setPhoneError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setCheckingPhone(true);
    try {
      const res = await api.get('/sales/dealers/check-duplicate', {
        params: { phone: clean }
      });
      if (res.data?.phoneDuplicate) {
        setPhoneError(res.data.message || 'This mobile number is already registered to another dealer.');
      } else {
        setPhoneError('');
      }
    } catch {
      // Non-blocking, backend validates on submit
    } finally {
      setCheckingPhone(false);
    }
  };

  // Early check for duplicate GSTIN
  const handleGstinBlur = async () => {
    const clean = gstin.trim().toUpperCase();
    if (!clean) {
      setGstinError('');
      return;
    }
    if (!GSTIN_REGEX.test(clean)) {
      setGstinError('Invalid GSTIN format. Expected 15 characters, e.g. 08AAAAA0000A1Z5');
      return;
    }
    setCheckingGstin(true);
    try {
      const res = await api.get('/sales/dealers/check-duplicate', {
        params: { gstin: clean }
      });
      if (res.data?.gstinDuplicate) {
        setGstinError(res.data.message || 'This GSTIN is already registered to another dealer.');
      } else {
        setGstinError('');
      }
    } catch {
      // Non-blocking
    } finally {
      setCheckingGstin(false);
    }
  };

  // Trigger GSTIN Lookup (developer.gst.gov.in integration)
  const handleVerifyGstin = async () => {
    const cleanGstin = gstin.trim().toUpperCase();
    if (!cleanGstin) {
      setError('Please enter a 15-character GST number first.');
      return;
    }

    if (!GSTIN_REGEX.test(cleanGstin)) {
      setGstinError('Invalid GSTIN format. Expected 15 characters, e.g. 08AAAAA0000A1Z5');
      setError('Invalid GSTIN format. Expected 15 characters.');
      return;
    }

    setVerifyingGst(true);
    setGstFeedback(null);
    setError('');

    try {
      const res = await api.get(`/sales/dealers/gstin-lookup/${cleanGstin}`);
      const data = res.data;

      // Duplicate check from lookup
      if (data.isDuplicate) {
        setGstinError(data.duplicateMessage || 'This GSTIN is already registered to another dealer.');
      } else {
        setGstinError('');
      }

      // Auto-populate form fields:
      // Row 2: Firm / Business Name -> tradeName || legalName
      const firmName = data.tradeName || data.legalName || '';
      if (firmName) {
        setName(firmName);
      }

      // Row 2: Contact Person -> if legalName is distinct and not corporate entity
      if (data.legalName && data.legalName !== firmName && !isCorporateName(data.legalName)) {
        setContactPerson(data.legalName);
      }

      if (data.isValidFormat) {
        let finalState = state;
        if (data.state || data.stateCode) {
          const normState = normalizeStateName(data.state) || normalizeStateName(data.stateCode);
          finalState = normState ? normState.name : (data.state || state);
          setState(finalState);
        }
        if (data.district) {
          const normDistrict = normalizeDistrictName(data.district, finalState);
          setDistrict(normDistrict);
        }
        if (data.area) {
          setArea(data.area);
        }
        const pin = data.pincode || (typeof data.address === 'string' ? (data.address.match(/\b[1-9][0-9]{5}\b/)?.[0] || '') : '');
        if (pin) {
          setPincode(pin);
        }
        if (data.address) {
          setAddress(data.address);
        }

        if (data.isDuplicate) {
          // Already shown via gstinError; avoid double printing
          setGstFeedback(null);
        } else if (data.verifiedOnline && (data.tradeName || data.legalName)) {
          setGstFeedback({
            success: true,
            online: true,
            message: `Verified online: ${firmName} (${data.state || ''})`
          });
        } else if (data.verifiedOnline) {
          setGstFeedback({
            success: true,
            online: true,
            message: `GSTIN verified online (${data.state || ''})`
          });
        } else {
          setGstFeedback({
            success: true,
            online: false,
            message: `GSTIN Valid (State: ${data.state} • PAN: ${data.pan} • ${data.businessType || 'Entity'}). State auto-filled.`
          });
        }
      } else {
        setGstFeedback({
          success: false,
          online: false,
          message: data.message || 'Invalid GSTIN number. Please check format.'
        });
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || 'GSTIN verification failed';
      setGstFeedback({
        success: false,
        online: false,
        message: msg
      });
    } finally {
      setVerifyingGst(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Phone validation
    const cleanPhone = phone.trim().replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length !== 10) {
      setError('A valid 10-digit primary mobile number is mandatory.');
      setLoading(false);
      return;
    }
    if (phoneError) {
      setError(phoneError);
      setLoading(false);
      return;
    }

    // Optional GSTIN validation
    const cleanGstin = gstin.trim().toUpperCase();
    if (cleanGstin) {
      if (!GSTIN_REGEX.test(cleanGstin)) {
        setError('Invalid GSTIN format. Expected 15 alphanumeric characters (e.g. 08AAAAA0000A1Z5), or leave blank for unregistered dealers.');
        setLoading(false);
        return;
      }
      if (gstinError) {
        setError(gstinError);
        setLoading(false);
        return;
      }
    }

    if (!pincode.trim() || !/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      setError('A valid 6-digit Indian PIN Code is mandatory.');
      setLoading(false);
      return;
    }

    const latNum = parseFloat(latitude);
    const lngNum = parseFloat(longitude);
    if (!isAdminOrGm && (isNaN(latNum) || isNaN(lngNum))) {
      setError('Exact GPS Location (Latitude & Longitude) is mandatory. Click "Detect GPS Location" or enter coordinates.');
      setLoading(false);
      return;
    }

    if (!isAdmin && !visitingCardFile && !shopPhotoFile) {
      setError('Dealer photo upload is mandatory for field staff. Please upload at least one image (Visiting Card or Shop/Storefront Photo) before registering this dealer.');
      setLoading(false);
      return;
    }

    try {
      let visitingCardUrl: string | undefined;
      let shopPhotoUrl: string | undefined;

      if (visitingCardFile) {
        const fd = new FormData();
        fd.append('file', visitingCardFile);
        const res = await api.post('/sales/dealers/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        visitingCardUrl = res.data?.url || res.data?.data?.url;
      }

      if (shopPhotoFile) {
        const fd = new FormData();
        fd.append('file', shopPhotoFile);
        const res = await api.post('/sales/dealers/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        shopPhotoUrl = res.data?.url || res.data?.data?.url;
      }

      await api.post('/sales/dealers', {
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: cleanPhone,
        altPhone: altPhone.trim() || undefined,
        email: email.trim() || undefined,
        gstin: cleanGstin || null,
        state,
        district,
        area: area.trim() || undefined,
        pincode: pincode.trim(),
        address: address.trim() || undefined,
        category,
        latitude: isNaN(latNum) ? undefined : latNum,
        longitude: isNaN(lngNum) ? undefined : lngNum,
        locationAccuracy: locationAccuracy || undefined,
        locationTag,
        visitingCardUrl,
        shopPhotoUrl
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create dealer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-2xl w-full overflow-hidden max-h-[92vh] flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="font-bold text-base text-text-primary">Add New Dealer / Business Partner</h3>
            <p className="text-xs text-text-muted mt-0.5">Enter business details, GSTIN (optional for unregistered), PIN code, and exact GPS coordinates.</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary">
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-200">{error}</div>}

          {/* 1. GST Number Section (Optional for Unregistered, With Lookup) */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-border space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-text-primary">
                1. GST Number (GSTIN) <span className="text-text-muted font-normal">(Optional for Unregistered)</span>
              </label>
              <span className="text-[11px] text-text-muted font-mono">15 Alphanumeric Characters</span>
            </div>

            <div className="flex gap-2">
              <input
                value={gstin}
                onChange={(e) => {
                  setGstin(e.target.value.toUpperCase());
                  setGstFeedback(null);
                  setGstinError('');
                }}
                onBlur={handleGstinBlur}
                maxLength={15}
                placeholder="e.g. 08AAAAA0000A1Z5 (Leave blank if unregistered)"
                className={`flex-1 px-3.5 py-2.5 bg-surface border rounded-xl text-sm font-mono font-bold text-text-primary uppercase tracking-wide focus:ring-2 focus:ring-primary-500 focus:outline-none ${
                  gstinError ? 'border-red-400 bg-red-50/20' : 'border-border'
                }`}
              />
              <button
                type="button"
                onClick={handleVerifyGstin}
                disabled={verifyingGst || !gstin.trim()}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {verifyingGst ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={14} />
                    <span>Verify & Auto-Fill</span>
                  </>
                )}
              </button>
            </div>

            {gstinError && (
              <p className="text-[11px] text-red-600 font-medium flex items-center gap-1">
                <AlertTriangle size={12} />
                <span>{gstinError}</span>
              </p>
            )}

            {/* GST Verification Status Feedback */}
            {gstFeedback && !gstFeedback.success && !gstinError && (
              <div className="p-2.5 rounded-xl text-xs bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-2">
                <AlertTriangle size={15} className="text-rose-500 flex-shrink-0" />
                <span>{gstFeedback.message}</span>
              </div>
            )}
            {gstFeedback && gstFeedback.success && gstFeedback.online && (
              <div className="p-2.5 rounded-xl text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 flex-shrink-0" />
                <span>{gstFeedback.message}</span>
              </div>
            )}
            {gstFeedback && gstFeedback.success && !gstFeedback.online && (
              <div className="p-2.5 rounded-xl text-xs bg-blue-50 text-blue-800 border border-blue-200 flex items-start gap-2">
                <Info size={15} className="text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{gstFeedback.message}</div>
                  <div className="text-[11px] text-blue-600 mt-0.5">
                    Live registry lookup quota expired. You can enter firm name & address manually, or configure a GST API Key in SRM Settings.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Business Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Firm / Business Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Shree Kalyan Solar Energy"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Contact Person Name</label>
              <input
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="e.g. Ramesh Sharma"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Row 2: Location & Mandatory PIN Code */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <StateDistrictSelector
              state={state}
              district={district}
              onStateChange={(s) => setState(s)}
              onDistrictChange={(d) => setDistrict(d)}
              layout="grid4_sub"
            />
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Area / Tehsil</label>
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Mansarovar"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-text-primary mb-1">PIN Code *</label>
              <input
                required
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                maxLength={6}
                placeholder="302020"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs font-bold text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Row 3: Contact & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Primary Phone (10 Digits) *</label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setPhone(clean);
                  setPhoneError('');
                }}
                onBlur={handlePhoneBlur}
                placeholder="10-digit mobile"
                maxLength={10}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none ${
                  phoneError ? 'border-red-400 bg-red-50/20' : 'border-border'
                }`}
              />
              {phoneError && (
                <p className="text-[10px] text-red-600 mt-1 leading-tight">{phoneError}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Alt Phone (10 Digits)</label>
              <input
                type="tel"
                maxLength={10}
                value={altPhone}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setAltPhone(clean);
                }}
                placeholder="Optional"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dealer@example.com"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
              <SearchableDropdown
                options={[
                  { value: 'Solar Dealer', label: 'Solar Dealer' },
                  { value: 'Distributor', label: 'Distributor' },
                  { value: 'EPC Contractor', label: 'EPC Contractor' },
                  { value: 'Electrical Contractor', label: 'Electrical Contractor' },
                  { value: 'Retailer', label: 'Retailer' }
                ]}
                value={category}
                onChange={setCategory}
                placeholder="Select Category"
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Full Shop / Office Address</label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              placeholder="Shop number, building name, road, landmark..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            />
          </div>

          {/* 4. Exact GPS Location & Location Tagging (Requirement 1) */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-border space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-bold text-text-primary">
                  2. Exact Location Coordinates & Verification Tag *
                </label>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Capture accurate GPS coordinates and tag whether this is the original shop site or somewhere else.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={detectingGps}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {detectingGps ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Detecting GPS...</span>
                  </>
                ) : (
                  <>
                    <Navigation size={13} />
                    <span>Detect Current GPS</span>
                  </>
                )}
              </button>
            </div>

            {gpsError && <p className="text-xs text-red-600">{gpsError}</p>}

            {/* Coordinates Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Latitude {isAdminOrGm ? '(Optional for Admin/GM)' : '*'}
                </label>
                <input
                  required={!isAdminOrGm}
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="e.g. 26.9124"
                  className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs font-mono text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Longitude {isAdminOrGm ? '(Optional for Admin/GM)' : '*'}
                </label>
                <input
                  required={!isAdminOrGm}
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="e.g. 75.7873"
                  className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs font-mono text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">Accuracy</label>
                <div className="px-3 py-2 bg-surface border border-border rounded-xl text-xs font-mono text-text-muted">
                  {locationAccuracy ? `±${locationAccuracy} meters` : 'Not captured'}
                </div>
              </div>
            </div>

            {/* Location Tag Selector (Original vs Somewhere else) */}
            <div>
              <label className="block text-[11px] font-bold text-text-secondary mb-1.5">
                Location Verification Tag *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`p-3 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-all ${
                    locationTag === 'ORIGINAL'
                      ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                      : 'border-border hover:bg-surface-hover text-text-primary'
                  }`}
                >
                  <input
                    type="radio"
                    name="locationTagOption"
                    checked={locationTag === 'ORIGINAL'}
                    onChange={() => setLocationTag('ORIGINAL')}
                    className="mt-0.5 text-emerald-600"
                  />
                  <div>
                    <span className="font-bold flex items-center gap-1.5">
                      <Navigation size={13} className="text-emerald-600" />
                      <span>Original Shop / Site Location</span>
                    </span>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Captured in-person directly at the dealer's physical business premises.
                    </p>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-all ${
                    locationTag === 'OTHER'
                      ? 'border-amber-600 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200'
                      : 'border-border hover:bg-surface-hover text-text-primary'
                  }`}
                >
                  <input
                    type="radio"
                    name="locationTagOption"
                    checked={locationTag === 'OTHER'}
                    onChange={() => setLocationTag('OTHER')}
                    className="mt-0.5 text-amber-600"
                  />
                  <div>
                    <span className="font-bold flex items-center gap-1.5">
                      <Compass size={13} className="text-amber-600" />
                      <span>Somewhere Else / Remote Entry</span>
                    </span>
                    <p className="text-[11px] opacity-80 mt-0.5">
                      Captured from head office, warehouse, or manual map pointer entry.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* 3. Visiting Card & Shop Photo Uploads */}
            <div className="pt-2 border-t border-border">
              <label className="block text-xs font-bold text-text-primary mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span>Visiting Card & Shop Photo</span>
                  {!isAdmin && <span className="text-rose-500 font-bold">*</span>}
                </span>
                {!isAdmin ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                    Mandatory for Field Staff
                  </span>
                ) : (
                  <span className="font-normal text-text-muted text-[11px]">(Optional for Super Admin)</span>
                )}
              </label>
              <p className="text-[11px] text-text-muted mb-3">
                Upload photos of the dealer's business visiting card or storefront for identity, visiting proof, and location verification.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Visiting Card Upload */}
                <div className="p-3 rounded-xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-800/20 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                      <CreditCard size={14} className="text-blue-500" />
                      <span>Visiting Card</span>
                    </span>
                    {visitingCardPreview && (
                      <button
                        type="button"
                        onClick={() => {
                          setVisitingCardFile(null);
                          setVisitingCardPreview(null);
                        }}
                        className="text-text-muted hover:text-red-500 p-1 rounded transition-colors cursor-pointer"
                        title="Remove photo"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  {visitingCardPreview ? (
                    <div className="relative rounded-lg overflow-hidden border border-border group bg-black/5 flex items-center justify-center">
                      <img
                        src={visitingCardPreview}
                        alt="Visiting Card Preview"
                        className="w-full h-28 object-contain rounded-lg"
                      />
                      <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer text-white text-xs font-medium gap-1.5">
                        <Upload size={14} />
                        <span>Change Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleVisitingCardChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 rounded-lg cursor-pointer transition-colors bg-surface hover:bg-blue-50/30 dark:hover:bg-blue-950/10">
                      <CreditCard size={20} className="text-slate-400 mb-1" />
                      <span className="text-xs font-medium text-text-secondary">Upload Visiting Card</span>
                      <span className="text-[10px] text-text-muted mt-0.5">JPG, PNG up to 10MB</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleVisitingCardChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Shop Photo Upload */}
                <div className="p-3 rounded-xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-800/20 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                      <Camera size={14} className="text-purple-500" />
                      <span>Shop / Store Photo</span>
                    </span>
                    {shopPhotoPreview && (
                      <button
                        type="button"
                        onClick={() => {
                          setShopPhotoFile(null);
                          setShopPhotoPreview(null);
                        }}
                        className="text-text-muted hover:text-red-500 p-1 rounded transition-colors cursor-pointer"
                        title="Remove photo"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  {shopPhotoPreview ? (
                    <div className="relative rounded-lg overflow-hidden border border-border group bg-black/5 flex items-center justify-center">
                      <img
                        src={shopPhotoPreview}
                        alt="Shop Photo Preview"
                        className="w-full h-28 object-contain rounded-lg"
                      />
                      <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer text-white text-xs font-medium gap-1.5">
                        <Upload size={14} />
                        <span>Change Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleShopPhotoChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 dark:border-slate-700 hover:border-purple-400 dark:hover:border-purple-500 rounded-lg cursor-pointer transition-colors bg-surface hover:bg-purple-50/30 dark:hover:bg-purple-950/10">
                      <Camera size={20} className="text-slate-400 mb-1" />
                      <span className="text-xs font-medium text-text-secondary">Upload Shop Photo</span>
                      <span className="text-[10px] text-text-muted mt-0.5">JPG, PNG up to 10MB</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleShopPhotoChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* Actions */}
          <div className="pt-3 flex justify-end gap-3 border-t border-border flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border text-text-secondary hover:bg-surface-hover rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {loading && <Loader2 size={13} className="animate-spin" />}
              <span>Save & Register Dealer</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}

// ─── IMPORT EXCEL/CSV MODAL ────────────────────────────────
function ImportDealersModal({
  isOpen,
  onClose,
  onSuccess
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setError('');
    }
  };

  const handleImport = async () => {
    if (!file) {
      setError('Please select an Excel or CSV file first.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Dynamic import of xlsx in browser
      const XLSX = await import('xlsx');
      const reader = new FileReader();

      reader.onload = async (e) => {
        try {
          const buffer = e.target?.result;
          const workbook = XLSX.read(buffer, { type: 'binary' });
          const sheetName = workbook.SheetNames[0];
          const rawRows: any[] = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

          if (rawRows.length === 0) {
            throw new Error('The selected spreadsheet contains no rows.');
          }

          const res = await api.post('/sales/dealers/bulk-import', {
            dealers: rawRows
          });

          setResult(res.data);
          onSuccess();
        } catch (innerErr: any) {
          setError(innerErr.response?.data?.message || innerErr.message || 'Failed to process sheet');
        } finally {
          setLoading(false);
        }
      };

      reader.readAsBinaryString(file);
    } catch (err: any) {
      setError(err.message || 'Failed to read spreadsheet file');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="text-emerald-600" size={18} />
            <h3 className="font-bold text-base text-text-primary">Bulk Import Dealers</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl">{error}</div>}

          {result ? (
            <div className="space-y-3 text-xs">
              <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-200">
                <span className="font-bold">Import Completed Successfully!</span>
                <div className="mt-1 space-y-0.5">
                  <div>Created: <span className="font-semibold">{result.createdCount}</span></div>
                  <div>Updated: <span className="font-semibold">{result.updatedCount}</span></div>
                  <div>Errors: <span className="font-semibold">{result.errorsCount}</span></div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={onClose}
                  className="px-4 py-2 bg-primary-600 text-white rounded-xl font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-text-secondary leading-relaxed">
                Upload your dealer directory spreadsheet (.xlsx, .xls, or .csv). Column headers like <b>Firm Name, Mobile, District, State, GSTIN, Pincode</b> are automatically matched.
              </p>

              <label className="border-2 border-dashed border-border hover:border-primary-500 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-800/30">
                <Upload size={24} className="text-text-muted" />
                <span className="text-xs font-semibold text-text-primary">
                  {file ? file.name : 'Click to select or drag and drop spreadsheet'}
                </span>
                <span className="text-[11px] text-text-muted">.xlsx, .xls, .csv up to 10MB</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-border text-text-secondary rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!file || loading}
                  onClick={handleImport}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {loading && <Loader2 size={13} className="animate-spin" />}
                  <span>Start Import</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── EDIT DEALER MODAL ──────────────────────────────────────
function EditDealerModal({
  isOpen,
  dealer,
  onClose,
  onSuccess,
  onDeleted
}: {
  isOpen: boolean;
  dealer: Dealer;
  onClose: () => void;
  onSuccess: (updated: Dealer) => void;
  onDeleted?: () => void;
}) {
  const { isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : false;
  const [isDeleting, setIsDeleting] = useState(false);
  const [name, setName] = useState(dealer.name || '');
  const [contactPerson, setContactPerson] = useState(dealer.contactPerson || '');
  const [phone, setPhone] = useState(dealer.phone || '');
  const [altPhone, setAltPhone] = useState(dealer.altPhone || '');
  const [email, setEmail] = useState(dealer.email || '');
  const [category, setCategory] = useState(dealer.category || 'Solar Dealer');
  const [gstin, setGstin] = useState(dealer.gstin || '');
  const [state, setState] = useState(dealer.state || 'Rajasthan');
  const [district, setDistrict] = useState(dealer.district || '');
  const [area, setArea] = useState(dealer.area || '');
  const [pincode, setPincode] = useState(dealer.pincode || '');
  const [address, setAddress] = useState(dealer.address || '');
  const [notes, setNotes] = useState(dealer.notes || '');

  // Visiting Card & Shop Photo Attachments
  const [visitingCardUrl, setVisitingCardUrl] = useState<string | null>(dealer.visitingCardUrl || null);
  const [visitingCardFile, setVisitingCardFile] = useState<File | null>(null);
  const [visitingCardPreview, setVisitingCardPreview] = useState<string | null>(
    dealer.visitingCardUrl ? getImageUrl(dealer.visitingCardUrl) : null
  );

  const [shopPhotoUrl, setShopPhotoUrl] = useState<string | null>(dealer.shopPhotoUrl || null);
  const [shopPhotoFile, setShopPhotoFile] = useState<File | null>(null);
  const [shopPhotoPreview, setShopPhotoPreview] = useState<string | null>(
    dealer.shopPhotoUrl ? getImageUrl(dealer.shopPhotoUrl) : null
  );

  // GST Verification States
  const [verifyingGst, setVerifyingGst] = useState(false);
  const [gstFeedback, setGstFeedback] = useState<{
    success: boolean;
    online: boolean;
    message: string;
  } | null>(null);

  // Early Duplicate Validation States
  const [phoneError, setPhoneError] = useState('');
  const [gstinError, setGstinError] = useState('');
  const [, setCheckingPhone] = useState(false);
  const [, setCheckingGstin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleVisitingCardChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Visiting Card image must be under 10MB.');
      return;
    }
    setVisitingCardFile(file);
    setVisitingCardPreview(URL.createObjectURL(file));
  };

  const handleShopPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Shop Photo must be under 10MB.');
      return;
    }
    setShopPhotoFile(file);
    setShopPhotoPreview(URL.createObjectURL(file));
  };

  const handlePhoneBlur = async () => {
    const clean = phone.trim().replace(/\D/g, '');
    if (!clean) {
      setPhoneError('');
      return;
    }
    if (clean.length !== 10) {
      setPhoneError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setCheckingPhone(true);
    try {
      const res = await api.get('/sales/dealers/check-duplicate', {
        params: { phone: clean, excludeDealerId: dealer.id }
      });
      if (res.data?.phoneDuplicate) {
        setPhoneError(res.data.message || 'This mobile number is already registered to another dealer.');
      } else {
        setPhoneError('');
      }
    } catch {
      // Non-blocking
    } finally {
      setCheckingPhone(false);
    }
  };

  const handleGstinBlur = async () => {
    const clean = gstin.trim().toUpperCase();
    if (!clean) {
      setGstinError('');
      return;
    }
    if (!GSTIN_REGEX.test(clean)) {
      setGstinError('Invalid GSTIN format. Expected 15 characters, e.g. 08AAAAA0000A1Z5');
      return;
    }
    setCheckingGstin(true);
    try {
      const res = await api.get('/sales/dealers/check-duplicate', {
        params: { gstin: clean, excludeDealerId: dealer.id }
      });
      if (res.data?.gstinDuplicate) {
        setGstinError(res.data.message || 'This GSTIN is already registered to another dealer.');
      } else {
        setGstinError('');
      }
    } catch {
      // Non-blocking
    } finally {
      setCheckingGstin(false);
    }
  };

  const handleVerifyGstin = async () => {
    const cleanGstin = gstin.trim().toUpperCase();
    if (!cleanGstin) {
      setError('Please enter a 15-character GST number first.');
      return;
    }

    if (!GSTIN_REGEX.test(cleanGstin)) {
      setGstinError('Invalid GSTIN format. Expected 15 characters, e.g. 08AAAAA0000A1Z5');
      setError('Invalid GSTIN format. Expected 15 characters.');
      return;
    }

    setVerifyingGst(true);
    setGstFeedback(null);
    setError('');

    try {
      const res = await api.get(`/sales/dealers/gstin-lookup/${cleanGstin}`);
      const data = res.data;

      if (data.isDuplicate && data.duplicateDealer?.id !== dealer.id) {
        setGstinError(data.duplicateMessage || 'This GSTIN is already registered to another dealer.');
      } else {
        setGstinError('');
      }

      if (data.isValidFormat) {
        const firmName = data.tradeName || data.legalName || '';
        if (firmName) {
          setName(firmName);
        }
        if (data.legalName && data.legalName !== firmName && !isCorporateName(data.legalName)) {
          setContactPerson(data.legalName);
        }

        let finalState = state;
        if (data.state || data.stateCode) {
          const normState = normalizeStateName(data.state) || normalizeStateName(data.stateCode);
          finalState = normState ? normState.name : (data.state || state);
          setState(finalState);
        }
        if (data.district) {
          const normDistrict = normalizeDistrictName(data.district, finalState);
          setDistrict(normDistrict);
        }
        if (data.area) {
          setArea(data.area);
        }
        const pin = data.pincode || (typeof data.address === 'string' ? (data.address.match(/\b[1-9][0-9]{5}\b/)?.[0] || '') : '');
        if (pin) {
          setPincode(pin);
        }
        if (data.address) {
          setAddress(data.address);
        }

        if (data.isDuplicate && data.duplicateDealer?.id !== dealer.id) {
          // Already shown via gstinError; avoid double printing
          setGstFeedback(null);
        } else if (data.verifiedOnline && (data.tradeName || data.legalName)) {
          setGstFeedback({
            success: true,
            online: true,
            message: `Verified online: ${firmName} (${data.state || ''})`
          });
        } else if (data.verifiedOnline) {
          setGstFeedback({
            success: true,
            online: true,
            message: `GSTIN verified online (${data.state || ''})`
          });
        } else {
          setGstFeedback({
            success: true,
            online: false,
            message: `GSTIN Valid (State: ${data.state} • PAN: ${data.pan} • ${data.businessType || 'Entity'}). State auto-filled.`
          });
        }
      } else {
        setGstFeedback({
          success: false,
          online: false,
          message: data.message || 'Invalid GSTIN number. Please check format.'
        });
      }
    } catch (err: any) {
      setGstFeedback({
        success: false,
        online: false,
        message: err.response?.data?.message || err.message || 'GSTIN verification failed'
      });
    } finally {
      setVerifyingGst(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const cleanPhone = phone.trim().replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length !== 10) {
      setError('A valid 10-digit primary mobile number is mandatory.');
      setLoading(false);
      return;
    }
    if (phoneError) {
      setError(phoneError);
      setLoading(false);
      return;
    }

    const cleanGstin = gstin.trim().toUpperCase();
    if (cleanGstin) {
      if (!GSTIN_REGEX.test(cleanGstin)) {
        setError('Invalid GSTIN format. Expected 15 alphanumeric characters (e.g. 08AAAAA0000A1Z5), or leave blank.');
        setLoading(false);
        return;
      }
      if (gstinError) {
        setError(gstinError);
        setLoading(false);
        return;
      }
    }

    try {
      let finalVisitingCardUrl: string | null = visitingCardPreview ? visitingCardUrl : null;
      let finalShopPhotoUrl: string | null = shopPhotoPreview ? shopPhotoUrl : null;

      if (visitingCardFile) {
        const fd = new FormData();
        fd.append('file', visitingCardFile);
        const res = await api.post('/sales/dealers/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        finalVisitingCardUrl = res.data?.url || res.data?.data?.url;
      }

      if (shopPhotoFile) {
        const fd = new FormData();
        fd.append('file', shopPhotoFile);
        const res = await api.post('/sales/dealers/upload', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        finalShopPhotoUrl = res.data?.url || res.data?.data?.url;
      }

      const res = await api.put(`/sales/dealers/${dealer.id}`, {
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: cleanPhone,
        altPhone: altPhone.trim() || undefined,
        email: email.trim() || undefined,
        category,
        gstin: cleanGstin || null,
        state,
        district,
        area: area.trim() || undefined,
        pincode: pincode.trim(),
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
        visitingCardUrl: finalVisitingCardUrl,
        shopPhotoUrl: finalShopPhotoUrl
      });

      const updated = res.data?.data || res.data;
      onSuccess(updated);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to update dealer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-2xl w-full animate-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="text-amber-500" size={18} />
            <h3 className="font-bold text-base text-text-primary">Edit Dealer / Partner Record</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[85vh] overflow-y-auto">
          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-200">{error}</div>}

          {/* Creator Information Banner */}
          {dealer.createdBy && (
            <div className="p-3 bg-teal-50/70 dark:bg-teal-950/30 rounded-xl border border-teal-200 dark:border-teal-800/60 text-xs flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <UserPlus size={14} className="text-teal-600 dark:text-teal-400" />
                <span className="text-text-muted">Added by:</span>
                <span className="font-bold text-text-primary">
                  {dealer.createdBy.firstName} {dealer.createdBy.lastName}
                </span>
                {(dealer.createdBy.crmRole || dealer.createdBy.employee?.designation?.name) && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-200/60 dark:bg-teal-900/60 text-teal-900 dark:text-teal-200">
                    {dealer.createdBy.crmRole || dealer.createdBy.employee?.designation?.name}
                  </span>
                )}
                {dealer.createdBy.email && (
                  <span className="text-text-muted text-[11px]">({dealer.createdBy.email})</span>
                )}
              </div>
              {dealer.createdAt && (
                <span className="text-text-muted text-[11px]">
                  Created on {new Date(dealer.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              )}
            </div>
          )}

          {/* 1. GSTIN Auto-Verification */}
          <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-border space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-primary-500" />
                <span>GSTIN (GST Number)</span>
                <span className="text-text-muted font-normal text-[11px]">(Optional for Unregistered)</span>
              </label>
              <span className="text-[10px] text-text-muted">Auto-populates firm identity & state across India</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                value={gstin}
                onChange={(e) => {
                  setGstin(e.target.value.toUpperCase());
                  setGstinError('');
                }}
                onBlur={handleGstinBlur}
                placeholder="e.g. 23AAACS0206P1ZL (Leave blank if unregistered)"
                maxLength={15}
                className={`flex-1 px-3 py-2 bg-surface border rounded-xl text-xs font-mono font-medium text-text-primary uppercase tracking-wider focus:ring-2 focus:ring-primary-500 focus:outline-none ${
                  gstinError ? 'border-red-400 bg-red-50/20' : 'border-border'
                }`}
              />
              <button
                type="button"
                onClick={handleVerifyGstin}
                disabled={verifyingGst || !gstin.trim()}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
              >
                {verifyingGst ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={14} />
                    <span>Verify & Auto-Fill</span>
                  </>
                )}
              </button>
            </div>

            {gstinError && (
              <p className="text-[11px] text-red-600 font-medium flex items-center gap-1">
                <AlertTriangle size={12} />
                <span>{gstinError}</span>
              </p>
            )}

            {/* GST Verification Status Feedback */}
            {gstFeedback && !gstFeedback.success && !gstinError && (
              <div className="p-2.5 rounded-xl text-xs bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-2">
                <AlertTriangle size={15} className="text-rose-500 flex-shrink-0" />
                <span>{gstFeedback.message}</span>
              </div>
            )}
            {gstFeedback && gstFeedback.success && gstFeedback.online && (
              <div className="p-2.5 rounded-xl text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 flex-shrink-0" />
                <span>{gstFeedback.message}</span>
              </div>
            )}
            {gstFeedback && gstFeedback.success && !gstFeedback.online && (
              <div className="p-2.5 rounded-xl text-xs bg-blue-50 text-blue-800 border border-blue-200 flex items-start gap-2">
                <Info size={15} className="text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{gstFeedback.message}</div>
                  <div className="text-[11px] text-blue-600 mt-0.5">
                    Live registry lookup quota expired. You can enter firm name & address manually, or configure a GST API Key in SRM Settings.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Business Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Firm / Business Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Shree Kalyan Solar Energy"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Contact Person Name</label>
              <input
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="e.g. Ramesh Sharma"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Row 2: Location & Address */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <StateDistrictSelector
              state={state}
              district={district}
              onStateChange={(s) => setState(s)}
              onDistrictChange={(d) => setDistrict(d)}
              layout="grid4_sub"
            />
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Tehsil / Area</label>
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. MP Nagar"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">PIN Code</label>
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="6-digit PIN"
                maxLength={6}
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs font-mono text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Row 3: Contact & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Primary Phone (10 Digits) *</label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setPhone(clean);
                  setPhoneError('');
                }}
                onBlur={handlePhoneBlur}
                placeholder="10-digit mobile"
                maxLength={10}
                className={`w-full px-3 py-2 bg-surface border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none ${
                  phoneError ? 'border-red-400 bg-red-50/20' : 'border-border'
                }`}
              />
              {phoneError && (
                <p className="text-[10px] text-red-600 mt-1 leading-tight">{phoneError}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Alt Phone (10 Digits)</label>
              <input
                type="tel"
                maxLength={10}
                value={altPhone}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setAltPhone(clean);
                }}
                placeholder="Optional"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dealer@example.com"
                className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
              <SearchableDropdown
                options={[
                  { value: 'Solar Dealer', label: 'Solar Dealer' },
                  { value: 'Distributor', label: 'Distributor' },
                  { value: 'EPC Contractor', label: 'EPC Contractor' },
                  { value: 'Electrical Contractor', label: 'Electrical Contractor' },
                  { value: 'Retailer', label: 'Retailer' }
                ]}
                value={category}
                onChange={setCategory}
                placeholder="Select Category"
                buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 font-medium flex items-center justify-between cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Full Street Address</label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop No, Building Name, Street..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
            />
          </div>

          {/* Visiting Card & Shop Photo Uploads */}
          <div className="pt-2 border-t border-border">
            <label className="block text-xs font-bold text-text-primary mb-1">
              Visiting Card & Shop Photo <span className="font-normal text-text-muted">(Optional)</span>
            </label>
            <p className="text-[11px] text-text-muted mb-3">
              Update photos of the dealer's business visiting card or storefront for records.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Visiting Card Upload */}
              <div className="p-3 rounded-xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-800/20 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                    <CreditCard size={14} className="text-blue-500" />
                    <span>Visiting Card</span>
                  </span>
                  {visitingCardPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setVisitingCardFile(null);
                        setVisitingCardPreview(null);
                        setVisitingCardUrl(null);
                      }}
                      className="text-text-muted hover:text-red-500 p-1 rounded transition-colors cursor-pointer"
                      title="Remove photo"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                {visitingCardPreview ? (
                  <div className="relative rounded-lg overflow-hidden border border-border group bg-black/5 flex items-center justify-center">
                    <img
                      src={visitingCardPreview}
                      alt="Visiting Card Preview"
                      className="w-full h-28 object-contain rounded-lg"
                    />
                    <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer text-white text-xs font-medium gap-1.5">
                      <Upload size={14} />
                      <span>Change Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleVisitingCardChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 rounded-lg cursor-pointer transition-colors bg-surface hover:bg-blue-50/30 dark:hover:bg-blue-950/10">
                    <CreditCard size={20} className="text-slate-400 mb-1" />
                    <span className="text-xs font-medium text-text-secondary">Upload Visiting Card</span>
                    <span className="text-[10px] text-text-muted mt-0.5">JPG, PNG up to 10MB</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleVisitingCardChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Shop Photo Upload */}
              <div className="p-3 rounded-xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-800/20 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                    <Camera size={14} className="text-purple-500" />
                    <span>Shop / Store Photo</span>
                  </span>
                  {shopPhotoPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setShopPhotoFile(null);
                        setShopPhotoPreview(null);
                        setShopPhotoUrl(null);
                      }}
                      className="text-text-muted hover:text-red-500 p-1 rounded transition-colors cursor-pointer"
                      title="Remove photo"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                {shopPhotoPreview ? (
                  <div className="relative rounded-lg overflow-hidden border border-border group bg-black/5 flex items-center justify-center">
                    <img
                      src={shopPhotoPreview}
                      alt="Shop Photo Preview"
                      className="w-full h-28 object-contain rounded-lg"
                    />
                    <label className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer text-white text-xs font-medium gap-1.5">
                      <Upload size={14} />
                      <span>Change Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleShopPhotoChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-4 border border-dashed border-slate-300 dark:border-slate-700 hover:border-purple-400 dark:hover:border-purple-500 rounded-lg cursor-pointer transition-colors bg-surface hover:bg-purple-50/30 dark:hover:bg-purple-950/10">
                    <Camera size={20} className="text-slate-400 mb-1" />
                    <span className="text-xs font-medium text-text-secondary">Upload Shop Photo</span>
                    <span className="text-[10px] text-text-muted mt-0.5">JPG, PNG up to 10MB</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleShopPhotoChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Internal Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key dealer details, solar requirements, or customer notes..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none"
            />
          </div>

          <div className="pt-2 flex justify-between items-center border-t border-border">
            {isAdmin ? (
              <button
                type="button"
                disabled={loading || isDeleting}
                onClick={async () => {
                  if (window.confirm(`Are you sure you want to permanently delete dealer "${dealer.name}"? This action cannot be undone.`)) {
                    setIsDeleting(true);
                    try {
                      await api.delete(`/sales/dealers/${dealer.id}`);
                      if (onDeleted) {
                        onDeleted();
                      } else {
                        onClose();
                      }
                    } catch (err: any) {
                      alert(err.response?.data?.message || 'Failed to delete dealer');
                      setIsDeleting(false);
                    }
                  }
                }}
                className="px-3 py-2 border border-red-200 hover:bg-red-50 text-red-600 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>Delete Dealer</span>
              </button>
            ) : <div />}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-border text-text-secondary rounded-xl text-xs font-semibold hover:bg-surface-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || isDeleting}
                className="px-5 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm shadow-primary-500/20"
              >
                {loading && <Loader2 size={13} className="animate-spin" />}
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
