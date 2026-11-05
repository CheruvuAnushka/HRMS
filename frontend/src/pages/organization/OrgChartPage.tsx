import { useEffect, useState, useRef, useMemo } from 'react';
import api from '../../services/api';
import { useFilterStore } from '../../stores/filterStore';
import { 
  Building2, 
  MapPin, 
  Search, 
  Download, 
  Table, 
  GitFork, 
  Phone, 
  ChevronLeft, 
  ChevronRight, 
  RotateCcw,
  Users2
} from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';

interface Employee {
  id: string;
  employeeCode?: string | null;
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  primaryCompanyId?: string | null;
  officeId?: string | null;
  departmentId?: string | null;
  designationId?: string | null;
  reportingManagerId?: string | null;
  office?: {
    id: string;
    name: string;
    city?: string | null;
    state?: string | null;
    company?: {
      id: string;
      name: string;
      logoUrl?: string | null;
    } | null;
  } | null;
  department?: {
    id: string;
    name: string;
  } | null;
  designation?: {
    id: string;
    name: string;
    level?: number | null;
  } | null;
  reportingManager?: {
    id: string;
    firstName: string;
    lastName: string;
    phone?: string | null;
    designation?: { name: string } | null;
  } | null;
  children?: Employee[];
}

type OrgScope = 'all' | 'company' | 'department' | 'office';
type ViewMode = 'matrix' | 'tree';

// Canonical matrix column definitions matching client PDF structure
const MATRIX_COLUMNS = [
  { key: 'gm', title: 'General Manager\n(GM)', shortTitle: 'GM' },
  { key: 'rm', title: 'Regional Manager\n(RM)', shortTitle: 'RM' },
  { key: 'manager', title: 'Manager', shortTitle: 'Manager' },
  { key: 'am', title: 'Assistant Manager\n(AM)', shortTitle: 'Asst. Manager' },
  { key: 'coordinator', title: 'Sale Coordinator', shortTitle: 'Coordinator' },
  { key: 'executive', title: 'Executive', shortTitle: 'Executive' },
  { key: 'support', title: 'USER INA /\nSupport Staff', shortTitle: 'Support / Other' }
];

function classifyTier(designationName?: string | null): string {
  if (!designationName) return 'executive';
  const d = designationName.toLowerCase();

  if (
    d.includes('general manager') ||
    d === 'gm' ||
    d.includes('gm ') ||
    d.includes(' director') ||
    d.startsWith('director') ||
    d.includes('vp') ||
    d.includes('vice president') ||
    d.includes('head of') ||
    d.includes('national head')
  ) {
    return 'gm';
  }

  if (
    d.includes('regional manager') ||
    d === 'rm' ||
    d.includes('rm ') ||
    d.includes('zonal') ||
    d.includes('state head') ||
    d.includes('senior manager') ||
    d.includes('sr manager') ||
    d.includes('sr. manager')
  ) {
    return 'rm';
  }

  if (
    d.includes('assistant manager') ||
    d.includes('asst manager') ||
    d.includes('asst. manager') ||
    d.includes('deputy manager') ||
    d.includes('dm ')
  ) {
    return 'am';
  }

  if (
    d.includes('manager') ||
    d.includes('branch manager') ||
    d.includes('area manager') ||
    d.includes('lead') ||
    d.includes('incharge') ||
    d.includes('in-charge')
  ) {
    return 'manager';
  }

  if (
    d.includes('coordinator') ||
    d.includes('co-ordinator') ||
    d.includes('co ordinator')
  ) {
    return 'coordinator';
  }

  if (
    d.includes('support') ||
    d.includes('user ina') ||
    d.includes('ina') ||
    d.includes('staff') ||
    d.includes('office staff') ||
    d.includes('security') ||
    d.includes('technician') ||
    d.includes('helper') ||
    d.includes('peon') ||
    d.includes('driver')
  ) {
    return 'support';
  }

  return 'executive';
}

