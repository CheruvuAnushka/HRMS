import { useEffect, useState } from 'react';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Wallet, Settings, Play, History, Eye, Plus, Trash2, Edit2, Shield } from 'lucide-react';

export default function SalaryPage() {
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const [tab, setTab] = useState<'runs' | 'assignments' | 'slips' | 'structures'>(isHR ? 'runs' : 'slips');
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

  const fetchData = async () => {
    setLoading(true);
    try {
      if (tab === 'runs' && isHR) {
        const { data } = await api.get('/payroll/runs');
        setRuns(data.data);
      } else if (tab === 'assignments' && isHR) {
        const { data } = await api.get('/payroll/assignments?pageSize=100');
        setAssignments(data.data);
      } else if (tab === 'structures' && isHR) {
        const { data } = await api.get('/payroll/structures');
        setStructures(data.data);
      } else if (tab === 'slips') {
        const params: any = { pageSize: 5000 };
        if (selectedMonth) params.month = selectedMonth;
        const { data } = await api.get('/payroll/slips', { params });
        setSlips(data.data);
      }
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [tab, selectedMonth]);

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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Salary & Payroll</h1>
          <p className="text-sm text-text-muted mt-1">Manage employee salaries, payroll runs, and slips</p>
        </div>
        {isHR && tab === 'runs' && (
          <button onClick={() => setProcessModalOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium shadow-md">
            <Play size={16} /> Process Payroll
          </button>
        )}
      </div>

      <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1">
        {isHR && (
          <>
            <TabBtn active={tab === 'runs'} onClick={() => setTab('runs')} icon={Play} label="Payroll Runs" />
            <TabBtn active={tab === 'assignments'} onClick={() => setTab('assignments')} icon={Settings} label="Employee Assignments" />
            <TabBtn active={tab === 'structures'} onClick={() => setTab('structures')} icon={Shield} label="Rules & Structures" />
          </>
        )}
        <TabBtn active={tab === 'slips'} onClick={() => setTab('slips')} icon={History} label={isHR ? "All Salary Slips" : "My Salary Slips"} />
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
      ) : (
        <>
          {tab === 'runs' && <RunsView runs={runs} onViewSlips={(m) => { setSelectedMonth(m); setTab('slips'); }} />}
          {tab === 'assignments' && <AssignmentsView assignments={assignments} />}
          {tab === 'structures' && <StructuresView structures={structures} onRefresh={fetchData} />}
          {tab === 'slips' && <SlipsView slips={slips} selectedMonth={selectedMonth} onMonthChange={setSelectedMonth} />}
        </>
      )}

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
    <button onClick={onClick} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${active ? 'bg-primary-600 text-white shadow' : 'text-text-secondary hover:bg-surface-hover'}`}>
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

function RunsView({ runs, onViewSlips }: { runs: any[], onViewSlips: (month: string) => void }) {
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
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${run.status === 'COMPLETED' ? 'bg-green-500/20 text-green-400' : 'bg-blue-500/20 text-blue-400'}`}>
              {run.status}
            </span>
          </div>
          <div className="bg-surface rounded-lg p-3 space-y-2 border border-border">
            <div className="flex justify-between text-sm">
              <span className="text-text-secondary">Gross Total:</span>
              <span className="font-medium text-text-primary">₹{run.totalEarnings || 0}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-text-secondary">Deductions:</span>
              <span className="font-medium text-red-400">₹{run.totalDeductions || 0}</span>
            </div>
            <div className="flex justify-between text-sm pt-2 border-t border-border font-bold">
              <span className="text-text-primary">Net Payable:</span>
              <span className="text-primary-400">₹{run.totalNetPay || 0}</span>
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
      <table className="w-full text-left">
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
  );
}

function SlipsView({ slips, selectedMonth, onMonthChange }: { slips: any[], selectedMonth: string, onMonthChange: (m: string) => void }) {
  const [selectedSlip, setSelectedSlip] = useState<any>(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <div className="flex items-center gap-2">
           <label className="text-sm font-medium text-text-secondary">Filter Month:</label>
           <input type="month" value={selectedMonth} onChange={e => onMonthChange(e.target.value)}
             className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
           {selectedMonth && <button onClick={() => onMonthChange('')} className="text-xs text-text-muted hover:text-text-primary underline">Clear</button>}
        </div>
      </div>

      {slips.length === 0 ? <EmptyState icon={History} text="No salary slips found." /> : (
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-left">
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
                <td className="px-4 py-3 text-text-primary">₹{s.grossSalary}</td>
                <td className="px-4 py-3 text-red-400">₹{s.totalDeductions}</td>
                <td className="px-4 py-3 font-bold text-primary-400">₹{s.netSalary}</td>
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
      )}

      {selectedSlip && <SalarySlipModal slip={selectedSlip} onClose={() => setSelectedSlip(null)} />}
    </>
  );
}

