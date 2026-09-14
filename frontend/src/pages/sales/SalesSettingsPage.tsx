import { useState, useEffect } from 'react';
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
  ChevronRight, 
  GitMerge, 
  Building, 
  Edit2,
  ArrowUp,
  ArrowDown,
  Trophy,
  Check,
  FileText
} from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';

const INPUT_CLS = 'block w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-colors';
const LABEL_CLS = 'block text-xs font-medium text-slate-700 mb-1';

export type StageCategory = 'NEW' | 'IN_PROGRESS' | 'WON' | 'LOST';

export function inferStageType(name: string, index: number = 0): StageCategory {
  const lower = (name || '').toLowerCase().trim();
  if (lower.includes('won') || lower.includes('win') || lower.includes('closed won') || lower.includes('finalized') || lower.includes('success')) {
    return 'WON';
  }
  if (lower.includes('lost') || lower.includes('drop') || lower.includes('reject') || lower.includes('closed lost') || lower.includes('cancel')) {
    return 'LOST';
  }
  if (lower.includes('new') || lower.includes('inquiry') || lower.includes('enquiry') || lower.includes('lead in') || index === 0) {
    return 'NEW';
  }
  return 'IN_PROGRESS';
}

export const STAGE_TYPES: {
  key: StageCategory;
  label: string;
  desc: string;
  badgeCls: string;
  dotCls: string;
  defaultColor: string;
}[] = [
  { 
    key: 'NEW', 
    label: 'New Lead', 
    desc: 'Initial entry stage for new inquiries', 
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotCls: 'bg-emerald-500',
    defaultColor: '#4f46e5'
  },
  { 
    key: 'IN_PROGRESS', 
    label: 'In Progress', 
    desc: 'Active working steps (Survey, Proposal, Negotiation)', 
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',
    dotCls: 'bg-blue-500',
    defaultColor: '#2563eb'
  },
  { 
    key: 'WON', 
    label: 'Won Deal', 
    desc: 'Deal closed successfully (Won / Agreement Signed)', 
    badgeCls: 'bg-green-50 text-green-700 border-green-200',
    dotCls: 'bg-green-500',
    defaultColor: '#16a34a'
  },
  { 
    key: 'LOST', 
    label: 'Lost Deal', 
    desc: 'Deal dropped, rejected, or lost to competitor', 
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
    dotCls: 'bg-rose-500',
    defaultColor: '#dc2626'
  },
];

export const COLOR_SWATCHES = [
  '#4f46e5', // Indigo
  '#2563eb', // Blue
  '#0284c7', // Sky
  '#0d9488', // Teal
  '#16a34a', // Green
  '#d97706', // Amber
  '#ea580c', // Orange
  '#7c3aed', // Purple
  '#db2777', // Pink
  '#dc2626', // Red
  '#475569', // Slate
];

const DEFAULT_STAGES = [
  { name: 'New Enquiry', colorCode: '#4f46e5', stageType: 'NEW' as const },
  { name: 'Site Survey', colorCode: '#d97706', stageType: 'IN_PROGRESS' as const },
  { name: 'Proposal Sent', colorCode: '#2563eb', stageType: 'IN_PROGRESS' as const },
  { name: 'Negotiation', colorCode: '#7c3aed', stageType: 'IN_PROGRESS' as const },
  { name: 'Won', colorCode: '#16a34a', stageType: 'WON' as const },
  { name: 'Lost', colorCode: '#dc2626', stageType: 'LOST' as const },
];

const DEFAULT_ITEM_CATEGORIES = [
  { id: 'cat-1', name: 'Solar Panels', subCategories: ['Mono PERC', 'Bifacial', 'Polycrystalline', 'Thin Film', 'N-Type TOPCon'] },
  { id: 'cat-2', name: 'Inverters', subCategories: ['On-Grid String Inverter', 'Hybrid Inverter', 'Off-Grid Inverter', 'Micro Inverter'] },
  { id: 'cat-3', name: 'Structures & Mounting', subCategories: ['Rooftop Structure', 'Ground Mount Structure', 'Elevated Structure', 'Tin Shade Structure'] },
  { id: 'cat-4', name: 'Cables & Balance of System', subCategories: ['DC Cables', 'AC Cables', 'Earthing Kit', 'Lightning Arrester', 'Distribution Box (AJB/ACDB)'] },
  { id: 'cat-5', name: 'Services & Installation', subCategories: ['Installation & Commissioning', 'Site Survey & Design', 'Net Metering Liaisoning', 'O&M Maintenance'] }
];

