import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Plus, Search, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { exportToCSV } from '../../utils/export';

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  employeeCode: string;
  status: string;
  employmentType: string;
  phone?: string;
  office?: { id: string; name: string; company?: { id: string; name: string } };
  department?: { id: string; name: string };
  designation?: { id: string; name: string };
}

export default function EmployeeListPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const navigate = useNavigate();

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/employees', { params: { page, pageSize: 20, search: search || undefined } });
      setEmployees(data.data);
      setTotal(data.meta.total);
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  useEffect(() => { fetchEmployees(); }, [page, search]);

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
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-surface text-text-secondary border border-border rounded-lg text-sm font-medium hover:text-text-primary hover:border-text-muted transition-colors"
          >
            <Download size={16} /> Export CSV
          </button>
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-primary-600 to-primary-500 text-white rounded-lg text-sm font-medium hover:from-primary-500 hover:to-primary-400 transition-all shadow-lg shadow-primary-600/25"
          >
            <Plus size={16} /> Add Employee
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
        <input
          type="text"
          placeholder="Search employees..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
      </div>

      {/* Table */}
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Code', 'Department', 'Designation', 'Office', 'Status'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-border">
                    {Array.from({ length: 6 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 bg-surface-lighter rounded animate-pulse w-24" /></td>
                    ))}
                  </tr>
                ))
              ) : employees.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-12 text-text-muted">No employees found</td></tr>
              ) : (
                employees.map((emp) => (
                  <tr
                    key={emp.id}
                    onClick={() => navigate(`/employees/${emp.id}`)}
                    className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
                          {emp.firstName[0]}{emp.lastName[0]}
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
      {showForm && <AddEmployeeModal onClose={() => setShowForm(false)} onSuccess={() => { setShowForm(false); fetchEmployees(); }} />}
    </div>
  );
}

function AddEmployeeModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({ 
    firstName: '', lastName: '', email: '', phone: '', employeeCode: '', 
    primaryCompanyId: '', officeId: '', departmentId: '', designationId: '', 
    shiftId: '', holidayGroupId: '', userId: '', reportingManagerId: '', allowMultipleCheckIn: true,
    aadharNumber: '', panNumber: '', bankAccountNumber: '', bankName: '', bankIfsc: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [holidayGroups, setHolidayGroups] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [allEmployees, setAllEmployees] = useState<any[]>([]);

  // Initial Fetch (Companies, Designations, Users)
  useEffect(() => {
    api.get('/org/companies').then(res => {
      const arr = res.data.data;
      setCompanies(arr);
      if (arr.length === 1) setForm(f => ({ ...f, primaryCompanyId: arr[0].id }));
    });
    api.get('/org/designations').then(res => setDesignations(res.data.data));
    api.get('/users').then(res => setUsers(res.data.data));
    api.get('/employees?pageSize=100').then(res => setAllEmployees(res.data.data || []));
  }, []);

  // Cascade: Company -> Offices, Shifts, Holiday Groups, Departments
  useEffect(() => {
    if (form.primaryCompanyId) {
      api.get(`/org/offices?companyId=${form.primaryCompanyId}`).then(res => {
        const arr = res.data.data;
        setOffices(arr);
        if (arr.length === 1) setForm(f => ({ ...f, officeId: arr[0].id }));
      });
      api.get(`/attendance/shifts?companyId=${form.primaryCompanyId}`).then(res => setShifts(res.data.data));
      api.get(`/org/holiday-groups?companyId=${form.primaryCompanyId}`).then(res => setHolidayGroups(res.data.data));
      // Fetch ALL departments for this company (includes company-wide + office-specific)
      api.get(`/org/departments?companyId=${form.primaryCompanyId}`).then(res => setDepartments(res.data.data));
    } else {
      setOffices([]); setShifts([]); setHolidayGroups([]); setDepartments([]);
      setForm(f => ({ ...f, officeId: '', shiftId: '', holidayGroupId: '', departmentId: '' }));
    }
  }, [form.primaryCompanyId]);

  // When office changes, optionally narrow down departments to that office
  useEffect(() => {
    if (form.primaryCompanyId) {
      const params = new URLSearchParams({ companyId: form.primaryCompanyId });
      if (form.officeId) params.append('officeId', form.officeId);
      api.get(`/org/departments?${params.toString()}`).then(res => setDepartments(res.data.data));
    }
  }, [form.officeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/employees', form);
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create employee');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Add Employee</h2>
        {error && <div className="mb-4 text-sm text-danger-500 bg-danger-50/10 border border-danger-500/30 rounded-lg p-3">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">First Name *</label>
              <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Last Name *</label>
              <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Employee Code</label>
              <input value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Link User Account (Optional)</label>
              <select value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                 <option value="">No Account</option>
                 {users.map(u => <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-text-secondary mb-1">Company *</label>
              <select required value={form.primaryCompanyId} onChange={(e) => setForm({ ...form, primaryCompanyId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                 <option value="">Select Company</option>
                 {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Office *</label>
              <select required disabled={!form.primaryCompanyId} value={form.officeId} onChange={(e) => setForm({ ...form, officeId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                 <option value="">Select Office</option>
                 {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Department</label>
              <select disabled={!form.officeId} value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                 <option value="">Select Department</option>
                 {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Designation</label>
              <select value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                 <option value="">Select Designation</option>
                 {designations.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Shift Selection</label>
              <select disabled={!form.primaryCompanyId} value={form.shiftId} onChange={(e) => setForm({ ...form, shiftId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                 <option value="">Default Shift</option>
                 {shifts.map(s => <option key={s.id} value={s.id}>{s.name} ({s.startTime}-{s.endTime})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Holiday Calendar</label>
              <select disabled={!form.primaryCompanyId} value={form.holidayGroupId} onChange={(e) => setForm({ ...form, holidayGroupId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                 <option value="">Default Calendar</option>
                 {holidayGroups.map(hg => <option key={hg.id} value={hg.id}>{hg.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Reporting Manager</label>
              <select value={form.reportingManagerId} onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                 <option value="">No Manager</option>
                 {allEmployees.map(emp => <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName} {emp.employeeCode ? `(EMP-${emp.employeeCode})` : ''}</option>)}
              </select>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <h3 className="text-sm font-semibold text-text-primary border-b border-border pb-1 mb-2 mt-2">Identity & Financials</h3>
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Aadhar Number</label>
              <input value={form.aadharNumber} onChange={(e) => setForm({ ...form, aadharNumber: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">PAN Number</label>
              <input value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Bank Name</label>
              <input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Bank Account Number</label>
              <input value={form.bankAccountNumber} onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Bank IFSC</label>
              <input value={form.bankIfsc} onChange={(e) => setForm({ ...form, bankIfsc: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-sm text-text-secondary mb-1">Resume Upload (Optional)</label>
              <input type="file" className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 file:mr-4 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100" />
            </div>
          </div>
          {/* Allow Multiple Check-Ins Toggle */}
          <div className="flex items-center justify-between py-2 px-3 bg-surface border border-border rounded-lg">
            <div>
              <label className="block text-sm font-medium text-text-primary">Allow Multiple Check-ins</label>
              <p className="text-xs text-text-muted">Enable if this employee can check in/out multiple times per day</p>
            </div>
            <button type="button" onClick={() => setForm({ ...form, allowMultipleCheckIn: !form.allowMultipleCheckIn })}
              className={`relative w-11 h-6 rounded-full transition-colors ${form.allowMultipleCheckIn ? 'bg-primary-600' : 'bg-gray-600'}`}>
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.allowMultipleCheckIn ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
              {loading ? 'Creating...' : 'Create Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
