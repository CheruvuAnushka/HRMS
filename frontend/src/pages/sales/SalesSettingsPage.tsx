import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Settings, 
  Plus, 
  Trash2, 
  Save, 
  CheckCircle, 
  AlertCircle, 
  Shield, 
  Search, 
  UserPlus, 
  FolderTree, 
  Tag, 
  X, 
  Building, 
  Edit2,
  FileText,
  Info,
  ExternalLink,
  Building2,
  MapPin
} from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { useAuthStore } from '../../stores/authStore';
import { INDIAN_STATES, getDistrictsForState } from '../../utils/indiaGeo';

const INPUT_CLS = 'block w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-colors';
const LABEL_CLS = 'block text-xs font-medium text-slate-700 mb-1';

const DEFAULT_ITEM_CATEGORIES = [
  { id: 'cat-1', name: 'Solar Panels', subCategories: ['Mono PERC', 'Bifacial', 'Polycrystalline', 'Thin Film', 'N-Type TOPCon'] },
  { id: 'cat-2', name: 'Inverters', subCategories: ['On-Grid String Inverter', 'Hybrid Inverter', 'Off-Grid Inverter', 'Micro Inverter'] },
  { id: 'cat-3', name: 'Structures & Mounting', subCategories: ['Rooftop Structure', 'Ground Mount Structure', 'Elevated Structure', 'Tin Shade Structure'] },
  { id: 'cat-4', name: 'Cables & Balance of System', subCategories: ['DC Cables', 'AC Cables', 'Earthing Kit', 'Lightning Arrester', 'Distribution Box (AJB/ACDB)'] },
  { id: 'cat-5', name: 'Services & Installation', subCategories: ['Installation & Commissioning', 'Site Survey & Design', 'Net Metering Liaisoning', 'O&M Maintenance'] }
];

type SettingsTab = 'access' | 'territory' | 'categories' | 'general' | 'catalogCategories';

