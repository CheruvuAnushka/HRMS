import { useEffect, useState } from 'react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Wallet, Settings, Play, History, Eye, Plus, Trash2, Edit2, Shield, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Pagination } from '../../components/common/Pagination';

export default function SalaryPage() {
  const { hasPermission } = useAuthStore();
  const canManagePayroll = hasPermission('payroll:manage');
  const canProcessSalary = hasPermission('salary:process');
  const canManageStructure = hasPermission('salary:manage_structure');

  const [tab, setTab] = useState<'runs' | 'assignments' | 'slips' | 'structures'>(canManagePayroll ? 'runs' : 'slips');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [processModalOpen, setProcessModalOpen] = useState(false);
  const [processMonth, setProcessMonth] = useState(new Date().toISOString().slice(0, 7));
  const [processing, setProcessing] = useState(false);

  // Stats
  const [runs, setRuns] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [slips, setSlips] = useState<any[]>([]);
  const [structures, setStructures] = useState<any[]>([]);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Reset page when tab or month changes
  useEffect(() => {
    setCurrentPage(1);
  }, [tab, selectedMonth]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const pageSize = 15;
      const params: any = { page: currentPage, pageSize };
      if (selectedMonth) params.month = selectedMonth;

      if (tab === 'runs' && canManagePayroll) {
        const { data } = await api.get('/payroll/runs', { params });
        setRuns(data.data);
        setTotalPages(data.meta?.totalPages || 1);
        setTotalItems(data.meta?.total || 0);
      } else if (tab === 'assignments' && canManagePayroll) {
        const { data } = await api.get('/payroll/assignments', { params });
        setAssignments(data.data);
        setTotalPages(data.meta?.totalPages || 1);
        setTotalItems(data.meta?.total || 0);
      } else if (tab === 'structures' && canManageStructure) {
        const { data } = await api.get('/payroll/structures', { params });
        setStructures(data.data);
        setTotalPages(data.meta?.totalPages || 1);
        setTotalItems(data.meta?.total || 0);
      } else if (tab === 'slips') {
        const { data } = await api.get('/payroll/slips', { params });
        setSlips(data.data);
        setTotalPages(data.meta?.totalPages || 1);
        setTotalItems(data.meta?.total || 0);
      }
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [tab, selectedMonth, currentPage]);

  const handleProcessPayroll = async () => {
    if (!processMonth) return;
    setProcessing(true);
    try {
      await api.post('/payroll/runs/process', { month: processMonth });
      alert('Payroll processed successfully!');
      setProcessModalOpen(false);
      fetchData();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to process payroll');
    }
    setProcessing(false);
  };

  return (
    <div className="space-y-6 print:m-0 print:p-0 print:space-y-0">
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Salary & Payroll</h1>
          <p className="text-sm text-text-muted mt-1">Manage employee salaries, payroll runs, and slips</p>
        </div>
        {canProcessSalary && tab === 'runs' && (
          <button onClick={() => setProcessModalOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium shadow-md">
            <Play size={16} /> Process Payroll
          </button>
        )}
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1 overflow-x-auto mt-6 print:hidden">
        {canManagePayroll && (
          <>
            <TabBtn active={tab === 'runs'} onClick={() => setTab('runs')} icon={Play} label="Payroll Runs" />
            <TabBtn active={tab === 'assignments'} onClick={() => setTab('assignments')} icon={Settings} label="Employee Assignments" />
            {canManageStructure && <TabBtn active={tab === 'structures'} onClick={() => setTab('structures')} icon={Shield} label="Rules & Structures" />}
          </>
        )}
        <TabBtn active={tab === 'slips'} onClick={() => setTab('slips')} icon={History} label={canManagePayroll ? "All Salary Slips" : "My Salary Slips"} />
      </div>

      <div className="mt-6 print:m-0">
        {loading ? (
          <div className="flex justify-center py-20 print:hidden"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
        ) : (
          <>
            {tab === 'runs' && <div className="print:hidden"><RunsView runs={runs} onViewSlips={(m) => { setSelectedMonth(m); setTab('slips'); }} onRefresh={fetchData} /></div>}
            {tab === 'assignments' && <div className="print:hidden"><AssignmentsView assignments={assignments} /></div>}
            {tab === 'structures' && <div className="print:hidden"><StructuresView structures={structures} onRefresh={fetchData} /></div>}
            {tab === 'slips' && <SlipsView slips={slips} selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />}

            {!loading && totalPages > 1 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={setCurrentPage}
              />
            )}
          </>
        )}
      </div>

      {processModalOpen && (
        <ProcessPayrollModal 
          month={processMonth} 
          setMonth={setProcessMonth} 
          onClose={() => setProcessModalOpen(false)} 
          onConfirm={handleProcessPayroll} 
          processing={processing} 
        />
      )}
    </div>
  );
}

