import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { ArrowLeft, Mail, Phone, Building2, MapPin, Users, Briefcase, Clock, Shield, Edit3, Plus } from 'lucide-react';

import EmployeeDocumentsTab from '../../components/employees/EmployeeDocumentsTab';
import EmployeeAssetsTab from '../../components/employees/EmployeeAssetsTab';
import EmployeeHistoryTab from '../../components/employees/EmployeeHistoryTab';

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showEdit, setShowEdit] = useState(false);
  const [showLeave, setShowLeave] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'documents' | 'assets' | 'history'>('overview');

  const fetchEmployee = () => {
    if (!id) return;
    setLoading(true);
    api.get(`/employees/${id}`)
      .then(res => setEmployee(res.data.data))
      .catch(() => navigate('/employees'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchEmployee(); }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500" />
      </div>
    );
  }

  if (!employee) {
    return <div className="text-center py-20 text-text-muted">Employee not found.</div>;
  }

  const fullName = `${employee.firstName} ${employee.lastName}`;
  const initials = `${employee.firstName?.[0] || ''}${employee.lastName?.[0] || ''}`.toUpperCase();

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'documents', label: 'Documents' },
    { id: 'assets', label: 'Assets' },
    { id: 'history', label: 'History' },
  ];

  return (
    <div className="space-y-6">
      {/* Back button */}
      <button onClick={() => navigate('/employees')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Employees
      </button>

      {/* Header Card */}
      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-start gap-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-white text-xl font-bold shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-text-primary">{fullName}</h1>
              <span className={`px-3 py-0.5 text-xs font-semibold rounded-full ${
                employee.status === 'ACTIVE' ? 'bg-green-500/20 text-green-400' :
                employee.status === 'ON_NOTICE' ? 'bg-yellow-500/20 text-yellow-400' :
                'bg-red-500/20 text-red-400'
              }`}>{employee.status}</span>
            </div>
            <p className="text-sm text-text-secondary mt-1">
              {employee.designation?.name || 'No designation'} · {employee.employeeCode ? `EMP-${employee.employeeCode}` : 'No code'}
            </p>
            <div className="flex flex-wrap gap-4 mt-3 text-sm text-text-muted">
              {employee.email && <span className="flex items-center gap-1.5"><Mail size={14} /> {employee.email}</span>}
              {employee.phone && <span className="flex items-center gap-1.5"><Phone size={14} /> {employee.phone}</span>}
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setShowLeave(true)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary-400 bg-primary-500/10 rounded-lg hover:bg-primary-500/20 transition-colors">
              <Plus size={14} /> Leave Balance
            </button>
            <button onClick={() => setShowEdit(true)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-500 transition-colors">
              <Edit3 size={14} /> Edit
            </button>
          </div>
        </div>

        {/* Tabs Navigation */}
        <div className="flex gap-6 mt-6 border-b border-border">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 text-sm font-medium transition-colors relative ${
                activeTab === tab.id ? 'text-primary-500' : 'text-text-muted hover:text-text-primary'
              }`}>
              {tab.label}
              {activeTab === tab.id && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500 rounded-t-full" />}
            </button>
          ))}
        </div>
      </div>

      <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Info Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <InfoCard title="Organization" icon={Building2}>
                <InfoRow label="Company" value={employee.office?.company?.name || employee.primaryCompanyId || '—'} />
                <InfoRow label="Office" value={employee.office?.name || '—'} />
                <InfoRow label="Department" value={employee.department?.name || '—'} />
                <InfoRow label="Designation" value={employee.designation?.name || '—'} />
              </InfoCard>

              <InfoCard title="Employment" icon={Briefcase}>
                <InfoRow label="Type" value={employee.employmentType?.replace('_', ' ') || 'Full Time'} />
                <InfoRow label="Joining Date" value={employee.joiningDate ? new Date(employee.joiningDate).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'} />
                <InfoRow label="Notice Period" value={employee.noticePeriodDays ? `${employee.noticePeriodDays} days` : '—'} />
                <InfoRow label="Reporting To" value={employee.reportingManager ? `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}` : '—'} />
              </InfoCard>

              <InfoCard title="Personal Details" icon={Users}>
                <InfoRow label="Gender" value={employee.gender?.replace('_', ' ') || '—'} />
                <InfoRow label="Date of Birth" value={employee.dateOfBirth ? new Date(employee.dateOfBirth).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'} />
                <InfoRow label="Blood Group" value={employee.bloodGroup || '—'} />
                <InfoRow label="Marital Status" value={employee.maritalStatus?.replace('_', ' ') || '—'} />
                <InfoRow label="Nationality" value={employee.nationality || '—'} />
              </InfoCard>

              <InfoCard title="Attendance" icon={Clock}>
                <InfoRow label="Multiple Check-ins" value={employee.allowMultipleCheckIn ? 'Enabled' : 'Disabled'} />
                <InfoRow label="Holiday Group" value={employee.holidayGroup?.name || 'Default'} />
              </InfoCard>

              <InfoCard title="Address" icon={MapPin}>
                <InfoRow label="Current" value={employee.currentAddress || '—'} />
                <InfoRow label="Permanent" value={employee.permanentAddress || '—'} />
              </InfoCard>

              <InfoCard title="System" icon={Shield}>
                <InfoRow label="Employee ID" value={employee.id} />
                <InfoRow label="Created" value={new Date(employee.createdAt).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' })} />
                <InfoRow label="Last Updated" value={new Date(employee.updatedAt).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' })} />
              </InfoCard>
            </div>

            {/* Leave Balance Section */}
            <LeaveBalanceSection employeeId={employee.id} />
          </div>
        )}

        {activeTab === 'documents' && <EmployeeDocumentsTab employeeId={employee.id} />}
        {activeTab === 'assets' && <EmployeeAssetsTab employeeId={employee.id} />}
        {activeTab === 'history' && <EmployeeHistoryTab employeeId={employee.id} />}
      </div>

      {/* Modals */}
      {showEdit && <EditEmployeeModal employee={employee} onClose={() => setShowEdit(false)} onSuccess={() => { setShowEdit(false); fetchEmployee(); }} />}
      {showLeave && <AssignLeaveModal employeeId={employee.id} onClose={() => setShowLeave(false)} onSuccess={() => { setShowLeave(false); fetchEmployee(); }} />}
    </div>
  );
}

// ─── LEAVE BALANCE SECTION ──────────────────

function LeaveBalanceSection({ employeeId }: { employeeId: string }) {
  const [balances, setBalances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const year = new Date().getFullYear();

  useEffect(() => {
    api.get(`/leave/allocations?employeeId=${employeeId}&year=${year}`)
      .then(res => setBalances(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [employeeId]);

  if (loading) return null;
  if (balances.length === 0) {
    return (
      <div className="bg-surface-card border border-border rounded-xl p-5">
        <h3 className="text-sm font-semibold text-text-primary mb-2">Leave Balance ({year})</h3>
        <p className="text-sm text-text-muted">No leave balances allocated for this year. Click "Leave Balance" to assign.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface-card border border-border rounded-xl p-5">
      <h3 className="text-sm font-semibold text-text-primary mb-4">Leave Balance ({year})</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {balances.map((b: any) => (
          <div key={b.id} className="bg-surface border border-border rounded-lg p-4 text-center">
            <p className="text-xs text-text-muted mb-1">{b.leaveType?.name || 'Unknown'}</p>
            <p className="text-2xl font-bold text-text-primary">{b.balance}</p>
            <div className="flex justify-center gap-3 mt-2 text-xs text-text-muted">
              <span>Alloc: {b.allocated}</span>
              <span>Used: {b.used}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── EDIT EMPLOYEE MODAL ────────────────────

function EditEmployeeModal({ employee, onClose, onSuccess }: { employee: any; onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({
    firstName: employee.firstName || '',
    lastName: employee.lastName || '',
    email: employee.email || '',
    phone: employee.phone || '',
    employeeCode: employee.employeeCode || '',
    gender: employee.gender || '',
    dateOfBirth: employee.dateOfBirth ? employee.dateOfBirth.split('T')[0] : '',
    bloodGroup: employee.bloodGroup || '',
    maritalStatus: employee.maritalStatus || '',
    nationality: employee.nationality || '',
    currentAddress: employee.currentAddress || '',
    permanentAddress: employee.permanentAddress || '',
    employmentType: employee.employmentType || 'FULL_TIME',
    joiningDate: employee.joiningDate ? employee.joiningDate.split('T')[0] : '',
    noticePeriodDays: employee.noticePeriodDays || '',
    reportingManagerId: employee.reportingManagerId || '',
    allowMultipleCheckIn: employee.allowMultipleCheckIn ?? true,
    primaryCompanyId: employee.primaryCompanyId || '',
    officeId: employee.officeId || '',
    departmentId: employee.departmentId || '',
    designationId: employee.designationId || '',
    shiftId: employee.shiftAssignments?.[0]?.shiftId || '',
    holidayGroupId: employee.holidayGroupId || '',
    userId: employee.userId || '',
    aadharNumber: employee.aadharNumber || '',
    panNumber: employee.panNumber || '',
    bankAccountNumber: employee.bankAccountNumber || '',
    bankName: employee.bankName || '',
    bankIfsc: employee.bankIfsc || '',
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

  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data || []));
    api.get('/org/designations').then(res => setDesignations(res.data.data || []));
    api.get('/users').then(res => setUsers(res.data.data || []));
    api.get('/employees?pageSize=100').then(res => setAllEmployees((res.data.data || []).filter((e: any) => e.id !== employee.id)));
  }, []);

  useEffect(() => {
    if (form.primaryCompanyId) {
      api.get(`/org/offices?companyId=${form.primaryCompanyId}`).then(res => setOffices(res.data.data || []));
      api.get(`/attendance/shifts?companyId=${form.primaryCompanyId}`).then(res => setShifts(res.data.data || []));
      api.get(`/org/holiday-groups?companyId=${form.primaryCompanyId}`).then(res => setHolidayGroups(res.data.data || []));
      api.get(`/org/departments?companyId=${form.primaryCompanyId}`).then(res => setDepartments(res.data.data || []));
    } else {
      setOffices([]); setShifts([]); setHolidayGroups([]); setDepartments([]);
    }
  }, [form.primaryCompanyId]);

  useEffect(() => {
    if (form.primaryCompanyId) {
      const params = new URLSearchParams({ companyId: form.primaryCompanyId });
      if (form.officeId) params.append('officeId', form.officeId);
      api.get(`/org/departments?${params.toString()}`).then(res => setDepartments(res.data.data || []));
    }
  }, [form.officeId]);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload: any = { ...form };
      Object.keys(payload).forEach(k => { if (payload[k] === '') payload[k] = undefined; });
      if (payload.noticePeriodDays) payload.noticePeriodDays = parseInt(payload.noticePeriodDays);
      await api.put(`/employees/${employee.id}`, payload);
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-4xl p-6 shadow-2xl my-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-text-primary">Edit Employee</h2>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary text-xl">&times;</button>
        </div>
        {error && <div className="mb-4 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Left Column */}
            <div className="space-y-5">
              <section>
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-primary-500 rounded-full" /> Basic Information
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="First Name *" required value={form.firstName} onChange={v => setForm({ ...form, firstName: v })} />
                  <Field label="Last Name *" required value={form.lastName} onChange={v => setForm({ ...form, lastName: v })} />
                  <Field label="Email" type="email" value={form.email} onChange={v => setForm({ ...form, email: v })} />
                  <Field label="Phone" value={form.phone} onChange={v => setForm({ ...form, phone: v })} />
                  <div className="col-span-2">
                     <Field label="Employee Code" value={form.employeeCode} onChange={v => setForm({ ...form, employeeCode: v })} />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-text-muted mb-1">Link User Account (Optional)</label>
                    <select value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                       <option value="">No Account</option>
                       {users.map(u => <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>)}
                    </select>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-accent-500 rounded-full" /> Personal Details
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <SelectField label="Gender" value={form.gender} onChange={v => setForm({ ...form, gender: v })}
                    options={[{ v: '', l: 'Not specified' }, { v: 'MALE', l: 'Male' }, { v: 'FEMALE', l: 'Female' }, { v: 'OTHER', l: 'Other' }]} />
                  <Field label="Date of Birth" type="date" value={form.dateOfBirth} onChange={v => setForm({ ...form, dateOfBirth: v })} />
                  <Field label="Blood Group" value={form.bloodGroup} onChange={v => setForm({ ...form, bloodGroup: v })} placeholder="e.g. O+, A-, B+" />
                  <SelectField label="Marital Status" value={form.maritalStatus} onChange={v => setForm({ ...form, maritalStatus: v })}
                    options={[{ v: '', l: 'Not specified' }, { v: 'SINGLE', l: 'Single' }, { v: 'MARRIED', l: 'Married' }, { v: 'DIVORCED', l: 'Divorced' }, { v: 'WIDOWED', l: 'Widowed' }]} />
                  <div className="col-span-2">
                    <Field label="Nationality" value={form.nationality} onChange={v => setForm({ ...form, nationality: v })} placeholder="e.g. Indian" />
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-purple-500 rounded-full" /> Identity & Financials
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Aadhar Number" value={form.aadharNumber} onChange={v => setForm({ ...form, aadharNumber: v })} />
                  <Field label="PAN Number" value={form.panNumber} onChange={v => setForm({ ...form, panNumber: v })} />
                  <Field label="Bank Name" value={form.bankName} onChange={v => setForm({ ...form, bankName: v })} />
                  <Field label="Bank Account" value={form.bankAccountNumber} onChange={v => setForm({ ...form, bankAccountNumber: v })} />
                  <div className="col-span-2">
                    <Field label="IFSC Code" value={form.bankIfsc} onChange={v => setForm({ ...form, bankIfsc: v })} />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-text-muted mb-1">Resume Upload</label>
                    <input type="file" className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 file:mr-2 file:py-0.5 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100" />
                  </div>
                </div>
              </section>
            </div>

            {/* Right Column */}
            <div className="space-y-5">
              <section>
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-emerald-500 rounded-full" /> Organization
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 md:col-span-1">
                    <label className="block text-xs text-text-muted mb-1">Company *</label>
                    <select required value={form.primaryCompanyId} onChange={(e) => setForm({ ...form, primaryCompanyId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                       <option value="">Select Company</option>
                       {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2 md:col-span-1">
                    <label className="block text-xs text-text-muted mb-1">Office *</label>
                    <select required disabled={!form.primaryCompanyId} value={form.officeId} onChange={(e) => setForm({ ...form, officeId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                       <option value="">Select Office</option>
                       {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2 md:col-span-1">
                    <label className="block text-xs text-text-muted mb-1">Department</label>
                    <select disabled={!form.officeId} value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                       <option value="">Select Department</option>
                       {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2 md:col-span-1">
                    <label className="block text-xs text-text-muted mb-1">Designation</label>
                    <select value={form.designationId} onChange={(e) => setForm({ ...form, designationId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                       <option value="">Select Designation</option>
                       {designations.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-green-500 rounded-full" /> Employment
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <SelectField label="Employment Type" value={form.employmentType} onChange={v => setForm({ ...form, employmentType: v })}
                    options={[{ v: 'FULL_TIME', l: 'Full Time' }, { v: 'PART_TIME', l: 'Part Time' }, { v: 'CONTRACT', l: 'Contract' }, { v: 'INTERN', l: 'Intern' }, { v: 'PROBATION', l: 'Probation' }]} />
                  <Field label="Joining Date" type="date" value={form.joiningDate} onChange={v => setForm({ ...form, joiningDate: v })} />
                  <Field label="Notice Period (days)" type="number" value={String(form.noticePeriodDays)} onChange={v => setForm({ ...form, noticePeriodDays: v })} />
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Reporting Manager</label>
                    <select value={form.reportingManagerId} onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}
                      className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                      <option value="">No Manager</option>
                      {allEmployees.map(emp => <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName} {emp.employeeCode ? `(EMP-${emp.employeeCode})` : ''}</option>)}
                    </select>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-blue-500 rounded-full" /> Setup & Address
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Shift Selection</label>
                    <select disabled={!form.primaryCompanyId} value={form.shiftId} onChange={(e) => setForm({ ...form, shiftId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                       <option value="">Default Shift</option>
                       {shifts.map(s => <option key={s.id} value={s.id}>{s.name} ({s.startTime}-{s.endTime})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted mb-1">Holiday Calendar</label>
                    <select disabled={!form.primaryCompanyId} value={form.holidayGroupId} onChange={(e) => setForm({ ...form, holidayGroupId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                       <option value="">Default Calendar</option>
                       {holidayGroups.map(hg => <option key={hg.id} value={hg.id}>{hg.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <Field label="Current Address" value={form.currentAddress} onChange={v => setForm({ ...form, currentAddress: v })} />
                  </div>
                  <div className="col-span-2">
                    <Field label="Permanent Address" value={form.permanentAddress} onChange={v => setForm({ ...form, permanentAddress: v })} />
                  </div>
                </div>
              </section>

              {/* Allow Multiple Check-Ins Toggle */}
              <div className="flex items-center justify-between py-3 px-4 bg-surface border border-border rounded-lg mt-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">Allow Multiple Check-ins</p>
                  <p className="text-xs text-text-muted">Enable if this employee can check in/out multiple times per day</p>
                </div>
                <button type="button" onClick={() => setForm({ ...form, allowMultipleCheckIn: !form.allowMultipleCheckIn })}
                  className={`relative w-11 h-6 rounded-full transition-colors ${form.allowMultipleCheckIn ? 'bg-primary-600' : 'bg-gray-600'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.allowMultipleCheckIn ? 'translate-x-5' : ''}`} />
                </button>
              </div>
            </div>

          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-5 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── ASSIGN LEAVE BALANCE MODAL ─────────────

function AssignLeaveModal({ employeeId, onClose, onSuccess }: { employeeId: string; onClose: () => void; onSuccess: () => void }) {
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const year = new Date().getFullYear();

  useEffect(() => {
    Promise.all([
      api.get('/leave/types'),
      api.get(`/leave/allocations?employeeId=${employeeId}&year=${year}`),
    ]).then(([typesRes, allocRes]) => {
      const types = typesRes.data.data || [];
      const allocs = allocRes.data.data || [];
      setLeaveTypes(types);
      // Build form: for each leave type, find existing allocation or default to 0
      const formData = types.map((t: any) => {
        const existing = allocs.find((a: any) => a.leaveTypeId === t.id);
        return {
          leaveTypeId: t.id,
          name: t.name,
          code: t.code,
          maxDaysPerYear: t.maxDaysPerYear,
          allocated: existing?.allocated || t.maxDaysPerYear || 0,
          used: existing?.used || 0,
          balance: existing?.balance || 0,
        };
      });
      setAllocations(formData);
    }).catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const updateAlloc = (index: number, value: number) => {
    setAllocations(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], allocated: value };
      return copy;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const alloc of allocations) {
        if (alloc.allocated > 0) {
          await api.post('/leave/allocations', {
            employeeId,
            leaveTypeId: alloc.leaveTypeId,
            year,
            allocated: alloc.allocated,
          });
        }
      }
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save allocations');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">Leave Balance — {year}</h2>
            <p className="text-xs text-text-muted">Set leave allocation for each leave type</p>
          </div>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary text-xl">&times;</button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" /></div>
        ) : leaveTypes.length === 0 ? (
          <p className="text-sm text-text-muted py-6 text-center">No leave types configured. Go to Settings → Leave to create leave types first.</p>
        ) : (
          <div className="space-y-3">
            {allocations.map((alloc, i) => (
              <div key={alloc.leaveTypeId} className="flex items-center justify-between bg-surface border border-border rounded-lg px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">{alloc.name}</p>
                  <p className="text-xs text-text-muted">
                    {alloc.code} · {alloc.maxDaysPerYear ? `Max: ${alloc.maxDaysPerYear}/yr` : 'Unlimited'}
                    {alloc.used > 0 ? ` · Used: ${alloc.used}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-text-muted">Days:</label>
                  <input type="number" min={0} max={365} value={alloc.allocated}
                    onChange={(e) => updateAlloc(i, parseFloat(e.target.value) || 0)}
                    className="w-20 px-3 py-1.5 bg-surface-light border border-border rounded-lg text-sm text-text-primary text-center focus:ring-2 focus:ring-primary-500 focus:outline-none" />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4 mt-4 border-t border-border">
          <button onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
          <button onClick={handleSave} disabled={saving || leaveTypes.length === 0}
            className="px-5 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">
            {saving ? 'Saving...' : 'Save Allocations'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── SHARED COMPONENTS ──────────────────────

function InfoCard({ title, icon: Icon, children }: { title: string; icon: any; children: React.ReactNode }) {
  return (
    <div className="bg-surface-card border border-border rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 rounded-lg bg-primary-500/10"><Icon size={16} className="text-primary-400" /></div>
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-start gap-2">
      <span className="text-xs text-text-muted shrink-0">{label}</span>
      <span className="text-xs text-text-primary text-right break-all">{value}</span>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-xs text-text-muted mb-1">{label}</label>
      <input type={type} required={required} value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
    </div>
  );
}

function SelectField({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { v: string; l: string }[];
}) {
  return (
    <div>
      <label className="block text-xs text-text-muted mb-1">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
        {options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </div>
  );
}
