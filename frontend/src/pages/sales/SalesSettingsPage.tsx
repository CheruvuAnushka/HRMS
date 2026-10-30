import { useState, useEffect, useMemo } from 'react';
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
  MapPin,
  ChevronDown,
  ChevronRight,
  Layers,
  Network,
  ArrowUp,
  ArrowDown,
  AlertTriangle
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

type SettingsTab = 'access' | 'roles' | 'territory' | 'zones' | 'categories' | 'general' | 'catalogCategories';

export interface CrmZoneItem {
  id: string;
  name: string;
  state: string;
  districts: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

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

  // Territory Enhanced SubTabs State
  const [territorySubTab, setTerritorySubTab] = useState<'matrix' | 'tree' | 'assignments'>('matrix');
  const [matrixStateSearch, setMatrixStateSearch] = useState<string>('');
  const [treeSearch, setTreeSearch] = useState<string>('');
  const [treeRoleFilter, setTreeRoleFilter] = useState<string>('ALL');
  const [collapsedTreeNodes, setCollapsedTreeNodes] = useState<Record<string, boolean>>({});
  const [territoryAssignmentSearch, setTerritoryAssignmentSearch] = useState<string>('');

  // CRM Role Modal State
  const [crmRoleModalUser, setCrmRoleModalUser] = useState<any | null>(null);
  const [selectedCrmRole, setSelectedCrmRole] = useState<string>('');
  const [selectedReportsToId, setSelectedReportsToId] = useState<string>('');
  const [savingCrmRole, setSavingCrmRole] = useState(false);