type SettingsTab = 'access' | 'categories' | 'pipeline' | 'general';

export default function SalesSettingsPage() {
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
  });

  // Pipeline Stages State
  const [stages, setStages] = useState<{ id?: string; name: string; colorCode: string; stageType?: StageCategory; order?: number }[]>([]);
  const [stageModal, setStageModal] = useState<{
    isOpen: boolean;
    isEditing: boolean;
    index?: number;
    id?: string;
    name: string;
    colorCode: string;
    stageType: StageCategory;
  }>({
    isOpen: false,
    isEditing: false,
    name: '',
    colorCode: '#4f46e5',
    stageType: 'IN_PROGRESS',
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

  useEffect(() => { 
    fetchConfig(); 
    fetchTeamUsers();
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
      });

      if (data.pipelineStages && data.pipelineStages.length > 0) {
        setStages(data.pipelineStages.map((s: any, i: number) => ({
          ...s,
          stageType: s.stageType || inferStageType(s.name, i)
        })));
      } else {
        setStages(DEFAULT_STAGES.map((s, i) => ({ ...s, order: i })));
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

  const fetchTeamUsers = async () => {
    try {
      const res = await api.get('/sales/team/users');
      setAllUsers(res.data.allUsers || []);
    } catch (err) {
      console.error('Error fetching team users:', err);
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
        bankDetails: {
          accountHolder: generalForm.bankAccountHolder,
          bankName: generalForm.bankName,
          accountNumber: generalForm.bankAccountNumber,
          branchAndIfsc: generalForm.bankBranchAndIfsc,
        },
        pipelineStages: stages.map((s, i) => ({ 
          ...s, 
          order: i,
          stageType: s.stageType || inferStageType(s.name, i)
        })),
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

  // Pipeline Stage Helpers
  const openAddStageModal = () => {
    setStageModal({
      isOpen: true,
      isEditing: false,
      name: '',
      colorCode: '#4f46e5',
      stageType: 'IN_PROGRESS',
    });
  };

  const openEditStageModal = (index: number) => {
    const stg = stages[index];
    setStageModal({
      isOpen: true,
      isEditing: true,
      index,
      id: stg.id,
      name: stg.name,
      colorCode: stg.colorCode || '#4f46e5',
      stageType: stg.stageType || inferStageType(stg.name, index),
    });
  };

  const handleSaveStageModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = stageModal.name.trim();
    if (!trimmed) {
      showToast('error', 'Stage name is required.');
      return;
    }
    if (stageModal.isEditing && stageModal.index !== undefined) {
      setStages(prev => prev.map((s, i) => i === stageModal.index ? {
        ...s,
        name: trimmed,
        colorCode: stageModal.colorCode,
        stageType: stageModal.stageType,
      } : s));
      showToast('success', `Stage "${trimmed}" updated.`);
    } else {
      setStages(prev => [
        ...prev,
        {
          name: trimmed,
          colorCode: stageModal.colorCode,
          stageType: stageModal.stageType,
          order: prev.length,
        }
      ]);
      showToast('success', `Stage "${trimmed}" added.`);
    }
    setStageModal(prev => ({ ...prev, isOpen: false }));
  };

  const moveStageUp = (index: number) => {
    if (index === 0) return;
    setStages(prev => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy.map((s, i) => ({ ...s, order: i }));
    });
  };

  const moveStageDown = (index: number) => {
    if (index >= stages.length - 1) return;
    setStages(prev => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy.map((s, i) => ({ ...s, order: i }));
    });
  };

  const removeStage = (index: number) => {
    const stg = stages[index];
    if (!confirm(`Delete stage "${stg.name}"? Leads in this stage may need to be updated.`)) return;
    setStages(prev => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, order: i })));
    showToast('success', `Stage "${stg.name}" removed.`);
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
          onClick={() => setActiveTab('pipeline')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'pipeline'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <GitMerge className="w-3.5 h-3.5 text-blue-600" />
          Pipeline Stages
          <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[10px] font-bold ml-1">
            {stages.length}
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
                {filteredActiveUsers.map((user) => (
                  <div key={user.id} className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 px-2 rounded-md transition-colors">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs bg-indigo-100 text-indigo-800 border border-indigo-200">
                        {user.firstName?.[0]}{user.lastName?.[0]}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          {user.firstName} {user.lastName}
                          <span className="px-1.5 py-0.2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold">
                            Active
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          {user.email} &bull; {typeof user.employee?.designation === 'object' ? user.employee?.designation?.name : (user.employee?.designation || 'Portal User')}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleAccess(user.id, true)}
                      disabled={togglingUserId === user.id}
                      className="px-3 py-1 rounded-md text-xs font-semibold border transition-all flex items-center gap-1 bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                    >
                      {togglingUserId === user.id ? (
                        <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        'Revoke Access'
                      )}
                    </button>
                  </div>
                ))}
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

      {/* ─── TAB 3: Pipeline Stages ─── */}
      {activeTab === 'pipeline' && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <GitMerge className="w-4 h-4 text-blue-600" />
                Pipeline Deal Stages
              </h2>
              <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold">
                {stages.length} Stages Configured
              </span>
            </div>

            <button
              onClick={openAddStageModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Add Stage
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* Visual Stage Progress Preview */}
            <div className="bg-slate-50/80 p-3.5 rounded-lg border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between mb-2.5">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pipeline Flow Preview</p>
                <span className="text-[11px] text-slate-400">Leads transition through these sequential steps</span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {stages.map((stg, i) => {
                  const typeObj = STAGE_TYPES.find(t => t.key === (stg.stageType || inferStageType(stg.name, i)));
                  return (
                    <div key={i} className="flex items-center gap-1.5 shrink-0">
                      <span 
                        className="px-2.5 py-1 text-xs font-bold text-white rounded-md flex items-center gap-1.5 shadow-2xs"
                        style={{ backgroundColor: stg.colorCode || '#4f46e5' }}
                      >
                        <span className="opacity-80 text-[10px]">{i + 1}.</span>
                        <span>{stg.name || 'Unnamed'}</span>
                        {typeObj?.key === 'WON' && <Trophy className="w-3 h-3 ml-0.5" />}
                        {typeObj?.key === 'LOST' && <X className="w-3 h-3 ml-0.5" />}
                      </span>
                      {i < stages.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Stage List Cards */}
            {stages.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                  <GitMerge className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">No Pipeline Stages Defined</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                  Create pipeline stages to manage your sales deals from inbound enquiry to closing.
                </p>
                <button
                  onClick={openAddStageModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Stage
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {stages.map((stage, index) => {
                  const typeObj = STAGE_TYPES.find(t => t.key === (stage.stageType || inferStageType(stage.name, index))) || STAGE_TYPES[1];
                  return (
                    <div
                      key={stage.id || index}
                      className="p-2.5 bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3 transition-colors shadow-2xs"
                    >
                      {/* Left: Reorder & Numbering & Details */}
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="flex items-center flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveStageUp(index)}
                            disabled={index === 0}
                            className="p-0.5 text-slate-400 hover:text-slate-900 disabled:opacity-20 disabled:hover:text-slate-400 transition-colors"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveStageDown(index)}
                            disabled={index === stages.length - 1}
                            className="p-0.5 text-slate-400 hover:text-slate-900 disabled:opacity-20 disabled:hover:text-slate-400 transition-colors"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>

                        <div 
                          className="w-7 h-7 rounded-md flex items-center justify-center font-bold text-xs text-white shadow-2xs shrink-0"
                          style={{ backgroundColor: stage.colorCode || '#4f46e5' }}
                        >
                          {index + 1}
                        </div>

                        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {stage.name}
                          </span>

                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${typeObj.badgeCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${typeObj.dotCls}`} />
                            {typeObj.label}
                            {typeObj.key === 'WON' && <Trophy className="w-2.5 h-2.5 ml-0.5" />}
                            {typeObj.key === 'LOST' && <X className="w-2.5 h-2.5 ml-0.5" />}
                          </span>
                        </div>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditStageModal(index)}
                          className="px-2.5 py-1 bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 hover:text-slate-900 rounded-md text-xs font-medium transition-colors shadow-2xs inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-3 h-3 text-slate-600" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => removeStage(index)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Delete Stage"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* ─── TAB 4: General & Quotation Settings ─── */}
      {activeTab === 'general' && (
        <div className="space-y-6">
          {/* Company Profile (Invoice Header) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Building className="w-4 h-4 text-emerald-600" />
                Company Profile & Proforma Invoice Header
              </h2>
              <span className="text-[11px] text-slate-500 font-medium">Used in Quotation / Proforma Invoice Header</span>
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

      {/* Add / Edit Stage Modal */}
      {stageModal.isOpen && (
        <Modal
          isOpen={stageModal.isOpen}
          onClose={() => setStageModal(prev => ({ ...prev, isOpen: false }))}
          title={stageModal.isEditing ? "Edit Pipeline Stage" : "Add Pipeline Stage"}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveStageModal} className="space-y-4">
            <div>
              <label className={LABEL_CLS}>Stage Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Initial Consultation, Feasibility Study, Won..."
                value={stageModal.name}
                onChange={(e) => setStageModal(prev => ({ ...prev, name: e.target.value }))}
                className={INPUT_CLS}
                autoFocus
              />
            </div>

            {/* Stage Nature / Type Selection */}
            <div>
              <label className={LABEL_CLS}>Stage Role & Workflow Nature *</label>
              <p className="text-[11px] text-slate-500 mb-2">
                Defines how the Sales CRM treats deals in this step for auto-status and metrics.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {STAGE_TYPES.map((t) => {
                  const isSelected = stageModal.stageType === t.key;
                  return (
                    <div
                      key={t.key}
                      onClick={() => setStageModal(prev => ({ ...prev, stageType: t.key }))}
                      className={`p-2.5 rounded-lg border cursor-pointer transition-all ${
                        isSelected 
                          ? 'border-slate-900 bg-slate-50/90 ring-1 ring-slate-900' 
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${t.badgeCls}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${t.dotCls}`} />
                          {t.label}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-slate-900" />}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-tight">
                        {t.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Color Swatches & Picker */}
            <div>
              <label className={LABEL_CLS}>Stage Color</label>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setStageModal(prev => ({ ...prev, colorCode: swatch }))}
                    className={`w-6 h-6 rounded-md border transition-all flex items-center justify-center ${
                      stageModal.colorCode === swatch 
                        ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' 
                        : 'border-slate-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch }}
                  >
                    {stageModal.colorCode === swatch && <Check className="w-3 h-3 text-white" />}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={stageModal.colorCode}
                  onChange={(e) => setStageModal(prev => ({ ...prev, colorCode: e.target.value }))}
                  className="w-8 h-8 rounded border border-slate-300 cursor-pointer p-0.5 bg-white"
                  title="Pick custom color"
                />
                <input
                  type="text"
                  value={stageModal.colorCode}
                  onChange={(e) => setStageModal(prev => ({ ...prev, colorCode: e.target.value }))}
                  className="w-24 px-2 py-1 text-xs border border-slate-300 rounded font-mono uppercase bg-white text-slate-900"
                />
                <span className="text-[11px] text-slate-400">Custom hex code</span>
              </div>
            </div>

            {/* Live Preview */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Live Preview</p>
              <div className="flex items-center gap-2">
                <span 
                  className="px-2.5 py-1 text-xs font-bold text-white rounded-md shadow-2xs inline-flex items-center gap-1.5"
                  style={{ backgroundColor: stageModal.colorCode }}
                >
                  <span>{stageModal.name || 'Stage Preview'}</span>
                  {stageModal.stageType === 'WON' && <Trophy className="w-3 h-3" />}
                  {stageModal.stageType === 'LOST' && <X className="w-3 h-3" />}
                </span>
                <span className="text-[11px] text-slate-500">
                  Status treated as: <strong>{stageModal.stageType === 'WON' ? 'WON' : stageModal.stageType === 'LOST' ? 'LOST' : 'OPEN'}</strong>
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStageModal(prev => ({ ...prev, isOpen: false }))}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors shadow-xs"
              >
                {stageModal.isEditing ? 'Save Changes' : 'Create Stage'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