function resolveStateFromOffice(office?: Employee['office']): string {
  if (!office) return 'Other';
  if (office.state && office.state.trim() !== '') return office.state.trim();

  const nameCity = `${office.name || ''} ${office.city || ''}`.toLowerCase();
  if (nameCity.includes('jaipur') || nameCity.includes('udaipur') || nameCity.includes('kota') || nameCity.includes('jodhpur') || nameCity.includes('rajasthan')) {
    return 'Rajasthan';
  }
  if (
    nameCity.includes('lucknow') ||
    nameCity.includes('hardoi') ||
    nameCity.includes('ayodhya') ||
    nameCity.includes('agra') ||
    nameCity.includes('mathura') ||
    nameCity.includes('shahjahanpur') ||
    nameCity.includes('shanjhanpur') ||
    nameCity.includes('chandauli') ||
    nameCity.includes('jaunpur') ||
    nameCity.includes('mirzapur') ||
    nameCity.includes('varanasi') ||
    nameCity.includes('up')
  ) {
    return 'Uttar Pradesh';
  }
  if (nameCity.includes('bhopal') || nameCity.includes('indore') || nameCity.includes('mp') || nameCity.includes('madhya')) {
    return 'Madhya Pradesh';
  }
  if (nameCity.includes('haryana') || nameCity.includes('gurgaon') || nameCity.includes('gurugram')) {
    return 'Haryana';
  }

  return office.city || office.name || 'Other';
}