function TabBtn({ active, onClick, icon: Icon, label }: any) {
  return (
    <button onClick={onClick} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${active ? 'bg-primary-600 text-white shadow' : 'text-text-secondary hover:bg-surface-hover'} whitespace-nowrap flex-shrink-0`}>
      <Icon size={16} /> {label}
    </button>
  );
}

function ProcessPayrollModal({ month, setMonth, onClose, onConfirm, processing }: any) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface border border-border rounded-2xl w-full max-w-sm p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-text-primary mb-4">Process Payroll</h2>
        
        <div className="mb-6">
          <label className="block text-sm font-semibold text-text-secondary mb-2">Select Month</label>
          <input 
            type="month" 
            value={month} 
            onChange={e => setMonth(e.target.value)} 
            className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none" 
          />
        </div>

        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 mb-6">
          <p className="text-xs text-yellow-600">
            <strong>Note:</strong> Processing payroll cannot be undone. Please ensure all attendances and leaves for {month} are finalized before proceeding.
          </p>
        </div>

        <div className="flex justify-end gap-3">
          <button onClick={onClose} disabled={processing} className="px-4 py-2 text-sm font-medium text-text-secondary hover:bg-surface-hover rounded-lg transition-colors">Cancel</button>
          <button onClick={onConfirm} disabled={processing || !month} className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-500 transition-colors disabled:opacity-50">
            {processing ? 'Processing...' : 'Process'}
          </button>
        </div>
      </div>
    </div>
  );
}

function RunsView({ runs, onViewSlips, onRefresh }: { runs: any[], onViewSlips: (month: string) => void, onRefresh: () => void }) {
  const [exportingId, setExportingId] = useState<string | null>(null);

  const handleDelete = async (e: React.MouseEvent, runId: string, month: string) => {
    e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete the payroll run for ${month}? This will reverse all associated transactions, including advance salary deductions. This action cannot be undone.`)) {
      return;
    }
    try {
      await api.delete(`/payroll/runs/${runId}`);
      alert(`Payroll run for ${month} deleted and transactions reversed.`);
      onRefresh();
    } catch (err: any) {
      console.error('Failed to delete payroll run', err);
      alert(err.response?.data?.message || 'Failed to delete payroll run');
    }
  };

  const handleExportExcel = async (e: React.MouseEvent, runId: string, month: string) => {
    e.stopPropagation();
    setExportingId(runId);
    try {
      const response = await api.get(`/payroll/runs/${runId}/export`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Salary_Sheet_${month}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err: any) {
      console.error('Failed to export salary sheet', err);
      alert('Failed to export salary sheet.');
    } finally {
      setExportingId(null);
    }
  };

  if (runs.length === 0) return <EmptyState icon={Play} text="No payroll runs found. Click 'Process Payroll' to start." />;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {runs.map(run => (
        <div key={run.id} onClick={() => onViewSlips(run.month)} className="bg-surface-card border border-border rounded-xl p-5 hover:border-primary-500 transition-colors cursor-pointer shadow-sm hover:shadow-md">
          <div className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary-500/10 text-primary-500 flex items-center justify-center">
                <Wallet size={20} />
              </div>
              <div>
                <h3 className="font-bold text-text-primary text-base">Month: {run.month}</h3>
                <p className="text-xs text-text-muted">{run.employeeCount || 0} Employees processed</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${run.status === 'COMPLETED' ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'}`}>
                {run.status}
              </span>
              <div className="flex items-center gap-2">
                <button 
                  onClick={(e) => handleExportExcel(e, run.id, run.month)}
                  disabled={exportingId === run.id}
                  className="flex items-center gap-1 text-xs text-primary-500 hover:text-primary-400 bg-primary-500/10 px-2 py-1 rounded transition-colors disabled:opacity-50"
                  title="Export Excel"
                >
                  <Download size={14} /> {exportingId === run.id ? 'Exporting...' : 'Export'}
                </button>
                <button 
                  onClick={(e) => handleDelete(e, run.id, run.month)}
                  className="flex items-center gap-1 text-xs text-red-500 hover:text-red-400 bg-red-500/10 px-2 py-1 rounded transition-colors"
                  title="Delete Payroll"
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          </div>
          <div className="bg-surface rounded-lg p-3 space-y-2 border border-border">
            <div className="flex justify-between text-sm">
              <span className="text-text-secondary">Gross Total:</span>
              <span className="font-medium text-text-primary">
                ₹{isNaN(Number(run.totalEarnings)) ? '0.00' : Number(run.totalEarnings).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-text-secondary">Deductions:</span>
              <span className="font-medium text-red-400">
                ₹{isNaN(Number(run.totalDeductions)) ? '0.00' : Number(run.totalDeductions).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between text-sm pt-2 border-t border-border font-bold">
              <span className="text-text-primary">Net Payable:</span>
              <span className="text-primary-400">
                ₹{isNaN(Number(run.totalNetPay)) ? '0.00' : Number(run.totalNetPay).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function AssignmentsView({ assignments }: { assignments: any[] }) {
  if (assignments.length === 0) return <EmptyState icon={Settings} text="No salary assignments found. Seed the database first." />;
  return (
    <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left whitespace-nowrap">
          <thead className="bg-surface-light border-b border-border text-xs text-text-muted uppercase">
          <tr>
            <th className="px-4 py-3">Employee</th>
            <th className="px-4 py-3">Structure</th>
            <th className="px-4 py-3">Gross Salary</th>
            <th className="px-4 py-3">Effective From</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-sm">
          {assignments.map(a => (
            <tr key={a.id} className="hover:bg-surface transition-colors">
              <td className="px-4 py-3 font-medium text-text-primary">
                {a.employee?.firstName} {a.employee?.lastName}
                <p className="text-xs text-text-muted font-normal">{a.employee?.employeeCode}</p>
              </td>
              <td className="px-4 py-3 text-text-secondary">{a.salaryStructure?.name}</td>
              <td className="px-4 py-3 font-bold text-text-primary">₹{a.baseSalary}</td>
              <td className="px-4 py-3 text-text-secondary">{new Date(a.effectiveFrom).toLocaleDateString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function SlipsView({ slips, selectedMonth, onMonthChange }: { slips: any[], selectedMonth: string, onMonthChange: (m: string) => void }) {
  const [selectedSlip, setSelectedSlip] = useState<any>(null);
  const [exporting, setExporting] = useState(false);

  const handleExportSlips = async () => {
    setExporting(true);
    try {
      const params: any = { pageSize: 5000 };
      if (selectedMonth) params.month = selectedMonth;
      const { data } = await api.get('/payroll/slips', { params });
      const slipList: any[] = data.data || [];
      if (slipList.length === 0) {
        alert('No salary slips found to export.');
        setExporting(false);
        return;
      }

      // Collect all dynamic earning and deduction component keys across all slips
      const earningKeys = new Set<string>();
      const deductionKeys = new Set<string>();

      slipList.forEach((s: any) => {
        const eMap = typeof s.earnings === 'object' && s.earnings ? s.earnings : {};
        const dMap = typeof s.deductions === 'object' && s.deductions ? s.deductions : {};
        Object.keys(eMap).forEach(k => earningKeys.add(k));
        Object.keys(dMap).forEach(k => deductionKeys.add(k));
      });

      const sortedEarningKeys = Array.from(earningKeys);
      const sortedDeductionKeys = Array.from(deductionKeys);

      const rows = slipList.map((s: any) => {
        const meta = typeof s.metadata === 'object' && s.metadata ? s.metadata : {};
        const eMap = typeof s.earnings === 'object' && s.earnings ? s.earnings : {};
        const dMap = typeof s.deductions === 'object' && s.deductions ? s.deductions : {};

        const rowObj: Record<string, any> = {
          'Month': s.month,
          'Employee Code': s.employee?.employeeCode || 'N/A',
          'Employee Name': `${s.employee?.firstName || ''} ${s.employee?.lastName || ''}`.trim(),
          'Designation': s.employee?.designation?.name || '-',
          'Date of Joining': s.employee?.joiningDate ? new Date(s.employee.joiningDate).toLocaleDateString('en-IN') : '-',
          'Total Calendar Days': meta.totalDays || meta.monthsDays || s.workingDays || 0,
          'Attended / Paid Days': s.paidDays || meta.workingDays || 0,
          'Absent / LOP Days': s.lopDays || meta.lopDays || 0,
          'Sunday / Holiday Work Days': meta.sundayHolidayWorkDays || 0,
        };

        // Add each earning component
        sortedEarningKeys.forEach(k => {
          rowObj[`${k} (₹)`] = eMap[k] != null ? Math.round(Number(eMap[k]) || 0) : 0;
        });

        rowObj['Gross Salary (₹)'] = Math.round(Number(s.grossSalary) || 0);

        // Add each deduction component
        sortedDeductionKeys.forEach(k => {
          rowObj[`${k} (₹)`] = dMap[k] != null ? Math.round(Number(dMap[k]) || 0) : 0;
        });

        rowObj['Total Deductions (₹)'] = Math.round(Number(s.totalDeductions) || 0);
        rowObj['Net Salary (₹)'] = Math.round(Number(s.netSalary) || 0);

        return rowObj;
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'Salary Slips');
      XLSX.writeFile(wb, `Salary_Slips_${selectedMonth || 'All'}.xlsx`);
    } catch (err: any) {
      console.error('Failed to export salary slips', err);
      alert('Failed to export salary slips. ' + (err.message || ''));
    }
    setExporting(false);
  };

  return (
    <>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <button 
          onClick={handleExportSlips} 
          disabled={exporting}
          className="inline-flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary hover:bg-surface-hover font-medium shadow-sm transition-colors disabled:opacity-50"
        >
          <Download size={15} /> {exporting ? 'Exporting...' : 'Export Salary Slips (Excel)'}
        </button>

        <div className="flex items-center gap-2">
           <label className="text-sm font-medium text-text-secondary">Filter Month:</label>
           <input type="month" value={selectedMonth} onChange={e => onMonthChange(e.target.value)}
             className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
           {selectedMonth && <button onClick={() => onMonthChange('')} className="text-xs text-text-muted hover:text-text-primary underline">Clear</button>}
        </div>
      </div>

      {slips.length === 0 ? <div className="print:hidden"><EmptyState icon={History} text="No salary slips found." /></div> : (
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden print:hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-surface-light border-b border-border text-xs text-text-muted uppercase">
            <tr>
              <th className="px-4 py-3">Month</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Gross Salary</th>
              <th className="px-4 py-3">Deductions</th>
              <th className="px-4 py-3">Net Salary</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm">
            {slips.map(s => (
              <tr key={s.id} className="hover:bg-surface transition-colors">
                <td className="px-4 py-3 font-medium text-text-primary">{s.month}</td>
                <td className="px-4 py-3 text-text-secondary">{s.employee?.firstName} {s.employee?.lastName}</td>
                <td className="px-4 py-3 text-text-primary">₹{isNaN(Number(s.grossSalary)) ? '0.00' : Number(s.grossSalary).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="px-4 py-3 text-red-400">₹{isNaN(Number(s.totalDeductions)) ? '0.00' : Number(s.totalDeductions).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="px-4 py-3 font-bold text-primary-400">₹{isNaN(Number(s.netSalary)) ? '0.00' : Number(s.netSalary).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => setSelectedSlip(s)} className="p-1.5 rounded bg-primary-500/10 text-primary-500 hover:bg-primary-500/20 inline-flex items-center gap-1 text-xs font-medium">
                    <Eye size={14} /> View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      )}

      {selectedSlip && <SalarySlipModal slip={selectedSlip} onClose={() => setSelectedSlip(null)} />}
    </>
  );
}

function SalarySlipModal({ slip, onClose }: { slip: any, onClose: () => void }) {
  let metadata = slip.metadata;
  if (typeof metadata === 'string') {
    try {
      metadata = JSON.parse(metadata);
    } catch (e) {
      metadata = null;
    }
  }

  let earnings = slip.earnings || {};
  if (typeof earnings === 'string') {
    try { earnings = JSON.parse(earnings); } catch (e) { earnings = {}; }
  }

  let deductions = slip.deductions || {};
  if (typeof deductions === 'string') {
    try { deductions = JSON.parse(deductions); } catch (e) { deductions = {}; }
  }

  const companyName = "Shree Kalyan Solar Energy Pvt. Ltd.";

  // Format month to like "Jan-26"
  const dateObj = new Date(slip.month + "-01");
  const monthStr = dateObj.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 print:p-0 print:bg-white print:static print:block h-full print:h-auto overflow-y-auto" onClick={onClose}>
      <div className="bg-white text-black w-full max-w-4xl p-6 shadow-2xl print:shadow-none print:w-full print:max-w-none print:p-0 mx-auto my-auto print:my-0" onClick={e => e.stopPropagation()}>
        
        {metadata && metadata.lopDays > 0 && (
          <div className="bg-blue-50 text-blue-700 text-xs border border-blue-200 rounded p-3 mb-4 print:hidden">
            <strong>Calculation Info:</strong> Out of {metadata.totalDays} calendar days in {slip.month}, the employee had {metadata.absentDays} absent/LOP days, resulting in {metadata.workingDays} paid days. Earnings have been pro-rated accordingly.
          </div>
        )}

        <div className="border-[1.5px] border-black">
          {/* Header */}
          <div className="text-center font-bold text-xl py-3 border-b-[1.5px] border-black text-red-600 bg-[#e8f4d9]">
            {companyName}
          </div>

          {/* Sub Header */}
          <div className="flex border-b-[1.5px] border-black font-semibold text-sm bg-[#c3e6cb]">
            <div className="flex-1 p-2 border-r border-black text-center">Salary Slip</div>
            <div className="w-32 p-2 border-r border-black">Month</div>
            <div className="w-32 p-2">{monthStr}</div>
          </div>

          {/* Employee Details */}
          <div className="grid grid-cols-2 text-sm border-b-[1.5px] border-black">
            <div className="border-r-[1.5px] border-black">
              <div className="flex border-b border-black">
                <div className="w-1/3 p-1.5 border-r border-black font-semibold">Employee Code</div>
                <div className="w-2/3 p-1.5 font-bold">{slip.employee?.employeeCode}</div>
              </div>
              <div className="flex border-b border-black">
                <div className="w-1/3 p-1.5 border-r border-black font-semibold">Employee Name</div>
                <div className="w-2/3 p-1.5 font-bold">{slip.employee?.firstName} {slip.employee?.lastName}</div>
              </div>
              <div className="flex">
                <div className="w-1/3 p-1.5 border-r border-black font-semibold">Designation</div>
                <div className="w-2/3 p-1.5 font-bold">{slip.employee?.designation?.name || '-'}</div>
              </div>
            </div>
            <div>
              <div className="flex border-b border-black">
                <div className="w-2/3 p-1.5 border-r border-black font-semibold">Date of Joining</div>
                <div className="w-1/3 p-1.5 font-bold">{slip.employee?.joiningDate ? new Date(slip.employee.joiningDate).toLocaleDateString('en-IN') : '-'}</div>
              </div>
              <div className="flex border-b border-black">
                <div className="w-2/3 p-1.5 border-r border-black font-semibold">Total Working Days</div>
                <div className="w-1/3 p-1.5 font-bold">{metadata?.monthsDays || metadata?.totalDays || 0}</div>
              </div>
              <div className="flex">
                <div className="w-2/3 p-1.5 border-r border-black font-semibold">Number of Working Days Attended</div>
                <div className="w-1/3 p-1.5 font-bold">{metadata?.workingDays || 0}</div>
              </div>
            </div>
          </div>

          {/* Blank Spacer */}
          <div className="h-6 border-b-[1.5px] border-black flex">
            <div className="w-1/2 border-r-[1.5px] border-black"></div>
            <div className="w-1/2"></div>
          </div>

          {/* Income / Deductions Header */}
          <div className="flex border-b-[1.5px] border-black font-bold text-center text-sm bg-[#e2e3e5]">
            <div className="w-1/2 border-r-[1.5px] border-black p-1.5">Income</div>
            <div className="w-1/2 p-1.5">Deductions</div>
          </div>
          
          <div className="flex border-b-[1.5px] border-black font-bold text-sm bg-[#e2e3e5]">
            <div className="w-1/4 border-r border-black p-1.5">Particulars</div>
            <div className="w-1/4 border-r-[1.5px] border-black p-1.5">Amount</div>
            <div className="w-1/4 border-r border-black p-1.5">Particulars</div>
            <div className="w-1/4 p-1.5">Amount</div>
          </div>

          {/* Components Body */}
          <div className="flex text-sm min-h-[150px]">
            {/* Earnings */}
            <div className="w-1/2 border-r-[1.5px] border-black flex flex-col">
              {Object.entries(earnings).map(([key, val]: any, i) => (
                <div key={i} className="flex flex-1">
                  <div className="w-1/2 border-r border-black p-1.5 border-b border-black/20">{key}</div>
                  <div className="w-1/2 p-1.5 border-b border-black/20 text-right">{Math.round(Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
              ))}
              <div className="flex-1 border-r border-black w-1/2 border-b border-black/20" />
            </div>
            
            {/* Deductions */}
            <div className="w-1/2 flex flex-col">
              {Object.entries(deductions).map(([key, val]: any, i) => (
                <div key={i} className="flex flex-1">
                  <div className="w-1/2 border-r border-black p-1.5 border-b border-black/20">{key}</div>
                  <div className="w-1/2 p-1.5 border-b border-black/20 text-right">{Math.round(Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
              ))}
              {/* LOP explicitly shown if any */}
              {metadata?.lopDays > 0 && (
                <div className="flex flex-1">
                  <div className="w-1/2 border-r border-black p-1.5 border-b border-black/20">Leave deduction (LOP)</div>
                  <div className="w-1/2 p-1.5 border-b border-black/20 text-right">0.00</div>
                </div>
              )}
              <div className="flex-1 border-r border-black w-1/2 border-b border-black/20" />
            </div>
          </div>

          {/* Totals */}
          <div className="flex border-t-[1.5px] border-black text-sm">
            <div className="w-1/4 border-r border-black p-1.5 font-bold">Total</div>
            <div className="w-1/4 border-r-[1.5px] border-black p-1.5 font-bold text-right">{Math.round(Number(slip.grossSalary) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div className="w-1/4 border-r border-black p-1.5 font-bold">Total</div>
            <div className="w-1/4 p-1.5 font-bold text-right">{Math.round(Number(slip.totalDeductions) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>

          {/* Net Salary */}
          <div className="flex border-t-[1.5px] border-black font-bold text-sm bg-[#ffe5cc]">
            <div className="w-3/4 border-r border-black p-1.5 text-center text-red-700">Net Salary Transfer in Bank Account</div>
            <div className="w-1/4 p-1.5 text-right">{Math.round(Number(slip.netSalary) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>

          {/* Signatures */}
          <div className="flex border-t-[1.5px] border-black font-bold text-sm h-16 items-end bg-[#ffe5cc]">
            <div className="w-1/2 border-r-[1.5px] border-black p-1.5 text-center">Employee Signature</div>
            <div className="w-1/2 p-1.5 text-center">Employer Signature</div>
          </div>
        </div>

        <div className="mt-6 text-center flex justify-center gap-4 print:hidden">
          <button onClick={() => window.print()} className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 font-medium shadow-md">Print PDF</button>
          <button onClick={onClose} className="px-6 py-2 bg-gray-100 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-200 font-medium">Close</button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, text }: any) {
  return (
    <div className="text-center py-16 text-text-muted">
      <Icon size={40} className="mx-auto mb-3 opacity-40" />
      <p className="text-sm">{text}</p>
    </div>
  );
}

// ─── SALARY STRUCTURES ────────────────────────────────────────────────────────

function StructuresView({ structures, onRefresh }: { structures: any[], onRefresh: () => void }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editStruct, setEditStruct] = useState<any>(null);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this structure? If it is assigned to employees, it will just be deactivated.')) return;
    try {
      await api.delete(`/payroll/structures/${id}`);
      onRefresh();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete');
    }
  };

  return (
    <div>
      <div className="flex justify-end mb-4">
        <button onClick={() => { setEditStruct(null); setModalOpen(true); }} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium shadow-md">
          <Plus size={16} /> New Structure
        </button>
      </div>

      {structures.length === 0 ? <EmptyState icon={Shield} text="No salary structures defined." /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {structures.map((s: any) => (
            <div key={s.id} className={`bg-surface-card border ${s.isActive ? 'border-border' : 'border-red-500/20'} rounded-xl p-5`}>
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-text-primary">{s.name}</h3>
                {!s.isActive && <span className="px-2 py-0.5 text-[10px] bg-red-500/10 text-red-500 rounded-full font-bold">INACTIVE</span>}
              </div>
              <p className="text-xs text-text-muted mb-4">{s.description || 'No description'}</p>
              
              <div className="space-y-2 mb-4">
                <div className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Components</div>
                <div className="flex flex-wrap gap-1">
                  {(s.components as any[]).map((c, i) => (
                    <span key={i} className={`px-2 py-1 text-[10px] rounded border ${c.type === 'earning' ? 'bg-green-500/10 border-green-500/20 text-green-600' : 'bg-red-500/10 border-red-500/20 text-red-600'}`}>
                      {c.name} {c.calcType === 'percentage' || c.calcType === 'conditional_percentage' || c.calcType === 'capped_percentage' ? `(${c.value}%)` : `(₹${c.value})`}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <button onClick={() => { setEditStruct(s); setModalOpen(true); }} className="p-1.5 text-text-secondary hover:text-primary-500 hover:bg-primary-500/10 rounded transition-colors" title="Edit">
                  <Edit2 size={16} />
                </button>
                <button onClick={() => handleDelete(s.id)} className="p-1.5 text-text-secondary hover:text-red-500 hover:bg-red-500/10 rounded transition-colors" title="Delete">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && <StructureModal structure={editStruct} onClose={() => setModalOpen(false)} onRefresh={onRefresh} />}
    </div>
  );
}

function StructureModal({ structure, onClose, onRefresh }: { structure: any, onClose: () => void, onRefresh: () => void }) {
  const [name, setName] = useState(structure?.name || '');
  const [description, setDescription] = useState(structure?.description || '');
  const [isActive, setIsActive] = useState(structure ? structure.isActive : true);
  
  // Format: { name, type: "earning"|"deduction", calcType: "fixed"|"percentage"|"capped_percentage", value, baseComponent?, conditionThreshold?, isStatutory? }
  const [components, setComponents] = useState<any[]>(structure?.components || [
    { name: 'Basic', type: 'earning', calcType: 'percentage', value: 50, baseComponent: 'Gross', isStatutory: true },
    { name: 'HRA', type: 'earning', calcType: 'percentage', value: 35, baseComponent: 'Gross', isStatutory: false },
    { name: 'Conveyance', type: 'earning', calcType: 'percentage', value: 15, baseComponent: 'Gross', isStatutory: false },
    { name: 'PF', type: 'deduction', calcType: 'capped_percentage', value: 24, baseComponent: 'Basic', conditionThreshold: 15000, isStatutory: true },
    { name: 'ESI', type: 'deduction', calcType: 'capped_percentage', value: 4, baseComponent: 'Gross', conditionThreshold: 21000, isStatutory: true }
  ]);

  const [saving, setSaving] = useState(false);

  const addComponent = () => {
    setComponents([...components, { name: '', type: 'earning', calcType: 'percentage', value: 0 }]);
  };

  const updateComponent = (index: number, field: string, val: any) => {
    const newComps = [...components];
    newComps[index][field] = val;
    setComponents(newComps);
  };

  const removeComponent = (index: number) => {
    setComponents(components.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!name) return alert('Name is required');
    if (components.some(c => !c.name)) return alert('All components must have a name');
    
    // Validation: Total Earning % based on Gross MUST equal 100%
    const totalEarningGrossPct = components
      .filter(c => c.type === 'earning' && c.calcType === 'percentage' && (!c.baseComponent || c.baseComponent === 'Gross'))
      .reduce((sum, c) => sum + Number(c.value || 0), 0);
    
    if (Math.abs(totalEarningGrossPct - 100) > 0.01) {
      return alert(`Validation Error: The total percentage of Earnings calculated on Gross Salary must equal exactly 100%. Currently, it is ${totalEarningGrossPct}%.`);
    }
    
    setSaving(true);
    try {
      if (structure) {
        await api.put(`/payroll/structures/${structure.id}`, { name, description, components, isActive });
      } else {
        await api.post('/payroll/structures', { name, description, components });
      }
      onRefresh();
      onClose();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save structure');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface border border-border rounded-2xl w-full max-w-4xl p-6 shadow-2xl my-8" onClick={e => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-text-primary mb-4">{structure ? 'Edit Structure' : 'New Salary Structure'}</h2>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1 flex items-center gap-1">
              Structure Name *
              <span className="text-text-muted cursor-help" title="Enter a descriptive name for this tier, e.g. Tier 1 - FY2026">ⓘ</span>
            </label>
            <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm" placeholder="e.g. Standard FY 2026-27" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">Description</label>
            <input type="text" value={description} onChange={e => setDescription(e.target.value)} className="w-full px-3 py-2 bg-surface-light border border-border rounded-lg text-sm" placeholder="Basic 50%, HRA 35%..." />
          </div>
          {structure && (
            <div className="col-span-2">
              <label className="flex items-center gap-2 text-sm text-text-primary">
                <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="rounded border-border text-primary-500 focus:ring-primary-500" />
                Structure is Active
              </label>
            </div>
          )}
        </div>

        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-bold text-text-primary text-sm">Components</h3>
          <button onClick={addComponent} className="px-3 py-1.5 bg-surface-light border border-border text-text-primary rounded text-xs font-medium hover:bg-surface-hover flex items-center gap-1">
            <Plus size={14} /> Add Component
          </button>
        </div>

        <div className="space-y-3 mb-6 max-h-[50vh] overflow-y-auto pr-2">
          {components.length === 0 && <div className="text-center py-8 border border-dashed border-border rounded-xl text-text-muted text-sm">No components added yet.</div>}
          
          <div className="bg-blue-500/10 border border-blue-500/20 text-blue-700 text-xs rounded-lg p-3 mb-2 flex items-start gap-2">
            <span>ⓘ</span>
            <p><strong>Note:</strong> Total Earnings calculated on "Gross" must equal exactly 100%. The "Base Salary" assigned to employees represents their Total Gross.</p>
          </div>

          {components.map((comp, idx) => (
            <div key={idx} className="bg-surface-card border border-border rounded-lg p-3 relative">
              {!comp.isStatutory && (
                <button onClick={() => removeComponent(idx)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-red-500 rounded hover:bg-red-500/10">
                  <Trash2 size={14} />
                </button>
              )}
              
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pr-8">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Name</label>
                  <input type="text" disabled={comp.isStatutory} value={comp.name} onChange={e => updateComponent(idx, 'name', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm disabled:opacity-60" placeholder="e.g. PF, Basic" />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Type</label>
                  <select disabled={comp.isStatutory} value={comp.type} onChange={e => updateComponent(idx, 'type', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm disabled:opacity-60">
                    <option value="earning">Earning</option>
                    <option value="deduction">Deduction</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1 flex items-center gap-1">
                    Calc Type
                    <span className="text-text-muted cursor-help" title="Is this a flat amount or a %?">ⓘ</span>
                  </label>
                  <select value={comp.calcType} onChange={e => updateComponent(idx, 'calcType', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm">
                    <option value="percentage">% Percentage</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                    <option value="capped_percentage">% with Cap</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1 flex items-center gap-1">
                    Calculate On
                    <span className="text-text-muted cursor-help" title="What is this % calculated from? Gross Salary or another component (like Basic)?">ⓘ</span>
                  </label>
                  <select 
                    value={comp.baseComponent || 'Gross'} 
                    onChange={e => updateComponent(idx, 'baseComponent', e.target.value)} 
                    className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm"
                    disabled={comp.calcType === 'fixed'}
                  >
                    <option value="Gross">Total Gross (CTC)</option>
                    <option value="Basic">Basic Pay</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Value ({comp.calcType === 'fixed' ? '₹' : '%'})</label>
                  <input type="number" step="0.01" value={comp.value} onChange={e => updateComponent(idx, 'value', parseFloat(e.target.value))} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm" />
                </div>
              </div>
              
              {comp.calcType === 'capped_percentage' && (
                <div className="mt-3 bg-blue-50/50 p-2 rounded border border-blue-100 flex items-center gap-3">
                  <label className="text-xs font-medium text-blue-800 whitespace-nowrap">Cap Limit (₹):</label>
                  <input 
                    type="number" 
                    value={comp.conditionThreshold || ''} 
                    onChange={e => updateComponent(idx, 'conditionThreshold', Number(e.target.value))} 
                    className="flex-1 px-2 py-1 bg-white border border-blue-200 rounded text-sm" 
                    placeholder="e.g. 15000"
                  />
                  <p className="text-[10px] text-blue-600 mb-0">The component will be calculated on the base amount up to this limit.</p>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-text-secondary hover:bg-surface-hover rounded-lg transition-colors">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-500 transition-colors disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Structure'}
          </button>
        </div>
      </div>
    </div>
  );
}