export default function SalesSettingsPage() {
  const { isSuperAdmin } = useAuthStore();
  const isAdmin = typeof isSuperAdmin === 'function' ? isSuperAdmin() : false;
  const [activeTab, setActiveTab] = useState<SettingsTab>('access');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // User Access State
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [modalUserSearch, setModalUserSearch] = useState('');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  // Office Access State
  const [offices, setOffices] = useState<any[]>([]);
  const [selectedUserForOffices, setSelectedUserForOffices] = useState<any | null>(null);
  const [allowedOfficeIdsDraft, setAllowedOfficeIdsDraft] = useState<string[]>([]);
  const [allowAllOffices, setAllowAllOffices] = useState(false);
  const [savingAllowedOffices, setSavingAllowedOffices] = useState(false);

  // General Config State
  const [generalForm, setGeneralForm] = useState({
    quotationPrefix: 'SO',
    nextQuotationNumber: 6984,
    companyName: 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
    companyAddress: 'S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041',
    godownAddress: 'Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012',
    cinNumber: 'U43222RJ2024PTC095938',
    gstin: '08ABNCS8715P1ZC',
    stateName: 'Rajasthan',
    stateCode: '08',
    companyEmail: 'sksolarenergy87@gmail.com',
    companyLogoUrl: '/SK LOGO.png',
    defaultTerms: '1. Payment: As per agreed terms.\n2. Goods once sold will not be taken back.\n3. Warranty: As per manufacturer warranty terms.\n4. All disputes subject to Jaipur jurisdiction.',
    bankAccountHolder: 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
    bankName: 'ICICI BANK LTD.',
    bankAccountNumber: '777705514441',
    bankBranchAndIfsc: 'Vaishali Nagar & ICIC0005422',
    gstApiKey: '',
    gstApiUrl: '',
  });

  // Item Categories State
  const [itemCategories, setItemCategories] = useState<{ id: string; name: string; subCategories: string[] }[]>([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryModal, setCategoryModal] = useState<{
    isOpen: boolean;
    isEditing: boolean;
    catId?: string;
    name: string;
    subCategories: string[];
    subInput: string;
  }>({
    isOpen: false,
    isEditing: false,
    name: '',
    subCategories: [],
    subInput: '',
  });

  // Supplier Catalog Categories State
  const [catalogCategories, setCatalogCategories] = useState<{ id: string; name: string }[]>([]);
  const [catalogCatSearch, setCatalogCatSearch] = useState('');
  const [catalogCatModal, setCatalogCatModal] = useState<{
    isOpen: boolean;
    isEditing: boolean;
    catId?: string;
    name: string;
  }>({
    isOpen: false,
    isEditing: false,
    name: '',
  });

  // Territory & Hierarchy State
  const [territories, setTerritories] = useState<any[]>([]);
  const [loadingTerritories, setLoadingTerritories] = useState(false);
  const [showTerritoryModal, setShowTerritoryModal] = useState(false);
  const [territoryForm, setTerritoryForm] = useState({
    userId: '',
    state: '',
    district: '',
    pincode: '',
    area: '',
  });
  const [savingTerritory, setSavingTerritory] = useState(false);

  // CRM Role Modal State
  const [crmRoleModalUser, setCrmRoleModalUser] = useState<any | null>(null);
  const [selectedCrmRole, setSelectedCrmRole] = useState<string>('');
  const [selectedReportsToId, setSelectedReportsToId] = useState<string>('');
  const [savingCrmRole, setSavingCrmRole] = useState(false);

  useEffect(() => { 
    fetchConfig(); 
    fetchTeamUsers();
    fetchCatalogCategories();
    fetchTerritories();
  }, []);

  const fetchConfig = async () => {
    try {
      const res = await api.get('/sales/config');
      const data = res.data?.data || res.data || {};
      const bank = (data.bankDetails as any) || {};
      setGeneralForm({
        quotationPrefix: data.quotationPrefix || 'SO',
        nextQuotationNumber: data.nextQuotationNumber || 6984,
        companyName: data.companyName || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
        companyAddress: data.companyAddress || 'S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041',
        godownAddress: data.godownAddress || 'Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012',
        cinNumber: data.cinNumber || 'U43222RJ2024PTC095938',
        gstin: data.gstin || '08ABNCS8715P1ZC',
        stateName: data.stateName || 'Rajasthan',
        stateCode: data.stateCode || '08',
        companyEmail: data.companyEmail || 'sksolarenergy87@gmail.com',
        companyLogoUrl: data.companyLogoUrl || '/SK LOGO.png',
        defaultTerms: data.defaultTerms || '1. Payment: As per agreed terms.\n2. Goods once sold will not be taken back.\n3. Warranty: As per manufacturer warranty terms.\n4. All disputes subject to Jaipur jurisdiction.',
        bankAccountHolder: bank.accountHolder || 'SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED',
        bankName: bank.bankName || 'ICICI BANK LTD.',
        bankAccountNumber: bank.accountNumber || '777705514441',
        bankBranchAndIfsc: bank.branchAndIfsc || 'Vaishali Nagar & ICIC0005422',
        gstApiKey: data.gstApiKey || '',
        gstApiUrl: data.gstApiUrl || '',
      });

      if (Array.isArray(data.offices)) {
        setOffices(data.offices);
      }

      if (Array.isArray(data.itemCategories) && data.itemCategories.length > 0) {
        setItemCategories(data.itemCategories);
      } else {
        setItemCategories(DEFAULT_ITEM_CATEGORIES);
      }
    } catch (err) {
      console.error('Error fetching config:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCatalogCategories = async () => {
    try {
      const res = await api.get('/sales/catalogs/categories');
      setCatalogCategories(res.data);
    } catch (err) {
      console.error('Error fetching catalog categories:', err);
    }
  };

  const fetchTeamUsers = async () => {
    try {
      const res = await api.get('/sales/team/users');
      setAllUsers(res.data.allUsers || (Array.isArray(res.data) ? res.data : []));
    } catch (err) {
      console.error('Error fetching team users:', err);
    }
  };

  const fetchTerritories = async () => {
    try {
      setLoadingTerritories(true);
      const res = await api.get('/sales/territories');
      setTerritories(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to fetch territories:', err);
    } finally {
      setLoadingTerritories(false);
    }
  };

  const handleAssignTerritory = async () => {
    if (!territoryForm.userId || !territoryForm.state) {
      showToast('error', 'Sales Leader and State are mandatory');
      return;
    }
    setSavingTerritory(true);
    try {
      await api.post('/sales/territories/assign', territoryForm);
      showToast('success', 'Territory assigned successfully');
      setShowTerritoryModal(false);
      setTerritoryForm({ userId: '', state: '', district: '', pincode: '', area: '' });
      fetchTerritories();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to assign territory');
    } finally {
      setSavingTerritory(false);
    }
  };

  const handleDeleteTerritory = async (id: string) => {
    if (!confirm('Are you sure you want to revoke this territory assignment?')) return;
    try {
      await api.delete(`/sales/territories/${id}`);
      showToast('success', 'Territory assignment revoked');
      fetchTerritories();
    } catch (err: any) {
      showToast('error', 'Failed to revoke territory assignment');
    }
  };

  const handleOpenCrmRoleModal = (user: any) => {
    setCrmRoleModalUser(user);
    setSelectedCrmRole(user.crmRole || '');
    setSelectedReportsToId(user.crmReportsToId || '');
  };

  const handleSaveCrmRole = async () => {
    if (!crmRoleModalUser) return;
    setSavingCrmRole(true);
    try {
      const res = await api.put(`/sales/team/users/${crmRoleModalUser.id}/crm-role`, {
        crmRole: selectedCrmRole || null,
        crmReportsToId: selectedReportsToId || null
      });
      showToast('success', `CRM Role updated for ${crmRoleModalUser.firstName}`);
      setAllUsers(prev => prev.map(u => u.id === crmRoleModalUser.id ? {
        ...u,
        crmRole: res.data?.crmRole ?? (selectedCrmRole || null),
        crmReportsToId: res.data?.crmReportsToId ?? (selectedReportsToId || null),
        crmReportsTo: res.data?.crmReportsTo ?? u.crmReportsTo
      } : u));
      setCrmRoleModalUser(null);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to update CRM role');
    } finally {
      setSavingCrmRole(false);
    }
  };

  const handleToggleAccess = async (userId: string, currentAccess: boolean) => {
    try {
      setTogglingUserId(userId);
      const res = await api.put(`/sales/team/users/${userId}`, { grant: !currentAccess });
      setAllUsers(prev => prev.map(u => u.id === userId ? { ...u, isSalesUser: res.data.isSalesUser } : u));
      showToast('success', `${res.data.firstName} ${res.data.lastName}'s access updated.`);
    } catch (err: any) {
      showToast('error', 'Failed to update access.');
    } finally {
      setTogglingUserId(null);
    }
  };

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await api.put('/sales/config', {
        quotationPrefix: generalForm.quotationPrefix,
        nextQuotationNumber: generalForm.nextQuotationNumber,
        companyName: generalForm.companyName,
        companyAddress: generalForm.companyAddress,
        godownAddress: generalForm.godownAddress,
        cinNumber: generalForm.cinNumber,
        gstin: generalForm.gstin,
        stateName: generalForm.stateName,
        stateCode: generalForm.stateCode,
        companyEmail: generalForm.companyEmail,
        companyLogoUrl: generalForm.companyLogoUrl,
        defaultTerms: generalForm.defaultTerms,
        gstApiKey: generalForm.gstApiKey || null,
        gstApiUrl: generalForm.gstApiUrl || null,
        bankDetails: {
          accountHolder: generalForm.bankAccountHolder,
          bankName: generalForm.bankName,
          accountNumber: generalForm.bankAccountNumber,
          branchAndIfsc: generalForm.bankBranchAndIfsc,
        },
        itemCategories: itemCategories,
      });
      showToast('success', 'Settings saved successfully');
      fetchConfig();
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  // Office Access Helpers (Super Admin configuration)
  const handleOpenOfficeModal = (targetUser: any) => {
    setSelectedUserForOffices(targetUser);
    const existing = targetUser.allowedOfficeIds || [];
    // If user has all offices selected
    const isAll = offices.length > 0 && existing.length === offices.length;
    setAllowAllOffices(isAll);
    setAllowedOfficeIdsDraft(existing);
  };

  const handleToggleOfficeInDraft = (officeId: string) => {
    setAllowedOfficeIdsDraft(prev => 
      prev.includes(officeId) ? prev.filter(id => id !== officeId) : [...prev, officeId]
    );
  };

  const handleSaveAllowedOffices = async () => {
    if (!selectedUserForOffices) return;
    setSavingAllowedOffices(true);
    try {
      const finalIds = allowAllOffices ? offices.map(o => o.id) : allowedOfficeIdsDraft;
      await api.put(`/sales/team/users/${selectedUserForOffices.id}/allowed-offices`, {
        allowedOfficeIds: finalIds
      });
      setAllUsers(prev => prev.map(u => u.id === selectedUserForOffices.id ? { ...u, allowedOfficeIds: finalIds } : u));
      showToast('success', `Allowed office GST details updated for ${selectedUserForOffices.firstName}`);
      setSelectedUserForOffices(null);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to update office access.');
    } finally {
      setSavingAllowedOffices(false);
    }
  };

  // Category Helpers
  const openAddCategoryModal = () => {
    setCategoryModal({
      isOpen: true,
      isEditing: false,
      name: '',
      subCategories: [],
      subInput: '',
    });
  };

  const openEditCategoryModal = (cat: { id: string; name: string; subCategories: string[] }) => {
    setCategoryModal({
      isOpen: true,
      isEditing: true,
      catId: cat.id,
      name: cat.name,
      subCategories: [...(cat.subCategories || [])],
      subInput: '',
    });
  };

  const handleAddSubInModal = () => {
    const val = categoryModal.subInput.trim();
    if (!val) return;
    if (categoryModal.subCategories.includes(val)) {
      showToast('error', 'Sub-category already exists.');
      return;
    }
    setCategoryModal(prev => ({
      ...prev,
      subCategories: [...prev.subCategories, val],
      subInput: '',
    }));
  };

  const handleRemoveSubInModal = (subName: string) => {
    setCategoryModal(prev => ({
      ...prev,
      subCategories: prev.subCategories.filter(s => s !== subName),
    }));
  };

  const handleSaveCategoryModal = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedName = categoryModal.name.trim();
    if (!trimmedName) {
      showToast('error', 'Category name is required.');
      return;
    }

    let finalSubs = [...categoryModal.subCategories];
    const pendingSub = categoryModal.subInput.trim();
    if (pendingSub && !finalSubs.includes(pendingSub)) {
      finalSubs.push(pendingSub);
    }

    if (categoryModal.isEditing && categoryModal.catId) {
      setItemCategories(prev =>
        prev.map(c =>
          c.id === categoryModal.catId
            ? { ...c, name: trimmedName, subCategories: finalSubs }
            : c
        )
      );
      showToast('success', `Category "${trimmedName}" updated.`);
    } else {
      const newId = `cat-${Date.now()}`;
      setItemCategories(prev => [
        ...prev,
        { id: newId, name: trimmedName, subCategories: finalSubs },
      ]);
      showToast('success', `Category "${trimmedName}" added.`);
    }

    setCategoryModal({
      isOpen: false,
      isEditing: false,
      name: '',
      subCategories: [],
      subInput: '',
    });
  };

  const removeCategory = (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete the category "${name}"?`)) return;
    setItemCategories(prev => prev.filter(c => c.id !== id));
    showToast('success', `Category "${name}" deleted.`);
  };

  // Supplier Catalog Category Helpers
  const handleSaveCatalogCategory = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedName = catalogCatModal.name.trim();
    if (!trimmedName) {
      showToast('error', 'Category name is required.');
      return;
    }
    try {
      if (catalogCatModal.isEditing && catalogCatModal.catId) {
        await api.put(`/sales/catalogs/categories/${catalogCatModal.catId}`, { name: trimmedName });
        showToast('success', `Catalog category "${trimmedName}" updated.`);
      } else {
        await api.post('/sales/catalogs/categories', { name: trimmedName });
        showToast('success', `Catalog category "${trimmedName}" added.`);
      }
      fetchCatalogCategories();
      setCatalogCatModal({ isOpen: false, isEditing: false, name: '' });
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to save catalog category');
    }
  };

  const removeCatalogCategory = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete catalog category "${name}"?`)) return;
    try {
      await api.delete(`/sales/catalogs/categories/${id}`);
      showToast('success', `Catalog category "${name}" deleted.`);
      fetchCatalogCategories();
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to delete catalog category');
    }
  };

  const filteredCatalogCategories = catalogCategories.filter(cat => {
    if (!catalogCatSearch.trim()) return true;
    return cat.name.toLowerCase().includes(catalogCatSearch.toLowerCase().trim());
  });

  const filteredCategories = itemCategories.filter(cat => {
    if (!categorySearch.trim()) return true;
    const q = categorySearch.toLowerCase().trim();
    const nameMatch = cat.name.toLowerCase().includes(q);
    const subMatch = cat.subCategories?.some(s => s.toLowerCase().includes(q));
    return nameMatch || subMatch;
  });

  const activeSalesUsers = allUsers.filter(u => u.isSalesUser);
  const filteredActiveUsers = activeSalesUsers.filter(u => {
    if (!userSearch) return true;
    const q = userSearch.toLowerCase();
    const name = `${u.firstName} ${u.lastName}`.toLowerCase();
    return name.includes(q) || u.email.toLowerCase().includes(q);
  });

  const unassignedUsers = allUsers.filter(u => !u.isSalesUser).filter(u => {
    if (!modalUserSearch) return true;
    const q = modalUserSearch.toLowerCase();
    const name = `${u.firstName} ${u.lastName}`.toLowerCase();
    return name.includes(q) || u.email.toLowerCase().includes(q);
  });

  const activeSalesUserCount = activeSalesUsers.length;

  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 font-medium">Loading settings...</div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-3.5 py-2 rounded-lg shadow-md text-white text-xs font-semibold animate-in fade-in duration-150 ${
          toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
        }`}>
          {toast.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-700" />
            Sales Settings
          </h1>
        </div>
        <button 
          onClick={handleSaveAll} 
          disabled={saving}
          className="inline-flex items-center justify-center px-3.5 py-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 font-semibold text-xs transition-colors shadow-xs disabled:opacity-60 gap-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {/* Tabbed Navigation Bar */}
      <div className="bg-slate-100/80 rounded-lg p-1 flex items-center gap-1 border border-slate-200 overflow-x-auto">
        <button
          onClick={() => setActiveTab('access')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'access'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Shield className="w-3.5 h-3.5 text-indigo-600" />
          Team Access
          <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md text-[10px] font-bold ml-1">
            {activeSalesUserCount} Active
          </span>
        </button>

        <button
          onClick={() => { setActiveTab('territory'); fetchTerritories(); }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'territory'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 text-blue-600" />
          Territory & Hierarchy
          <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-bold ml-1">
            {territories.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('categories')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'categories'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <FolderTree className="w-3.5 h-3.5 text-purple-600" />
          Item Categories
          <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md text-[10px] font-bold ml-1">
            {itemCategories.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('general')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'general'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Building className="w-3.5 h-3.5 text-emerald-600" />
          Quotation Defaults
        </button>

        {isAdmin && (
          <button
            onClick={() => setActiveTab('catalogCategories')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
              activeTab === 'catalogCategories'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5 text-blue-600" />
            Catalog Categories
          </button>
        )}
      </div>

      {/* ─── TAB 1: Sales Team Access ─── */}
      {activeTab === 'access' && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-indigo-600" />
                Sales CRM Access Control
              </h2>
              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md text-[11px] font-bold">
                {activeSalesUsers.length} Active Member{activeSalesUsers.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search active members..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 bg-white"
                />
              </div>
              <button
                onClick={() => { setModalUserSearch(''); setShowAddUserModal(true); }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add User
              </button>
            </div>
          </div>

          <div className="p-4">
            {activeSalesUsers.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center mx-auto mb-3">
                  <Shield className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">No Team Members with Access</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                  Currently, no users have access to the Sales CRM module. Grant access to employees who manage leads, pipeline, and quotations.
                </p>
                <button
                  onClick={() => { setModalUserSearch(''); setShowAddUserModal(true); }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 shadow-xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add Team Member
                </button>
              </div>
            ) : filteredActiveUsers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                No active team members match "{userSearch}".
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto pr-1">
                {filteredActiveUsers.map((user) => {
                  const assignedOffice = user.employee?.office;
                  const allowedCount = user.allowedOfficeIds?.length || 0;
                  const isAllOffices = offices.length > 0 && allowedCount === offices.length;

                  return (
                    <div key={user.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 px-2 rounded-md transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs bg-indigo-100 text-indigo-800 border border-indigo-200 flex-shrink-0">
                          {user.firstName?.[0]}{user.lastName?.[0]}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{user.firstName} {user.lastName}</span>
                            <span className="px-1.5 py-0.2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold">
                              Active
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${
                                user.crmRole === 'GM'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : user.crmRole === 'RM'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : user.crmRole === 'SM'
                                  ? 'bg-teal-50 text-teal-700 border-teal-200'
                                  : user.crmRole === 'ASM'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : user.crmRole === 'EXECUTIVE'
                                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              CRM: {user.crmRole || 'No Role'}
                            </span>
                            {assignedOffice && (
                              <span className="px-1.5 py-0.2 bg-slate-100 text-slate-700 border border-slate-200 rounded text-[10px] font-medium">
                                Base: {assignedOffice.name}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium truncate">
                            {user.email} &bull; {typeof user.employee?.designation === 'object' ? user.employee?.designation?.name : (user.employee?.designation || 'Sales Member')}
                            {user.crmReportsTo && (
                              <span className="text-indigo-600 font-semibold ml-1">
                                &bull; Reports to: {user.crmReportsTo.firstName} {user.crmReportsTo.lastName} ({user.crmReportsTo.crmRole || 'Lead'})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0 flex-wrap">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleOpenCrmRoleModal(user)}
                            className="px-2.5 py-1 rounded-md text-xs font-semibold border transition-all flex items-center gap-1.5 bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 cursor-pointer shadow-2xs"
                            title="Set 5-tier CRM role (GM, RM, SM, ASM, Executive) and reporting leader"
                          >
                            <Shield size={12} className="text-indigo-600" />
                            <span>Role: {user.crmRole || 'Set'}</span>
                          </button>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleOpenOfficeModal(user)}
                            className="px-2.5 py-1 rounded-md text-xs font-semibold border transition-all flex items-center gap-1.5 bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 cursor-pointer shadow-2xs"
                            title="Configure multi-office GST details access for quotations"
                          >
                            <Building2 size={12} className="text-blue-600" />
                            <span>
                              {isAllOffices
                                ? 'All Offices Allowed'
                                : allowedCount > 0
                                ? `${allowedCount} Offices Allowed`
                                : assignedOffice
                                ? `Assigned Office Only`
                                : `Set Allowed Offices`}
                            </span>
                          </button>
                        )}

                        <button
                          onClick={() => handleToggleAccess(user.id, true)}
                          disabled={togglingUserId === user.id}
                          className="px-3 py-1 rounded-md text-xs font-semibold border transition-all flex items-center gap-1 bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 cursor-pointer"
                        >
                          {togglingUserId === user.id ? (
                            <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                          ) : (
                            'Revoke Access'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 2: Territory & Hierarchy Handover ─── */}
      {activeTab === 'territory' && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                Territory Assignments & Hierarchy Handover
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Admin assigns States to General Managers (GM). GMs handover Districts to Regional Managers (RM) and Sales Managers (SM).
              </p>
            </div>

            <button
              onClick={() => {
                setTerritoryForm({ userId: '', state: '', district: '', pincode: '', area: '' });
                setShowTerritoryModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs whitespace-nowrap self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              Assign Territory
            </button>
          </div>

          <div className="p-4">
            {loadingTerritories ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading territory assignments...</div>
            ) : territories.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                  <MapPin className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">No Territory Handover Recorded</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                  Assign entire states to General Managers (GM) or specific districts and pincodes to Regional Managers (RM) and Sales Managers (SM).
                </p>
                <button
                  onClick={() => {
                    setTerritoryForm({ userId: '', state: '', district: '', pincode: '', area: '' });
                    setShowTerritoryModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign First Territory
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Sales Leader / Rep</th>
                      <th className="py-2.5 px-3 text-center">CRM Role</th>
                      <th className="py-2.5 px-3">State</th>
                      <th className="py-2.5 px-3">District / Coverage</th>
                      <th className="py-2.5 px-3">Area / Pincode</th>
                      <th className="py-2.5 px-3">Assigned By</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {territories.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {t.user ? `${t.user.firstName} ${t.user.lastName}` : 'Unknown'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            t.user?.crmRole === 'GM'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : t.user?.crmRole === 'RM'
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : t.user?.crmRole === 'SM'
                              ? 'bg-teal-50 text-teal-700 border-teal-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {t.user?.crmRole || 'REP'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {t.state}
                        </td>
                        <td className="py-2.5 px-3">
                          {t.district ? (
                            <span className="font-medium text-slate-700">{t.district}</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Entire State Handover (All Districts)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {t.area || t.pincode ? `${t.area || ''} ${t.pincode ? `(${t.pincode})` : ''}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                          {t.assignedBy ? `${t.assignedBy.firstName} ${t.assignedBy.lastName}` : 'Admin'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => handleDeleteTerritory(t.id)}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Revoke Territory Assignment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 2: Item Categories & Sub-Categories ─── */}
      {activeTab === 'categories' && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <FolderTree className="w-4 h-4 text-purple-600" />
                Item Categories & Sub-Categories
              </h2>
              <span className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md text-[11px] font-bold">
                {itemCategories.length} Categor{itemCategories.length === 1 ? 'y' : 'ies'}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search categories or sub-categories..."
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 bg-white"
                />
              </div>
              <button
                onClick={openAddCategoryModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white rounded-md text-xs font-semibold hover:bg-purple-700 transition-colors shadow-xs whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Category
              </button>
            </div>
          </div>

          <div className="p-4">
            {itemCategories.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center mx-auto mb-3">
                  <FolderTree className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">No Item Categories Configured</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                  Define categories and sub-categories to organize solar modules, inverters, structures, and accessories for quotation line items.
                </p>
                <button
                  onClick={openAddCategoryModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-purple-600 text-white rounded-md text-xs font-semibold hover:bg-purple-700 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Category
                </button>
              </div>
            ) : filteredCategories.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                No item categories match "{categorySearch}".
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="p-3.5 bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 transition-colors shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="p-1.5 bg-purple-100 text-purple-700 rounded-md border border-purple-200 shrink-0">
                          <FolderTree className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {cat.name}
                            </span>
                            <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[10px] font-semibold shrink-0">
                              {cat.subCategories.length} Sub-categor{cat.subCategories.length === 1 ? 'y' : 'ies'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCategoryModal(cat)}
                          className="px-2.5 py-1 bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 hover:text-slate-900 rounded-md text-xs font-medium transition-colors shadow-2xs inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-3 h-3 text-slate-600" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCategory(cat.id, cat.name)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Delete Category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Sub-Categories Chips */}
                    <div className="pl-8 pt-0.5">
                      {cat.subCategories.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {cat.subCategories.map((sub) => (
                            <span
                              key={sub}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white text-slate-800 border border-slate-200 rounded text-xs font-medium shadow-2xs"
                            >
                              <Tag className="w-3 h-3 text-purple-600 shrink-0" />
                              {sub}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          No sub-categories defined. Click Edit to add some.
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 4: Supplier Catalog Categories ─── */}
      {activeTab === 'catalogCategories' && isAdmin && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <FolderTree className="w-4 h-4 text-blue-600" />
                Supplier Catalog Categories
              </h2>
              <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold">
                {catalogCategories.length} Categor{catalogCategories.length === 1 ? 'y' : 'ies'}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search catalog categories..."
                  value={catalogCatSearch}
                  onChange={(e) => setCatalogCatSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 bg-white"
                />
              </div>
              <button
                onClick={() => setCatalogCatModal({ isOpen: true, isEditing: false, name: '' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 transition-colors shadow-xs whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Category
              </button>
            </div>
          </div>

          <div className="p-4">
            {catalogCategories.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                  <FolderTree className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">No Catalog Categories</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                  Define categories to organize supplier product catalogs and brochures.
                </p>
                <button
                  onClick={() => setCatalogCatModal({ isOpen: true, isEditing: false, name: '' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Category
                </button>
              </div>
            ) : filteredCatalogCategories.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                No catalog categories match "{catalogCatSearch}".
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCatalogCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="p-3.5 bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3 transition-colors shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="p-1.5 bg-blue-100 text-blue-700 rounded-md border border-blue-200 shrink-0">
                        <FolderTree className="w-4 h-4" />
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {cat.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCatalogCatModal({ isOpen: true, isEditing: true, catId: cat.id, name: cat.name })}
                        className="px-2.5 py-1 bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 hover:text-slate-900 rounded-md text-xs font-medium transition-colors shadow-2xs inline-flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3 text-slate-600" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCatalogCategory(cat.id, cat.name)}
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                        title="Delete Category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 3: Quotation Defaults & General Settings ─── */}
      {activeTab === 'general' && (
        <div className="space-y-6">
          {/* Dynamic Company Assignment Banner */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-100 text-blue-700 rounded-lg shrink-0 mt-0.5 sm:mt-0">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">Organization Company Assignment</h4>
                <p className="text-xs text-slate-600 mt-0.5 max-w-2xl leading-relaxed">
                  When a sales representative prepares a quotation, their official billing details (GSTIN, PAN, Bank Details, and Godown Address) are automatically populated from the Company assigned to them in the <strong>Organization module</strong>. The values configured below act as global fallback defaults if no specific company is linked.
                </p>
              </div>
            </div>
            <Link
              to="/organization?tab=companies"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-indigo-700 hover:text-indigo-800 border border-indigo-200 hover:border-indigo-300 rounded-lg text-xs font-semibold transition-all shadow-2xs shrink-0 whitespace-nowrap"
            >
              <span>Manage Companies</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Company Profile (Invoice Header) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Building className="w-4 h-4 text-emerald-600" />
                Company Profile & Proforma Invoice Header
              </h2>
              <span className="text-[11px] text-slate-500 font-medium">Global Fallback Defaults</span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLS}>Company Legal Name *</label>
                  <input 
                    type="text" 
                    value={generalForm.companyName}
                    onChange={e => setGeneralForm({ ...generalForm, companyName: e.target.value })}
                    placeholder="SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED"
                    className={INPUT_CLS} 
                  />
                </div>

                <div>
                  <label className={LABEL_CLS}>GSTIN / UIN *</label>
                  <input 
                    type="text" 
                    value={generalForm.gstin}
                    onChange={e => setGeneralForm({ ...generalForm, gstin: e.target.value })}
                    placeholder="08ABNCS8715P1ZC"
                    className={INPUT_CLS} 
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={LABEL_CLS}>CIN Number</label>
                  <input 
                    type="text" 
                    value={generalForm.cinNumber}
                    onChange={e => setGeneralForm({ ...generalForm, cinNumber: e.target.value })}
                    placeholder="U43222RJ2024PTC095938"
                    className={INPUT_CLS} 
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>State Name</label>
                  <input 
                    type="text" 
                    value={generalForm.stateName}
                    onChange={e => setGeneralForm({ ...generalForm, stateName: e.target.value })}
                    placeholder="Rajasthan"
                    className={INPUT_CLS} 
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>State Code</label>
                  <input 
                    type="text" 
                    value={generalForm.stateCode}
                    onChange={e => setGeneralForm({ ...generalForm, stateCode: e.target.value })}
                    placeholder="08"
                    className={INPUT_CLS} 
                  />
                </div>
              </div>

              <div>
                <label className={LABEL_CLS}>Registered Office Address</label>
                <textarea 
                  rows={2}
                  value={generalForm.companyAddress}
                  onChange={e => setGeneralForm({ ...generalForm, companyAddress: e.target.value })}
                  placeholder="S-1, SECOND FLOOR, SHREE VINAYAK COMPLEX, R-9 RIICO, INDUSTRIAL AREA, JAIPUR- 302041"
                  className={INPUT_CLS + ' resize-none'} 
                />
              </div>

              <div>
                <label className={LABEL_CLS}>Godown / Warehouse Address</label>
                <textarea 
                  rows={2}
                  value={generalForm.godownAddress}
                  onChange={e => setGeneralForm({ ...generalForm, godownAddress: e.target.value })}
                  placeholder="Godown:- 76, NA, VIJAYPURA BAS, NANOSAR, PATWAR HALKA, SINWAR POST BINDAYAKA, Jaipur, Rajasthan, 302012"
                  className={INPUT_CLS + ' resize-none'} 
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLS}>Official Email</label>
                  <input 
                    type="email" 
                    value={generalForm.companyEmail}
                    onChange={e => setGeneralForm({ ...generalForm, companyEmail: e.target.value })}
                    placeholder="sksolarenergy87@gmail.com"
                    className={INPUT_CLS} 
                  />
                </div>
                <div>
                  <label className={LABEL_CLS}>Company Logo URL / Path</label>
                  <input 
                    type="text" 
                    value={generalForm.companyLogoUrl}
                    onChange={e => setGeneralForm({ ...generalForm, companyLogoUrl: e.target.value })}
                    placeholder="/SK LOGO.png"
                    className={INPUT_CLS} 
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Company Bank Details */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Building className="w-4 h-4 text-blue-600" />
                Company Bank Details (Printed on Quotation)
              </h2>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLS}>A/c Holder's Name</label>
                <input 
                  type="text" 
                  value={generalForm.bankAccountHolder}
                  onChange={e => setGeneralForm({ ...generalForm, bankAccountHolder: e.target.value })}
                  placeholder="SHREE KALYAN SOLAR ENERGY PRIVATE LIMITED"
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Bank Name</label>
                <input 
                  type="text" 
                  value={generalForm.bankName}
                  onChange={e => setGeneralForm({ ...generalForm, bankName: e.target.value })}
                  placeholder="ICICI BANK LTD."
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>A/c Number</label>
                <input 
                  type="text" 
                  value={generalForm.bankAccountNumber}
                  onChange={e => setGeneralForm({ ...generalForm, bankAccountNumber: e.target.value })}
                  placeholder="777705514441"
                  className={INPUT_CLS} 
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Branch & IFS Code</label>
                <input 
                  type="text" 
                  value={generalForm.bankBranchAndIfsc}
                  onChange={e => setGeneralForm({ ...generalForm, bankBranchAndIfsc: e.target.value })}
                  placeholder="Vaishali Nagar & ICIC0005422"
                  className={INPUT_CLS} 
                />
              </div>
            </div>
          </div>

          {/* GST API Gateway Configuration */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-emerald-600" />
                GST Search API Integration (Taxpayer Verification Gateway)
              </h2>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                Configure your GST API provider key to enable live legal business name and registered trade address lookup for dealers and customers across all Indian states. When no external key is configured, our offline cryptographic decoder reliably decodes the state and entity category.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLS}>GST API Key (e.g. from sheet.gstincheck.co.in or private GSP gateway)</label>
                  <input 
                    type="password" 
                    value={generalForm.gstApiKey}
                    onChange={e => setGeneralForm({ ...generalForm, gstApiKey: e.target.value })}
                    placeholder="Enter GST API Key"
                    className={INPUT_CLS} 
                  />
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    Used to fetch live taxpayer records from GST registry.
                  </p>
                </div>

                <div>
                  <label className={LABEL_CLS}>Custom GST API Gateway URL (Optional)</label>
                  <input 
                    type="text" 
                    value={generalForm.gstApiUrl}
                    onChange={e => setGeneralForm({ ...generalForm, gstApiUrl: e.target.value })}
                    placeholder="https://sheet.gstincheck.co.in/check/{apiKey} or custom"
                    className={INPUT_CLS} 
                  />
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    Leave blank to use default GSTINCheck format.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Numbering & Terms */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-amber-600" />
                Quotation Numbering & Default Terms & Conditions
              </h2>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLS}>Quotation / Voucher Prefix *</label>
                  <input 
                    type="text" 
                    value={generalForm.quotationPrefix}
                    onChange={e => setGeneralForm({ ...generalForm, quotationPrefix: e.target.value })}
                    placeholder="e.g. SO or SKS"
                    className={INPUT_CLS} 
                  />
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    Preview: <strong>{generalForm.quotationPrefix}-{new Date().getFullYear()}-{String(generalForm.nextQuotationNumber).padStart(4, '0')}</strong>
                  </p>
                </div>

                <div>
                  <label className={LABEL_CLS}>Next Voucher / Quotation Number *</label>
                  <input 
                    type="number" 
                    min="1" 
                    value={generalForm.nextQuotationNumber}
                    onChange={e => setGeneralForm({ ...generalForm, nextQuotationNumber: parseInt(e.target.value) || 1 })}
                    className={INPUT_CLS} 
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={LABEL_CLS}>Default Terms & Conditions</label>
                  <span className="text-[11px] text-slate-400 font-medium">Automatically pre-fills into every new quotation</span>
                </div>
                <textarea 
                  rows={4}
                  value={generalForm.defaultTerms}
                  onChange={e => setGeneralForm({ ...generalForm, defaultTerms: e.target.value })}
                  placeholder="1. Payment: As per agreed terms..."
                  className={INPUT_CLS + ' resize-none'} 
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={saving}
                className="px-5 py-2.5 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-2"
              >
                {saving ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Saving Settings...
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    Save General Settings
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {categoryModal.isOpen && (
        <Modal
          isOpen={categoryModal.isOpen}
          onClose={() => setCategoryModal(prev => ({ ...prev, isOpen: false }))}
          title={categoryModal.isEditing ? "Edit Item Category" : "Add Item Category"}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveCategoryModal} className="space-y-4">
            <div>
              <label className={LABEL_CLS}>Category Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Solar Modules, Inverters, Mounting..."
                value={categoryModal.name}
                onChange={(e) => setCategoryModal(prev => ({ ...prev, name: e.target.value }))}
                className={INPUT_CLS}
                autoFocus
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={LABEL_CLS}>Sub-Categories</label>
                <span className="text-[11px] text-slate-400 font-medium">
                  {categoryModal.subCategories.length} added
                </span>
              </div>

              {/* Existing Sub-Categories Chips in Modal */}
              <div className="min-h-[50px] p-2.5 bg-slate-50 border border-slate-200 rounded-lg mb-2">
                {categoryModal.subCategories.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2 text-center">
                    No sub-categories added yet. Type below and press Enter or click + Add.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {categoryModal.subCategories.map((sub) => (
                      <span
                        key={sub}
                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 bg-white text-slate-800 border border-purple-200 rounded text-xs font-medium shadow-2xs group"
                      >
                        <Tag className="w-3 h-3 text-purple-600 shrink-0" />
                        <span>{sub}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSubInModal(sub)}
                          className="text-slate-400 hover:text-rose-600 p-0.5 rounded hover:bg-rose-50 transition-colors"
                          title={`Remove ${sub}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Sub-Category Input Box */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Type sub-category (e.g. Mono PERC) and press Enter..."
                  value={categoryModal.subInput}
                  onChange={(e) => setCategoryModal(prev => ({ ...prev, subInput: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSubInModal();
                    }
                  }}
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-900 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
                <button
                  type="button"
                  onClick={handleAddSubInModal}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors shrink-0"
                >
                  + Add
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Tip: Press <kbd className="px-1 py-0.5 bg-slate-100 border border-slate-300 rounded text-[10px] font-mono">Enter</kbd> or click <strong>+ Add</strong> to attach each sub-category chip.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCategoryModal(prev => ({ ...prev, isOpen: false }))}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-semibold hover:bg-purple-700 transition-colors shadow-xs"
              >
                {categoryModal.isEditing ? 'Save Changes' : 'Create Category'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add User Access Modal */}
      {showAddUserModal && (
        <Modal 
          isOpen={showAddUserModal} 
          onClose={() => setShowAddUserModal(false)} 
          title="Grant Sales CRM Access" 
          maxWidth="max-w-lg"
        >
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Select users from your organization to grant access to the Sales CRM module.
            </p>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by employee name or email..."
                value={modalUserSearch}
                onChange={(e) => setModalUserSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs text-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 bg-white"
                autoFocus
              />
            </div>

            <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto pr-1 border border-slate-100 rounded-md p-1">
              {unassignedUsers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-medium">
                  {allUsers.filter(u => !u.isSalesUser).length === 0 
                    ? "All organization users already have Sales CRM access." 
                    : `No users found matching "${modalUserSearch}".`}
                </div>
              ) : (
                unassignedUsers.map((user) => (
                  <div key={user.id} className="py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50/80 rounded-md transition-colors">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-bold text-xs flex-shrink-0">
                        {user.firstName?.[0]}{user.lastName?.[0]}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {user.firstName} {user.lastName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate font-medium">
                          {user.email} &bull; {typeof user.employee?.designation === 'object' ? user.employee?.designation?.name : (user.employee?.designation || 'Portal User')}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleAccess(user.id, false)}
                      disabled={togglingUserId === user.id}
                      className="px-3 py-1 bg-slate-900 text-white border border-slate-900 hover:bg-slate-800 rounded-md text-xs font-semibold transition-all flex items-center gap-1 shadow-xs flex-shrink-0"
                    >
                      {togglingUserId === user.id ? (
                        <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <UserPlus className="w-3 h-3" />
                          Grant Access
                        </>
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddUserModal(false)}
                className="px-4 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Super Admin Office GST Access Modal */}
      {selectedUserForOffices && (
        <Modal
          isOpen={Boolean(selectedUserForOffices)}
          onClose={() => setSelectedUserForOffices(null)}
          title={`Office GST Access Control: ${selectedUserForOffices?.firstName || ''} ${selectedUserForOffices?.lastName || ''}`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
              <div className="text-slate-700">
                Select which branch offices this user is authorized to issue quotations from. When generating a quotation, their office selector will only display these authorized offices with their respective GSTIN, state code, godown, and bank details.
              </div>
              {selectedUserForOffices.employee?.office && (
                <div className="text-slate-900 font-semibold pt-1">
                  Primary HR Assigned Office: <span className="text-indigo-700">{selectedUserForOffices.employee.office.name}</span>
                </div>
              )}
            </div>

            {/* All Offices Toggle */}
            <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-indigo-900">Allow Access to ALL Offices</div>
                <div className="text-[11px] text-indigo-700">User will be able to select and bill from any branch office GSTIN across the company.</div>
              </div>
              <input
                type="checkbox"
                checked={allowAllOffices}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAllowAllOffices(checked);
                  if (checked) {
                    setAllowedOfficeIdsDraft(offices.map(o => o.id));
                  } else {
                    setAllowedOfficeIdsDraft(selectedUserForOffices.employee?.officeId ? [selectedUserForOffices.employee.officeId] : []);
                  }
                }}
                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
              />
            </div>

            {/* Individual Offices List */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Authorized Branch Offices ({allowAllOffices ? offices.length : allowedOfficeIdsDraft.length} of {offices.length} Selected)
              </label>

              <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto border border-slate-200 rounded-xl p-2 bg-white">
                {offices.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No offices configured in the organization.
                  </div>
                ) : (
                  offices.map((office) => {
                    const isChecked = allowAllOffices || allowedOfficeIdsDraft.includes(office.id);
                    const isPrimary = office.id === selectedUserForOffices.employee?.officeId;

                    return (
                      <div
                        key={office.id}
                        onClick={() => {
                          if (allowAllOffices) setAllowAllOffices(false);
                          handleToggleOfficeInDraft(office.id);
                        }}
                        className={`p-2.5 rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isChecked ? 'bg-indigo-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{office.name}</span>
                            {isPrimary && (
                              <span className="px-1.5 py-0.2 bg-slate-200 text-slate-800 rounded text-[10px] font-semibold">
                                Primary Office
                              </span>
                            )}
                            {office.gstin && (
                              <span className="px-1.5 py-0.2 bg-slate-900 text-white rounded font-mono text-[10px] font-bold">
                                GST: {office.gstin}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {office.city ? `${office.city}, ` : ''}{office.stateName || 'Rajasthan'} ({office.stateCode || '08'}) &bull; {office.address || 'Address on record'}
                          </div>
                        </div>

                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            if (allowAllOffices) setAllowAllOffices(false);
                            handleToggleOfficeInDraft(office.id);
                          }}
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedUserForOffices(null)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAllowedOffices}
                disabled={savingAllowedOffices}
                className="px-4 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-1.5"
              >
                {savingAllowedOffices ? (
                  <>
                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save size={13} />
                    <span>Save Allowed Offices</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add/Edit Catalog Category Modal */}
      <Modal
        isOpen={catalogCatModal.isOpen}
        onClose={() => setCatalogCatModal({ isOpen: false, isEditing: false, name: '' })}
        title={catalogCatModal.isEditing ? 'Edit Catalog Category' : 'Add Catalog Category'}
      >
        <div className="p-5">
          <form onSubmit={handleSaveCatalogCategory} className="space-y-4">
            <div>
              <label className={LABEL_CLS}>Category Name <span className="text-rose-500">*</span></label>
              <input
                type="text"
                autoFocus
                value={catalogCatModal.name}
                onChange={(e) => setCatalogCatModal({ ...catalogCatModal, name: e.target.value })}
                placeholder="e.g. Inverters, Panels..."
                className={INPUT_CLS}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCatalogCatModal({ isOpen: false, isEditing: false, name: '' })}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-sm font-semibold transition-colors flex items-center gap-1.5"
              >
                <CheckCircle className="w-4 h-4" />
                Save Category
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* CRM Role & Reporting Hierarchy Modal */}
      {crmRoleModalUser && (
        <Modal
          isOpen={Boolean(crmRoleModalUser)}
          onClose={() => setCrmRoleModalUser(null)}
          title={`CRM Role & Hierarchy: ${crmRoleModalUser.firstName} ${crmRoleModalUser.lastName}`}
        >
          <div className="p-5 space-y-4">
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900">
              <span className="font-bold block mb-1">CRM 5-Tier Sales Hierarchy:</span>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-indigo-800">
                <li><strong>GM (General Manager)</strong>: Head of State. Auto-assigned dealers for complete states.</li>
                <li><strong>RM (Regional Manager)</strong>: Head of Region / Districts under GM.</li>
                <li><strong>SM (Sales Manager)</strong>: Under RM. District & area sales management.</li>
                <li><strong>ASM (Area Sales Manager)</strong>: Under SM. District coordinator.</li>
                <li><strong>EXECUTIVE</strong>: Field Sales Executive under ASM.</li>
              </ul>
            </div>

            <div>
              <label className={LABEL_CLS}>
                Select CRM Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedCrmRole}
                onChange={(e) => setSelectedCrmRole(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="">No Role (Standard Rep)</option>
                <option value="GM">GM - General Manager (Head of State)</option>
                <option value="RM">RM - Regional Manager (Head of Region/Districts)</option>
                <option value="SM">SM - Sales Manager (Under RM)</option>
                <option value="ASM">ASM - Area Sales Manager (Under SM)</option>
                <option value="EXECUTIVE">EXECUTIVE - Field Sales Executive (Under ASM)</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>Reports To (CRM Reporting Manager)</label>
              <select
                value={selectedReportsToId}
                onChange={(e) => setSelectedReportsToId(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="">No Direct Manager (Top Level / Direct to Admin)</option>
                {allUsers
                  .filter((u) => u.id !== crmRoleModalUser.id && (u.isSalesUser || u.crmRole))
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} {u.crmRole ? `[${u.crmRole}]` : ''} - {u.email}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCrmRoleModalUser(null)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCrmRole}
                disabled={savingCrmRole}
                className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingCrmRole ? 'Saving...' : 'Save CRM Role'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Assign Territory Modal */}
      {showTerritoryModal && (
        <Modal
          isOpen={showTerritoryModal}
          onClose={() => setShowTerritoryModal(false)}
          title="Assign Territory / State Handover"
        >
          <div className="p-5 space-y-4">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900">
              <span className="font-bold block mb-1">State & District Handover Rules:</span>
              <p className="text-[11px] text-blue-800">
                To hand over an <strong>entire State to a GM</strong>, select the State and leave the District empty. All new dealers registered in this State will automatically assign to this GM.
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>
                Select Sales Leader / Representative <span className="text-rose-500">*</span>
              </label>
              <select
                value={territoryForm.userId}
                onChange={(e) => setTerritoryForm({ ...territoryForm, userId: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="">-- Choose Sales Leader / Rep --</option>
                {allUsers
                  .filter((u) => u.isSalesUser || u.crmRole)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} {u.crmRole ? `[${u.crmRole}]` : ''} - {u.email}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>
                State <span className="text-rose-500">*</span>
              </label>
              <select
                value={territoryForm.state}
                onChange={(e) => setTerritoryForm({ ...territoryForm, state: e.target.value, district: '' })}
                className={INPUT_CLS}
              >
                <option value="">-- Select State --</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>
                District (Leave empty for complete state handover)
              </label>
              {territoryForm.state && getDistrictsForState(territoryForm.state).length > 0 ? (
                <select
                  value={territoryForm.district}
                  onChange={(e) => setTerritoryForm({ ...territoryForm, district: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="">-- Complete State (All Districts) --</option>
                  {getDistrictsForState(territoryForm.state).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="e.g. Jaipur, Ludhiana (optional)"
                  value={territoryForm.district}
                  onChange={(e) => setTerritoryForm({ ...territoryForm, district: e.target.value })}
                  className={INPUT_CLS}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLS}>Area / Tehsil (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Mansarovar, Industrial Area"
                  value={territoryForm.area}
                  onChange={(e) => setTerritoryForm({ ...territoryForm, area: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>Pincode (Optional)</label>
                <input
                  type="text"
                  placeholder="6 digits"
                  maxLength={6}
                  value={territoryForm.pincode}
                  onChange={(e) => setTerritoryForm({ ...territoryForm, pincode: e.target.value.replace(/\D/g, '') })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowTerritoryModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAssignTerritory}
                disabled={savingTerritory}
                className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingTerritory ? 'Assigning...' : 'Assign Territory'}
              </button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
}
