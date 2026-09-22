import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  Plus,
  Upload,
  CalendarPlus,
  MapPin,
  Phone,
  Building2,
  CheckSquare,
  Square,
  X,
  FileSpreadsheet,
  FileText
} from 'lucide-react';
import api from '../../services/api';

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
  assignedTo?: { id: string; firstName: string; lastName: string; email: string };
  _count?: { meetings: number; quotations: number };
}

interface GeoHierarchy {
  state: string;
  districts: Array<{
    district: string;
    areas: string[];
  }>;
}

export default function DealersPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlAssignedToId = searchParams.get('assignedToId') || '';
  const urlState = searchParams.get('state') || '';
  const urlDistrict = searchParams.get('district') || '';
  const urlArea = searchParams.get('area') || '';

  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [geoHierarchy, setGeoHierarchy] = useState<GeoHierarchy[]>([]);

  // Filter States
  const [selectedState, setSelectedState] = useState(urlState);
  const [selectedDistrict, setSelectedDistrict] = useState(urlDistrict);
  const [selectedArea, setSelectedArea] = useState(urlArea);
  const [assignedToFilter] = useState(urlAssignedToId);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  // Selected Dealers for Batch Scheduling
  const [selectedDealerIds, setSelectedDealerIds] = useState<Set<string>>(new Set());

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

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
      const params: any = { page, limit: 100 };
      if (selectedState) params.state = selectedState;
      if (selectedDistrict) params.district = selectedDistrict;
      if (selectedArea) params.area = selectedArea;
      if (assignedToFilter) params.assignedToId = assignedToFilter;
      if (searchQuery) params.search = searchQuery;

      const res = await api.get('/sales/dealers', { params });
      setDealers(res.data?.dealers || []);
      setTotal(res.data?.pagination?.total || 0);
    } catch (err) {
      console.error('Failed to fetch dealers', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGeoHierarchy();
  }, []);

  useEffect(() => {
    fetchDealers();
  }, [selectedState, selectedDistrict, selectedArea, assignedToFilter, page]);

  // Handle Search on Enter or debounced
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchDealers();
  };

  // Available districts based on selected state
  const availableDistricts = useMemo(() => {
    if (!selectedState) {
      // Gather all distinct districts
      const set = new Set<string>();
      geoHierarchy.forEach((s) => s.districts.forEach((d) => set.add(d.district)));
      return Array.from(set).sort();
    }
    const stateObj = geoHierarchy.find((s) => s.state.toLowerCase() === selectedState.toLowerCase());
    return (stateObj?.districts || []).map((d) => d.district).sort();
  }, [geoHierarchy, selectedState]);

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

  // Selected Dealer Objects for batch scheduling
  const selectedDealersList = useMemo(() => {
    return dealers.filter((d) => selectedDealerIds.has(d.id));
  }, [dealers, selectedDealerIds]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-text-primary">Dealers Directory</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary-100 dark:bg-primary-950/70 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
              {total} Total Dealers
            </span>
          </div>
          <p className="text-xs text-text-secondary mt-1">
            Browse and search solar dealers, filter geographically by state, district, or area, and batch schedule field visits.
          </p>
        </div>

        {/* Top Actions */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-primary rounded-xl transition-colors shadow-2xs"
          >
            <Upload size={14} className="text-text-muted" />
            <span>Import Excel / CSV</span>
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-xl transition-colors shadow-xs"
          >
            <Plus size={15} />
            <span>Add Dealer</span>
          </button>
        </div>
      </div>

      {/* Filter Bar with Cascading Geo Dropdowns */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 shadow-2xs space-y-3">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          
          {/* State */}
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">State</label>
            <select
              value={selectedState}
              onChange={(e) => {
                setSelectedState(e.target.value);
                setSelectedDistrict('');
                setSelectedArea('');
                setPage(1);
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All States</option>
              {geoHierarchy.map((s) => (
                <option key={s.state} value={s.state}>{s.state}</option>
              ))}
            </select>
          </div>

          {/* District */}
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">District</label>
            <select
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                setSelectedArea('');
                setPage(1);
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All Districts</option>
              {availableDistricts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Area / Tehsil */}
          <div>
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">Area / Tehsil</label>
            <select
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All Areas</option>
              {availableAreas.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          {/* Search Query */}
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-text-secondary mb-1">Search Firm / Phone / Pin</label>
            <div className="relative flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="e.g. Shree Kalyan, 98290..., Sitapura"
                  className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
                />
                <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Search
              </button>
              {(selectedState || selectedDistrict || selectedArea || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedState('');
                    setSelectedDistrict('');
                    setSelectedArea('');
                    setSearchQuery('');
                    setPage(1);
                  }}
                  className="px-3 py-2 border border-border text-text-secondary hover:bg-surface-hover rounded-xl text-xs font-medium transition-colors"
                  title="Reset Filters"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

        </form>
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
              <span className="text-slate-400 hidden sm:inline"> — Ready for batch meeting scheduling</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setSelectedDealerIds(new Set())}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              Deselect All
            </button>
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
              <span>Schedule Meetings ({selectedDealerIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Dealers List */}
      <div className="bg-surface-card border border-border rounded-2xl overflow-hidden shadow-2xs">
        
        {/* Table Controls Header */}
        <div className="px-5 py-3 border-b border-border bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between text-xs text-text-secondary">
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

          <div>
            Showing {dealers.length} of {total} dealers
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" />
            <p className="text-xs text-text-muted">Loading dealer registry...</p>
          </div>
        ) : dealers.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Building2 size={36} className="mx-auto text-text-muted" />
            <h3 className="text-sm font-bold text-text-primary">No Dealers Found</h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto">
              No dealers match your current geographic or search filters. Try selecting a different area or import new dealers.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {dealers.map((d) => {
              const isSelected = selectedDealerIds.has(d.id);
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

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-text-primary">{d.name}</span>
                        {d.category && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-text-secondary border border-border">
                            {d.category}
                          </span>
                        )}
                        {d.gstin && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-900 text-white shadow-2xs">
                            GST: {d.gstin}
                          </span>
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

                      <div className="text-xs text-text-muted flex items-center gap-1.5">
                        <MapPin size={12} className="flex-shrink-0" />
                        <span>
                          {d.area ? `${d.area}, ` : ''}{d.district}, {d.state} {d.pincode ? `(${d.pincode})` : ''}
                        </span>
                        {d.address && <span className="truncate max-w-xs"> · {d.address}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Right Meta & Actions */}
                  <div className="flex items-center gap-3 pl-8 sm:pl-0 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    <div className="text-right text-[11px] text-text-muted hidden md:block">
                      <div>{d._count?.meetings || 0} Visits Logged</div>
                      {d.assignedTo && (
                        <div className="text-text-secondary font-medium">Rep: {d.assignedTo.firstName}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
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
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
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

    </div>
  );
}

// ─── ADD DEALER MODAL ──────────────────────────────────────
function AddDealerModal({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: () => void }) {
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await api.post('/sales/dealers', {
        name,
        contactPerson,
        phone,
        altPhone,
        email,
        gstin,
        state,
        district,
        area,
        pincode,
        address,
        category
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
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-xl w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h3 className="font-bold text-base text-text-primary">Add New Dealer</h3>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg">{error}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Firm / Dealer Name *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shree Kalyan Solar"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Contact Person Name</label>
              <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} placeholder="e.g. Ramesh Kumar"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Primary Phone *</label>
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Alternate Phone</label>
              <input value={altPhone} onChange={(e) => setAltPhone(e.target.value)} placeholder="Optional"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Email Address</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="dealer@example.com"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">State *</label>
              <input required value={state} onChange={(e) => setState(e.target.value)} placeholder="Rajasthan"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">District *</label>
              <input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Jaipur"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Area / Tehsil</label>
              <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Sitapura"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Pincode</label>
              <input value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="302022"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">GSTIN</label>
              <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="08AAAAA0000A1Z5"
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="Solar Dealer">Solar Dealer</option>
                <option value="Distributor">Distributor</option>
                <option value="Electrical Contractor">Electrical Contractor</option>
                <option value="Retailer">Retailer</option>
                <option value="EPC Partner">EPC Partner</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Full Shop / Firm Address</label>
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} placeholder="Shop number, market, road..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg">Cancel</button>
            <button type="submit" disabled={loading} className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-lg disabled:opacity-50">
              {loading ? 'Saving...' : 'Save Dealer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── IMPORT DEALERS MODAL ──────────────────────────────────
function ImportDealersModal({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: () => void }) {
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  // Simple CSV parser for browser
  const handleParseAndUpload = async () => {
    if (!csvText.trim()) {
      setError('Please paste CSV contents or upload a CSV file.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const lines = csvText.trim().split('\n');
      if (lines.length < 2) {
        throw new Error('CSV must have a header line and at least one data row.');
      }

      const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
      const rows: any[] = [];

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
        const obj: any = {};
        headers.forEach((h, idx) => {
          obj[h] = values[idx] || '';
        });
        rows.push(obj);
      }

      const res = await api.post('/sales/dealers/bulk-import', { dealers: rows });
      setResult(res.data);
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      setCsvText(text || '');
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-border shadow-2xl max-w-xl w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="text-primary-600" size={20} />
            <h3 className="font-bold text-base text-text-primary">Bulk Import Dealers</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-text-muted hover:text-text-primary"><X size={18} /></button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-text-secondary leading-relaxed">
            Upload or paste a CSV file containing dealer records. Expected columns:
            <br />
            <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-primary-600 mt-1 inline-block">
              Firm Name, Contact Person, Phone, State, District, Area, Pincode, GSTIN, Address
            </code>
          </p>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Select CSV File</label>
            <input type="file" accept=".csv" onChange={handleFileUpload}
              className="w-full text-xs text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Or Paste CSV Data</label>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={6}
              placeholder="Firm Name, Contact Person, Phone, State, District, Area, Pincode&#10;Shree Kalyan Solar, Ramesh Sharma, 9829012345, Rajasthan, Jaipur, Sitapura, 302022"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs font-mono text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            />
          </div>

          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg">{error}</div>}

          {result && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-emerald-800 dark:text-emerald-200 text-xs space-y-1">
              <div className="font-bold">Import Successful!</div>
              <div>Added: {result.createdCount} new dealers</div>
              <div>Updated: {result.updatedCount} existing dealers</div>
              {result.errorsCount > 0 && <div className="text-red-600">Skipped with errors: {result.errorsCount}</div>}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg">Close</button>
            <button type="button" onClick={handleParseAndUpload} disabled={loading} className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-500 text-white rounded-lg disabled:opacity-50">
              {loading ? 'Processing...' : 'Import Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