export default function OrgChartPage() {
  const { companyId: globalCompanyId, officeId: globalOfficeId, setGlobalFilters } = useFilterStore();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Views
  const [scope, setScope] = useState<OrgScope>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('matrix');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(globalCompanyId || '');
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>(globalOfficeId || '');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Tree view force expand
  const [forceExpand, setForceExpand] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const matrixPrintRef = useRef<HTMLDivElement>(null);
  const treePrintRef = useRef<HTMLDivElement>(null);

  // Sync with global filter store
  useEffect(() => {
    if (globalOfficeId && !selectedOfficeId) {
      setSelectedOfficeId(globalOfficeId);
    }
    if (globalCompanyId && !selectedCompanyId) {
      setSelectedCompanyId(globalCompanyId);
    }
  }, [globalOfficeId, globalCompanyId]);

  // Load companies, offices, departments once
  useEffect(() => {
    Promise.all([
      api.get('/organization/companies?pageSize=100').catch(() => ({ data: { data: [] } })),
      api.get('/organization/offices?pageSize=200').catch(() => ({ data: { data: [] } })),
      api.get('/organization/departments?pageSize=100').catch(() => ({ data: { data: [] } }))
    ]).then(([compRes, offRes, deptRes]) => {
      setCompanies(compRes.data?.data || compRes.data || []);
      setOffices(offRes.data?.data || offRes.data || []);
      setDepartments(deptRes.data?.data || deptRes.data || []);
    });
  }, []);

  // Fetch employees matching active scope & filters
  const fetchOrgData = () => {
    setLoading(true);
    const params: Record<string, string> = {};

    if (scope === 'company' && selectedCompanyId) {
      params.companyId = selectedCompanyId;
    } else if (scope === 'office' && selectedOfficeId) {
      params.officeId = selectedOfficeId;
    } else if (scope === 'department' && selectedDepartmentId) {
      params.departmentId = selectedDepartmentId;
    } else {
      if (selectedCompanyId) params.companyId = selectedCompanyId;
      if (selectedOfficeId) params.officeId = selectedOfficeId;
      if (selectedDepartmentId) params.departmentId = selectedDepartmentId;
    }

    if (searchQuery.trim()) {
      params.search = searchQuery.trim();
    }

    api
      .get('/organization/matrix', { params })
      .then((res) => {
        setEmployees(res.data?.data || []);
      })
      .catch(() => {
        // Fallback to /employees endpoint
        api
          .get('/employees?pageSize=1000')
          .then((fbRes) => {
            const list = fbRes.data?.data || [];
            setEmployees(list);
          })
          .catch(console.error);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrgData();
  }, [scope, selectedCompanyId, selectedOfficeId, selectedDepartmentId, searchQuery]);

  // Grouping for Matrix View
  const matrixData = useMemo(() => {
    // Structure: Department -> State -> Branch -> TierMap
    type TierMap = Record<string, Employee[]>;
    type BranchMap = Record<string, TierMap>;
    type StateMap = Record<string, BranchMap>;
    type DeptMap = Record<string, StateMap>;

    const grouped: DeptMap = {};

    employees.forEach((emp) => {
      const dept = emp.department?.name?.trim() || 'General';
      const state = resolveStateFromOffice(emp.office);
      const branch = emp.office?.name?.trim() || emp.office?.city?.trim() || 'Head Office';
      const tier = classifyTier(emp.designation?.name);

      if (!grouped[dept]) grouped[dept] = {};
      if (!grouped[dept][state]) grouped[dept][state] = {};
      if (!grouped[dept][state][branch]) {
        grouped[dept][state][branch] = {
          gm: [],
          rm: [],
          manager: [],
          am: [],
          coordinator: [],
          executive: [],
          support: []
        };
      }

      grouped[dept][state][branch][tier].push(emp);
    });

    return grouped;
  }, [employees]);

  // Tree nodes for Tree View
  const treeRoots = useMemo(() => {
    const employeeMap = new Map<string, Employee>();
    employees.forEach((emp) => {
      employeeMap.set(emp.id, { ...emp, children: [] });
    });

    const roots: Employee[] = [];
    employees.forEach((emp) => {
      const current = employeeMap.get(emp.id)!;
      if (emp.reportingManagerId && employeeMap.has(emp.reportingManagerId)) {
        employeeMap.get(emp.reportingManagerId)!.children!.push(current);
      } else {
        roots.push(current);
      }
    });

    return roots;
  }, [employees]);

  // Export to PDF (Landscape matching client PDF format)
  const handleExportPDF = async () => {
    const targetRef = viewMode === 'matrix' ? matrixPrintRef.current : treePrintRef.current;
    if (!targetRef) return;

    setDownloading(true);
    setForceExpand(true);

    try {
      await new Promise((r) => setTimeout(r, 600));

      const canvas = await html2canvas(targetRef, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: targetRef.scrollWidth,
        windowHeight: targetRef.scrollHeight
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a3'
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      const imgWidth = canvas.width;
      const imgHeight = canvas.height;
      const ratio = Math.min((pageWidth - 40) / imgWidth, (pageHeight - 40) / imgHeight);

      const printWidth = imgWidth * ratio;
      const printHeight = imgHeight * ratio;
      const x = (pageWidth - printWidth) / 2;
      const y = (pageHeight - printHeight) / 2;

      pdf.addImage(imgData, 'PNG', x, y, printWidth, printHeight);

      const scopeTag = scope.toUpperCase();
      const dateTag = new Date().toISOString().split('T')[0];
      pdf.save(`Shree_Kalyan_Org_Chart_${scopeTag}_${dateTag}.pdf`);
    } catch (err) {
      console.error('Failed to export PDF:', err);
    } finally {
      setForceExpand(false);
      setDownloading(false);
    }
  };

  // Export to Excel Matrix (.xlsx)
  const handleExportExcel = () => {
    try {
      const aoa: any[][] = [];

      // Company Title Header
      aoa.push(['SHREE KALYAN SOLAR ENERGY PVT. LTD. - ORGANISATION RESPONSIBILITY MATRIX']);
      aoa.push([`HR Update Date: ${new Date().toLocaleDateString('en-GB')}`, `Scope: ${scope.toUpperCase()}`]);
      aoa.push([]);

      // Column Headers
      aoa.push([
        'Department',
        'State',
        'Branch',
        'General Manager (GM)',
        'Regional Manager (RM)',
        'Manager',
        'Assistant Manager',
        'Sale Coordinator',
        'Executive',
        'USER INA / Support'
      ]);

      // Rows
      Object.entries(matrixData).forEach(([dept, states]) => {
        Object.entries(states).forEach(([state, branches]) => {
          Object.entries(branches).forEach(([branch, tiers]) => {
            const formatCell = (list: Employee[]) =>
              list.map((e) => `${e.firstName} ${e.lastName}${e.phone ? ` (${e.phone})` : ''}`).join('\n');

            aoa.push([
              dept,
              state,
              branch,
              formatCell(tiers.gm),
              formatCell(tiers.rm),
              formatCell(tiers.manager),
              formatCell(tiers.am),
              formatCell(tiers.coordinator),
              formatCell(tiers.executive),
              formatCell(tiers.support)
            ]);
          });
        });
      });

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Org Matrix');

      // Set column widths
      ws['!cols'] = [
        { wch: 18 }, // Dept
        { wch: 16 }, // State
        { wch: 20 }, // Branch
        { wch: 26 }, // GM
        { wch: 26 }, // RM
        { wch: 26 }, // Manager
        { wch: 26 }, // AM
        { wch: 26 }, // Coordinator
        { wch: 30 }, // Executive
        { wch: 26 }  // Support
      ];

      const scopeTag = scope.toUpperCase();
      const dateTag = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `Shree_Kalyan_Org_Matrix_${scopeTag}_${dateTag}.xlsx`);
    } catch (err) {
      console.error('Failed to export Excel:', err);
    }
  };

  // Node Component for Visual Tree View
  const OrgTreeNode = ({
    node,
    isRoot = false,
    forceExpand = false,
    isFirst = false,
    isLast = false,
    isOnly = true
  }: {
    node: Employee;
    isRoot?: boolean;
    forceExpand?: boolean;
    isFirst?: boolean;
    isLast?: boolean;
    isOnly?: boolean;
  }) => {
    const hasChildren = node.children && node.children.length > 0;
    const [isExpanded, setIsExpanded] = useState(isRoot);
    const showChildren = hasChildren && (isExpanded || forceExpand);

    const colors = ['bg-[#14b8a6]', 'bg-[#3b82f6]', 'bg-[#6366f1]', 'bg-[#a855f7]', 'bg-[#ec4899]'];
    const charCode = node.firstName.charCodeAt(0) || 0;
    const colorClass = colors[charCode % colors.length];

    return (
      <div className="flex items-center relative">
        {!isRoot && (
          <>
            {!isOnly && (
              <div
                className="absolute left-0 w-[2px] bg-[#cbd5e1]"
                style={{
                  top: isFirst ? '50%' : '0',
                  bottom: isLast ? '50%' : '0'
                }}
              />
            )}
            <div className="w-6 h-[2px] bg-[#cbd5e1] relative" />
          </>
        )}

        {/* Card */}
        <div className="relative z-10 flex items-center bg-white border border-slate-200 hover:border-primary-400 rounded-xl pr-6 pl-3 py-2 shadow-sm min-w-[220px] transition-all">
          <div className={`w-9 h-9 rounded-full ${colorClass} flex items-center justify-center text-white font-bold mr-3 shrink-0 text-xs shadow-sm`}>
            {node.firstName[0]}
            {node.lastName[0]}
          </div>
          <div className="flex flex-col text-left">
            <span className="text-xs font-bold text-slate-900 leading-tight">
              {node.firstName} {node.lastName}
            </span>
            <span className="text-[11px] font-medium text-primary-700 leading-tight">
              {node.designation?.name || 'Employee'}
            </span>
            <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
              <MapPin size={10} />
              {node.office?.name || 'Head Office'}
            </span>
          </div>

          {hasChildren && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-primary-600 text-white flex items-center justify-center shadow-md hover:bg-primary-700 transition-colors cursor-pointer"
            >
              {showChildren ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
            </button>
          )}
        </div>

        {showChildren && (
          <div className="flex items-center">
            <div className="w-6 h-[2px] bg-[#cbd5e1]" />
            <div className="flex flex-col gap-4 relative py-2">
              {node.children!.map((child, index, arr) => (
                <OrgTreeNode
                  key={child.id}
                  node={child}
                  isFirst={index === 0}
                  isLast={index === arr.length - 1}
                  isOnly={arr.length === 1}
                  forceExpand={forceExpand}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* ── Top Header Toolbar ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-surface p-4 rounded-xl border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-primary-500/10 rounded-lg text-primary-500">
              <Users2 size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary tracking-tight">
                Organisation Chart & Responsibility Matrix
              </h1>
              <p className="text-xs text-text-muted mt-0.5">
                Hierarchical responsibility matrix & reporting hierarchy matching official company structure
              </p>
            </div>
          </div>
        </div>

        {/* View Mode Toggle & Export Actions */}
        <div className="flex items-center flex-wrap gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center bg-surface-hover p-1 rounded-lg border border-border">
            <button
              onClick={() => setViewMode('matrix')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-primary-600 text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Table size={14} /> Responsibility Matrix (PDF Format)
            </button>
            <button
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-primary-600 text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <GitFork size={14} /> Reporting Tree
            </button>
          </div>

          {/* Export Buttons */}
          <button
            onClick={handleExportPDF}
            disabled={downloading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download size={14} /> {downloading ? 'Exporting...' : 'Download PDF'}
          </button>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Download size={14} /> Download Excel
          </button>
        </div>
      </div>

      {/* ── Scope & Filter Ribbon ── */}
      <div className="bg-surface p-3 rounded-xl border border-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        {/* Scope Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider mr-1">Scope:</span>
          {(
            [
              { key: 'all', label: 'Overall Org Chart' },
              { key: 'company', label: 'Company-Wide' },
              { key: 'department', label: 'Department-Wise' },
              { key: 'office', label: 'Office / Branch-Wise' }
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setScope(t.key);
                if (t.key === 'office' && globalOfficeId && !selectedOfficeId) {
                  setSelectedOfficeId(globalOfficeId);
                }
              }}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer whitespace-nowrap ${
                scope === t.key
                  ? 'bg-primary-600/15 text-primary-400 border border-primary-500/30'
                  : 'bg-surface-hover hover:bg-surface-active text-text-secondary border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Dynamic Secondary Selectors */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Department Select (Shown for department scope or general filtering) */}
          {(scope === 'department' || scope === 'all') && (
            <select
              value={selectedDepartmentId}
              onChange={(e) => setSelectedDepartmentId(e.target.value)}
              className="px-2.5 py-1.5 bg-surface border border-border rounded-lg text-text-primary text-xs focus:ring-1 focus:ring-primary-500"
            >
              <option value="">All Departments</option>
              {departments.map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {/* Company Select */}
          {(scope === 'company' || scope === 'all') && (
            <select
              value={selectedCompanyId}
              onChange={(e) => {
                setSelectedCompanyId(e.target.value);
                setGlobalFilters({ companyId: e.target.value });
              }}
              className="px-2.5 py-1.5 bg-surface border border-border rounded-lg text-text-primary text-xs focus:ring-1 focus:ring-primary-500"
            >
              <option value="">All Companies</option>
              {companies.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {/* Office / Branch Select (Synced with global filter) */}
          {(scope === 'office' || scope === 'all') && (
            <select
              value={selectedOfficeId}
              onChange={(e) => {
                setSelectedOfficeId(e.target.value);
                setGlobalFilters({ officeId: e.target.value });
              }}
              className="px-2.5 py-1.5 bg-surface border border-border rounded-lg text-text-primary text-xs focus:ring-1 focus:ring-primary-500"
            >
              <option value="">All Offices / Branches</option>
              {offices.map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.name} {o.state ? `(${o.state})` : ''}
                </option>
              ))}
            </select>
          )}

          {/* Search Box */}
          <div className="relative min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search employee / phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 bg-surface border border-border rounded-lg text-text-primary text-xs placeholder:text-text-muted focus:ring-1 focus:ring-primary-500"
            />
          </div>

          {/* Reset button */}
          {(selectedCompanyId || selectedOfficeId || selectedDepartmentId || searchQuery) && (
            <button
              onClick={() => {
                setSelectedCompanyId('');
                setSelectedOfficeId('');
                setSelectedDepartmentId('');
                setSearchQuery('');
                setGlobalFilters({ companyId: '', officeId: '' });
              }}
              title="Reset Filters"
              className="p-1.5 rounded-lg bg-surface-hover hover:bg-surface-active text-text-secondary transition-colors cursor-pointer"
            >
              <RotateCcw size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ── Main View Container ── */}
      {loading ? (
        <div className="h-96 flex flex-col items-center justify-center bg-surface rounded-xl border border-border">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500 mb-2" />
          <p className="text-xs text-text-muted">Loading organisation matrix...</p>
        </div>
      ) : employees.length === 0 ? (
        <div className="h-80 flex flex-col items-center justify-center bg-surface rounded-xl border border-border text-center p-6">
          <Building2 className="w-12 h-12 text-text-muted mb-2 opacity-40" />
          <h3 className="text-sm font-bold text-text-primary">No Active Employees Found</h3>
          <p className="text-xs text-text-muted max-w-sm mt-1">
            No employee records match the selected scope and filters. Try clearing filters or switching departments.
          </p>
        </div>
      ) : viewMode === 'matrix' ? (
        /* ══════════════════════════════════════════════════════════════════════════
           RESPONSIBILITY MATRIX TABLE (MATCHING Sales Team.pdf & Accounts And Other.pdf)
           ══════════════════════════════════════════════════════════════════════════ */
        <div className="bg-surface rounded-xl border border-border overflow-hidden shadow-xs">
          {/* Scrollable Wrapper */}
          <div className="overflow-x-auto">
            <div ref={matrixPrintRef} className="p-4 bg-white text-black min-w-[1100px]">
              {/* Client Top Header Banner */}
              <div className="border border-black bg-[#F8CBAD] p-2 flex items-center justify-between mb-0">
                <div className="text-left font-bold text-xs text-black">
                  <div>HR Update</div>
                  <div className="font-mono text-[11px] text-slate-800">
                    {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                  </div>
                </div>
                <div className="text-center flex-1">
                  <h2 className="text-base font-black tracking-wide uppercase text-black">
                    Shree Kalyan Solar Energy Pvt. Ltd.
                  </h2>
                  <p className="text-[11px] font-bold text-slate-800 mt-0.5">
                    Responsibility Matrix & Organisation Chart ({scope.toUpperCase()} SCOPE)
                  </p>
                </div>
                <div className="text-right text-[11px] font-bold text-slate-800">
                  Total Staff: {employees.length}
                </div>
              </div>

              {/* Matrix Table */}
              <table className="w-full border-collapse text-xs border border-black">
                <thead>
                  <tr className="bg-[#F8CBAD] text-black font-extrabold text-center border-b border-black">
                    <th className="p-2 border border-black w-[10%] text-center uppercase">Department</th>
                    <th className="p-2 border border-black w-[9%] text-center uppercase">State</th>
                    <th className="p-2 border border-black w-[11%] text-center uppercase">Branch / Office</th>
                    {MATRIX_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className="p-2 border border-black text-center whitespace-pre-line leading-tight text-[11px]"
                      >
                        {col.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(matrixData).map(([deptName, statesMap]) => {
                    const stateEntries = Object.entries(statesMap);

                    return stateEntries.map(([stateName, branchesMap]) => {
                      const branchEntries = Object.entries(branchesMap);

                      return branchEntries.map(([branchName, tiers], branchIdx) => {
                        const isFirstBranchInState = branchIdx === 0;

                        return (
                          <tr key={`${deptName}-${stateName}-${branchName}`} className="border-b border-black">
                            {/* Department Name */}
                            {isFirstBranchInState && (
                              <td
                                rowSpan={branchEntries.length}
                                className="p-2 border border-black font-extrabold text-center bg-slate-50 align-middle text-slate-900"
                              >
                                <span className="inline-block px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[11px]">
                                  {deptName}
                                </span>
                              </td>
                            )}

                            {/* State Name */}
                            {isFirstBranchInState && (
                              <td
                                rowSpan={branchEntries.length}
                                className="p-2 border border-black font-bold text-center bg-white align-middle text-slate-900"
                              >
                                {stateName}
                              </td>
                            )}

                            {/* Branch Name */}
                            <td className="p-2 border border-black font-bold text-center bg-white align-middle text-slate-900">
                              {branchName}
                            </td>

                            {/* Tier Columns */}
                            {MATRIX_COLUMNS.map((col) => {
                              const empList: Employee[] = (tiers as any)[col.key] || [];

                              return (
                                <td
                                  key={col.key}
                                  className="p-1.5 border border-black align-top bg-white min-w-[120px]"
                                >
                                  {empList.length === 0 ? (
                                    <div className="text-center text-slate-300 font-mono text-[10px]">—</div>
                                  ) : (
                                    <div className="space-y-1.5">
                                      {empList.map((emp, i) => (
                                        <div
                                          key={emp.id}
                                          className={`${
                                            i > 0 ? 'pt-1.5 border-t border-dashed border-slate-300' : ''
                                          }`}
                                        >
                                          {/* Employee Name */}
                                          <div className="font-extrabold text-slate-950 text-[11.5px] leading-tight">
                                            {emp.firstName} {emp.lastName}
                                          </div>

                                          {/* Phone Number */}
                                          {emp.phone && (
                                            <a
                                              href={`tel:${emp.phone}`}
                                              className="text-[10.5px] font-mono font-semibold text-slate-700 hover:text-primary-700 flex items-center gap-1 mt-0.5 leading-none transition-colors"
                                            >
                                              <Phone size={10} className="text-slate-500" />
                                              {emp.phone}
                                            </a>
                                          )}

                                          {/* Designation sub-tag */}
                                          <div className="text-[9.5px] text-slate-600 font-medium leading-tight mt-0.5">
                                            {emp.designation?.name || col.shortTitle}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      });
                    });
                  })}
                </tbody>
              </table>

              {/* Footer Note */}
              <div className="mt-3 text-right text-[10px] text-slate-600 font-semibold">
                Generated via Cityscene HRMS • Confidential Internal Document
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ══════════════════════════════════════════════════════════════════════════
           VISUAL REPORTING TREE HIERARCHY
           ══════════════════════════════════════════════════════════════════════════ */
        <div className="bg-white border border-border rounded-xl p-8 overflow-auto shadow-xs">
          <div
            ref={treePrintRef}
            className="min-w-max flex justify-start items-center pb-20 pt-6 px-6 bg-white"
            style={{ color: '#1f2937' }}
          >
            {treeRoots.length > 0 ? (
              <div className="flex flex-col gap-10">
                {treeRoots.map((root, i, arr) => (
                  <OrgTreeNode
                    key={root.id}
                    node={root}
                    isRoot={true}
                    forceExpand={forceExpand}
                    isFirst={i === 0}
                    isLast={i === arr.length - 1}
                    isOnly={arr.length === 1}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center text-slate-500 mt-12 w-full font-medium">
                No reporting structure found for the selected scope.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
