import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Plus, Search, ChevronLeft, ChevronRight, Download, Star, Upload, AlertCircle, RotateCcw, X } from 'lucide-react';
import { exportToCSV } from '../../utils/export';
import OnboardingWizardModal from '../../components/employees/OnboardingWizardModal';
import EmployeeImportModal from '../../components/employees/EmployeeImportModal';
import { useToast } from '../../contexts/ToastContext';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  employeeCode: string;
  status: string;
  employmentType: string;
  phone?: string;
  profileImageUrl?: string;
  office?: { id: string; name: string; company?: { id: string; name: string } };
  department?: { id: string; name: string };
  designation?: { id: string; name: string };
  annualRating?: number | null;
}

export default function EmployeeListPage() {
  const { hasPermission } = useAuthStore();
  const { addToast } = useToast();
  const { companyId: globalCompany, officeId: globalOffice, setGlobalFilters } = useFilterStore();
  const canCreate = hasPermission('employee:create');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [companyId, setCompanyId] = useState(globalCompany);
  const [officeId, setOfficeId] = useState(globalOffice);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      api.get('/org/companies').catch(() => ({ data: { data: [] } })),
      api.get('/org/offices').catch(() => ({ data: { data: [] } })),
    ]).then(([compRes, offRes]) => {
      if (!isMounted) return;
      const comps = compRes.data?.data || [];
      const offs = offRes.data?.data || [];
      setCompanies(comps);
      setOffices(offs);

      // Validate persisted filters against the loaded organizations for the active tenant
      setCompanyId(prev => {
        if (prev && !comps.some((c: any) => c.id === prev)) {
          setGlobalFilters({ companyId: '' });
          return '';
        }
        return prev;
      });

      setOfficeId(prev => {
        if (prev && !offs.some((o: any) => o.id === prev)) {
          setGlobalFilters({ officeId: '' });
          return '';
        }
        return prev;
      });
    });

    return () => { isMounted = false; };
  }, []);

  const fetchEmployees = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const { data } = await api.get('/employees', {
        params: {
          page,
          pageSize: 20,
          search: search || undefined,
          companyId: companyId || undefined,
          officeId: officeId || undefined,
        }
      });
      setEmployees(data.data || []);
      setTotal(data.meta?.total ?? (data.data?.length || 0));
    } catch (err: any) {
      console.error('Failed to fetch employees', err);
      const msg = err.response?.data?.message || err.message || 'Failed to load employees';
      setFetchError(msg);
      addToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchEmployees(); }, [page, search, companyId, officeId, refreshKey]);

  const handleClearFilters = () => {
    setSearch('');
    setCompanyId('');
    setOfficeId('');
    setGlobalFilters({ companyId: '', officeId: '' });
    setPage(1);
  };

  const statusColors: Record<string, string> = {
    ACTIVE: 'bg-accent-500/20 text-accent-500',
    ON_NOTICE: 'bg-warning-500/20 text-warning-500',
    EXITED: 'bg-danger-500/20 text-danger-500',
    INACTIVE: 'bg-text-muted/20 text-text-muted',
  };

  const totalPages = Math.ceil(total / 20);

  const handleExport = () => {
    const exportData = employees.map(emp => ({
      Code: emp.employeeCode || '',
      FirstName: emp.firstName,
      LastName: emp.lastName,
      Email: emp.email,
      Department: emp.department?.name || '',
      Designation: emp.designation?.name || '',
      Office: emp.office?.name || '',
      Status: emp.status,
    }));
    exportToCSV(exportData, 'employees_export');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Employees</h1>
          <p className="text-sm text-text-muted">{total} total employees</p>
        </div>
        <div className="flex items-center gap-3">
          {hasPermission('employee:view') && (
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-surface text-text-secondary border border-border rounded-lg text-sm font-medium hover:text-text-primary hover:border-text-muted transition-colors"
            >
              <Download size={16} /> Export CSV
            </button>
          )}
          {canCreate && (
            <>
              <button
                onClick={() => setShowImport(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-surface text-text-primary border border-border rounded-lg text-sm font-medium hover:border-primary-500/50 hover:bg-surface-hover transition-colors shadow-sm"
                title="Bulk import employees from Excel or CSV"
              >
                <Upload size={16} className="text-primary-500" /> Import Employees
              </button>
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary-600 to-primary-500 text-white rounded-lg text-sm font-medium hover:from-primary-500 hover:to-primary-400 transition-all shadow-lg shadow-primary-600/25"
              >
                <Plus size={16} /> Add Employee
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search employees..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {companies.length > 0 && (
          <select
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setOfficeId('');
              setPage(1);
              setGlobalFilters({ companyId: e.target.value, officeId: '' });
            }}
            className="px-3 py-2.5 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="">All Companies</option>
            {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}

        {offices.filter((o: any) => !companyId || o.companyId === companyId).length > 0 && (
          <select
            value={officeId}
            onChange={(e) => {
              setOfficeId(e.target.value);
              setPage(1);
              setGlobalFilters({ officeId: e.target.value });
            }}
            className="px-3 py-2.5 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="">All Offices</option>
            {offices.filter((o: any) => !companyId || o.companyId === companyId).map((o: any) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        )}

        {(companyId || officeId || search) && (
          <button
            onClick={handleClearFilters}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-primary-500 hover:text-primary-400 border border-primary-500/30 rounded-lg hover:bg-primary-500/10 transition-colors whitespace-nowrap"
            title="Reset all filters"
          >
            <X size={14} /> Clear Filters
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Code', 'Department', 'Designation', 'Office', 'Rating', 'Status'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-border">
                    {Array.from({ length: 7 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 bg-surface-lighter rounded animate-pulse w-24" /></td>
                    ))}
                  </tr>
                ))
              ) : fetchError ? (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <div className="flex flex-col items-center justify-center gap-2 text-danger-500">
                      <AlertCircle size={24} />
                      <p className="font-semibold text-sm">{fetchError}</p>
                      <button
                        onClick={fetchEmployees}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 mt-2 bg-surface text-text-primary border border-border rounded-lg text-xs font-medium hover:bg-surface-hover"
                      >
                        <RotateCcw size={13} /> Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-text-muted">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <p className="text-sm font-medium">
                        {companyId || officeId || search
                          ? 'No employees match your selected filters'
                          : 'No employees found'}
                      </p>
                      {(companyId || officeId || search) ? (
                        <button
                          onClick={handleClearFilters}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 mt-1 bg-surface text-primary-500 border border-primary-500/30 rounded-lg text-xs font-semibold hover:bg-primary-500/10"
                        >
                          <X size={13} /> Clear Filters
                        </button>
                      ) : canCreate ? (
                        <p className="text-xs text-text-muted">Get started by adding your first employee.</p>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr
                    key={emp.id}
                    onClick={() => navigate(`/employees/${emp.id}`)}
                    className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {emp.profileImageUrl ? (
                          <img
                            src={emp.profileImageUrl}
                            alt={`${emp.firstName} ${emp.lastName}`}
                            className="w-8 h-8 rounded-full object-cover shrink-0 border border-border"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                              (e.target as HTMLElement).nextElementSibling?.classList.remove('hidden');
                            }}
                          />
                        ) : null}
                        <div className={`w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xs font-bold shrink-0 ${emp.profileImageUrl ? 'hidden' : ''}`}>
                          {emp.firstName?.[0] || ''}{emp.lastName?.[0] || ''}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-text-primary">{emp.firstName} {emp.lastName}</p>
                          <p className="text-xs text-text-muted">{emp.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{emp.employeeCode || '-'}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{emp.department?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{emp.designation?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary">{emp.office?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                      {emp.annualRating ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-400/15 border border-amber-400/30 text-amber-400">
                          <Star size={11} className="fill-amber-400" /> {Number(emp.annualRating).toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-text-muted text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[emp.status] || 'bg-text-muted/20 text-text-muted'}`}>
                        {emp.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <span className="text-sm text-text-muted">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="p-1.5 rounded-lg border border-border hover:bg-surface-hover disabled:opacity-30 text-text-secondary">
                <ChevronLeft size={16} />
              </button>
              <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="p-1.5 rounded-lg border border-border hover:bg-surface-hover disabled:opacity-30 text-text-secondary">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Employee Modal */}
      {showForm && (
        <OnboardingWizardModal
          onClose={() => setShowForm(false)}
          onSuccess={() => {
            setShowForm(false);
            handleClearFilters();
            setRefreshKey(k => k + 1);
            addToast('success', 'Employee onboarded successfully! They will now appear in the list.');
          }}
        />
      )}

      {/* Bulk Import Employees Modal */}
      {showImport && (
        <EmployeeImportModal
          onClose={() => setShowImport(false)}
          onSuccess={() => {
            handleClearFilters();
            setRefreshKey(k => k + 1);
          }}
        />
      )}
    </div>
  );
}
