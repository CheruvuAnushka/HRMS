import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Global filter state that persists across page navigation and page reloads.
 *
 * Rules:
 *  - Dashboard writes these values whenever the user changes them.
 *  - Downstream pages read these values as their initial state.
 *  - Changing them on downstream pages also updates global state so they follow the user.
 */

const defaultMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

interface FilterState {
  companyId: string;
  officeId: string;
  customMonth: string;
  setGlobalFilters: (filters: Partial<Pick<FilterState, 'companyId' | 'officeId' | 'customMonth'>>) => void;
  resetFilters: () => void;
}

export const useFilterStore = create<FilterState>()(
  persist(
    (set) => ({
      companyId: '',
      officeId: '',
      customMonth: defaultMonth(),
      setGlobalFilters: (filters) => set((s) => ({ ...s, ...filters })),
      resetFilters: () => set({ companyId: '', officeId: '', customMonth: defaultMonth() }),
    }),
    {
      name: 'hrms-global-filter-storage',
    }
  )
);
