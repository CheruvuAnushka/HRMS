import { useState, useEffect } from 'react';
import { 
  Package, 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  X, 
  AlertCircle,
  Percent,
  FolderTree,
  ChevronRight
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

interface ProductItem {
  id: string;
  itemCode?: string;
  name: string;
  category?: string;
  subCategory?: string;
  description?: string;
  hsnSacCode?: string;
  unit: string;
  sellingRate: number;
  gstPercentage: number;
  stockQuantity?: number;
  officeStocks?: Array<{
    officeId: string;
    stockQuantity: number;
    office?: { id: string; name: string; city: string; state: string };
  }>;
  wattsPerPanel?: number;
  ratePerWatt?: number;
  isActive: boolean;
  createdAt: string;
}

const COMMON_UOMS = [
  'Nos',
  'kW',
  'MW',
  'Set',
  'Mtr',
  'Box',
  'LumpSum',
  'SqFt',
  'Kg',
  'Pair'
];

const DEFAULT_CATEGORIES_CONFIG = [
  { id: 'cat-1', name: 'Solar Panels', subCategories: ['Mono PERC', 'Bifacial', 'Polycrystalline', 'Thin Film', 'N-Type TOPCon'] },
  { id: 'cat-2', name: 'Inverters', subCategories: ['On-Grid String Inverter', 'Hybrid Inverter', 'Off-Grid Inverter', 'Micro Inverter'] },
  { id: 'cat-3', name: 'Structures & Mounting', subCategories: ['Rooftop Structure', 'Ground Mount Structure', 'Elevated Structure', 'Tin Shade Structure'] },
  { id: 'cat-4', name: 'Cables & Balance of System', subCategories: ['DC Cables', 'AC Cables', 'Earthing Kit', 'Lightning Arrester', 'Distribution Box (AJB/ACDB)'] },
  { id: 'cat-5', name: 'Services & Installation', subCategories: ['Installation & Commissioning', 'Site Survey & Design', 'Net Metering Liaisoning', 'O&M Maintenance'] }
];

const COMMON_GST_RATES = [0, 5, 12, 18, 28];

export default function SalesItemsPage() {
  const { isSuperAdmin } = useAuthStore();
  const hasSuperAdmin = isSuperAdmin();

  const [items, setItems] = useState<ProductItem[]>([]);
  const [configuredCategories, setConfiguredCategories] = useState<{ id: string; name: string; subCategories: string[] }[]>(DEFAULT_CATEGORIES_CONFIG);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProductItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stockAccess, setStockAccess] = useState<any | null>(null);

  // Custom entry toggles
  const [customCategoryInput, setCustomCategoryInput] = useState(false);
  const [customSubCategoryInput, setCustomSubCategoryInput] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    itemCode: '',
    name: '',
    category: '',
    subCategory: '',
    description: '',
    hsnSacCode: '',
    unit: 'Nos',
    sellingRate: '',
    gstPercentage: '18',
    wattsPerPanel: '',
    ratePerWatt: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [itemsRes, configRes, accessRes] = await Promise.all([
        api.get('/sales/products'),
        api.get('/sales/config'),
        api.get('/dispatch/user-stock-access').catch(() => ({ data: null })),
      ]);
      setItems(itemsRes.data);
      if (accessRes?.data) {
        setStockAccess(accessRes.data);
      }

      if (Array.isArray(configRes.data?.itemCategories) && configRes.data.itemCategories.length > 0) {
        setConfiguredCategories(configRes.data.itemCategories);
      }
    } catch (err: any) {
      console.error('Failed to fetch product catalog data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (item?: ProductItem) => {
    setError(null);
    setCustomCategoryInput(false);
    setCustomSubCategoryInput(false);

    if (item) {
      setEditingItem(item);
      setFormData({
        itemCode: item.itemCode || '',
        name: item.name || '',
        category: item.category || '',
        subCategory: item.subCategory || '',
        description: item.description || '',
        hsnSacCode: item.hsnSacCode || '',
        unit: item.unit || 'Nos',
        sellingRate: String(item.sellingRate || 0),
        gstPercentage: String(item.gstPercentage || 18),
        wattsPerPanel: item.wattsPerPanel !== undefined && item.wattsPerPanel !== null ? String(item.wattsPerPanel) : '',
        ratePerWatt: item.ratePerWatt !== undefined && item.ratePerWatt !== null ? String(item.ratePerWatt) : '',
      });
    } else {
      setEditingItem(null);
      setFormData({
        itemCode: '',
        name: '',
        category: '',
        subCategory: '',
        description: '',
        hsnSacCode: '',
        unit: 'Nos',
        sellingRate: '',
        gstPercentage: '18',
        wattsPerPanel: '',
        ratePerWatt: '',
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Item Name is required');
      return;
    }
    if (!formData.sellingRate || Number(formData.sellingRate) < 0) {
      setError('Please provide a valid Selling Rate');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const payload = {
        itemCode: formData.itemCode.trim() || undefined,
        name: formData.name.trim(),
        category: formData.category.trim() || undefined,
        subCategory: formData.subCategory.trim() || undefined,
        description: formData.description.trim() || undefined,
        hsnSacCode: formData.hsnSacCode.trim() || undefined,
        unit: formData.unit,
        sellingRate: parseFloat(formData.sellingRate),
        gstPercentage: parseFloat(formData.gstPercentage),
        wattsPerPanel: formData.wattsPerPanel ? parseFloat(formData.wattsPerPanel) : undefined,
        ratePerWatt: formData.ratePerWatt ? parseFloat(formData.ratePerWatt) : undefined,
      };

      if (editingItem) {
        await api.put(`/sales/products/${editingItem.id}`, payload);
      } else {
        await api.post('/sales/products', payload);
      }

      setIsModalOpen(false);
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save product item');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this item from the catalog?')) return;
    try {
      await api.delete(`/sales/products/${id}`);
      fetchData();
    } catch (err: any) {
      alert('Failed to delete item');
    }
  };

  // Find sub-categories for current selected category
  const selectedCategoryObj = configuredCategories.find(c => c.name === formData.category);
  const availableSubCategories = selectedCategoryObj?.subCategories || [];

  // Extract unique categories from items + configured categories
  const existingItemCategories = Array.from(new Set(items.map(i => i.category).filter(Boolean))) as string[];
  const allCategoryNames = Array.from(new Set([...configuredCategories.map(c => c.name), ...existingItemCategories]));

  const filteredItems = items.filter(item => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = (
      item.name.toLowerCase().includes(q) ||
      (item.itemCode && item.itemCode.toLowerCase().includes(q)) ||
      (item.hsnSacCode && item.hsnSacCode.toLowerCase().includes(q)) ||
      (item.category && item.category.toLowerCase().includes(q)) ||
      (item.subCategory && item.subCategory.toLowerCase().includes(q)) ||
      item.unit.toLowerCase().includes(q)
    );
    const matchesCategory = !categoryFilter || item.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Package className="h-5 w-5 text-slate-700" />
            Product Items Catalog
          </h1>
        </div>
        {hasSuperAdmin ? (
          <button
            onClick={() => handleOpenModal()}
            className="inline-flex items-center justify-center px-3.5 py-1.5 bg-slate-900 text-white font-semibold text-xs rounded-lg hover:bg-slate-800 shadow-xs transition-colors gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item
          </button>
        ) : (
          <span className="inline-flex items-center px-2.5 py-1 bg-slate-100 text-slate-600 rounded-md text-xs font-medium border border-slate-200">
            Catalog (Read Only)
          </span>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Items</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{items.length}</p>
          </div>
          <div className="p-2.5 bg-slate-100 text-slate-700 rounded-md border border-slate-200">
            <Package className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Categories Defined</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{configuredCategories.length}</p>
          </div>
          <div className="p-2.5 bg-purple-50 text-purple-700 rounded-md border border-purple-200">
            <FolderTree className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Default GST Slab</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">18% GST</p>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200">
            <Percent className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search catalog by name, category, HSN, code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900"
          />
        </div>
        
        {/* Category Filter */}
        <div className="w-full sm:w-56">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 bg-white"
          >
            <option value="">All Categories</option>
            {allCategoryNames.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table List */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-500">Loading catalog items...</div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="h-12 w-12 text-gray-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-gray-800">No items found</h3>
            <p className="text-sm text-gray-500 mt-1">
              {searchTerm || categoryFilter ? 'Try adjusting your search query or category filter.' : 'Click "Add New Item" to populate your product catalog.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 font-medium">
                <tr>
                  <th className="px-6 py-3">Code</th>
                  <th className="px-6 py-3">Item Name & Description</th>
                  <th className="px-6 py-3">Category → Sub Category</th>
                  <th className="px-6 py-3">HSN / SAC</th>
                  <th className="px-6 py-3">UOM</th>
                  <th className="px-6 py-3">Rate (excl. Tax)</th>
                  <th className="px-6 py-3">GST Rate</th>
                  {(hasSuperAdmin || stockAccess?.canView) && (
                    <th className="px-6 py-3">Warehouse Stock</th>
                  )}
                  {hasSuperAdmin && <th className="px-6 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white text-gray-800">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 font-mono text-xs text-gray-500">
                      {item.itemCode ? (
                        <span className="px-2 py-1 bg-gray-100 rounded text-gray-700">{item.itemCode}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-gray-900">{item.name}</div>
                      {item.description && (
                        <div className="text-xs text-gray-500 mt-0.5 line-clamp-1">{item.description}</div>
                      )}
                      {(item.wattsPerPanel || item.ratePerWatt) && (
                        <div className="flex items-center gap-1.5 mt-1 text-[11px]">
                          {item.wattsPerPanel && (
                            <span className="px-2 py-0.5 bg-amber-50 text-amber-700 font-semibold rounded border border-amber-200">
                              {item.wattsPerPanel} W
                            </span>
                          )}
                          {item.ratePerWatt && (
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold rounded border border-emerald-200">
                              ₹{item.ratePerWatt}/Watt
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {item.category || item.subCategory ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {item.category && (
                            <span className="px-2.5 py-0.5 bg-purple-50 text-purple-700 text-xs font-semibold rounded-full border border-purple-200">
                              {item.category}
                            </span>
                          )}
                          {item.category && item.subCategory && (
                            <ChevronRight className="h-3 w-3 text-gray-400 shrink-0" />
                          )}
                          {item.subCategory && (
                            <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-semibold rounded-full border border-indigo-200">
                              {item.subCategory}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs italic">Uncategorized</span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-gray-600">
                      {item.hsnSacCode || '-'}
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-full border border-blue-200">
                        {item.unit}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-900">
                      ₹{item.sellingRate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-800">{item.gstPercentage}% GST</span>
                        <span className="text-[11px] text-gray-500">
                          ({item.gstPercentage / 2}% CGST + {item.gstPercentage / 2}% SGST / {item.gstPercentage}% IGST)
                        </span>
                      </div>
                    </td>
                    {(hasSuperAdmin || stockAccess?.canView) && (
                      <td className="px-6 py-4">
                        {stockAccess?.assignedOffice ? (
                          <div>
                            <div className="font-extrabold text-gray-900 text-sm">
                              {item.officeStocks?.find((os: any) => os.officeId === stockAccess.assignedOffice.id)?.stockQuantity ?? 0} {item.unit}
                            </div>
                            <div className="text-[10.5px] text-amber-700 font-bold mt-0.5 truncate max-w-[140px]">
                              🏢 {stockAccess.assignedOffice.name}
                            </div>
                            {hasSuperAdmin && (
                              <div className="text-[10px] text-gray-400 mt-0.5">
                                Total: {item.stockQuantity || 0}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <div className="font-extrabold text-gray-900 text-sm">
                              {item.stockQuantity || 0} {item.unit}
                            </div>
                            {item.officeStocks && item.officeStocks.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1 max-w-[180px]">
                                {item.officeStocks.map((os: any) => (
                                  <span
                                    key={os.officeId}
                                    className="px-1.5 py-0.2 rounded text-[9.5px] font-medium bg-gray-100 text-gray-700 border border-gray-200"
                                  >
                                    {os.office?.name || 'Office'}: <b>{os.stockQuantity}</b>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                    {hasSuperAdmin && (
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleOpenModal(item)}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          title="Edit Item"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                          title="Delete Item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Package className="h-5 w-5 text-blue-600" />
                {editingItem ? 'Edit Product Item' : 'Add Product Item'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    Item Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 540W Mono PERC Solar Panel"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* 2-Level Categorization (Optional) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Category (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomCategoryInput(!customCategoryInput)}
                      className="text-[11px] text-blue-600 font-semibold hover:underline"
                    >
                      {customCategoryInput ? 'Select from list' : '+ Custom'}
                    </button>
                  </div>

                  {customCategoryInput ? (
                    <input
                      type="text"
                      placeholder="Type custom category..."
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value, subCategory: '' })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  ) : (
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value, subCategory: '' })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    >
                      <option value="">-- None / Uncategorized --</option>
                      {configuredCategories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Sub Category (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomSubCategoryInput(!customSubCategoryInput)}
                      className="text-[11px] text-blue-600 font-semibold hover:underline"
                    >
                      {customSubCategoryInput ? 'Select from list' : '+ Custom'}
                    </button>
                  </div>

                  {customSubCategoryInput || availableSubCategories.length === 0 ? (
                    <input
                      type="text"
                      placeholder="Type sub category..."
                      value={formData.subCategory}
                      onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  ) : (
                    <select
                      value={formData.subCategory}
                      onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    >
                      <option value="">-- None --</option>
                      {availableSubCategories.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    Item / SKU Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SP-540W"
                    value={formData.itemCode}
                    onChange={(e) => setFormData({ ...formData, itemCode: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    HSN / SAC Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 85414011"
                    value={formData.hsnSacCode}
                    onChange={(e) => setFormData({ ...formData, hsnSacCode: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    Unit of Measurement (UOM) <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                  >
                    {COMMON_UOMS.map((uom) => (
                      <option key={uom} value={uom}>
                        {uom}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Solar Panel Specifics */}
                <div className="col-span-2 p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                      ☀️ Solar Panel Specifications (Optional)
                    </span>
                    {formData.wattsPerPanel && formData.ratePerWatt && (
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                        Auto-calc: ₹{(Number(formData.wattsPerPanel) * Number(formData.ratePerWatt)).toFixed(2)} / Panel
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                        Watts in One Panel (W)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 540"
                        value={formData.wattsPerPanel}
                        onChange={(e) => {
                          const w = e.target.value;
                          const r = formData.ratePerWatt;
                          const newSellingRate = (w && r) ? (Number(w) * Number(r)).toFixed(2) : formData.sellingRate;
                          setFormData({ ...formData, wattsPerPanel: w, sellingRate: newSellingRate });
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                        Rate per Watt (₹/W)
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-semibold">₹</span>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="e.g. 24.50"
                          value={formData.ratePerWatt}
                          onChange={(e) => {
                            const r = e.target.value;
                            const w = formData.wattsPerPanel;
                            const newSellingRate = (w && r) ? (Number(w) * Number(r)).toFixed(2) : formData.sellingRate;
                            setFormData({ ...formData, ratePerWatt: r, sellingRate: newSellingRate });
                          }}
                          className="w-full pl-6 pr-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    If entered, Selling Rate will auto-calculate as <strong>Watts in One Panel × Rate per Watt</strong>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    Selling Rate (₹ ex. Tax) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-semibold">₹</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="0.00"
                      value={formData.sellingRate}
                      onChange={(e) => setFormData({ ...formData, sellingRate: e.target.value })}
                      className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-semibold"
                    />
                  </div>
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    GST Percentage Rate (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={formData.gstPercentage}
                      onChange={(e) => setFormData({ ...formData, gstPercentage: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    >
                      {COMMON_GST_RATES.map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}% GST ({rate / 2}% CGST + {rate / 2}% SGST / {rate}% IGST)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                    Description / Specification
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Enter item specs, model info, warranty, etc."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 font-medium text-sm rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 text-white font-medium text-sm rounded-lg hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {submitting && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                  {editingItem ? 'Save Changes' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
