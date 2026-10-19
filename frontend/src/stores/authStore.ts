import { create } from 'zustand';
import api from '../services/api';

interface UserRole {
  id: string;
  name: string;
  scope: string;
  isSuperHR: boolean;
  companyId?: string;
  officeId?: string;
}

interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  tenantId: string;
  tenantName: string;
  employeeId?: string;
  profileImageUrl?: string;
  isSalesUser?: boolean;
  isSalesOnly?: boolean;
  crmRole?: string;
  isDispatchUser?: boolean;
  isDispatchOnly?: boolean;
  dispatchRole?: string;
  canManageStock?: boolean;
  roles: UserRole[];
  permissions?: string[];
  employee?: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode?: string;
    profileImageUrl?: string;
    allowRemoteCheckIn?: boolean;
    office?: { 
      id: string; 
      name: string; 
      locations?: {
        id: string;
        latitude: number;
        longitude: number;
        geofenceRadius: number;
      }[];
      company?: { id: string; name: string };
    };
    department?: { id: string; name: string };
    designation?: { id: string; name: string };
    holidayGroupId?: string;
  };
}

interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loadProfile: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  isSuperHR: () => boolean;
  isSuperAdmin: () => boolean;
  canAccessSalesCrm: () => boolean;
  isCrmOnly: () => boolean;
  canAccessDispatch: () => boolean;
  isDispatchOnlyUser: () => boolean;
  canManageInventory: () => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: !!localStorage.getItem('accessToken'),
  isLoading: false,

  login: async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    const result = data.data;
    localStorage.setItem('accessToken', result.accessToken);
    localStorage.setItem('refreshToken', result.refreshToken);
    set({ user: result.user, isAuthenticated: true });
  },

  logout: async () => {
    try { await api.post('/auth/logout'); } catch {}
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    set({ user: null, isAuthenticated: false });
  },

  loadProfile: async () => {
    set({ isLoading: true });
    try {
      const { data } = await api.get('/auth/me');
      set({ user: data.data, isAuthenticated: true, isLoading: false });
    } catch (error: any) {
      if (error.response && (error.response.status === 401 || error.response.status === 400)) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        set({ user: null, isAuthenticated: false, isLoading: false });
      } else {
        // Just stop loading but retain authenticated state
        set({ isLoading: false });
      }
    }
  },

  hasPermission: (perm: string) => {
    const user = get().user;
    if (!user) return false;
    if (user.roles.some((r) => r.isSuperHR || r.scope === 'TENANT')) return true;
    return user.permissions?.includes(perm) || false;
  },

  isSuperHR: () => {
    const user = get().user;
    if (!user) return false;
    return user.roles?.some((r) => r.isSuperHR) || false;
  },

  isSuperAdmin: () => {
    const user = get().user;
    if (!user) return false;
    return user.roles?.some((r) => r.name === 'Super Admin' || r.name === 'SuperAdmin') || false;
  },

  canAccessSalesCrm: () => {
    const user = get().user;
    if (!user) return false;
    const isSuper = user.roles?.some((r) => r.name === 'Super Admin' || r.name === 'SuperAdmin');
    return isSuper || Boolean(user.isSalesUser);
  },

  isCrmOnly: () => {
    const user = get().user;
    if (!user) return false;
    return Boolean(user.isSalesOnly);
  },

  canAccessDispatch: () => {
    const user = get().user;
    if (!user) return false;
    const isSuper = user.roles?.some((r) => r.name === 'Super Admin' || r.name === 'SuperAdmin');
    return isSuper || Boolean(user.isDispatchUser) || Boolean(user.dispatchRole);
  },

  isDispatchOnlyUser: () => {
    const user = get().user;
    if (!user) return false;
    return Boolean(user.isDispatchOnly);
  },

  canManageInventory: () => {
    const user = get().user;
    if (!user) return false;
    const isSuper = user.roles?.some((r) => r.name === 'Super Admin' || r.name === 'SuperAdmin');
    if (isSuper) return true;
    if (user.canManageStock) return true;
    const role = user.dispatchRole?.toUpperCase();
    return role === 'DISPATCH_COORDINATOR' || role === 'DISPATCH_MANAGER' || role === 'DISPATCH_HEAD';
  },
}));
