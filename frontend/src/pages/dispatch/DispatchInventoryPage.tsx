import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { 
  Boxes, 
  Search, 
  Plus, 
  ArrowDownCircle, 
  ArrowUpCircle, 
  History, 
  AlertTriangle, 
  X, 
  Building2, 
  ArrowRightLeft, 
  AlertCircle,
  ClipboardCheck,
  CheckCircle2,
  ExternalLink,
  Download,
  ShieldAlert,
  UserCheck
} from 'lucide-react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import SearchableDropdown from '../../components/common/SearchableDropdown';
import { exportToExcelWithFilterHeader } from '../../utils/export';

export default function DispatchInventoryPage() {
  const { isSuperAdmin, canManageInventory } = useAuthStore();
  const isSuper = isSuperAdmin();

  // Active Main View Tab: 'ledger' | 'daily_audit'
  const [activeMainTab, setActiveMainTab] = useState<'ledger' | 'daily_audit'>('ledger');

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

  // =========================================================================
  // DAILY INVENTORY AUDIT & REVIEW STATE
  // =========================================================================
  const [auditOfficeId, setAuditOfficeId] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditFormData, setAuditFormData] = useState<{
    office: any;
    auditDate: string;
    recentRejectedAudit: any | null;
    rejectionFlyer?: any | null;
    items: any[];
  } | null>(null);

  // Selective Audit: products selected for physical counting
  const [selectedAuditProductIds, setSelectedAuditProductIds] = useState<string[]>([]);
  const [godownAuditors, setGodownAuditors] = useState<Record<string, any>>({});

  // Auditor form inputs keyed by productId
  const [auditInputs, setAuditInputs] = useState<Record<string, { physicalCount: string; discrepancyReason: string }>>({});
  const [auditNotes, setAuditNotes] = useState('');
  const [auditSubmitSuccess, setAuditSubmitSuccess] = useState<string | null>(null);
  const [auditSubmitError, setAuditSubmitError] = useState<string | null>(null);

  // Godown Head Review List & Modal State
  const [submittedAudits, setSubmittedAudits] = useState<any[]>([]);
  const [auditsListLoading, setAuditsListLoading] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [selectedAuditForReview, setSelectedAuditForReview] = useState<any | null>(null);
  const [reviewActionNotes, setReviewActionNotes] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    api.get('/dispatch/godowns/auditors')
      .then(res => setGodownAuditors(res.data || {}))
      .catch(err => console.error('Failed to load godown auditors', err));
  }, []);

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

  useEffect(() => {
    if (activeMainTab === 'daily_audit') {
      if (!auditOfficeId && offices.length > 0) {
        setAuditOfficeId(offices[0].id);
      }
      fetchSubmittedAudits();
    }
  }, [activeMainTab, offices]);

  useEffect(() => {
    if (activeMainTab === 'daily_audit' && auditOfficeId) {
      fetchAuditForm(auditOfficeId);
    }
  }, [auditOfficeId, activeMainTab]);

  const fetchStockAccess = async () => {
    try {
      const [accessRes, officesRes] = await Promise.all([
        api.get('/dispatch/user-stock-access').catch(() => ({ data: null })),
        api.get('/dispatch/offices').catch(() => ({ data: [] })),
      ]);
      if (accessRes.data) {
        setStockAccess(accessRes.data);
      }
      const loadedOffices = officesRes.data || [];
      setOffices(loadedOffices);
      if (!auditOfficeId && loadedOffices.length > 0) {
        setAuditOfficeId(loadedOffices[0].id);
      }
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

  // =========================================================================
  // DAILY AUDIT FETCH & SUBMIT HANDLERS
  // =========================================================================
  const fetchAuditForm = async (offId: string) => {
    try {
      setAuditLoading(true);
      setAuditSubmitSuccess(null);
      setAuditSubmitError(null);
      const res = await api.get(`/dispatch/inventory/daily-audit/form?officeId=${offId}`);
      setAuditFormData(res.data);

      const itemsList = res.data.items || [];
      // Select all items by default for convenience, auditor can selectively toggle
      setSelectedAuditProductIds(itemsList.map((it: any) => it.productId));

      // Prepopulate physical counts with systemStock as baseline
      const initialInputs: Record<string, { physicalCount: string; discrepancyReason: string }> = {};
      itemsList.forEach((it: any) => {
        const expStock = Number(it.systemStock ?? it.expectedSystemStock ?? 0);
        initialInputs[it.productId] = {
          physicalCount: String(expStock),
          discrepancyReason: ''
        };
      });
      setAuditInputs(initialInputs);
    } catch (err: any) {
      console.error('Failed to load daily audit form:', err);
      setAuditSubmitError(err.response?.data?.message || 'Failed to load audit form for this godown');
    } finally {
      setAuditLoading(false);
    }
  };

  const fetchSubmittedAudits = async () => {
    try {
      setAuditsListLoading(true);
      const res = await api.get('/dispatch/inventory/daily-audit/list');
      setSubmittedAudits(res.data || []);
    } catch (err) {
      console.error('Failed to fetch audits list:', err);
    } finally {
      setAuditsListLoading(false);
    }
  };

  const handleSubmitDailyAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditOfficeId || !auditFormData) return;

    const itemsToSubmit = (auditFormData.items || []).filter((it: any) =>
      selectedAuditProductIds.includes(it.productId)
    );

    if (itemsToSubmit.length === 0) {
      setAuditSubmitError('Please select at least one item to audit before submitting.');
      return;
    }

    try {
      setSubmitting(true);
      setAuditSubmitError(null);
      setAuditSubmitSuccess(null);

      const itemsPayload = itemsToSubmit.map((it: any) => {
        const expStock = Number(it.systemStock ?? it.expectedSystemStock ?? 0);
        const input = auditInputs[it.productId] || { physicalCount: String(expStock), discrepancyReason: '' };
        return {
          productId: it.productId,
          expectedSystemStock: expStock,
          physicalCount: Number(input.physicalCount || 0),
          discrepancyReason: input.discrepancyReason || undefined
        };
      });

      await api.post('/dispatch/inventory/daily-audit/submit', {
        officeId: auditOfficeId,
        notes: auditNotes,
        items: itemsPayload
      });

      setAuditSubmitSuccess('Daily physical audit submitted successfully! It is now routed to the Godown Head and Regional Manager for verification and live stock approval.');
      setAuditNotes('');
      fetchSubmittedAudits();
    } catch (err: any) {
      setAuditSubmitError(err.response?.data?.message || 'Failed to submit physical audit');
    } finally {
      setSubmitting(false);
    }
  };

  // Godown Head Review Decision
  const handleOpenReviewModal = (audit: any) => {
    setSelectedAuditForReview(audit);
    setReviewActionNotes('');
    setReviewError(null);
    setReviewModalOpen(true);
  };

  const handleReviewDecision = async (action: 'APPROVE' | 'REJECT') => {
    if (!selectedAuditForReview) return;
    if (action === 'REJECT' && !reviewActionNotes.trim()) {
      setReviewError('A clear rejection reason is mandatory so the auditor receives an informative notification flyer to recount.');
      return;
    }

    try {
      setReviewSubmitting(true);
      setReviewError(null);
      await api.post(`/dispatch/inventory/daily-audit/${selectedAuditForReview.id}/review`, {
        decision: action,
        action,
        rejectionReason: action === 'REJECT' ? reviewActionNotes : undefined,
        reviewNotes: action === 'APPROVE' ? reviewActionNotes : undefined,
      });

      setReviewModalOpen(false);
      fetchSubmittedAudits();
      fetchInventory();
    } catch (err: any) {
      setReviewError(err.response?.data?.message || `Failed to ${action.toLowerCase()} audit`);
    } finally {
      setReviewSubmitting(false);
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
        reason: adjustForm.reason,
      });
      setAdjustModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to adjust stock');
    } finally {
      setSubmitting(false);
    }
  };

  // Transfer Handlers
  const handleOpenTransferModal = (item?: any) => {
    setTransferForm({
      productId: item?.id || items[0]?.id || '',
      fromOfficeId: offices[0]?.id || '',
      toOfficeId: offices[1]?.id || '',
      quantity: '',
      reason: '',
    });
    setModalError(null);
    setTransferModalOpen(true);
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.productId || !transferForm.fromOfficeId || !transferForm.toOfficeId) {
      setModalError('Please select product, origin office, and destination office');
      return;
    }
    if (transferForm.fromOfficeId === transferForm.toOfficeId) {
      setModalError('Source and Destination offices must be different');
      return;
    }
    if (!transferForm.quantity || Number(transferForm.quantity) <= 0) {
      setModalError('Valid transfer quantity is required');
      return;
    }
    if (!transferForm.reason.trim()) {
      setModalError('Transfer reason is required for audit trail');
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
        reason: transferForm.reason,
      });
      setTransferModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to transfer stock');
    } finally {
      setSubmitting(false);
    }
  };

  // Add Item Handlers
  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemForm.name.trim()) {
      setModalError('Product name is required');
      return;
    }
    try {
      setSubmitting(true);
      setModalError(null);
      await api.post('/dispatch/inventory/items', {
        ...newItemForm,
        sellingRate: newItemForm.sellingRate ? Number(newItemForm.sellingRate) : undefined,
        gstPercentage: Number(newItemForm.gstPercentage),
        initialStock: Number(newItemForm.initialStock || 0),
        minStockLevel: Number(newItemForm.minStockLevel || 10),
        officeId: selectedOfficeFilter !== 'ALL' ? selectedOfficeFilter : undefined,
      });
      setAddItemModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setModalError(err.response?.data?.message || 'Failed to create product item');
    } finally {
      setSubmitting(false);
    }
  };

  // Filter items in ledger view
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (lowStockOnly && !item.isLowStock) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchName = item.name?.toLowerCase().includes(q);
        const matchCode = item.itemCode?.toLowerCase().includes(q);
        const matchDesc = item.description?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchDesc) return false;
      }

      return true;
    });
  }, [items, categoryFilter, lowStockOnly, searchTerm]);

  // Inventory Excel Export
  const handleExportExcel = () => {
    if (filteredItems.length === 0) return;

    const dataToExport = filteredItems.map((item) => {
      const officeStock = selectedOfficeFilter !== 'ALL'
        ? (item.officeStocks?.find((os: any) => os.officeId === selectedOfficeFilter)?.stockQuantity ?? 0)
        : item.stockQuantity;

      return {
        'Product Name': item.name,
        'SKU Code': item.itemCode || 'N/A',
        'Category': item.category || 'General',
        'Unit': item.unit,
        'In-Stock Units': officeStock,
        'Min Threshold': item.minStockLevel || 0,
        'Selling Rate (₹)': item.sellingRate || 0,
        'GST %': item.gstPercentage || 18,
        'Status': officeStock <= 0 ? 'Out of Stock' : item.isLowStock ? 'Low Stock' : 'Healthy'
      };
    });

    const officeLabel = offices.find((o) => o.id === selectedOfficeFilter)?.name || 'All Warehouses';

    exportToExcelWithFilterHeader(
      dataToExport,
      `Inventory_Stock_${new Date().toISOString().split('T')[0]}`,
      {
        title: 'Dispatch Godown Stock & Inventory Report',
        generatedAt: new Date().toLocaleString('en-IN'),
        filters: {
          'Warehouse / Godown': selectedOfficeFilter !== 'ALL' ? officeLabel : undefined,
          'Category': categoryFilter !== 'ALL' ? categoryFilter : undefined,
          'Low Stock Only': lowStockOnly ? 'Yes' : undefined,
          'Search': searchTerm || undefined,
        }
      },
      'Inventory Stock'
    );
  };

  const totalUnits = items.reduce((sum, it) => {
    if (selectedOfficeFilter !== 'ALL') {
      const os = it.officeStocks?.find((o: any) => o.officeId === selectedOfficeFilter);
      return sum + (os?.stockQuantity || 0);
    }
    return sum + (it.stockQuantity || 0);
  }, 0);

  const lowCount = items.filter((it) => it.isLowStock).length;
  const outCount = items.filter((it) => it.isOutOfStock).length;
  const selectedOfficeObj = offices.find((o) => o.id === selectedOfficeFilter);

  const transferProductObj = items.find((it) => it.id === transferForm.productId);
  const transferSourceStock = transferProductObj?.officeStocks?.find(
    (os: any) => os.officeId === transferForm.fromOfficeId
  )?.stockQuantity ?? 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card p-5 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 rounded-xl border border-primary-100 dark:border-primary-800">
              <Boxes size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">Dispatch Godown Inventory & Daily Audit</h1>
              <p className="text-xs text-text-muted mt-0.5">
                Physical warehouse audits, auto-matched sales loss verification, live stock movements, and godown head approvals.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {canEditStock && (
            <button
              onClick={() => setAddItemModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Product</span>
            </button>
          )}

          {(isSuper || stockAccess.isSuper) && (
            <button
              onClick={() => handleOpenTransferModal()}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-text-primary bg-surface hover:bg-surface-hover border border-border rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <ArrowRightLeft size={14} className="text-purple-600" />
              <span>Transfer Stock</span>
            </button>
          )}

          <button
            onClick={() => fetchHistory()}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-xl transition-all cursor-pointer"
          >
            <History size={14} />
            <span>Audit Ledger</span>
          </button>
        </div>
      </div>

      {/* Main Mode Navigation Tabs (Live Stock vs Daily Physical Audit) */}
      <div className="flex items-center gap-2 p-1 bg-surface-card border border-border rounded-2xl shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveMainTab('ledger')}
          className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
            activeMainTab === 'ledger'
              ? 'bg-primary-600 text-white shadow-xs'
              : 'text-text-muted hover:text-text-primary'
          }`}
        >
          <Boxes size={15} />
          <span>Live Godown Inventory Ledger</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveMainTab('daily_audit')}
          className={`flex-1 py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
            activeMainTab === 'daily_audit'
              ? 'bg-primary-600 text-white shadow-xs'
              : 'text-text-muted hover:text-text-primary'
          }`}
        >
          <ClipboardCheck size={15} />
          <span>Daily Physical Audit & Godown Head Review</span>
          {submittedAudits.filter((a) => a.status === 'SUBMITTED').length > 0 && (
            <span className="px-2 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-amber-950">
              {submittedAudits.filter((a) => a.status === 'SUBMITTED').length} pending review
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* VIEW 1: LIVE INVENTORY LEDGER */}
      {/* ========================================================================= */}
      {activeMainTab === 'ledger' && (
        <div className="space-y-6 animate-in fade-in duration-100">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-surface-card p-4 rounded-2xl border border-border shadow-2xs">
              <span className="text-[11px] font-bold text-text-muted uppercase">Total SKUs in Catalog</span>
              <div className="text-2xl font-black text-text-primary mt-1">{items.length}</div>
              <p className="text-[10px] text-text-muted mt-0.5">Shared with Sales CRM</p>
            </div>

            <div className="bg-surface-card p-4 rounded-2xl border border-border shadow-2xs">
              <span className="text-[11px] font-bold text-text-muted uppercase">
                {selectedOfficeFilter === 'ALL' ? 'Total In-Stock Units' : `${selectedOfficeObj?.name || 'Godown'} Stock`}
              </span>
              <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{totalUnits}</div>
              <p className="text-[10px] text-text-muted mt-0.5">
                {selectedOfficeFilter === 'ALL' ? 'Sum across all warehouse locations' : 'Available units in this godown'}
              </p>
            </div>

            <div className={`p-4 rounded-2xl border shadow-2xs transition-all ${
              lowCount > 0 ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200' : 'bg-surface-card border-border text-text-primary'
            }`}>
              <span className="text-[11px] font-bold uppercase">Low Stock Alerts</span>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{lowCount}</div>
              <p className="text-[10px] text-text-muted mt-0.5">Below reorder threshold</p>
            </div>

            <div className={`p-4 rounded-2xl border shadow-2xs transition-all ${
              outCount > 0 ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200' : 'bg-surface-card border-border text-text-primary'
            }`}>
              <span className="text-[11px] font-bold uppercase">Out of Stock SKUs</span>
              <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">{outCount}</div>
              <p className="text-[10px] text-text-muted mt-0.5">Zero warehouse stock</p>
            </div>
          </div>

          {/* Search & Filter Bar with Searchable Dropdowns */}
          <div className="bg-surface-card p-4 rounded-2xl border border-border shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search SKU by name, code, description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-surface border border-border rounded-xl focus:outline-hidden focus:ring-2 focus:ring-primary-500 text-text-primary"
              />
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto flex-wrap">
              {/* Warehouse / Office Searchable Dropdown */}
              <div className="w-56">
                <SearchableDropdown
                  options={[
                    { value: 'ALL', label: 'All Warehouses & Offices' },
                    ...offices.map((off) => ({
                      value: off.id,
                      label: `${off.name} (${off.city})`,
                    }))
                  ]}
                  value={selectedOfficeFilter}
                  onChange={setSelectedOfficeFilter}
                  placeholder="Select Godown"
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-bold flex items-center justify-between cursor-pointer"
                />
              </div>

              {/* Category Searchable Dropdown */}
              <div className="w-48">
                <SearchableDropdown
                  options={[
                    { value: 'ALL', label: 'All Categories' },
                    ...categories.map((c) => ({ value: c, label: c }))
                  ]}
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  placeholder="Category"
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                />
              </div>

              {/* Low Stock Toggle */}
              <button
                type="button"
                onClick={() => setLowStockOnly(!lowStockOnly)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  lowStockOnly
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-surface hover:bg-surface-hover border border-border text-text-secondary'
                }`}
              >
                <AlertTriangle size={13} />
                <span>Low Stock ({lowCount})</span>
              </button>

              {/* Excel Export */}
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={filteredItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-surface border border-border hover:bg-surface-hover text-text-primary rounded-xl transition-all cursor-pointer disabled:opacity-50"
                title="Export stock data to Excel"
              >
                <Download size={14} className="text-emerald-600" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>

          {/* Products Table */}
          <div className="bg-surface-card rounded-2xl border border-border shadow-2xs overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-text-muted text-xs">
                <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                Loading stock inventory...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-12 text-center text-text-muted text-xs flex flex-col items-center gap-2">
                <Boxes size={32} className="text-text-muted/60" />
                <p className="font-semibold text-text-primary">No inventory products found</p>
                <p className="text-text-muted">Add items or adjust search filters to view catalog items.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface text-text-secondary font-bold border-b border-border">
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
                  <tbody className="divide-y divide-border">
                    {filteredItems.map((item) => {
                      const displayOfficeStock = selectedOfficeFilter !== 'ALL'
                        ? (item.officeStocks?.find((os: any) => os.officeId === selectedOfficeFilter)?.stockQuantity ?? 0)
                        : item.stockQuantity;

                      return (
                        <tr key={item.id} className="hover:bg-surface-hover/70 transition-all">
                          {/* Name & Code */}
                          <td className="px-4 py-3.5">
                            <div className="font-bold text-text-primary text-[13px]">{item.displayName || item.name}</div>
                            <div className="text-[11px] text-text-muted mt-0.5">
                              Code: <span className="font-mono font-semibold text-text-secondary">{item.itemCode || 'N/A'}</span>
                            </div>
                            {item.description && (
                              <div className="text-[10px] text-text-muted truncate max-w-[260px] mt-0.5">
                                {item.description}
                              </div>
                            )}
                          </td>

                          {/* Category */}
                          <td className="px-4 py-3.5">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-surface text-text-secondary border border-border">
                              {item.category || 'General'}
                            </span>
                          </td>

                          {/* Current Stock */}
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className={`text-base font-black ${
                                displayOfficeStock <= 0 
                                  ? 'text-rose-600 dark:text-rose-400' 
                                  : item.isLowStock 
                                  ? 'text-amber-600 dark:text-amber-400' 
                                  : 'text-text-primary'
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
                                    className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-surface text-text-secondary border border-border"
                                    title={`Office: ${os.office?.name || os.officeId}`}
                                  >
                                    {os.office?.name || 'Office'}: <b className="text-text-primary">{os.stockQuantity}</b>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          {/* Min Threshold */}
                          <td className="px-4 py-3.5 font-medium text-text-secondary">
                            {item.minStockLevel || 0} {item.unit}
                          </td>

                          {/* Rate */}
                          <td className="px-4 py-3.5 font-bold text-text-primary">
                            ₹{item.sellingRate?.toLocaleString('en-IN') || 0}
                            <span className="text-[10px] text-text-muted font-normal ml-1">
                              (+{item.gstPercentage}% GST)
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                            {canEditStock && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenAdjustModal(item, 'MANUAL_ADD')}
                                  title="Add Stock (Stock Inward)"
                                  className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-all cursor-pointer"
                                >
                                  + Stock In
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenAdjustModal(item, 'MANUAL_DEDUCT')}
                                  title="Deduct Stock (Damage / Outward)"
                                  className="px-2.5 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-lg transition-all cursor-pointer"
                                >
                                  - Stock Out
                                </button>
                              </>
                            )}
                            {(isSuper || stockAccess.isSuper) && (
                              <button
                                type="button"
                                onClick={() => handleOpenTransferModal(item)}
                                title="Transfer this product to another warehouse"
                                className="px-2.5 py-1 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-lg transition-all cursor-pointer"
                              >
                                Transfer
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => fetchHistory(item.id)}
                              title="View Stock Ledger History"
                              className="px-2.5 py-1 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover border border-border rounded-lg transition-all cursor-pointer"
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: DAILY PHYSICAL AUDIT & GODOWN HEAD REVIEW WORKFLOW */}
      {/* ========================================================================= */}
      {activeMainTab === 'daily_audit' && (
        <div className="space-y-6 animate-in fade-in duration-100">
          {/* Godown Selection & Status Header */}
          <div className="bg-surface-card p-4 rounded-2xl border border-border shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full md:w-auto">
              <span className="text-xs font-bold text-text-secondary flex items-center gap-1.5">
                <Building2 size={15} className="text-primary-600" />
                Select Godown for Daily Physical Audit:
              </span>
              <div className="w-64">
                <SearchableDropdown
                  options={offices.map((off) => ({
                    value: off.id,
                    label: `${off.name} (${off.city})`,
                  }))}
                  value={auditOfficeId}
                  onChange={setAuditOfficeId}
                  placeholder="Select Godown..."
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-bold flex items-center justify-between cursor-pointer"
                />
              </div>

              {auditOfficeId && godownAuditors[auditOfficeId]?.user && (
                <div className="text-xs text-text-muted flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-xl border border-border">
                  <UserCheck size={14} className="text-primary-600 flex-shrink-0" />
                  <span>Designated Auditor: <b className="text-text-primary">{godownAuditors[auditOfficeId].user.firstName} {godownAuditors[auditOfficeId].user.lastName}</b></span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">
                Audit Date: <b>{new Date().toLocaleDateString('en-IN', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}</b>
              </span>
            </div>
          </div>

          {/* REJECTION ALERT FLYER NOTIFICATION (Prominently alerts auditor if rejected within 48h) */}
          {(auditFormData?.recentRejectedAudit || auditFormData?.rejectionFlyer) && (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-700 rounded-2xl text-rose-900 dark:text-rose-100 shadow-md animate-in fade-in duration-150">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-xl flex-shrink-0 mt-0.5">
                  <ShieldAlert size={22} />
                </div>
                <div className="text-xs flex-1">
                  <span className="font-black text-sm block mb-1 text-rose-950 dark:text-rose-200 uppercase tracking-wide">
                    ⚠️ Attention Auditor: Previous Physical Audit Was Rejected!
                  </span>
                  <p className="text-rose-800 dark:text-rose-300 font-medium leading-relaxed">
                    The audit submitted for <b>{auditFormData.office?.name}</b> was rejected by Godown Head{' '}
                    <b>
                      {(auditFormData.recentRejectedAudit?.reviewedByName || auditFormData.rejectionFlyer?.reviewedByName) || 'Godown Head'}
                    </b>.
                  </p>
                  <div className="mt-2 p-2.5 bg-white/70 dark:bg-black/30 border border-rose-300 dark:border-rose-800 rounded-xl font-bold text-rose-900 dark:text-rose-200">
                    Reason from Godown Head: "{(auditFormData.recentRejectedAudit?.rejectionReason || auditFormData.rejectionFlyer?.rejectionReason)}"
                  </div>
                  <p className="mt-2 text-[11px] text-rose-700 dark:text-rose-400 font-semibold">
                    👉 Please conduct a careful recount of the physical shelves and submit today's verified count below.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Success / Error Message Banners */}
          {auditSubmitSuccess && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 rounded-2xl text-emerald-900 dark:text-emerald-100 text-xs flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
              <span>{auditSubmitSuccess}</span>
            </div>
          )}

          {auditSubmitError && (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 rounded-2xl text-rose-900 dark:text-rose-100 text-xs flex items-center gap-2">
              <AlertCircle size={18} className="text-rose-600 flex-shrink-0" />
              <span>{auditSubmitError}</span>
            </div>
          )}

          {/* Physical Count Form Table */}
          <div className="bg-surface-card rounded-2xl border border-border shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <ClipboardCheck size={16} className="text-primary-600" />
                  Physical Stock Count Worksheet: {auditFormData?.office?.name || 'Selected Godown'}
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Select and count items physically on the warehouse floor. System automatically cross-checks recent sales and flags variances.
                </p>
              </div>
            </div>

            {/* Selective Audit Toolbar */}
            {auditFormData && (auditFormData.items || []).length > 0 && (
              <div className="p-3 bg-surface border-b border-border flex flex-col md:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 w-full md:w-auto flex-1">
                  <span className="text-xs font-semibold text-text-secondary whitespace-nowrap">
                    Selective Audit:
                  </span>
                  <div className="w-full md:w-80">
                    <SearchableDropdown
                      options={(auditFormData?.items || [])
                        .filter((it: any) => !selectedAuditProductIds.includes(it.productId))
                        .map((it: any) => ({
                          value: it.productId,
                          label: `${it.displayName || it.productName || it.name} (${it.category})`,
                        }))}
                      value=""
                      onChange={(val) => {
                        if (val && !selectedAuditProductIds.includes(val)) {
                          setSelectedAuditProductIds((prev) => [...prev, val]);
                        }
                      }}
                      placeholder="➕ Search & add item to count..."
                      buttonClassName="w-full px-3 py-1.5 bg-surface-card border border-border rounded-xl text-xs text-text-primary flex items-center justify-between cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-auto">
                  <span className="text-[11px] font-bold text-text-muted px-2.5 py-1 bg-surface-card rounded-lg border border-border">
                    Auditing <span className="text-primary-600 font-black">{selectedAuditProductIds.length}</span> of {auditFormData?.items?.length || 0} items
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedAuditProductIds((auditFormData?.items || []).map((it: any) => it.productId))}
                    className="px-2.5 py-1 text-xs font-semibold text-primary-700 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 rounded-lg hover:bg-primary-100 transition-colors cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAuditProductIds([])}
                    className="px-2.5 py-1 text-xs font-semibold text-text-muted hover:text-text-primary border border-border rounded-lg transition-colors cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>
            )}

            {auditLoading ? (
              <div className="p-12 text-center text-text-muted text-xs">
                <div className="w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                Loading godown audit inventory...
              </div>
            ) : (!auditFormData?.items || auditFormData.items.length === 0) ? (
              <div className="p-8 text-center text-text-muted text-xs">
                No items configured in this godown catalog.
              </div>
            ) : (
              <form onSubmit={handleSubmitDailyAudit}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                      <tr>
                        <th className="px-4 py-3">Product Name & Specifications</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-center">System Stock</th>
                        <th className="px-4 py-3 text-center">Physical Count</th>
                        <th className="px-4 py-3 text-center">Variance</th>
                        <th className="px-4 py-3">Auto-Detected Sales / Auditor Reason</th>
                        <th className="px-3 py-3 text-center">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedAuditProductIds.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-text-muted text-xs">
                            No items selected for today's physical count. Use the search dropdown above to add specific items, or click <b>"Select All"</b>.
                          </td>
                        </tr>
                      ) : (
                        auditFormData.items
                          .filter((it: any) => selectedAuditProductIds.includes(it.productId))
                          .map((it: any) => {
                            const expStock = Number(it.systemStock ?? it.expectedSystemStock ?? 0);
                            const inputVal = auditInputs[it.productId]?.physicalCount ?? String(expStock);
                            const numPhysical = Number(inputVal || 0);
                            const variance = numPhysical - expStock;
                            const reason = auditInputs[it.productId]?.discrepancyReason || '';

                            return (
                              <tr key={it.productId} className="hover:bg-surface-hover/70 transition-all">
                                {/* Product Name & Spec */}
                                <td className="px-4 py-3.5">
                                  <div className="font-bold text-text-primary">
                                    {it.displayName || it.productName || it.name}
                                  </div>
                                  <div className="text-[11px] text-text-muted font-mono">
                                    {it.itemCode ? `SKU: ${it.itemCode}` : ''}
                                  </div>
                                </td>

                                {/* Category */}
                                <td className="px-4 py-3.5">
                                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-surface border border-border text-text-secondary">
                                    {it.category}
                                  </span>
                                </td>

                                {/* Expected Stock */}
                                <td className="px-4 py-3.5 text-center font-extrabold text-text-primary text-sm">
                                  {expStock} <span className="text-xs font-normal text-text-muted">{it.unit || 'Nos'}</span>
                                </td>

                                {/* Physical Count Input */}
                                <td className="px-4 py-3.5 text-center">
                                  <input
                                    type="number"
                                    step="0.01"
                                    required
                                    value={inputVal}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setAuditInputs((prev) => ({
                                        ...prev,
                                        [it.productId]: {
                                          ...prev[it.productId],
                                          physicalCount: val,
                                          discrepancyReason: prev[it.productId]?.discrepancyReason || ''
                                        }
                                      }));
                                    }}
                                    className="w-24 px-2 py-1.5 text-center bg-surface border border-border rounded-lg font-black text-text-primary focus:ring-2 focus:ring-primary-500 text-sm"
                                  />
                                </td>

                                {/* Variance Badge */}
                                <td className="px-4 py-3.5 text-center">
                                  {variance === 0 ? (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                      ✓ Matches (0)
                                    </span>
                                  ) : variance > 0 ? (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                      +{variance} {it.unit || 'Nos'} (Surplus)
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                      {variance} {it.unit || 'Nos'} (Loss/Deficit)
                                    </span>
                                  )}
                                </td>

                                {/* Auto-Linked Dispatches & Discrepancy Reason */}
                                <td className="px-4 py-3.5">
                                  {/* If recent sales exist for this product from this godown, display clickable orders */}
                                  {it.recentDispatches && it.recentDispatches.length > 0 && (
                                    <div className="mb-1.5">
                                      <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block">
                                        Recent Dispatches From Godown:
                                      </span>
                                      <div className="flex flex-wrap gap-1 mt-0.5">
                                        {it.recentDispatches.map((d: any) => (
                                          <Link
                                            key={d.orderId}
                                            to={`/dispatch/orders/${d.orderId}`}
                                            target="_blank"
                                            title={`View Order #${d.orderNumber}`}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 text-primary-700 dark:text-primary-300 rounded text-[10px] font-semibold hover:underline"
                                          >
                                            <span>{d.orderNumber} ({d.quantity} {it.unit || 'Nos'})</span>
                                            <ExternalLink size={9} />
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Input for discrepancy reason if variance !== 0 */}
                                  {variance !== 0 && (
                                    <div>
                                      <input
                                        type="text"
                                        placeholder="Explain variance reason..."
                                        value={reason}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setAuditInputs((prev) => ({
                                            ...prev,
                                            [it.productId]: {
                                              ...prev[it.productId],
                                              physicalCount: prev[it.productId]?.physicalCount ?? String(expStock),
                                              discrepancyReason: val
                                            }
                                          }));
                                        }}
                                        className="w-full px-2 py-1 text-xs bg-surface border border-border rounded-lg text-text-primary"
                                      />
                                    </div>
                                  )}
                                </td>

                                {/* Remove Button */}
                                <td className="px-3 py-3.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAuditProductIds((prev) => prev.filter((id) => id !== it.productId))}
                                    title="Remove item from today's audit count"
                                    className="p-1 text-text-muted hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <X size={15} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="p-4 border-t border-border bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 max-w-md">
                    <input
                      type="text"
                      placeholder="Overall daily audit remarks (e.g. Inward count verified with morning shift)..."
                      value={auditNotes}
                      onChange={(e) => setAuditNotes(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-surface border border-border rounded-xl text-text-primary"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || selectedAuditProductIds.length === 0}
                    className="px-6 py-2.5 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <ClipboardCheck size={16} />
                    <span>{submitting ? 'Submitting Audit...' : `Submit Daily Physical Audit (${selectedAuditProductIds.length} Items)`}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Godown Head Review Section: List of Audits Awaiting Decision */}
          <div className="bg-surface-card rounded-2xl border border-border shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                  <UserCheck size={16} className="text-purple-600" />
                  Godown Head Audit Approval Queue
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Audits submitted by godown staff. Approving an audit will adjust real inventory stock; rejecting it sends an immediate recount flyer to the auditor.
                </p>
              </div>

              <button
                type="button"
                onClick={fetchSubmittedAudits}
                className="text-xs text-primary-600 font-semibold hover:underline cursor-pointer"
              >
                Refresh Queue
              </button>
            </div>

            {auditsListLoading ? (
              <div className="p-8 text-center text-text-muted text-xs">
                Loading audit reviews queue...
              </div>
            ) : submittedAudits.length === 0 ? (
              <div className="p-8 text-center text-text-muted text-xs">
                No physical audits logged yet. When auditors submit daily stock worksheets, they appear here for Godown Head review.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                    <tr>
                      <th className="px-4 py-3">Audit Date</th>
                      <th className="px-4 py-3">Godown / Office</th>
                      <th className="px-4 py-3">Auditor</th>
                      <th className="px-4 py-3 text-center">Items Audited</th>
                      <th className="px-4 py-3 text-center">Discrepancies</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {submittedAudits.map((audit) => {
                      const discrepancyCount = audit.items?.filter((it: any) => it.variance !== 0).length || 0;

                      return (
                        <tr key={audit.id} className="hover:bg-surface-hover/70 transition-all">
                          <td className="px-4 py-3 font-semibold text-text-primary">
                            {new Date(audit.auditDate).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
                          </td>
                          <td className="px-4 py-3 font-bold text-text-primary">
                            🏢 {audit.office?.name}
                          </td>
                          <td className="px-4 py-3 text-text-secondary">
                            {audit.auditor ? `${audit.auditor.firstName} ${audit.auditor.lastName}` : 'Auditor'}
                          </td>
                          <td className="px-4 py-3 text-center font-bold text-text-primary">
                            {audit.items?.length || 0}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {discrepancyCount > 0 ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                {discrepancyCount} variances
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Perfect Match
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {audit.status === 'SUBMITTED' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                Awaiting Godown Head
                              </span>
                            ) : audit.status === 'APPROVED' ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Approved & Live
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                Rejected
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenReviewModal(audit)}
                              className="px-3 py-1.5 text-xs font-bold text-primary-700 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:text-primary-300 border border-primary-200 dark:border-primary-800 rounded-lg transition-all cursor-pointer"
                            >
                              Review & Decide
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* GODOWN HEAD REVIEW MODAL (Comparison, Approve, Reject with Reason) */}
      {/* ========================================================================= */}
      {reviewModalOpen && selectedAuditForReview && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={() => setReviewModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-4xl p-6 shadow-2xl border border-border max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <UserCheck size={18} className="text-purple-600" />
                  Godown Head Review: {selectedAuditForReview.office?.name}
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Auditor: <b>{selectedAuditForReview.auditor?.firstName} {selectedAuditForReview.auditor?.lastName}</b> | Date: {new Date(selectedAuditForReview.auditDate).toLocaleDateString('en-IN')}
                </p>
              </div>
              <button onClick={() => setReviewModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {reviewError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle size={16} className="flex-shrink-0" />
                <span>{reviewError}</span>
              </div>
            )}

            <div className="mt-4 overflow-x-auto border border-border rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                  <tr>
                    <th className="px-3.5 py-2.5">Product</th>
                    <th className="px-3.5 py-2.5 text-center">System Stock</th>
                    <th className="px-3.5 py-2.5 text-center">Physical Count</th>
                    <th className="px-3.5 py-2.5 text-center">Variance</th>
                    <th className="px-3.5 py-2.5">Discrepancy Justification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(selectedAuditForReview.items || []).map((it: any) => (
                    <tr key={it.id} className="hover:bg-surface-hover/70">
                      <td className="px-3.5 py-2.5">
                        <div className="font-bold text-text-primary">{it.product?.name || 'Product'}</div>
                        <div className="text-[10px] text-text-muted font-mono">{it.product?.itemCode}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-bold text-text-primary">
                        {it.systemStock} {it.product?.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-black text-text-primary">
                        {it.physicalCount} {it.product?.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        {it.variance === 0 ? (
                          <span className="text-emerald-600 font-bold">✓ Matches</span>
                        ) : it.variance > 0 ? (
                          <span className="text-blue-600 font-bold">+{it.variance}</span>
                        ) : (
                          <span className="text-rose-600 font-bold">{it.variance}</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-text-secondary">
                        {it.discrepancyReason || <span className="text-text-muted italic">No reason provided</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-2">
              <label className="block text-xs font-bold text-text-primary">
                Godown Head Approval / Rejection Remarks
              </label>
              <textarea
                rows={2}
                placeholder="Enter remarks. If rejecting, state specific recount instructions for the auditor flyer..."
                value={reviewActionNotes}
                onChange={(e) => setReviewActionNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl text-text-primary"
              />
            </div>

            <div className="flex items-center justify-between pt-4 mt-4 border-t border-border">
              <span className="text-[11px] text-text-muted">
                Status: <b>{selectedAuditForReview.status}</b>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Close
                </button>

                {selectedAuditForReview.status === 'SUBMITTED' && (
                  <>
                    <button
                      type="button"
                      disabled={reviewSubmitting}
                      onClick={() => handleReviewDecision('REJECT')}
                      className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {reviewSubmitting ? 'Processing...' : 'Reject & Notify Recount'}
                    </button>
                    <button
                      type="button"
                      disabled={reviewSubmitting}
                      onClick={() => handleReviewDecision('APPROVE')}
                      className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={14} />
                      <span>{reviewSubmitting ? 'Processing...' : 'Approve All & Update Live Stock'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADJUST STOCK WITH OFFICE SELECTION */}
      {/* ========================================================================= */}
      {adjustModalOpen && selectedProduct && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setAdjustModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-md p-6 shadow-2xl border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Manual Stock Adjustment
                </h3>
                <p className="text-xs text-text-muted">
                  Product: <b>{selectedProduct.name}</b> (Total Stock: {selectedProduct.stockQuantity} {selectedProduct.unit})
                </p>
              </div>
              <button onClick={() => setAdjustModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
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
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
                  Target Warehouse / Office *
                </label>
                <SearchableDropdown
                  options={offices.map((off) => {
                    const currentOfficeStock = selectedProduct.officeStocks?.find(
                      (os: any) => os.officeId === off.id
                    )?.stockQuantity ?? 0;
                    return {
                      value: off.id,
                      label: `${off.name} (${off.city}) — Current Stock: ${currentOfficeStock} ${selectedProduct.unit}`
                    };
                  })}
                  value={adjustForm.officeId}
                  onChange={(val) => setAdjustForm({ ...adjustForm, officeId: val })}
                  placeholder="Select Target Office"
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-bold flex items-center justify-between cursor-pointer"
                />
              </div>

              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-surface rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, changeType: 'MANUAL_ADD' })}
                  className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    adjustForm.changeType === 'MANUAL_ADD'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  <ArrowUpCircle size={14} />
                  Stock In (Inward)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustForm({ ...adjustForm, changeType: 'MANUAL_DEDUCT' })}
                  className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    adjustForm.changeType === 'MANUAL_DEDUCT'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                  }`}
                >
                  <ArrowDownCircle size={14} />
                  Stock Out (Deduct)
                </button>
              </div>

              {/* Quantity */}
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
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
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl font-bold text-text-primary"
                />
              </div>

              {/* Mandatory Reason */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-text-primary">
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
                      className="px-2 py-0.5 bg-surface hover:bg-surface-hover border border-border text-text-secondary text-[10px] rounded font-medium transition-all cursor-pointer"
                    >
                      {r}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  required
                  placeholder="Specify why stock is being modified..."
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl text-text-primary"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer ${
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
      {/* MODAL 2: TRANSFER STOCK BETWEEN OFFICES */}
      {/* ========================================================================= */}
      {transferModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setTransferModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-md p-6 shadow-2xl border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary flex items-center gap-1.5">
                  <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                  Transfer Stock Between Offices
                </h3>
                <p className="text-xs text-text-muted">Inter-Office Warehouse Inventory Movement</p>
              </div>
              <button onClick={() => setTransferModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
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
                <label className="block text-xs font-bold text-text-primary mb-1">Product Item *</label>
                <SearchableDropdown
                  options={items.map((it) => ({
                    value: it.id,
                    label: `${it.name} (${it.unit})`
                  }))}
                  value={transferForm.productId}
                  onChange={(val) => setTransferForm({ ...transferForm, productId: val })}
                  placeholder="Select Product"
                  buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-bold flex items-center justify-between cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">From Office *</label>
                  <SearchableDropdown
                    options={offices.map((off) => ({
                      value: off.id,
                      label: off.name
                    }))}
                    value={transferForm.fromOfficeId}
                    onChange={(val) => setTransferForm({ ...transferForm, fromOfficeId: val })}
                    placeholder="Origin"
                    buttonClassName="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                  />
                  <div className="text-[10.5px] text-amber-600 font-bold mt-1">
                    Available: {transferSourceStock} {transferProductObj?.unit || 'Nos'}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">To Office *</label>
                  <SearchableDropdown
                    options={offices.filter((off) => off.id !== transferForm.fromOfficeId).map((off) => ({
                      value: off.id,
                      label: off.name
                    }))}
                    value={transferForm.toOfficeId}
                    onChange={(val) => setTransferForm({ ...transferForm, toOfficeId: val })}
                    placeholder="Destination"
                    buttonClassName="w-full px-2.5 py-1.5 bg-surface border border-border rounded-lg text-xs text-text-primary font-medium flex items-center justify-between cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">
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
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl font-bold text-text-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">Transfer Reason / Audit Note *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stock balancing for upcoming branch orders"
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl text-text-primary"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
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
          <div className="bg-surface-card rounded-2xl w-full max-w-lg p-6 shadow-2xl border border-border max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Add New Product Item
                </h3>
                <p className="text-xs text-text-muted">
                  Item will be shared across both Sales CRM and Dispatch Inventory
                </p>
              </div>
              <button onClick={() => setAddItemModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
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
                  <label className="block text-xs font-bold text-text-primary mb-1">Item Code (SKU)</label>
                  <input
                    type="text"
                    placeholder="e.g. SP-MONO-540W"
                    value={newItemForm.itemCode}
                    onChange={(e) => setNewItemForm({ ...newItemForm, itemCode: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Category *</label>
                  <SearchableDropdown
                    options={categories.map((c) => ({ value: c, label: c }))}
                    value={newItemForm.category}
                    onChange={(val) => setNewItemForm({ ...newItemForm, category: val })}
                    placeholder="Category"
                    buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-semibold flex items-center justify-between cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-primary mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 540W Mono PERC Solar Panel - Tier 1"
                  value={newItemForm.name}
                  onChange={(e) => setNewItemForm({ ...newItemForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl font-semibold text-text-primary"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Unit of Measure</label>
                  <input
                    type="text"
                    value={newItemForm.unit}
                    onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                    placeholder="Nos, Set, kW"
                    className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Selling Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Rate"
                    value={newItemForm.sellingRate}
                    onChange={(e) => setNewItemForm({ ...newItemForm, sellingRate: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">GST %</label>
                  <SearchableDropdown
                    options={[
                      { value: '0', label: '0%' },
                      { value: '5', label: '5%' },
                      { value: '12', label: '12%' },
                      { value: '18', label: '18%' },
                      { value: '28', label: '28%' },
                    ]}
                    value={newItemForm.gstPercentage}
                    onChange={(val) => setNewItemForm({ ...newItemForm, gstPercentage: val })}
                    placeholder="GST %"
                    buttonClassName="w-full px-3 py-2 bg-surface border border-border rounded-xl text-xs text-text-primary font-semibold flex items-center justify-between cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Initial Opening Stock</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={newItemForm.initialStock}
                    onChange={(e) => setNewItemForm({ ...newItemForm, initialStock: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1">Low Stock Warning Threshold</label>
                  <input
                    type="number"
                    placeholder="10"
                    value={newItemForm.minStockLevel}
                    onChange={(e) => setNewItemForm({ ...newItemForm, minStockLevel: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-xl"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setAddItemModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-xl shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Creating Item...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: STOCK LEDGER HISTORY */}
      {/* ========================================================================= */}
      {historyModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setHistoryModalOpen(false)}>
          <div className="bg-surface-card rounded-2xl w-full max-w-3xl p-6 shadow-2xl border border-border max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <History size={18} className="text-primary-600" />
                  Stock Movement & Audit Ledger
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Complete immutable ledger of all additions, outward dispatches, and manual adjustments.
                </p>
              </div>
              <button onClick={() => setHistoryModalOpen(false)} className="text-text-muted hover:text-text-primary cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="mt-4">
              {historyLoading ? (
                <div className="p-8 text-center text-text-muted text-xs">Loading ledger history...</div>
              ) : stockHistory.length === 0 ? (
                <div className="p-8 text-center text-text-muted text-xs">No stock movements recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface text-text-secondary font-bold border-b border-border">
                      <tr>
                        <th className="px-3.5 py-2.5">Date & Time</th>
                        <th className="px-3.5 py-2.5">Product</th>
                        <th className="px-3.5 py-2.5">Office</th>
                        <th className="px-3.5 py-2.5">Movement Type</th>
                        <th className="px-3.5 py-2.5 text-right">Quantity</th>
                        <th className="px-3.5 py-2.5">Reason / Ref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {stockHistory.map((mov) => (
                        <tr key={mov.id} className="hover:bg-surface-hover/70">
                          <td className="px-3.5 py-2.5 text-text-muted whitespace-nowrap">
                            {new Date(mov.createdAt).toLocaleString('en-IN')}
                          </td>
                          <td className="px-3.5 py-2.5 font-bold text-text-primary">
                            {mov.product?.name || mov.itemCode || 'Item'}
                          </td>
                          <td className="px-3.5 py-2.5 text-text-secondary">
                            {mov.office?.name || 'Main Office'}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              mov.movementType === 'INWARD' || mov.movementType === 'MANUAL_ADD'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                              {mov.movementType}
                            </span>
                          </td>
                          <td className={`px-3.5 py-2.5 text-right font-black ${
                            mov.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}>
                            {mov.quantity > 0 ? `+${mov.quantity}` : mov.quantity}
                          </td>
                          <td className="px-3.5 py-2.5 text-text-secondary">
                            {mov.reason || mov.referenceNote || 'N/A'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 mt-4 border-t border-border">
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary bg-surface hover:bg-surface-hover rounded-xl cursor-pointer"
              >
                Close Ledger
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
