import { useState, useEffect } from 'react';
import { 
  Boxes, 
  Search, 
  Plus, 
  ArrowDownCircle, 
  ArrowUpCircle, 
  History, 
  AlertTriangle, 
  X, 
  ShieldAlert,
  Building2,
  ArrowRightLeft,
  AlertCircle
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

export default function DispatchInventoryPage() {
  const { isSuperAdmin, canManageInventory } = useAuthStore();
  const isSuper = isSuperAdmin();

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectedOfficeFilter, setSelectedOfficeFilter] = useState('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Access rights and tenant offices
  const [stockAccess, setStockAccess] = useState<{
    canView: boolean;
    canUpdate: boolean;
    isSuper: boolean;
    assignedOffice: any | null;
    offices: any[];
  }>({
    canView: true,
    canUpdate: false,
    isSuper: false,
    assignedOffice: null,
    offices: [],
  });

  const [offices, setOffices] = useState<any[]>([]);

  // Modals state
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [addItemModalOpen, setAddItemModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Adjust Form
  const [adjustForm, setAdjustForm] = useState({
    officeId: '',
    changeType: 'MANUAL_ADD' as 'MANUAL_ADD' | 'MANUAL_DEDUCT',
    quantity: '',
    reason: '',
  });

  // Transfer Form (Super Admin)
  const [transferForm, setTransferForm] = useState({
    productId: '',
    fromOfficeId: '',
    toOfficeId: '',
    quantity: '',
    reason: '',
  });

  // Add Item Form
  const [newItemForm, setNewItemForm] = useState({
    itemCode: '',
    name: '',
    category: 'Solar Panels',
    subCategory: '',
    description: '',
    hsnSacCode: '',
    unit: 'Nos',
    sellingRate: '',
    gstPercentage: '18',
    initialStock: '0',
    minStockLevel: '10',
    reason: 'Initial inward inventory',
  });

  const categories = [
    'Solar Panels',
    'Inverters',
    'Structures & Mounting',
    'Cables & Balance of System',
    'Services & Installation',
    'Other Accessories'
  ];

  const quickReasons = [
    'Vendor Inward Batch',
    'Factory Restock',
    'Damaged in Transit',
    'Physical Audit Correction',
    'Sample to Dealer / Client',
    'Return from Site'
  ];

  useEffect(() => {
    fetchStockAccess();
    fetchInventory();
  }, [selectedOfficeFilter]);

  const fetchStockAccess = async () => {
    try {
      const [accessRes, officesRes] = await Promise.all([
        api.get('/dispatch/user-stock-access').catch(() => ({ data: null })),
        api.get('/dispatch/offices').catch(() => ({ data: [] })),
      ]);
      if (accessRes.data) {
        setStockAccess(accessRes.data);
      }
      setOffices(officesRes.data || []);
    } catch (err) {
      console.error('Failed to load stock access info:', err);
    }
  };

  const fetchInventory = async () => {
    try {
      setLoading(true);
      const url = selectedOfficeFilter !== 'ALL' 
        ? `/dispatch/inventory?officeId=${selectedOfficeFilter}`
        : '/dispatch/inventory';
      const res = await api.get(url);
      setItems(res.data);
    } catch (err) {
      console.error('Failed to load inventory items:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async (productId?: string) => {
    try {
      setHistoryLoading(true);
      setHistoryModalOpen(true);
      const url = productId ? `/dispatch/inventory/history?productId=${productId}` : '/dispatch/inventory/history';
      const res = await api.get(url);
      setStockHistory(res.data);
    } catch (err) {
      console.error('Failed to load stock history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const canEditStock = isSuper || stockAccess.isSuper || stockAccess.canUpdate || (typeof canManageInventory === 'function' && canManageInventory());

  // Adjust Stock Handlers
  const handleOpenAdjustModal = (item: any, defaultType: 'MANUAL_ADD' | 'MANUAL_DEDUCT' = 'MANUAL_ADD') => {
    setSelectedProduct(item);
    const defaultOfficeId = (selectedOfficeFilter !== 'ALL' && selectedOfficeFilter) 
      ? selectedOfficeFilter 
      : (stockAccess.assignedOffice?.id || offices[0]?.id || '');

    setAdjustForm({
      officeId: defaultOfficeId,
      changeType: defaultType,
      quantity: '',
      reason: '',
    });
    setModalError(null);
    setAdjustModalOpen(true);
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!adjustForm.quantity || Number(adjustForm.quantity) <= 0) {
      setModalError('Please enter a valid quantity greater than zero');
      return;
    }
    if (!adjustForm.reason.trim() || adjustForm.reason.trim().length < 3) {
      setModalError('A specific reason (min 3 characters) is mandatory for manual stock adjustments');
      return;
    }
    if (!adjustForm.officeId) {
      setModalError('Please select a target warehouse / office');
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      await api.post('/dispatch/inventory/adjust', {
        productId: selectedProduct.id,
        officeId: adjustForm.officeId,
        changeType: adjustForm.changeType,
        quantity: Number(adjustForm.quantity),
        reason: adjustForm.reason.trim(),
      });
      setAdjustModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to adjust stock');
    } finally {
      setSubmitting(false);
    }
  };

  // Transfer Stock Handlers (Super Admin)
  const handleOpenTransferModal = (product?: any) => {
    const prodId = product?.id || (items[0]?.id || '');
    const fromId = offices[0]?.id || '';
    const toId = offices.length > 1 ? offices[1]?.id : '';
    setTransferForm({
      productId: prodId,
      fromOfficeId: fromId,
      toOfficeId: toId,
      quantity: '',
      reason: '',
    });
    setModalError(null);
    setTransferModalOpen(true);
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.productId) {
      setModalError('Please select a product item');
      return;
    }
    if (!transferForm.fromOfficeId || !transferForm.toOfficeId) {
      setModalError('Please select both source and destination offices');
      return;
    }
    if (transferForm.fromOfficeId === transferForm.toOfficeId) {
      setModalError('Source and destination offices cannot be the same');
      return;
    }
    if (!transferForm.quantity || Number(transferForm.quantity) <= 0) {
      setModalError('Please enter a valid transfer quantity');
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      await api.post('/dispatch/inventory/transfer', {
        productId: transferForm.productId,
        fromOfficeId: transferForm.fromOfficeId,
        toOfficeId: transferForm.toOfficeId,
        quantity: Number(transferForm.quantity),
        reason: transferForm.reason.trim() || 'Super Admin Inter-Office Stock Transfer',
      });
      setTransferModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to transfer stock');
    } finally {
      setSubmitting(false);
    }
  };

  // Create Item Handler
  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemForm.name.trim()) {
      setModalError('Item Name is required');
      return;
    }
    try {
      setSubmitting(true);
      setModalError(null);
      await api.post('/dispatch/inventory/products', {
        itemCode: newItemForm.itemCode || undefined,
        name: newItemForm.name.trim(),
        category: newItemForm.category,
        subCategory: newItemForm.subCategory || undefined,
        description: newItemForm.description || undefined,
        hsnSacCode: newItemForm.hsnSacCode || undefined,
        unit: newItemForm.unit,
        sellingRate: Number(newItemForm.sellingRate) || 0,
        gstPercentage: Number(newItemForm.gstPercentage) || 18,
        initialStock: Number(newItemForm.initialStock) || 0,
        minStockLevel: Number(newItemForm.minStockLevel) || 0,
        reason: newItemForm.reason,
      });
      setAddItemModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to create item');
    } finally {
      setSubmitting(false);
    }
  };

  // Filter items
  const filteredItems = items.filter(i => {
    if (lowStockOnly && !i.isLowStock) return false;
    if (categoryFilter !== 'ALL' && i.category !== categoryFilter) return false;

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchName = i.name?.toLowerCase().includes(q);
      const matchCode = i.itemCode?.toLowerCase().includes(q);
      const matchDesc = i.description?.toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchDesc) return false;
    }
    return true;
  });

  const totalUnits = items.reduce((sum, i) => sum + (i.stockQuantity || 0), 0);
  const lowCount = items.filter(i => i.isLowStock).length;
  const outCount = items.filter(i => i.isOutOfStock).length;

  // Selected office name
  const selectedOfficeObj = offices.find(o => o.id === selectedOfficeFilter);

  // Helper for transfer modal: compute available stock of chosen product at chosen source office
  const transferProductObj = items.find(i => i.id === transferForm.productId);
  const transferSourceStock = transferProductObj?.officeStocks?.find(
    (os: any) => os.officeId === transferForm.fromOfficeId
  )?.stockQuantity ?? 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Boxes size={22} className="text-amber-600" />
            Stock & Inventory Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Office-wise warehouse tracking, auto-deduction upon dispatch, and transfer engine across branches.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => fetchHistory()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
          >
            <History size={14} />
            Movement Ledger
          </button>

          {(isSuper || stockAccess.isSuper) && (
            <button
              onClick={() => handleOpenTransferModal()}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl shadow-xs transition-all"
              title="Transfer stock of any item between branch offices"
            >
              <ArrowRightLeft size={14} />
              Transfer Stock
            </button>
          )}

          {canEditStock ? (
            <button
              onClick={() => {
                setModalError(null);
                setAddItemModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all"
            >
              <Plus size={14} />
              Add New SKU / Item
            </button>
          ) : (
            <div className="flex items-center gap-1 text-[11px] text-slate-400 bg-slate-100 px-3 py-2 rounded-xl">
              <ShieldAlert size={13} />
              Stock adjustments view only
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">Total SKUs in Catalog</span>
          <div className="text-2xl font-black text-slate-900 mt-1">{items.length}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Shared with Sales CRM</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase">
            {selectedOfficeFilter === 'ALL' ? 'Total In-Stock Units' : `${selectedOfficeObj?.name || 'Office'} Stock`}
          </span>
          <div className="text-2xl font-black text-indigo-600 mt-1">{totalUnits}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {selectedOfficeFilter === 'ALL' ? 'Sum of all warehouse locations' : 'Available units in this godown'}
          </p>
        </div>

        <div className={`p-4 rounded-2xl border shadow-xs transition-all ${
          lowCount > 0 ? 'bg-amber-50/70 border-amber-200 text-amber-900' : 'bg-white border-slate-200 text-slate-900'
        }`}>
          <span className="text-[11px] font-bold uppercase">Low Stock Alerts</span>
          <div className="text-2xl font-black text-amber-600 mt-1">{lowCount}</div>
          <p className="text-[10px] text-slate-500 mt-0.5">Below reorder threshold</p>
        </div>

        <div className={`p-4 rounded-2xl border shadow-xs transition-all ${
          outCount > 0 ? 'bg-rose-50/70 border-rose-200 text-rose-900' : 'bg-white border-slate-200 text-slate-900'
        }`}>
          <span className="text-[11px] font-bold uppercase">Out of Stock SKUs</span>
          <div className="text-2xl font-black text-rose-600 mt-1">{outCount}</div>
          <p className="text-[10px] text-slate-500 mt-0.5">Zero warehouse stock</p>
        </div>
      </div>

      {/* Search & Filter Bar with Office Selector */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search SKU by name, code, description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto flex-wrap">
          {/* Warehouse / Office Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
              <Building2 size={13} className="text-amber-600" />
              Office:
            </span>
            <select
              value={selectedOfficeFilter}
              onChange={(e) => setSelectedOfficeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-bold"
            >
              <option value="ALL">All Warehouses & Offices</option>
              {offices.map((off) => (
                <option key={off.id} value={off.id}>
                  {off.name} ({off.city})
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Low Stock Toggle */}
          <button
            onClick={() => setLowStockOnly(!lowStockOnly)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              lowStockOnly
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <AlertTriangle size={13} />
            Low Stock Only ({lowCount})
          </button>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading stock inventory...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <Boxes size={32} className="text-slate-300" />
            <p className="font-semibold text-slate-600">No inventory products found</p>
            <p className="text-slate-400">Add items or adjust search filters to view catalog items.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5">Product Name & Code</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">
                    {selectedOfficeFilter === 'ALL' ? 'Stock by Office / Total' : `${selectedOfficeObj?.name} Stock`}
                  </th>
                  <th className="px-4 py-3.5">Min Threshold</th>
                  <th className="px-4 py-3.5">Selling Rate</th>
                  <th className="px-4 py-3.5 text-right">Stock Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const displayOfficeStock = selectedOfficeFilter !== 'ALL'
                    ? (item.officeStocks?.find((os: any) => os.officeId === selectedOfficeFilter)?.stockQuantity ?? 0)
                    : item.stockQuantity;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-all">
                      {/* Name & Code */}
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900 text-[13px]">{item.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Code: <span className="font-mono font-semibold text-slate-700">{item.itemCode || 'N/A'}</span>
                        </div>
                        {item.description && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[260px] mt-0.5">
                            {item.description}
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="px-4 py-3.5">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          {item.category || 'General'}
                        </span>
                      </td>

                      {/* Current Stock */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-base font-black ${
                            displayOfficeStock <= 0 
                              ? 'text-rose-600' 
                              : item.isLowStock 
                              ? 'text-amber-600' 
                              : 'text-slate-900'
                          }`}>
                            {displayOfficeStock} {item.unit}
                          </span>

                          {displayOfficeStock <= 0 ? (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-50 text-rose-700 border border-rose-200">
                              OUT OF STOCK
                            </span>
                          ) : item.isLowStock ? (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                              LOW
                            </span>
                          ) : null}
                        </div>

                        {/* Office Breakdown Pills if All Offices is selected */}
                        {selectedOfficeFilter === 'ALL' && item.officeStocks && item.officeStocks.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5 max-w-[280px]">
                            {item.officeStocks.map((os: any) => (
                              <span
                                key={os.officeId}
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200"
                                title={`Office: ${os.office?.name || os.officeId}`}
                              >
                                {os.office?.name || 'Office'}: <b className="text-slate-800">{os.stockQuantity}</b>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Min Threshold */}
                      <td className="px-4 py-3.5 font-medium text-slate-600">
                        {item.minStockLevel || 0} {item.unit}
                      </td>

                      {/* Rate */}
                      <td className="px-4 py-3.5 font-bold text-slate-800">
                        ₹{item.sellingRate?.toLocaleString('en-IN') || 0}
                        <span className="text-[10px] text-slate-400 font-normal ml-1">
                          (+{item.gstPercentage}% GST)
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right space-x-1.5">
                        {canEditStock && (
                          <>
                            <button
                              onClick={() => handleOpenAdjustModal(item, 'MANUAL_ADD')}
                              title="Add Stock (Stock Inward)"
                              className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-all"
                            >
                              + Stock In
                            </button>
                            <button
                              onClick={() => handleOpenAdjustModal(item, 'MANUAL_DEDUCT')}
                              title="Deduct Stock (Damage / Outward)"
                              className="px-2.5 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-all"
                            >
                              - Stock Out
                            </button>
                          </>
                        )}
                        {(isSuper || stockAccess.isSuper) && (
                          <button
                            onClick={() => handleOpenTransferModal(item)}
                            title="Transfer this product to another warehouse"
                            className="px-2.5 py-1 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition-all"
                          >
                            Transfer
                          </button>
                        )}
                        <button
                          onClick={() => fetchHistory(item.id)}
                          title="View Stock Ledger History"
                          className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-all"
                        >
                          History
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: ADJUST STOCK WITH OFFICE SELECTION */}
      {/* ========================================================================= */}
      {adjustModalOpen && selectedProduct && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setAdjustModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Manual Stock Adjustment
                </h3>
                <p className="text-xs text-slate-500">
                  Product: <b>{selectedProduct.name}</b> (Total Stock: {selectedProduct.stockQuantity} {selectedProduct.unit})
                </p>
              </div>
              <button onClick={() => setAdjustModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveAdjustment} className="mt-4 space-y-4">
              {/* Target Warehouse / Office */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Target Warehouse / Office *
                </label>
                <select
                  required
                  value={adjustForm.officeId}
                  onChange={(e) => setAdjustForm({ ...adjustForm, officeId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  <option value="">-- Select Target Office --</option>
                  {offices.map((off) => {
                    const currentOfficeStock = selectedProduct.officeStocks?.find(
                      (os: any) => os.officeId === off.id
                    )?.stockQuantity ?? 0;
                    return (
                      <option key={off.id} value={off.id}>
                        {off.name} ({off.city}) — Current Stock: {currentOfficeStock} {selectedProduct.unit}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, changeType: 'MANUAL_ADD' })}
                  className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    adjustForm.changeType === 'MANUAL_ADD'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpCircle size={14} />
                  Stock In (Inward)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, changeType: 'MANUAL_DEDUCT' })}
                  className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    adjustForm.changeType === 'MANUAL_DEDUCT'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowDownCircle size={14} />
                  Stock Out (Deduct)
                </button>
              </div>

              {/* Quantity */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Quantity ({selectedProduct.unit}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  min="0.01"
                  placeholder="e.g. 20"
                  value={adjustForm.quantity}
                  onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>

              {/* Mandatory Reason */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Mandatory Reason / Justification *
                  </label>
                  <span className="text-[10px] text-amber-600 font-semibold">Required for Audit</span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2">
                  {quickReasons.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAdjustForm({ ...adjustForm, reason: r })}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] rounded font-medium transition-all"
                    >
                      {r}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  required
                  placeholder="Specify why stock is being modified (e.g. Supplier invoice ref, damaged box, audit)..."
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-all disabled:opacity-50 ${
                    adjustForm.changeType === 'MANUAL_ADD'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submitting ? 'Applying...' : adjustForm.changeType === 'MANUAL_ADD' ? 'Add Stock' : 'Deduct Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: TRANSFER STOCK BETWEEN OFFICES (SUPER ADMIN ONLY) */}
      {/* ========================================================================= */}
      {transferModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setTransferModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                  Transfer Stock Between Offices
                </h3>
                <p className="text-xs text-slate-500">Super Admin Inter-Office Inventory Movement</p>
              </div>
              <button onClick={() => setTransferModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveTransfer} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Product Item *</label>
                <select
                  required
                  value={transferForm.productId}
                  onChange={(e) => setTransferForm({ ...transferForm, productId: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold"
                >
                  <option value="">-- Select Product --</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">From Office *</label>
                  <select
                    required
                    value={transferForm.fromOfficeId}
                    onChange={(e) => setTransferForm({ ...transferForm, fromOfficeId: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="">-- Source Office --</option>
                    {offices.map((off) => (
                      <option key={off.id} value={off.id}>
                        {off.name}
                      </option>
                    ))}
                  </select>
                  <div className="text-[10.5px] text-amber-700 font-bold mt-1">
                    Available: {transferSourceStock} {transferProductObj?.unit || 'Nos'}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">To Office *</label>
                  <select
                    required
                    value={transferForm.toOfficeId}
                    onChange={(e) => setTransferForm({ ...transferForm, toOfficeId: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="">-- Destination Office --</option>
                    {offices.filter(off => off.id !== transferForm.fromOfficeId).map((off) => (
                      <option key={off.id} value={off.id}>
                        {off.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Transfer Quantity ({transferProductObj?.unit || 'Nos'}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  min="0.01"
                  max={transferSourceStock > 0 ? transferSourceStock : undefined}
                  placeholder={`Max ${transferSourceStock}`}
                  value={transferForm.quantity}
                  onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Transfer Reason / Audit Note *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stock balancing for upcoming branch orders"
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Transferring...' : 'Execute Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: ADD NEW SKU / ITEM */}
      {/* ========================================================================= */}
      {addItemModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setAddItemModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Add New Product Item
                </h3>
                <p className="text-xs text-slate-500">
                  Item will be shared across both Sales CRM and Dispatch Inventory
                </p>
              </div>
              <button onClick={() => setAddItemModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveNewItem} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Item Code (SKU)</label>
                  <input
                    type="text"
                    placeholder="e.g. SP-MONO-540W"
                    value={newItemForm.itemCode}
                    onChange={(e) => setNewItemForm({ ...newItemForm, itemCode: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={newItemForm.category}
                    onChange={(e) => setNewItemForm({ ...newItemForm, category: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 540W Mono PERC Solar Panel - Tier 1"
                  value={newItemForm.name}
                  onChange={(e) => setNewItemForm({ ...newItemForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unit of Measure</label>
                  <input
                    type="text"
                    value={newItemForm.unit}
                    onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                    placeholder="Nos, Set, kW"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Selling Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Rate"
                    value={newItemForm.sellingRate}
                    onChange={(e) => setNewItemForm({ ...newItemForm, sellingRate: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">GST %</label>
                  <select
                    value={newItemForm.gstPercentage}
                    onChange={(e) => setNewItemForm({ ...newItemForm, gstPercentage: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Initial Opening Stock</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={newItemForm.initialStock}
                    onChange={(e) => setNewItemForm({ ...newItemForm, initialStock: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Low Stock Warning Threshold</label>
                  <input
                    type="number"
                    placeholder="10"
                    value={newItemForm.minStockLevel}
                    onChange={(e) => setNewItemForm({ ...newItemForm, minStockLevel: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddItemModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs transition-all disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: STOCK MOVEMENT HISTORY LEDGER */}
      {/* ========================================================================= */}
      {historyModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setHistoryModalOpen(false)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <History size={16} className="text-amber-600" />
                  Stock Movement Audit Ledger
                </h3>
                <p className="text-xs text-slate-500">Every stock modification with user identity and mandatory reasons</p>
              </div>
              <button onClick={() => setHistoryModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto mt-4 space-y-2.5 pr-1">
              {historyLoading ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading history ledger...</div>
              ) : stockHistory.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">No stock movement logs recorded yet.</div>
              ) : (
                stockHistory.map((log) => {
                  const isPositive = log.quantity > 0;
                  return (
                    <div key={log.id} className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900">{log.product?.name || 'Item'}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            log.changeType === 'AUTO_DISPATCH' 
                              ? 'bg-purple-100 text-purple-800'
                              : log.changeType === 'TRANSFER'
                              ? 'bg-blue-100 text-blue-800'
                              : isPositive 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {log.changeType}
                          </span>
                          {log.office && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              🏢 {log.office.name}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600 mt-1 font-medium">{log.reason || 'No description'}</div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>By: {log.createdBy ? `${log.createdBy.firstName} ${log.createdBy.lastName}` : 'System'}</span>
                          <span>•</span>
                          <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <div className={`text-sm font-black ${isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {isPositive ? `+${log.quantity}` : log.quantity}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {log.previousStock} → {log.newStock}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}