  // CRM Dynamic Roles State
  const [crmRoles, setCrmRoles] = useState<any[]>([]);
  const [loadingCrmRoles, setLoadingCrmRoles] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<any | null>(null);
  const [roleForm, setRoleForm] = useState({
    name: '',
    code: '',
    level: 1,
    description: '',
    isActive: true,
  });
  const [savingRole, setSavingRole] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);

  // CRM Zones State
  const [zones, setZones] = useState<CrmZoneItem[]>([]);
  const [loadingZones, setLoadingZones] = useState(false);
  const [zoneStateFilter, setZoneStateFilter] = useState('');
  const [zoneSearch, setZoneSearch] = useState('');
  const [showZoneModal, setShowZoneModal] = useState(false);
  const [editingZone, setEditingZone] = useState<CrmZoneItem | null>(null);
  const [zoneForm, setZoneForm] = useState<{
    name: string;
    state: string;
    districts: string[];
  }>({
    name: '',
    state: 'Rajasthan',
    districts: []
  });
  const [customDistrictInput, setCustomDistrictInput] = useState('');
  const [savingZone, setSavingZone] = useState(false);
  const [deletingZoneId, setDeletingZoneId] = useState<string | null>(null);

  useEffect(() => { 
    fetchConfig(); 
    fetchTeamUsers();
    fetchCatalogCategories();
    fetchTerritories();
    fetchCrmRoles();
    fetchZones();
  }, []);

  const fetchCrmRoles = async () => {
    try {
      setLoadingCrmRoles(true);
      const res = await api.get('/sales/roles');
      setCrmRoles(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      console.error('Failed to fetch CRM roles:', err);
    } finally {
      setLoadingCrmRoles(false);
    }
  };

  const handleOpenCreateRole = () => {
    setEditingRole(null);
    const nextLevel = crmRoles.length > 0 ? Math.max(...crmRoles.map(r => r.level || 0)) + 1 : 1;
    setRoleForm({
      name: '',
      code: '',
      level: nextLevel,
      description: '',
      isActive: true,
    });
    setShowRoleModal(true);
  };

  const handleOpenEditRole = (role: any) => {
    setEditingRole(role);
    setRoleForm({
      name: role.name || '',
      code: role.code || '',
      level: role.level || 1,
      description: role.description || '',
      isActive: role.isActive ?? true,
    });
    setShowRoleModal(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleForm.name.trim()) {
      showToast('error', 'Role name is required');
      return;
    }
    setSavingRole(true);
    try {
      if (editingRole) {
        await api.put(`/sales/roles/${editingRole.id}`, {
          name: roleForm.name,
          code: roleForm.code,
          level: Number(roleForm.level),
          description: roleForm.description,
          isActive: roleForm.isActive,
        });
        showToast('success', `CRM Role "${roleForm.name}" updated successfully`);
      } else {
        await api.post('/sales/roles', {
          name: roleForm.name,
          code: roleForm.code,
          level: Number(roleForm.level),
          description: roleForm.description,
        });
        showToast('success', `CRM Role "${roleForm.name}" created successfully`);
      }
      setShowRoleModal(false);
      await fetchCrmRoles();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to save CRM role');
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (role: any) => {
    if (role.isSystem) {
      showToast('error', 'System base CRM roles cannot be deleted');
      return;
    }
    if (role.userCount > 0) {
      showToast('error', `Cannot delete "${role.name}" because ${role.userCount} active users are currently assigned to it.`);
      return;
    }
    if (!window.confirm(`Are you sure you want to delete the CRM role "${role.name}" (${role.code})?`)) {
      return;
    }
    setDeletingRoleId(role.id);
    try {
      await api.delete(`/sales/roles/${role.id}`);
      showToast('success', `Role "${role.name}" deleted successfully`);
      await fetchCrmRoles();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to delete CRM role');
    } finally {
      setDeletingRoleId(null);
    }
  };

  const handleMoveRole = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= crmRoles.length) return;

    const newRoles = [...crmRoles];
    const temp = newRoles[index];
    newRoles[index] = newRoles[targetIndex];
    newRoles[targetIndex] = temp;

    // Immediately update local UI
    setCrmRoles(newRoles.map((r, i) => ({ ...r, level: i + 1 })));

    try {
      const res = await api.put('/sales/roles/reorder', {
        roleIds: newRoles.map(r => r.id)
      });
      if (Array.isArray(res.data)) {
        setCrmRoles(res.data);
      }
      showToast('success', 'Hierarchy ladder reordered successfully');
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to reorder roles');
      await fetchCrmRoles();
    }
  };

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

  const fetchZones = async () => {
    try {
      setLoadingZones(true);
      const res = await api.get('/sales/zones');
      setZones(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      console.error('Failed to load CRM zones', err);
    } finally {
      setLoadingZones(false);
    }
  };

  const handleOpenCreateZone = () => {
    setEditingZone(null);
    setZoneForm({
      name: '',
      state: 'Rajasthan',
      districts: []
    });
    setCustomDistrictInput('');
    setShowZoneModal(true);
  };

  const handleOpenEditZone = (zone: CrmZoneItem) => {
    setEditingZone(zone);
    setZoneForm({
      name: zone.name,
      state: zone.state,
      districts: [...zone.districts]
    });
    setCustomDistrictInput('');
    setShowZoneModal(true);
  };

  const handleToggleDistrictInZone = (dist: string) => {
    setZoneForm((prev) => {
      const exists = prev.districts.some((d) => d.toLowerCase() === dist.toLowerCase());
      if (exists) {
        return {
          ...prev,
          districts: prev.districts.filter((d) => d.toLowerCase() !== dist.toLowerCase())
        };
      } else {
        return {
          ...prev,
          districts: [...prev.districts, dist].sort()
        };
      }
    });
  };

  const handleAddCustomDistrict = () => {
    const trimmed = customDistrictInput.trim();
    if (!trimmed) return;
    setZoneForm((prev) => {
      const exists = prev.districts.some((d) => d.toLowerCase() === trimmed.toLowerCase());
      if (exists) return prev;
      return {
        ...prev,
        districts: [...prev.districts, trimmed].sort()
      };
    });
    setCustomDistrictInput('');
  };

  const handleSaveZone = async () => {
    if (!zoneForm.name.trim()) {
      showToast('error', 'Please enter a zone name.');
      return;
    }
    if (!zoneForm.state.trim()) {
      showToast('error', 'Please choose a state.');
      return;
    }
    if (zoneForm.districts.length === 0) {
      showToast('error', 'Please select at least one district for this zone.');
      return;
    }

    setSavingZone(true);
    try {
      if (editingZone) {
        await api.put(`/sales/zones/${editingZone.id}`, zoneForm);
        showToast('success', `Zone "${zoneForm.name}" updated successfully.`);
      } else {
        await api.post('/sales/zones', zoneForm);
        showToast('success', `Zone "${zoneForm.name}" created successfully.`);
      }
      setShowZoneModal(false);
      fetchZones();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to save zone.');
    } finally {
      setSavingZone(false);
    }
  };

  const handleDeleteZone = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete zone "${name}"? This zone will be removed from overview grouping.`)) {
      return;
    }
    setDeletingZoneId(id);
    try {
      await api.delete(`/sales/zones/${id}`);
      showToast('success', `Zone "${name}" deleted successfully.`);
      fetchZones();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Failed to delete zone.');
    } finally {
      setDeletingZoneId(null);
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

  // Build state coverage matrix by combining INDIAN_STATES and territories
  const territoryCoverageMatrix = useMemo(() => {
    const territoryStates = new Set<string>();
    territories.forEach(t => { if (t.state) territoryStates.add(t.state); });

    const activeStatesList = Array.from(territoryStates);
    const remainingStates = INDIAN_STATES.map(s => s.name).filter(s => !territoryStates.has(s));
    const allStatesCombined = [...activeStatesList, ...remainingStates];

    const matrix = allStatesCombined.map(stateName => {
      const stateTerritories = territories.filter(t => t.state?.toLowerCase() === stateName.toLowerCase());
      
      const gmTerritory = stateTerritories.find(t => !t.district || t.user?.crmRole === 'GM');
      const stateGm = gmTerritory ? gmTerritory.user : null;

      const districtAssignments = stateTerritories.filter(t => Boolean(t.district));
      
      const allDistrictsOfState = getDistrictsForState(stateName);
      const coveredDistrictNames = new Set(districtAssignments.map(d => d.district?.toLowerCase()));
      const unassignedDistricts = allDistrictsOfState.filter(d => !coveredDistrictNames.has(d.toLowerCase()));

      const hasFullCoverage = Boolean(gmTerritory && !gmTerritory.district);
      const isPartiallyCovered = districtAssignments.length > 0;
      const isUncovered = !stateGm && districtAssignments.length === 0;

      return {
        state: stateName,
        stateGm,
        gmTerritory,
        districtAssignments,
        allDistrictsCount: allDistrictsOfState.length,
        coveredDistrictsCount: hasFullCoverage ? allDistrictsOfState.length : districtAssignments.length,
        unassignedDistricts,
        hasFullCoverage,
        isPartiallyCovered,
        isUncovered
      };
    });

    if (matrixStateSearch.trim()) {
      const q = matrixStateSearch.toLowerCase();
      return matrix.filter(m => 
        m.state.toLowerCase().includes(q) ||
        (m.stateGm && `${m.stateGm.firstName} ${m.stateGm.lastName}`.toLowerCase().includes(q)) ||
        m.districtAssignments.some(d => d.district?.toLowerCase().includes(q) || (d.user && `${d.user.firstName} ${d.user.lastName}`.toLowerCase().includes(q)))
      );
    }

    return matrix;
  }, [territories, matrixStateSearch]);

  // Group filtered zones by State for organized card views
  const filteredZonesGroupedByState = useMemo(() => {
    let list = zones;
    if (zoneStateFilter) {
      list = list.filter((z) => z.state.toLowerCase() === zoneStateFilter.toLowerCase());
    }
    if (zoneSearch.trim()) {
      const q = zoneSearch.trim().toLowerCase();
      list = list.filter(
        (z) =>
          z.name.toLowerCase().includes(q) ||
          z.state.toLowerCase().includes(q) ||
          z.districts.some((d) => d.toLowerCase().includes(q))
      );
    }

    const stateMap = new Map<string, CrmZoneItem[]>();
    for (const z of list) {
      const st = z.state || 'Other';
      if (!stateMap.has(st)) {
        stateMap.set(st, []);
      }
      stateMap.get(st)!.push(z);
    }

    return Array.from(stateMap.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [zones, zoneStateFilter, zoneSearch]);

  // Group sales team members into a 6-tier hierarchical tree
  const hierarchyTreeData = useMemo(() => {
    const salesUsers = allUsers.filter(u => u.isSalesUser || u.crmRole);

    const reporteesMap = new Map<string, any[]>();
    salesUsers.forEach(u => {
      const parentId = u.crmReportsToId || u.reportsToId || 'ROOT';
      if (!reporteesMap.has(parentId)) {
        reporteesMap.set(parentId, []);
      }
      reporteesMap.get(parentId)!.push(u);
    });

    const roots = salesUsers.filter(u => {
      const managerId = u.crmReportsToId || u.reportsToId;
      return !managerId || !salesUsers.some(other => other.id === managerId) || u.crmRole === 'GM';
    });

    const buildNode = (user: any): any => {
      const children = (reporteesMap.get(user.id) || []).filter(c => c.id !== user.id);
      return {
        ...user,
        reportees: children.map(buildNode)
      };
    };

    return roots.map(buildNode);
  }, [allUsers]);

  // Counts of staff in each 6-tier hierarchy role
  const tierCounts = useMemo(() => {
    const salesUsers = allUsers.filter(u => u.isSalesUser || u.crmRole);
    return {
      total: salesUsers.length,
      gm: salesUsers.filter(u => u.crmRole === 'GM').length,
      rm: salesUsers.filter(u => u.crmRole === 'RM').length,
      sm: salesUsers.filter(u => u.crmRole === 'SM').length,
      coordinator: salesUsers.filter(u => u.crmRole === 'COORDINATOR').length,
      asm: salesUsers.filter(u => u.crmRole === 'ASM').length,
      executive: salesUsers.filter(u => !u.crmRole || u.crmRole === 'EXECUTIVE').length,
    };
  }, [allUsers]);

  // Filtered territory assignments table
  const filteredTerritoryAssignments = useMemo(() => {
    if (!territoryAssignmentSearch.trim()) return territories;
    const q = territoryAssignmentSearch.toLowerCase();
    return territories.filter(t => 
      (t.user && `${t.user.firstName} ${t.user.lastName}`.toLowerCase().includes(q)) ||
      (t.state && t.state.toLowerCase().includes(q)) ||
      (t.district && t.district.toLowerCase().includes(q)) ||
      (t.user?.crmRole && t.user.crmRole.toLowerCase().includes(q))
    );
  }, [territories, territoryAssignmentSearch]);

  // Tree collapse/expand helpers
  const handleToggleNode = (nodeId: string) => {
    setCollapsedTreeNodes(prev => ({
      ...prev,
      [nodeId]: !prev[nodeId]
    }));
  };

  const handleExpandAllNodes = () => {
    setCollapsedTreeNodes({});
  };

  const handleCollapseAllNodes = () => {
    const allNodeIds: Record<string, boolean> = {};
    const collectIds = (nodes: any[]) => {
      nodes.forEach(n => {
        if (n.reportees && n.reportees.length > 0) {
          allNodeIds[n.id] = true;
          collectIds(n.reportees);
        }
      });
    };
    collectIds(hierarchyTreeData);
    setCollapsedTreeNodes(allNodeIds);
  };

  const nodeMatchesFilter = (node: any): boolean => {
    const q = treeSearch.trim().toLowerCase();
    const nameMatch = !q || 
      `${node.firstName} ${node.lastName}`.toLowerCase().includes(q) ||
      node.email?.toLowerCase().includes(q);
    const roleMatch = treeRoleFilter === 'ALL' || (node.crmRole || 'EXECUTIVE') === treeRoleFilter;
    const directMatch = nameMatch && roleMatch;
    const childMatch = node.reportees?.some((c: any) => nodeMatchesFilter(c));
    return directMatch || Boolean(childMatch);
  };

  const getRoleBadgeClass = (role?: string) => {
    switch (role) {
      case 'GM': return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'RM': return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'SM': return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'COORDINATOR': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'ASM': return 'bg-blue-50 text-blue-700 border-blue-200';
      default: return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getRoleRingClass = (role?: string) => {
    switch (role) {
      case 'GM': return 'border-indigo-500 bg-indigo-50 text-indigo-700';
      case 'RM': return 'border-purple-500 bg-purple-50 text-purple-700';
      case 'SM': return 'border-teal-500 bg-teal-50 text-teal-700';
      case 'COORDINATOR': return 'border-amber-500 bg-amber-50 text-amber-700';
      case 'ASM': return 'border-blue-500 bg-blue-50 text-blue-700';
      default: return 'border-slate-400 bg-slate-50 text-slate-700';
    }
  };

  const renderHierarchyNode = (node: any, depth = 0): React.ReactNode => {
    if (!nodeMatchesFilter(node)) return null;

    const isCollapsed = Boolean(collapsedTreeNodes[node.id]);
    const hasChildren = node.reportees && node.reportees.length > 0;
    const nodeTerritories = territories.filter(t => t.userId === node.id);
    const role = node.crmRole || 'EXECUTIVE';

    return (
      <div key={node.id} className="relative">
        <div className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-xs group">
          {/* Chevron expand/collapse */}
          <div className="pt-0.5">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => handleToggleNode(node.id)}
                className="w-5 h-5 flex items-center justify-center rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                title={isCollapsed ? 'Expand reportees' : 'Collapse reportees'}
              >
                {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            ) : (
              <div className="w-5 h-5 flex items-center justify-center text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
              </div>
            )}
          </div>

          {/* Avatar Ring */}
          <div className={`w-9 h-9 rounded-full border-2 flex items-center justify-center text-xs font-bold shrink-0 ${getRoleRingClass(role)}`}>
            {node.firstName?.[0] || 'U'}{node.lastName?.[0] || ''}
          </div>

          {/* User Details */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-xs text-slate-900">
                {node.firstName} {node.lastName}
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${getRoleBadgeClass(role)}`}>
                {role}
              </span>
              {node.crmReportsTo && (
                <span className="text-[11px] text-slate-400">
                  reports to <strong className="text-slate-600">{node.crmReportsTo.firstName} {node.crmReportsTo.lastName}</strong>
                </span>
              )}
            </div>

            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{node.email}</span>
              {node.phone && <span>• {node.phone}</span>}
              {hasChildren && (
                <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                  {node.reportees.length} direct {node.reportees.length === 1 ? 'reportee' : 'reportees'}
                </span>
              )}
            </div>

            {/* Territory assignments tags */}
            {nodeTerritories.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Territory:</span>
                {nodeTerritories.map(t => (
                  <span
                    key={t.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200"
                  >
                    <MapPin className="w-2.5 h-2.5" />
                    {t.state}{t.district ? ` (${t.district})` : ' [All Districts]'}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Action button */}
          <button
            type="button"
            onClick={() => handleOpenCrmRoleModal(node)}
            className="px-2.5 py-1 rounded text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
            title="Edit CRM Role or Manager"
          >
            <Edit2 className="w-3 h-3 text-slate-500" />
            <span className="hidden sm:inline">Edit Role</span>
          </button>
        </div>

        {/* Children reportees tree branch */}
        {hasChildren && !isCollapsed && (
          <div className="pl-6 border-l-2 border-slate-200 ml-5 mt-2 space-y-2">
            {node.reportees.map((child: any) => renderHierarchyNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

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
          onClick={() => { setActiveTab('roles'); fetchCrmRoles(); }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'roles'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Network className="w-3.5 h-3.5 text-indigo-600" />
          CRM Roles & Hierarchy
          <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md text-[10px] font-bold ml-1">
            {crmRoles.length}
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
          onClick={() => { setActiveTab('zones'); fetchZones(); }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
            activeTab === 'zones'
              ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-indigo-600" />
          Zones Management
          <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md text-[10px] font-bold ml-1">
            {zones.length}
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
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : user.crmRole === 'RM'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : user.crmRole === 'SM'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : user.crmRole === 'COORDINATOR'
                                  ? 'bg-teal-50 text-teal-700 border-teal-200'
                                  : user.crmRole === 'ASM'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : user.crmRole === 'EXECUTIVE'
                                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                                  : user.crmRole
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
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

      {/* ─── TAB: CRM Roles & Hierarchy Ladder ─── */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          {/* Header Card */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <Network className="w-4 h-4 text-indigo-600" />
                CRM Roles & Organizational Hierarchy Ladder
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage custom sales CRM roles, adjust hierarchy rank (Level 1 apex state leaders down to field executives), and control reporting lines.
              </p>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenCreateRole}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs whitespace-nowrap self-start sm:self-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create CRM Role
              </button>
            )}
          </div>

          {/* Hierarchy Guide Callout */}
          <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-lg p-3.5 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-indigo-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-indigo-950 space-y-1">
              <span className="font-bold block">How CRM Hierarchy Works:</span>
              <p className="text-[11px] text-indigo-900 leading-relaxed">
                Roles are ordered from <strong>highest authority (Level 1)</strong> to <strong>ground reps (highest level number)</strong>. 
                Managers can assign dealers and meetings to subordinates strictly below their level or downline in their reporting tree (<code className="bg-indigo-100 px-1 rounded">crmReportsToId</code>).
                Use the <strong>Up (↑)</strong> and <strong>Down (↓)</strong> buttons to shift rank levels without manual renumbering.
              </p>
            </div>
          </div>

          {/* Roles Hierarchy List */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Hierarchy Ladder
                </span>
                <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded-md text-[11px] font-bold">
                  {crmRoles.length} Roles Defined
                </span>
              </div>
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                Top rank on top &bull; Use arrows to reorder
              </span>
            </div>

            {loadingCrmRoles ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                Loading CRM roles...
              </div>
            ) : crmRoles.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <Network className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <h3 className="text-xs font-bold text-slate-900">No CRM roles configured</h3>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto mt-1 mb-3">
                  Click below to initialize the standard 6-tier sales hierarchy.
                </p>
                <button
                  type="button"
                  onClick={fetchCrmRoles}
                  className="px-3 py-1.5 bg-indigo-600 text-white rounded-md text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                >
                  Seed Default Roles
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {crmRoles.map((role, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === crmRoles.length - 1;

                  return (
                    <div 
                      key={role.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        {/* Rank Badge */}
                        <div className={`w-9 h-9 rounded-xl flex flex-col items-center justify-center flex-shrink-0 font-bold border shadow-2xs ${
                          role.level === 1
                            ? 'bg-purple-100 text-purple-900 border-purple-300'
                            : role.level === 2
                            ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                            : role.level === 3
                            ? 'bg-blue-100 text-blue-900 border-blue-300'
                            : role.level === 4
                            ? 'bg-teal-100 text-teal-900 border-teal-300'
                            : role.level === 5
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-slate-100 text-slate-900 border-slate-300'
                        }`}>
                          <span className="text-[10px] leading-none uppercase font-semibold text-slate-500">Lvl</span>
                          <span className="text-xs leading-none font-extrabold">{role.level}</span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">{role.name}</span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-slate-100 text-slate-800 border-slate-300">
                              [{role.code}]
                            </span>
                            {role.isSystem ? (
                              <span className="px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-semibold">
                                System Base
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-semibold">
                                Custom Role
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[10px] font-semibold">
                              👥 {role.userCount || 0} Member{role.userCount === 1 ? '' : 's'}
                            </span>
                            {!role.isActive && (
                              <span className="px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[10px] font-semibold">
                                Inactive
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {role.description || 'No description provided.'}
                          </p>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                          {/* Move Up */}
                          <button
                            type="button"
                            onClick={() => handleMoveRole(idx, 'up')}
                            disabled={isFirst}
                            title="Move Up (Increase Rank)"
                            className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ArrowUp size={13} />
                          </button>

                          {/* Move Down */}
                          <button
                            type="button"
                            onClick={() => handleMoveRole(idx, 'down')}
                            disabled={isLast}
                            title="Move Down (Decrease Rank)"
                            className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ArrowDown size={13} />
                          </button>

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditRole(role)}
                            title="Edit Role Details"
                            className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Edit2 size={13} />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => handleDeleteRole(role)}
                            disabled={role.isSystem || role.userCount > 0 || deletingRoleId === role.id}
                            title={
                              role.isSystem
                                ? 'System roles cannot be deleted'
                                : role.userCount > 0
                                ? `Cannot delete: ${role.userCount} users assigned`
                                : 'Delete Role'
                            }
                            className="p-1.5 rounded-md border border-rose-200 hover:bg-rose-50 text-rose-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {deletingRoleId === role.id ? (
                              <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <Trash2 size={13} />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 2: Territory & Hierarchy Handover Suite ─── */}
      {activeTab === 'territory' && (
        <div className="space-y-4">
          {/* Territory Section Header & SubTab Switcher */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-600" />
                  Territory Coverage & 6-Tier Hierarchy Suite
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  State-to-district territory delegation, gap analysis, and interactive 6-tier reporting tree (GM → RM → SM → Coordinator → ASM → Executive).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    onClick={() => setTerritorySubTab('matrix')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      territorySubTab === 'matrix'
                        ? 'bg-white text-blue-700 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Coverage Matrix
                  </button>
                  <button
                    onClick={() => setTerritorySubTab('tree')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      territorySubTab === 'tree'
                        ? 'bg-white text-indigo-700 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Network className="w-3.5 h-3.5" />
                    Org Hierarchy Tree
                  </button>
                  <button
                    onClick={() => setTerritorySubTab('assignments')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                      territorySubTab === 'assignments'
                        ? 'bg-white text-emerald-700 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Handover Log ({territories.length})
                  </button>
                </div>

                <button
                  onClick={() => {
                    setTerritoryForm({ userId: '', state: '', district: '', pincode: '', area: '' });
                    setShowTerritoryModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Territory
                </button>
              </div>
            </div>
          </div>

          {/* ─── SUBVIEW 1: Territory Coverage Matrix & Gap Analysis ─── */}
          {territorySubTab === 'matrix' && (
            <div className="space-y-4">
              {/* Summary KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">States Covered</span>
                  <div className="text-xl font-bold text-slate-900 mt-1">
                    {territoryCoverageMatrix.filter(m => !m.isUncovered).length}{' '}
                    <span className="text-xs font-normal text-slate-400">/ {INDIAN_STATES.length} States</span>
                  </div>
                  <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                    {Math.round((territoryCoverageMatrix.filter(m => !m.isUncovered).length / INDIAN_STATES.length) * 100)}% Geographical Reach
                  </span>
                </div>

                <div className="p-3.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">State GMs Assigned</span>
                  <div className="text-xl font-bold text-indigo-700 mt-1">
                    {territoryCoverageMatrix.filter(m => Boolean(m.stateGm)).length}
                  </div>
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    General Managers managing states
                  </span>
                </div>

                <div className="p-3.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Districts Delegated</span>
                  <div className="text-xl font-bold text-blue-700 mt-1">
                    {territories.filter(t => Boolean(t.district)).length}
                  </div>
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    Direct RM / SM / Coord / ASM assignments
                  </span>
                </div>

                <div className="p-3.5 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Uncovered Territory Gaps</span>
                  <div className="text-xl font-bold text-rose-600 mt-1">
                    {territoryCoverageMatrix.filter(m => m.isUncovered).length}
                  </div>
                  <span className="text-[10px] text-rose-600 font-medium block mt-0.5 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    States without any leader or GM
                  </span>
                </div>
              </div>

              {/* Search Bar */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter states, districts, or leaders..."
                    value={matrixStateSearch}
                    onChange={(e) => setMatrixStateSearch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  {matrixStateSearch && (
                    <button
                      onClick={() => setMatrixStateSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-500 font-medium self-end sm:self-auto">
                  Showing <strong>{territoryCoverageMatrix.length}</strong> States
                </div>
              </div>

              {/* State Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {territoryCoverageMatrix.map((m) => (
                  <div
                    key={m.state}
                    className={`bg-white rounded-lg border transition-all shadow-xs flex flex-col justify-between ${
                      m.hasFullCoverage
                        ? 'border-emerald-200/80 hover:border-emerald-300'
                        : m.isPartiallyCovered
                        ? 'border-blue-200/80 hover:border-blue-300'
                        : 'border-rose-200/80 hover:border-rose-300 bg-rose-50/20'
                    }`}
                  >
                    <div className="p-4 space-y-3">
                      {/* State Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-blue-600" />
                            {m.state}
                          </h3>
                          <span className="text-[11px] text-slate-400">
                            {m.allDistrictsCount} Total Districts
                          </span>
                        </div>

                        <div>
                          {m.hasFullCoverage ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Full State Handover
                            </span>
                          ) : m.isPartiallyCovered ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              {m.districtAssignments.length} Districts Assigned
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Unassigned Gap
                            </span>
                          )}
                        </div>
                      </div>

                      {/* State GM Section */}
                      <div className="rounded-md p-2.5 bg-slate-50 border border-slate-200/80">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                          General Manager (GM)
                        </span>
                        {m.stateGm ? (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                                {m.stateGm.firstName?.[0]}{m.stateGm.lastName?.[0]}
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-xs text-slate-900 truncate block">
                                  {m.stateGm.firstName} {m.stateGm.lastName}
                                </span>
                                <span className="text-[10px] text-slate-400 truncate block">
                                  {m.stateGm.email}
                                </span>
                              </div>
                            </div>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                              GM
                            </span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-amber-700 bg-amber-50/70 p-2 rounded border border-amber-200 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>No State GM appointed. Dealers fall back to Admin.</span>
                          </div>
                        )}
                      </div>

                      {/* District Assignments & Coverage Breakdown */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            District Handover & Delegations
                          </span>
                          <span className="text-[10px] text-slate-500 font-semibold">
                            {m.coveredDistrictsCount} / {m.allDistrictsCount} Covered
                          </span>
                        </div>

                        {m.districtAssignments.length > 0 ? (
                          <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-1">
                            {m.districtAssignments.map((d) => (
                              <span
                                key={d.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-800 border border-slate-200 group"
                              >
                                <strong>{d.district}</strong>: {d.user ? `${d.user.firstName} ${d.user.lastName}` : 'Assigned'}{' '}
                                {d.user?.crmRole && (
                                  <span className="text-[9px] font-bold text-indigo-600">[{d.user.crmRole}]</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTerritory(d.id)}
                                  className="text-slate-400 hover:text-rose-600 transition-colors ml-0.5"
                                  title="Revoke District Assignment"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : m.hasFullCoverage ? (
                          <div className="p-2 bg-emerald-50 border border-emerald-200 rounded text-[11px] text-emerald-800 font-medium">
                            ✓ All {m.allDistrictsCount} districts automatically flow under GM state handover.
                          </div>
                        ) : (
                          <div className="p-2 bg-slate-100/70 border border-dashed border-slate-300 rounded text-[11px] text-slate-500 text-center">
                            No district-level delegations recorded for {m.state}.
                          </div>
                        )}

                        {m.unassignedDistricts.length > 0 && !m.hasFullCoverage && (
                          <div className="mt-2 text-[10px] text-amber-700 bg-amber-50 p-1.5 rounded border border-amber-200">
                            <strong>{m.unassignedDistricts.length} Unassigned Districts:</strong>{' '}
                            {m.unassignedDistricts.slice(0, 5).join(', ')}
                            {m.unassignedDistricts.length > 5 ? ` +${m.unassignedDistricts.length - 5} more` : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card Action Footer */}
                    <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                      <span className="text-[10px] text-slate-500 font-medium">
                        {m.hasFullCoverage ? 'Full State Handover' : `${m.districtAssignments.length} delegated`}
                      </span>
                      <button
                        onClick={() => {
                          setTerritoryForm({ userId: '', state: m.state, district: '', pincode: '', area: '' });
                          setShowTerritoryModal(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-slate-500" />
                        Handover District
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ─── SUBVIEW 2: Interactive 6-Tier Hierarchy Tree ─── */}
          {territorySubTab === 'tree' && (
            <div className="space-y-4">
              {/* 6-Tier Role Distribution Bar */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-3.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                  6-Tier Sales Hierarchy Breakdown
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3 py-1.5 rounded-lg border bg-indigo-50 border-indigo-200 text-indigo-900 flex items-center gap-2">
                    <span className="font-bold text-xs">General Manager (GM):</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-200/70 text-indigo-900 font-extrabold text-xs">
                      {tierCounts.gm}
                    </span>
                  </div>

                  <div className="px-3 py-1.5 rounded-lg border bg-purple-50 border-purple-200 text-purple-900 flex items-center gap-2">
                    <span className="font-bold text-xs">Regional Manager (RM):</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-purple-200/70 text-purple-900 font-extrabold text-xs">
                      {tierCounts.rm}
                    </span>
                  </div>

                  <div className="px-3 py-1.5 rounded-lg border bg-teal-50 border-teal-200 text-teal-900 flex items-center gap-2">
                    <span className="font-bold text-xs">Sales Manager (SM):</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-teal-200/70 text-teal-900 font-extrabold text-xs">
                      {tierCounts.sm}
                    </span>
                  </div>

                  <div className="px-3 py-1.5 rounded-lg border bg-amber-50 border-amber-200 text-amber-900 flex items-center gap-2">
                    <span className="font-bold text-xs">Coordinator:</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-200/70 text-amber-900 font-extrabold text-xs">
                      {tierCounts.coordinator}
                    </span>
                  </div>

                  <div className="px-3 py-1.5 rounded-lg border bg-blue-50 border-blue-200 text-blue-900 flex items-center gap-2">
                    <span className="font-bold text-xs">Area Sales Mgr (ASM):</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-blue-200/70 text-blue-900 font-extrabold text-xs">
                      {tierCounts.asm}
                    </span>
                  </div>

                  <div className="px-3 py-1.5 rounded-lg border bg-slate-100 border-slate-200 text-slate-800 flex items-center gap-2">
                    <span className="font-bold text-xs">Sales Executive:</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-800 font-extrabold text-xs">
                      {tierCounts.executive}
                    </span>
                  </div>

                  <div className="ml-auto text-xs text-slate-500 font-semibold">
                    Total: <strong>{tierCounts.total}</strong> Team Members
                  </div>
                </div>
              </div>

              {/* Tree Controls Toolbar */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-3 flex flex-col md:flex-row items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search member by name or email..."
                      value={treeSearch}
                      onChange={(e) => setTreeSearch(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <select
                    value={treeRoleFilter}
                    onChange={(e) => setTreeRoleFilter(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="ALL">All CRM Roles</option>
                    <option value="GM">General Manager (GM)</option>
                    <option value="RM">Regional Manager (RM)</option>
                    <option value="SM">Sales Manager (SM)</option>
                    <option value="COORDINATOR">Coordinator</option>
                    <option value="ASM">Area Sales Manager (ASM)</option>
                    <option value="EXECUTIVE">Executive / Rep</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 self-end md:self-auto">
                  <button
                    onClick={handleExpandAllNodes}
                    className="px-2.5 py-1 rounded text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    Expand All
                  </button>
                  <button
                    onClick={handleCollapseAllNodes}
                    className="px-2.5 py-1 rounded text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    Collapse All
                  </button>
                </div>
              </div>

              {/* Tree Container */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-4 space-y-3">
                {hierarchyTreeData.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No active sales users configured in hierarchy.
                  </div>
                ) : (
                  hierarchyTreeData.map((rootNode) => renderHierarchyNode(rootNode, 0))
                )}
              </div>
            </div>
          )}

          {/* ─── SUBVIEW 3: Handover Assignments & Delegation Log ─── */}
          {territorySubTab === 'assignments' && (
            <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    Territory Handover Log & Assignments
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Searchable log of all active territory assignments with instant revoke capability.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search leader, state, district..."
                    value={territoryAssignmentSearch}
                    onChange={(e) => setTerritoryAssignmentSearch(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  {territoryAssignmentSearch && (
                    <button
                      onClick={() => setTerritoryAssignmentSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4">
                {loadingTerritories ? (
                  <div className="py-12 text-center text-xs text-slate-400">Loading territory assignments...</div>
                ) : filteredTerritoryAssignments.length === 0 ? (
                  <div className="py-12 px-4 text-center">
                    <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center mx-auto mb-3">
                      <MapPin className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mb-1">No Territory Handover Found</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                      {territoryAssignmentSearch ? 'No assignments match your search query.' : 'Assign entire states to General Managers (GM) or specific districts and pincodes.'}
                    </p>
                    <button
                      onClick={() => {
                        setTerritoryForm({ userId: '', state: '', district: '', pincode: '', area: '' });
                        setShowTerritoryModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white rounded-md text-xs font-semibold hover:bg-slate-800 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Assign Territory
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
                        {filteredTerritoryAssignments.map((t) => (
                          <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              <div>{t.user ? `${t.user.firstName} ${t.user.lastName}` : 'Unknown'}</div>
                              {t.user?.email && <div className="text-[10px] text-slate-400 font-normal">{t.user.email}</div>}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${getRoleBadgeClass(t.user?.crmRole)}`}>
                                {t.user?.crmRole || 'REP'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-800">
                              {t.state}
                            </td>
                            <td className="py-2.5 px-3">
                              {t.district ? (
                                <span className="font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                                  {t.district}
                                </span>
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
                                className="p-1 rounded text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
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
        </div>
      )}

      {/* ─── TAB: Zones Management (Grouping districts under states) ─── */}
      {activeTab === 'zones' && (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-slate-200 shadow-xs p-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  CRM Operational Zones & District Partitioning
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Group districts into operational zones within states. Used across the Overview Dashboard and Dealer territory tables for regional data visualization.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* State Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600">Filter State:</span>
                  <select
                    value={zoneStateFilter}
                    onChange={(e) => setZoneStateFilter(e.target.value)}
                    className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">All States ({zones.length} Zones)</option>
                    {Array.from(new Set(zones.map((z) => z.state))).sort().map((st) => (
                      <option key={st} value={st}>
                        {st} ({zones.filter((z) => z.state.toLowerCase() === st.toLowerCase()).length})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search zone or district..."
                    value={zoneSearch}
                    onChange={(e) => setZoneSearch(e.target.value)}
                    className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 w-44"
                  />
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenCreateZone}
                    className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Zone</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Zones List */}
          {loadingZones ? (
            <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-xs text-slate-500">
              Loading CRM zones...
            </div>
          ) : zones.length === 0 ? (
            <div className="bg-white rounded-lg border border-slate-200 p-8 text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <Layers className="w-5 h-5" />
              </div>
              <div className="text-xs font-bold text-slate-800">No CRM Zones Created Yet</div>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                Create operational zones to organize state districts (e.g., "Jaipur Metro Zone", "West UP Cluster") to visualize territory metrics zone-wise on the CRM Overview page.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleOpenCreateZone}
                  className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Zone</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredZonesGroupedByState.map(([stateName, stateZones]: [string, any[]]) => (
                <div key={stateName} className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-indigo-600" />
                      <span className="text-xs font-extrabold text-slate-900">{stateName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                        {stateZones.length} Zone{stateZones.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {stateZones.map((z: any) => (
                      <div
                        key={z.id}
                        className="p-3.5 rounded-xl border border-slate-200 hover:border-indigo-300 hover:shadow-xs transition-all bg-white flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-1.5">
                              <Layers className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                              <span className="text-xs font-bold text-slate-900">{z.name}</span>
                            </div>
                            {isAdmin && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditZone(z)}
                                  className="p-1 text-slate-400 hover:text-indigo-600 transition-colors rounded cursor-pointer"
                                  title="Edit Zone"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingZoneId === z.id}
                                  onClick={() => handleDeleteZone(z.id, z.name)}
                                  className="p-1 text-slate-400 hover:text-rose-600 transition-colors rounded cursor-pointer"
                                  title="Delete Zone"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mb-2">
                            <span>{z.districts.length} District{z.districts.length === 1 ? '' : 's'} Covered:</span>
                          </div>
                          <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-1">
                            {z.districts.map((d: string) => (
                              <span
                                key={d}
                                className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Zone Create / Edit Modal */}
      {showZoneModal && (
        <Modal
          isOpen={showZoneModal}
          onClose={() => setShowZoneModal(false)}
          title={editingZone ? `Edit CRM Zone: ${editingZone.name}` : 'Create New CRM Operational Zone'}
        >
          <div className="p-5 space-y-4">
            <div>
              <label className={LABEL_CLS}>Zone Name *</label>
              <input
                type="text"
                placeholder="e.g. Jaipur Metro Zone, North Rajasthan, Agra Region"
                value={zoneForm.name}
                onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>State *</label>
              <select
                value={zoneForm.state}
                onChange={(e) => {
                  const newState = e.target.value;
                  setZoneForm({ ...zoneForm, state: newState, districts: [] });
                }}
                className={INPUT_CLS}
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name} ({s.code}) {s.isNorthern ? '• North India' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className={LABEL_CLS}>
                  Districts in this Zone * ({zoneForm.districts.length} selected)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const allD = getDistrictsForState(zoneForm.state);
                      setZoneForm({ ...zoneForm, districts: allD });
                    }}
                    className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Select All State Districts
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setZoneForm({ ...zoneForm, districts: [] })}
                    className="text-[10px] font-bold text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* District Options Checklist / Pills */}
              <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 max-h-48 overflow-y-auto flex flex-wrap gap-1.5">
                {getDistrictsForState(zoneForm.state).map((dist) => {
                  const isChecked = zoneForm.districts.some(
                    (d) => d.toLowerCase() === dist.toLowerCase()
                  );
                  return (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => handleToggleDistrictInZone(dist)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                        isChecked
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span>{dist}</span>
                      {isChecked && <CheckCircle className="w-3 h-3 text-white" />}
                    </button>
                  );
                })}
              </div>

              {/* Add Other / Custom District */}
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Type other / custom district name..."
                  value={customDistrictInput}
                  onChange={(e) => setCustomDistrictInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomDistrict();
                    }
                  }}
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomDistrict}
                  className="px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-900 transition-colors cursor-pointer"
                >
                  + Add Other
                </button>
              </div>

              {/* Selected districts preview */}
              {zoneForm.districts.length > 0 && (
                <div className="mt-2 text-[11px] text-slate-500 flex flex-wrap items-center gap-1">
                  <span className="font-bold text-slate-700">Assigned ({zoneForm.districts.length}):</span>
                  {zoneForm.districts.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px]"
                    >
                      <span>{d}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleDistrictInZone(d)}
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowZoneModal(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingZone}
                onClick={handleSaveZone}
                className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {savingZone ? <Save className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{editingZone ? 'Update Zone' : 'Create Zone'}</span>
              </button>
            </div>
          </div>
        </Modal>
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
              <span className="font-bold block mb-1">CRM Organizational Hierarchy Ladder:</span>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-indigo-800 max-h-36 overflow-y-auto">
                {crmRoles.map((r) => (
                  <li key={r.id}>
                    <strong>Level {r.level} - {r.name} [{r.code}]</strong>: {r.description || 'Active sales tier'}
                  </li>
                ))}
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
                {crmRoles.map((r) => (
                  <option key={r.id} value={r.code}>
                    Level {r.level}: {r.name} [{r.code}] {r.isSystem ? '' : '• Custom'}
                  </option>
                ))}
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
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCrmRole}
                disabled={savingCrmRole}
                className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {savingCrmRole ? 'Saving...' : 'Save CRM Role'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Create / Edit CRM Role Modal */}
      {showRoleModal && (
        <Modal
          isOpen={showRoleModal}
          onClose={() => setShowRoleModal(false)}
          title={editingRole ? `Edit CRM Role: ${editingRole.name}` : 'Create New CRM Role'}
        >
          <form onSubmit={handleSaveRole} className="p-5 space-y-4">
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900">
              <span className="font-bold block mb-1">Hierarchy Placement:</span>
              <p className="text-[11px] text-indigo-800">
                Lower level numbers represent higher authority in the hierarchy (Level 1 is top/apex). Reps can assign and oversee subordinate members below their level number.
              </p>
            </div>

            <div>
              <label className={LABEL_CLS}>
                Role Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Zonal Head, Assistant Sales Manager"
                value={roleForm.name}
                onChange={(e) => {
                  const val = e.target.value;
                  const newCode = !editingRole ? val.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_') : roleForm.code;
                  setRoleForm({ ...roleForm, name: val, code: newCode });
                }}
                required
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>
                Role Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. ZONAL_HEAD"
                value={roleForm.code}
                disabled={Boolean(editingRole?.isSystem)}
                onChange={(e) => setRoleForm({ ...roleForm, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
                required
                className={`${INPUT_CLS} ${editingRole?.isSystem ? 'bg-slate-100 cursor-not-allowed' : ''}`}
              />
              {editingRole?.isSystem && (
                <span className="text-[10px] text-slate-500 mt-1 block">
                  System base role codes cannot be modified.
                </span>
              )}
            </div>

            <div>
              <label className={LABEL_CLS}>
                Hierarchy Level / Rank (1 = Highest) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={roleForm.level}
                onChange={(e) => setRoleForm({ ...roleForm, level: parseInt(e.target.value) || 1 })}
                required
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className={LABEL_CLS}>Description</label>
              <textarea
                rows={2}
                placeholder="Describe this role's sales and territorial responsibilities..."
                value={roleForm.description}
                onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            {editingRole && (
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="roleActiveCheckbox"
                  checked={roleForm.isActive}
                  onChange={(e) => setRoleForm({ ...roleForm, isActive: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="roleActiveCheckbox" className="text-xs font-semibold text-slate-700 cursor-pointer">
                  Role is Active
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRole}
                className="px-4 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {savingRole ? 'Saving...' : editingRole ? 'Update Role' : 'Create Role'}
              </button>
            </div>
          </form>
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