function SalarySlipModal({ slip, onClose }: { slip: any, onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-8 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center border-b border-border pb-4 mb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Salary Slip</h2>
            <p className="text-sm text-text-muted">Month: {slip.month}</p>
          </div>
          <div className="text-right">
            <h3 className="font-bold text-text-primary">{slip.employee?.firstName} {slip.employee?.lastName}</h3>
            <p className="text-sm text-text-muted">ID: {slip.employee?.employeeCode}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8">
          <div>
            <h4 className="font-semibold text-text-primary border-b border-border pb-2 mb-2">Earnings</h4>
            {Object.entries(slip.earnings || {}).map(([key, val]: any) => (
              <div key={key} className="flex justify-between text-sm py-1">
                <span className="text-text-secondary">{key}</span>
                <span className="font-medium">₹{val}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm py-2 mt-2 border-t border-border font-bold">
              <span className="text-text-primary">Total Gross</span>
              <span>₹{slip.grossSalary}</span>
            </div>
          </div>
          <div>
            <h4 className="font-semibold text-text-primary border-b border-border pb-2 mb-2">Deductions</h4>
            {Object.entries(slip.deductions || {}).map(([key, val]: any) => (
              <div key={key} className="flex justify-between text-sm py-1">
                <span className="text-text-secondary">{key}</span>
                <span className="text-red-400">₹{val}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm py-2 mt-2 border-t border-border font-bold">
              <span className="text-text-primary">Total Deductions</span>
              <span className="text-red-400">₹{slip.totalDeductions}</span>
            </div>
          </div>
        </div>

        <div className="mt-8 bg-primary-500/10 border border-primary-500/20 rounded-xl p-4 flex justify-between items-center">
          <span className="font-bold text-text-primary">Net Salary Payable</span>
          <span className="text-2xl font-bold text-primary-500">₹{slip.netSalary}</span>
        </div>

        <div className="mt-6 text-center">
          <button onClick={onClose} className="px-6 py-2 bg-surface border border-border text-text-secondary rounded-lg hover:bg-surface-hover font-medium">Close</button>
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
                      {c.name} {c.calcType === 'percentage' || c.calcType === 'conditional_percentage' ? `(${c.value}%)` : `(₹${c.value})`}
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
  
  // Format: { name, type: "earning"|"deduction", calcType: "fixed"|"percentage"|"conditional_percentage", value, conditionThreshold?, conditionComponent? }
  const [components, setComponents] = useState<any[]>(structure?.components || []);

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
            <label className="block text-xs font-semibold text-text-secondary mb-1">Structure Name *</label>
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
          
          {components.map((comp, idx) => (
            <div key={idx} className="bg-surface-card border border-border rounded-lg p-3 relative">
              <button onClick={() => removeComponent(idx)} className="absolute top-2 right-2 p-1 text-text-muted hover:text-red-500 rounded hover:bg-red-500/10">
                <Trash2 size={14} />
              </button>
              
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pr-8">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Name</label>
                  <input type="text" value={comp.name} onChange={e => updateComponent(idx, 'name', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm" placeholder="e.g. PF, Basic" />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Type</label>
                  <select value={comp.type} onChange={e => updateComponent(idx, 'type', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm">
                    <option value="earning">Earning</option>
                    <option value="deduction">Deduction</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Calculation Type</label>
                  <select value={comp.calcType} onChange={e => updateComponent(idx, 'calcType', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm">
                    <option value="percentage">% of Base Salary</option>
                    <option value="fixed">Fixed Amount</option>
                    <option value="conditional_percentage">Conditional %</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Value ({comp.calcType === 'fixed' ? '₹' : '%'})</label>
                  <input type="number" step="0.01" value={comp.value} onChange={e => updateComponent(idx, 'value', parseFloat(e.target.value))} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm" />
                </div>

                {comp.calcType === 'conditional_percentage' && (
                  <>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Condition Target (e.g. Basic, Gross)</label>
                      <input type="text" value={comp.conditionComponent || ''} onChange={e => updateComponent(idx, 'conditionComponent', e.target.value)} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm" placeholder="Basic" />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] uppercase font-bold text-text-secondary mb-1">Apply only if Target is ≤ (Threshold)</label>
                      <input type="number" value={comp.conditionThreshold || ''} onChange={e => updateComponent(idx, 'conditionThreshold', parseFloat(e.target.value))} className="w-full px-2 py-1.5 bg-surface-light border border-border rounded text-sm" placeholder="15000" />
                    </div>
                  </>
                )}
              </div>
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
