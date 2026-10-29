import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import { 
  ArrowLeft, Mail, Phone, Building2, MapPin, Users, Briefcase, Clock, 
  Shield, Edit3, Plus, CalendarDays, Wallet, CreditCard, Award, 
  Activity, ChevronRight, Eye, UserX, RefreshCw, Trash2, Download, Camera, Star
} from 'lucide-react';
import RatingDetailModal from '../../components/ratings/RatingDetailModal';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';

import EmployeeDocumentsTab from '../../components/employees/EmployeeDocumentsTab';
import EmployeeAssetsTab from '../../components/employees/EmployeeAssetsTab';
import EmployeeHistoryTab from '../../components/employees/EmployeeHistoryTab';
import StatusCard from '../../components/dashboard/StatusCard';
import { getMonthDateRange, formatDisplayDate, formatDisplayTime } from '../../utils/date';
import * as XLSX from 'xlsx';

const formatINR = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission, user } = useAuthStore();
  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showEdit, setShowEdit] = useState(false);
  const [showLeave, setShowLeave] = useState(false);
  const [showSalary, setShowSalary] = useState(false);
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as 'dashboard' | 'profile_info' | 'documents' | 'assets' | 'history' | 'attendance_history') || 'dashboard';
  const [activeTab, setActiveTab] = useState<'dashboard' | 'profile_info' | 'documents' | 'assets' | 'history' | 'attendance_history'>(initialTab);
  
  const [showExitModal, setShowExitModal] = useState(false);
  const [exitReason, setExitReason] = useState('');
  const [exiting, setExiting] = useState(false);

  // Dashboard state variables
  const { setGlobalFilters } = useFilterStore();
  const [timeFilter, setTimeFilter] = useState('custom_month');
  const [customMonth, setCustomMonth] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  });
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().split('T')[0]);
  
  // Sync local filter changes back to global store if needed
  useEffect(() => { setGlobalFilters({ customMonth }); }, [customMonth, setGlobalFilters]);

  const [attendance, setAttendance] = useState<any[]>([]);
  const [leavesAlloc, setLeavesAlloc] = useState<any[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [salaryAssignment, setSalaryAssignment] = useState<any>(null);
  const [salarySlips, setSalarySlips] = useState<any[]>([]);
  const [dashLoading, setDashLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [employeeRating, setEmployeeRating] = useState<any>(null);
  const [showRatingDetails, setShowRatingDetails] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState<any>(null);
  const [exporting, setExporting] = useState(false);

  const fetchEmployee = () => {
    if (!id) return;
    setLoading(true);
    api.get(`/employees/${id}`)
      .then(res => setEmployee(res.data.data))
      .catch(() => navigate('/employees'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchEmployee(); }, [id]);

  useEffect(() => {
    if (!id) return;
    setDashLoading(true);
    const year = new Date().getFullYear();

    const fetchDashboard = async () => {
      try {
        let monthStartDate = '';
        let monthEndDate = '';

        if (timeFilter === 'custom_month' && customMonth) {
          const [y, m] = customMonth.split('-');
          const ms = new Date(parseInt(y), parseInt(m) - 1, 1);
          const me = new Date(parseInt(y), parseInt(m), 0);
          monthStartDate = ms.toISOString();
          monthEndDate = me.toISOString();
        } else if (timeFilter === 'custom_date' && attendanceDate) {
          const start = new Date(attendanceDate);
          start.setHours(0,0,0,0);
          const end = new Date(attendanceDate);
          end.setHours(23,59,59,999);
          monthStartDate = start.toISOString();
          monthEndDate = end.toISOString();
        } else {
           // Default to current month if all/7days not supported yet on employee details page
           const today = new Date();
           const ms = new Date(today.getFullYear(), today.getMonth(), 1);
           const me = new Date(today.getFullYear(), today.getMonth() + 1, 0);
           monthStartDate = ms.toISOString();
           monthEndDate = me.toISOString();
        }

        const results = await Promise.allSettled([
          api.get(`/attendance`, { params: { employeeId: id, startDate: monthStartDate, endDate: monthEndDate, pageSize: 30 } }).catch(() => ({ data: { data: [] } })),
          api.get(`/leave/allocations`, { params: { employeeId: id, year } }).catch(() => ({ data: { data: [] } })),
          api.get(`/leave/applications`, { params: { employeeId: id, startDate: monthStartDate, endDate: monthEndDate, pageSize: 10 } }).catch(() => ({ data: { data: [] } })),
          api.get(`/assets/employee/${id}`).catch(() => ({ data: { data: [] } })),
          api.get(`/travel-expense/expense-claims`, { params: { employeeId: id, startDate: monthStartDate, endDate: monthEndDate, pageSize: 10 } }).catch(() => ({ data: { data: [] } })),
          api.get(`/performance/goals?employeeId=${id}`).catch(() => ({ data: { data: [] } })),
          api.get(`/performance/reviews?employeeId=${id}`).catch(() => ({ data: { data: [] } })),
          api.get(`/payroll/assignments?employeeId=${id}`).catch(() => ({ data: { data: [] } })),
          api.get(`/payroll/slips?employeeId=${id}&pageSize=10`).catch(() => ({ data: { data: [] } })),
          api.get('/dashboard/stats', { params: { employeeId: id, timeFilter, customMonth, attendanceDate, isMonthView: timeFilter === 'custom_month' } }).catch(() => ({ data: { data: null } })),
          api.get(`/ratings/employee/${id}`).catch(() => ({ data: { data: null } }))
        ]);
      const getVal = (res: any) => res.status === 'fulfilled' ? (res.value.data?.data || res.value.data || []) : [];
      
      setAttendance(getVal(results[0]));
      setLeavesAlloc(getVal(results[1]));
      setLeaveRequests(getVal(results[2]));
      setExpenses(getVal(results[4]));
      setGoals(getVal(results[5]));
      setReviews(getVal(results[6]));
      
      const salaryAssignRes = results[7];
      if (salaryAssignRes.status === 'fulfilled') {
        const assignData = salaryAssignRes.value.data?.data || salaryAssignRes.value.data;
        setSalaryAssignment(Array.isArray(assignData) ? assignData[0] : assignData);
      } else {
        setSalaryAssignment(null);
      }

      setSalarySlips(getVal(results[8]));
      
      const statsRes = results[9];
      setStats(statsRes.status === 'fulfilled' ? (statsRes.value.data?.data || statsRes.value.data) : null);

      const ratingRes = results[10];
      setEmployeeRating(ratingRes?.status === 'fulfilled' ? (ratingRes.value.data?.data || null) : null);
      
        setDashLoading(false);
      } catch (err) {
        console.error("Error fetching dashboard details", err);
        setDashLoading(false);
      }
    };
    fetchDashboard();
  }, [id, timeFilter, customMonth, attendanceDate]);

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

  const handleExportData = async () => {
    try {
      setExporting(true);
      
      const today = new Date();
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
      const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];
      
      const [fullAtt, fullTravelLogs, fullExpenses, fullTravelReq, fullLeaves] = await Promise.all([
        api.get(`/attendance?employeeId=${id}&startDate=${monthStart}&endDate=${monthEnd}`),
        api.get(`/travel-logs/all?employeeId=${id}&startDate=${monthStart}&endDate=${monthEnd}`),
        api.get(`/travel-expense/expense-claims?employeeId=${id}&startDate=${monthStart}&endDate=${monthEnd}`),
        api.get(`/travel-expense/travel-requests?employeeId=${id}&startDate=${monthStart}&endDate=${monthEnd}`),
        api.get(`/leave/applications?employeeId=${id}&startDate=${monthStart}&endDate=${monthEnd}`)
      ]);

      const wb = XLSX.utils.book_new();

      // Sheet 1: Employee Details
      const profileData = [
        ['Employee Name', `${employee.firstName} ${employee.lastName}`],
        ['Employee Code', employee.employeeCode || 'N/A'],
        ['Email', employee.email],
        ['Phone', employee.phone || 'N/A'],
        ['Company', employee.office?.company?.name || employee.primaryCompanyId || 'N/A'],
        ['Office', employee.office?.name || 'N/A'],
        ['Department', employee.department?.name || 'N/A'],
        ['Designation', employee.designation?.name || 'N/A'],
        ['Employment Type', employee.employmentType?.replace('_', ' ') || 'Full Time'],
        ['Date of Joining', employee.joiningDate ? new Date(employee.joiningDate).toLocaleDateString() : 'N/A'],
        ['Notice Period', employee.noticePeriodDays ? `${employee.noticePeriodDays} days` : 'N/A'],
        ['Reporting To', employee.reportingManager ? `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}` : 'N/A'],
        ['Gender', employee.gender?.replace('_', ' ') || 'N/A'],
        ['Date of Birth', employee.dateOfBirth ? new Date(employee.dateOfBirth).toLocaleDateString() : 'N/A'],
        ['Blood Group', employee.bloodGroup || 'N/A'],
        ['Marital Status', employee.maritalStatus?.replace('_', ' ') || 'N/A'],
        ['Nationality', employee.nationality || 'N/A'],
        ['Current Address', employee.currentAddress || 'N/A'],
        ['Permanent Address', employee.permanentAddress || 'N/A'],
        ['Multiple Check-ins', employee.allowMultipleCheckIn ? 'Enabled' : 'Disabled'],
        ['Remote Check-in', employee.allowRemoteCheckIn ? 'Enabled' : 'Disabled'],
        ['Holiday Group', employee.holidayGroup?.name || 'Default'],
        ['Salary Basis', employee.salaryBasis || 'GROSS'],
        ['Base Salary', salaryAssignment ? formatINR(parseFloat(salaryAssignment.baseSalary)) : 'N/A'],
        ['PF / UAN Number', employee.pfNumber || 'N/A'],
        ['PF Eligible', employee.pfEligible ? 'Yes' : 'No'],
        ['ESI Number / IP', employee.esiNumber || 'N/A'],
        ['ESI Eligible', employee.esiEligible ? 'Yes' : 'No']
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(profileData), 'Profile Details');

      // Sheet 2: Daily Logs
      const dailyData = [['Date', 'Attendance', 'Leaves', 'Travel KM', 'Travel Req Amount', 'Expense Claim Amount']];
      
      const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
      for (let i = 1; i <= daysInMonth; i++) {
        const dStr = new Date(today.getFullYear(), today.getMonth(), i).toLocaleDateString('en-CA'); 
        
        const att = (fullAtt.data?.data || []).find((a: any) => a.date.startsWith(dStr));
        const attStatus = att ? att.status : '-';
        
        const tLog = (fullTravelLogs.data?.data || []).filter((t: any) => t.date.startsWith(dStr)).reduce((sum: number, t: any) => sum + parseFloat(t.totalKm || 0), 0);
        const tReq = (fullTravelReq.data?.data || []).filter((t: any) => t.travelStartDate.startsWith(dStr)).reduce((sum: number, t: any) => sum + parseFloat(t.estimatedCost || 0), 0);
        const exp = (fullExpenses.data?.data || []).filter((e: any) => (e.createdAt || '').startsWith(dStr)).reduce((sum: number, e: any) => sum + parseFloat(e.amount || e.totalAmount || 0), 0);
        
        const isOnLeave = (fullLeaves.data?.data || []).some((l: any) => {
           return dStr >= l.startDate.split('T')[0] && dStr <= l.endDate.split('T')[0] && (l.status === 'APPROVED' || l.workflowStatus === 'APPROVED');
        });

        dailyData.push([
          dStr, 
          attStatus,
          isOnLeave ? 'Yes' : 'No', 
          tLog > 0 ? tLog.toString() : '-', 
          tReq > 0 ? formatINR(tReq) : '-', 
          exp > 0 ? formatINR(exp) : '-'
        ]);
      }
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dailyData), 'Daily Logs');

      // Sheet 3: Totals
      const totalsData = [
        ['Metric', 'Value'],
        ['Total Present', stats?.attendance?.present || 0],
        ['Total Absent', stats?.attendance?.absent || 0],
        ['Total Leaves Approved', stats?.leaves?.approved || 0],
        ['Total Travel KM', stats?.travelLogs?.totalKm || 0],
        ['Total Travel Expense Amount', formatINR(stats?.travelLogs?.totalCost || 0)],
        ['Total Travel Request Amount', formatINR(stats?.travelRequests?.totalPayout || 0)],
        ['Total Expense Claim Amount', formatINR(stats?.expenses?.totalPayout || 0)]
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(totalsData), 'Monthly Totals');

      XLSX.writeFile(wb, `${employee.employeeCode || 'EMP'}_${employee.firstName}_Dashboard.xlsx`);
    } catch (err) {
      console.error('Failed to export data', err);
      alert('Failed to export data');
    } finally {
      setExporting(false);
    }
  };

  const handleCompleteExit = async () => {
    if (!confirm('Are you sure you want to exit this employee? This will immediately deactivate their account.')) return;
    setExiting(true);
    try {
      // First initiate exit to save the reason
      await api.post(`/employees/${id}/exit`, { exitDate: new Date().toISOString(), exitReason });
      // Then complete exit
      await api.post(`/employees/${id}/complete-exit`);
      setShowExitModal(false);
      fetchEmployee();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to exit employee');
    }
    setExiting(false);
  };

  const handleReactivate = async () => {
    if (!confirm('Are you sure you want to reactivate/re-hire this employee and restore their login account?')) return;
    try {
      await api.post(`/employees/${id}/reactivate`);
      alert('Employee reactivated successfully!');
      fetchEmployee();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reactivate employee');
    }
  };

  const handleDelete = async (isPermanent = false) => {
    const msg = isPermanent 
      ? 'Warning: Are you sure you want to PERMANENTLY delete this employee and all their records? This cannot be undone!'
      : 'Deactivate this employee and archive their credentials (so email and employee code can be re-used)?';
    if (!confirm(msg)) return;
    try {
      await api.delete(`/employees/${id}${isPermanent ? '?permanent=true' : ''}`);
      if (isPermanent) {
        alert('Employee permanently deleted');
        navigate('/employees');
      } else {
        alert('Employee deactivated and credentials archived');
        fetchEmployee();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete/archive employee');
    }
  };

  const fullName = `${employee.firstName} ${employee.lastName}`;
  const initials = `${employee.firstName?.[0] || ''}${employee.lastName?.[0] || ''}`.toUpperCase();

  const tabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'profile_info', label: 'Profile Info' },
    { id: 'documents', label: 'Documents' },
    { id: 'assets', label: 'Assets' },
    { id: 'attendance_history', label: 'Attendance History' },
    { id: 'history', label: 'Change Log' },
  ];

  return (
    <div className="space-y-6">
      {/* Back button */}
      <button onClick={() => navigate('/employees')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Employees
      </button>

      {/* Archived / Exited Notice */}
      {(employee.status === 'EXITED' || employee.isActive === false) && (
        <div className="bg-surface-card border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500 shrink-0"><UserX size={20} /></div>
            <div>
              <h4 className="text-sm font-medium text-text-primary">Employee Account is Exited / Inactive</h4>
              <p className="text-xs text-text-muted">
                {(employee.email?.includes('#archived#') || employee.employeeCode?.includes('#archived#')) ?
                  'Credentials have been archived so the email/employee code can be re-used for a new account.' :
                  'You can reactivate this employee or permanently delete their record if no longer needed.'}
              </p>
            </div>
          </div>
          <button onClick={handleReactivate} className="px-4 py-2 text-xs font-semibold bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded-xl transition-colors flex items-center gap-1.5 shrink-0">
            <RefreshCw size={14} /> Reactivate & Re-hire
          </button>
        </div>
      )}

      {/* Header Card */}
      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-start gap-5 flex-wrap">
          <div className="relative group shrink-0">
            {employee.profileImageUrl ? (
              <img
                src={employee.profileImageUrl}
                alt={fullName}
                className="w-16 h-16 rounded-2xl object-cover border border-border shadow-xs"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                  if ((e.target as HTMLElement).nextElementSibling) {
                    ((e.target as HTMLElement).nextElementSibling as HTMLElement).style.display = 'flex';
                  }
                }}
              />
            ) : null}
            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-white text-xl font-bold shadow-xs ${employee.profileImageUrl ? 'hidden' : 'flex'}`}>
              {initials}
            </div>
            <label className="absolute -bottom-1 -right-1 p-1.5 bg-surface-card hover:bg-surface border border-border rounded-lg cursor-pointer shadow-xs text-text-secondary hover:text-primary-600 transition-colors" title="Change Profile Photo">
              <Camera size={13} />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  if (e.target.files && e.target.files[0]) {
                    const fd = new FormData();
                    fd.append('avatar', e.target.files[0]);
                    try {
                      await api.post(`/employees/${employee.id}/avatar`, fd, {
                        headers: { 'Content-Type': 'multipart/form-data' }
                      });
                      fetchEmployee();
                    } catch (err) {
                      alert('Failed to update profile picture');
                    }
                  }
                }}
              />
            </label>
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
              {employee.designation?.name || 'No designation'} · {employee.employeeCode ? `EMP-${employee.employeeCode.split('#archived#')[0]}` : 'No code'}
            </p>
            <div className="flex flex-wrap gap-4 mt-3 text-sm text-text-muted">
              {employee.email && (
                <span className="flex items-center gap-1.5">
                  <Mail size={14} /> 
                  {employee.email.includes('#archived#') ? (
                    <span className="text-amber-500 italic" title="Email archived">
                      {employee.email.split('#archived#')[0]} (Archived)
                    </span>
                  ) : employee.email}
                </span>
              )}
              {employee.phone && <span className="flex items-center gap-1.5"><Phone size={14} /> {employee.phone}</span>}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            {user?.roles?.some(r => r.isSuperHR || r.scope === 'TENANT') && (
              <>
                <button onClick={() => setShowLeave(true)}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary-400 bg-primary-500/10 rounded-lg hover:bg-primary-500/20 transition-colors">
                  <Plus size={14} /> Leave Balance
                </button>
                <button onClick={() => setShowSalary(true)}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-accent-400 bg-accent-500/10 rounded-lg hover:bg-accent-500/20 transition-colors">
                  <Wallet size={14} /> Assign Salary
                </button>
              </>
            )}
            {employee.status === 'EXITED' || employee.isActive === false ? (
              <>
                <button onClick={handleReactivate}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-green-500/10 text-green-400 rounded-lg hover:bg-green-500/20 transition-colors"
                  title="Reactivate/Re-hire Employee & Linked User Account">
                  <RefreshCw size={14} /> Reactivate / Re-hire
                </button>
                <button onClick={() => handleDelete(true)}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-error-600/10 text-error-600 rounded-lg hover:bg-error-600/20 transition-colors"
                  title="Permanently Delete Employee Record">
                  <Trash2 size={14} /> Permanent Delete
                </button>
              </>
            ) : (
              hasPermission('employee:exit') && employee.status === 'ACTIVE' && (
                <button onClick={() => setShowExitModal(true)}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium border border-border rounded-lg text-text-secondary hover:error-500 hover:border-error-500 transition-colors">
                  <UserX size={14} /> Exit Employee
                </button>
              )
            )}
            <button 
              onClick={handleExportData}
              disabled={exporting || !stats}
              className="flex items-center gap-2 px-4 py-2 bg-surface border border-border hover:bg-surface-hover text-text-primary rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
            >
              <Download size={14} /> {exporting ? 'Exporting...' : 'Export Excel'}
            </button>
            {hasPermission('employee:edit') && (
              <button onClick={() => setShowEdit(true)} 
                className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
              >
                <Edit3 size={14} /> Edit
              </button>
            )}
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
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex items-center space-x-4 mb-4 bg-surface-card p-4 rounded-xl border border-border">
              <select
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value)}
                className="bg-surface text-text-primary border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="custom_month">Month View</option>
                <option value="custom_date">Day View</option>
              </select>

              {timeFilter === 'custom_month' && (
                <input
                  type="month"
                  value={customMonth}
                  onChange={(e) => setCustomMonth(e.target.value)}
                  className="bg-surface text-text-primary border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              )}

              {timeFilter === 'custom_date' && (
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="bg-surface text-text-primary border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              )}
            </div>

            {dashLoading ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 lg:grid-cols-3 md:grid-cols-2 gap-4 animate-pulse">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-32 bg-surface-card border border-border rounded-xl"></div>
                  ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-pulse">
                  <div className="lg:col-span-2 h-96 bg-surface-card border border-border rounded-xl"></div>
                  <div className="lg:col-span-1 h-96 bg-surface-card border border-border rounded-xl"></div>
                </div>
              </div>
            ) : (
              <>
                {/* Visual KPI Cards Grid - 5 Distinct Cards with Interactive Filter Navigation */}
                {(() => {
                  const isDailyView = timeFilter === 'custom_date';
                  const dateParam = isDailyView
                    ? `&startDate=${attendanceDate}&endDate=${attendanceDate}`
                    : (() => {
                        const { startDate, endDate } = getMonthDateRange(customMonth);
                        return `&startDate=${startDate}&endDate=${endDate}`;
                      })();

                  const isCurrentDay = isDailyView && attendanceDate === new Date().toISOString().split('T')[0];
                  let selfStatus = isCurrentDay ? 'Not Checked In' : 'Absent';
                  let selfColor = 'red';
                  if (isDailyView) {
                    if (stats?.attendance?.today?.present > 0) { selfStatus = 'Present'; selfColor = 'green'; }
                    else if (stats?.attendance?.today?.late > 0) { selfStatus = 'Late'; selfColor = 'yellow'; }
                    else if ((stats?.attendance?.today?.onLeave || 0) > 0) { selfStatus = 'On Leave'; selfColor = 'indigo'; }
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-5">
                      {/* 1. Attendance Card */}
                      {isDailyView ? (
                        <StatusCard
                          title="Attendance"
                          count={selfStatus}
                          color={selfColor as any}
                          icon={Clock}
                          onClick={() => navigate(`/attendance?tab=all-records&employeeId=${id}${dateParam}`)}
                        />
                      ) : (
                        <StatusCard
                          title="Attendance"
                          count={stats?.attendance?.present || 0}
                          total={`${stats?.attendance?.total || 0} Days`}
                          color="blue"
                          icon={Clock}
                          onClick={() => navigate(`/attendance?tab=all-records&employeeId=${id}${dateParam}`)}
                          subLinks={[
                            { label: "Present", count: stats?.attendance?.present || 0, color: "green", onClick: () => navigate(`/attendance?tab=all-records&employeeId=${id}&status=PRESENT${dateParam}`) },
                            { label: "Absent", count: stats?.attendance?.absent || 0, color: "red", onClick: () => navigate(`/attendance?tab=all-records&employeeId=${id}&status=ABSENT${dateParam}`) },
                            { label: "Late", count: stats?.attendance?.late || 0, color: "yellow", onClick: () => navigate(`/attendance?tab=all-records&employeeId=${id}&status=LATE${dateParam}`) },
                          ]}
                        />
                      )}

                      {/* 2. Leave Requests Card */}
                      <StatusCard
                        title="Leave Requests"
                        count={isDailyView ? (stats?.attendance?.today?.onLeave || 0) : (stats?.leaves?.total || 0)}
                        total={isDailyView ? "" : `${stats?.leaves?.total || 0} Requests`}
                        color="yellow"
                        icon={CalendarDays}
                        onClick={() => navigate(`/leave?tab=all-applications&employeeId=${id}${dateParam}`)}
                        subLinks={isDailyView ? undefined : [
                          { label: "Pending", count: stats?.leaves?.pending || 0, color: "yellow", onClick: () => navigate(`/leave?tab=all-applications&employeeId=${id}&status=PENDING${dateParam}`) },
                          { label: "Approved", count: stats?.leaves?.approved || 0, color: "green", onClick: () => navigate(`/leave?tab=all-applications&employeeId=${id}&status=APPROVED${dateParam}`) },
                          { label: "Rejected", count: stats?.leaves?.rejected || 0, color: "red", onClick: () => navigate(`/leave?tab=all-applications&employeeId=${id}&status=REJECTED${dateParam}`) }
                        ]}
                      />

                      {/* 3. Expense Claims Card */}
                      <StatusCard
                        title="Expense Claims"
                        count={formatINR(stats?.expenses?.totalPayout || 0)}
                        total={`${stats?.expenses?.total || 0} Claims`}
                        color="purple"
                        icon={CreditCard}
                        onClick={() => navigate(`/expenses?tab=team-claims&employeeId=${id}${dateParam}`)}
                        subLinks={isDailyView ? undefined : [
                          { label: "Pending", count: `${formatINR(stats?.expenses?.pendingPayout || 0)} (${stats?.expenses?.pending || 0})`, color: "yellow", onClick: () => navigate(`/expenses?tab=team-claims&employeeId=${id}&status=PENDING${dateParam}`) },
                          { label: "Approved", count: `${formatINR(stats?.expenses?.totalPayout || 0)} (${stats?.expenses?.approved || 0})`, color: "green", onClick: () => navigate(`/expenses?tab=team-claims&employeeId=${id}&status=HR_APPROVED${dateParam}`) }
                        ]}
                      />

                      {/* 4. Travel Requests Card (Travel Expenses & Advances) */}
                      <StatusCard
                        title="Travel Requests"
                        count={formatINR(stats?.travelRequests?.totalPayout || 0)}
                        total={`${stats?.travelRequests?.total || 0} Requests`}
                        color="yellow"
                        icon={Briefcase}
                        onClick={() => navigate(`/travel-expense?tab=team-applications&employeeId=${id}${dateParam}`)}
                        subLinks={isDailyView ? undefined : [
                          { label: "Pending", count: `${formatINR(stats?.travelRequests?.pendingPayout || 0)} (${stats?.travelRequests?.pending || 0})`, color: "yellow", onClick: () => navigate(`/travel-expense?tab=team-applications&employeeId=${id}&status=PENDING${dateParam}`) },
                          { label: "Approved", count: `${formatINR(stats?.travelRequests?.approvedPayout || stats?.travelRequests?.totalPayout || 0)} (${stats?.travelRequests?.approved || 0})`, color: "green", onClick: () => navigate(`/travel-expense?tab=team-applications&employeeId=${id}&status=COMPLETED${dateParam}`) }
                        ]}
                      />

                      {/* 5. Travel KM Card */}
                      <StatusCard
                        title="Travel KM"
                        count={formatINR(stats?.travelLogs?.totalCost || 0)}
                        total={`${stats?.travelLogs?.totalKm || 0} km`}
                        color="blue"
                        icon={MapPin}
                        onClick={() => navigate(`/travel-logs?tab=all&employeeId=${id}${dateParam}`)}
                        subLinks={isDailyView ? undefined : [
                          { label: "Pending", count: `${formatINR(stats?.travelLogs?.pendingCost || 0)} (${stats?.travelLogs?.pending || 0})`, color: "yellow", onClick: () => navigate(`/travel-logs?tab=all&employeeId=${id}&status=SUBMITTED${dateParam}`) },
                          { label: "Approved", count: `${formatINR(stats?.travelLogs?.approvedCost || 0)} (${stats?.travelLogs?.approved || 0})`, color: "green", onClick: () => navigate(`/travel-logs?tab=all&employeeId=${id}&status=COMPLETED${dateParam}`) }
                        ]}
                      />

                      {/* 6. Performance Rating Card */}
                      <StatusCard
                        title="Performance Rating"
                        count={employeeRating?.overallAverage ? `${employeeRating.overallAverage.toFixed(1)} / 10` : "—"}
                        total={employeeRating?.monthsRated > 0 ? `${employeeRating.monthsRated} Review${employeeRating.monthsRated > 1 ? 's' : ''}` : "No Reviews"}
                        color="yellow"
                        icon={Star}
                        onClick={() => setShowRatingDetails(true)}
                        subLinks={[
                          { label: "Details", count: "View Breakdown", color: "yellow", onClick: () => setShowRatingDetails(true) }
                        ]}
                      />
                    </div>
                  );
                })()}

                {/* Dashboard Core Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* Left Column (col-span-2) */}
                  <div className="lg:col-span-2 space-y-6">
                    
                    {/* Reporting Structure Hierarchy */}
                    <div className="bg-surface-card border border-border rounded-xl p-6">
                      <h3 className="text-sm font-bold text-text-primary mb-4 flex items-center gap-2">
                        <Users size={16} className="text-primary-500" /> Reporting Structure & Context
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Manager */}
                        <div className="bg-surface border border-border rounded-lg p-4">
                          <p className="text-xs text-text-muted mb-2 uppercase font-semibold">Reporting To</p>
                          {employee.reportingManager ? (
                            <div 
                              onClick={() => navigate(`/employees/${employee.reportingManager.id}`)}
                              className="flex items-center gap-3 cursor-pointer hover:bg-surface-hover p-1.5 rounded-lg transition-colors"
                            >
                              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-primary-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
                                {employee.reportingManager.firstName[0]}{employee.reportingManager.lastName[0]}
                              </div>
                              <div className="min-w-0">
                                <p className={`text-sm font-medium truncate ${employee.reportingManager.isActive === false || employee.reportingManager.status === 'EXITED' ? 'text-error-600' : 'text-text-primary'}`}>{employee.reportingManager.firstName} {employee.reportingManager.lastName}</p>
                                <p className="text-xs text-text-muted truncate">Code: {employee.reportingManager.employeeCode || '—'}</p>
                              </div>
                            </div>
                          ) : (
                            <p className="text-sm text-text-muted italic py-1">No direct manager assigned.</p>
                          )}
                        </div>

                        {/* Direct Reports */}
                        <div className="bg-surface border border-border rounded-lg p-4">
                          <p className="text-xs text-text-muted mb-2 uppercase font-semibold">Direct Reports ({employee.directReports?.length || 0})</p>
                          {employee.directReports && employee.directReports.length > 0 ? (
                            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                              {employee.directReports.map((report: any) => (
                                <div 
                                  key={report.id}
                                  onClick={() => navigate(`/employees/${report.id}`)}
                                  className="flex items-center gap-3 cursor-pointer hover:bg-surface-hover p-1 rounded-lg transition-colors"
                                >
                                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-teal-500 to-green-500 flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                                    {report.firstName[0]}{report.lastName[0]}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className={`text-xs font-medium truncate ${report.isActive === false || report.status === 'EXITED' ? 'text-error-600' : 'text-text-primary'}`}>{report.firstName} {report.lastName}</p>
                                  </div>
                                  <ChevronRight size={14} className="text-text-muted shrink-0" />
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-text-muted italic py-1">No direct reports.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Attendance Insights */}
                    <div className="bg-surface-card border border-border rounded-xl p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                        <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                          <Activity size={16} className="text-primary-500" /> Attendance Trends & Logs
                        </h3>
                        <span className="text-xs text-text-muted">Last 30 records</span>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Daily Status Grid */}
                        <div className="md:col-span-1 bg-surface border border-border rounded-lg p-4">
                          <p className="text-xs text-text-muted mb-3 uppercase font-semibold">Recent Statuses</p>
                          {attendance.length > 0 ? (
                            <div className="grid grid-cols-5 gap-2">
                              {attendance.slice(0, 15).map((a, idx) => {
                                const statusColor = 
                                  a.status === 'PRESENT' ? 'bg-green-500/20 text-green-500 border border-green-500/30' :
                                  a.status === 'HALF_DAY' ? 'bg-yellow-500/20 text-yellow-500 border border-yellow-500/30' :
                                  a.status === 'ABSENT' ? 'bg-red-500/20 text-red-500 border border-red-500/30' :
                                  'bg-text-muted/10 text-text-muted border border-border';
                                const formattedDate = new Date(a.date).toLocaleDateString('en', { month: 'short', day: 'numeric' });
                                return (
                                  <div 
                                    key={idx} 
                                    title={`${formattedDate}: ${a.status}`}
                                    className={`aspect-square flex flex-col items-center justify-center rounded text-[10px] font-bold ${statusColor}`}
                                  >
                                    <span>{new Date(a.date).getDate()}</span>
                                    <span className="text-[7px] scale-90 opacity-80">{a.status[0]}</span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-xs text-text-muted italic py-4 text-center">No attendance logs available.</p>
                          )}
                          <div className="mt-4 flex flex-wrap gap-2 text-[9px] text-text-secondary">
                            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-green-500" /> Present</span>
                            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-yellow-500" /> Half Day</span>
                            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-red-500" /> Absent</span>
                          </div>
                        </div>

                        {/* Working Hours Chart */}
                        <div className="md:col-span-2 bg-surface border border-border rounded-lg p-4">
                          <p className="text-xs text-text-muted mb-3 uppercase font-semibold">Daily Working Hours (Recent check-ins)</p>
                          <div className="h-48 w-full min-h-[160px]">
                            {attendance.length > 0 ? (
                              <ResponsiveContainer width="100%" height={160} minHeight={160}>
                                <BarChart
                                  data={[...attendance].reverse().slice(-7).map(a => ({
                                    date: new Date(a.date).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
                                    hours: a.workingHours || 0
                                  }))}
                                  margin={{ top: 5, right: 5, left: -25, bottom: 5 }}
                                >
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.1} />
                                  <XAxis dataKey="date" tick={{ fill: 'var(--color-text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                                  <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                                  <Tooltip 
                                    contentStyle={{ background: 'var(--color-surface-card)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                                    labelStyle={{ color: 'var(--color-text-primary)', fontSize: 11, fontWeight: 'bold' }}
                                    itemStyle={{ color: 'var(--color-primary-500)', fontSize: 11 }}
                                  />
                                  <Bar dataKey="hours" name="Hours Worked" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={28} />
                                </BarChart>
                              </ResponsiveContainer>
                            ) : (
                              <div className="h-full flex items-center justify-center text-xs text-text-muted italic">No hours data available.</div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Performance & Goals */}
                    <div className="bg-surface-card border border-border rounded-xl p-6">
                      <h3 className="text-sm font-bold text-text-primary mb-4 flex items-center gap-2">
                        <Award size={16} className="text-primary-500" /> Performance appraisal & Goals
                      </h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Appraisal Ratings */}
                        <div className="bg-surface border border-border rounded-lg p-4 flex flex-col justify-between">
                          <div>
                            <p className="text-xs text-text-muted mb-3 uppercase font-semibold">Latest Appraisal Review</p>
                            {reviews && reviews.length > 0 ? (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-text-secondary">Cycle: {reviews[0].cycle}</span>
                                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-primary-500/20 text-primary-400">
                                    Rating: {reviews[0].score || reviews[0].rating || '—'}
                                  </span>
                                </div>
                                <p className="text-xs text-text-primary font-medium">"{reviews[0].feedback || reviews[0].remarks || 'No remarks provided.'}"</p>
                                <p className="text-[10px] text-text-muted">Reviewed by: {reviews[0].reviewer?.firstName || 'Manager'}</p>
                              </div>
                            ) : (
                              <p className="text-xs text-text-muted italic py-4 text-center">No performance appraisals logged yet.</p>
                            )}
                          </div>
                          {reviews && reviews.length > 1 && (
                            <button 
                              onClick={() => navigate('/performance')} 
                              className="mt-4 text-left text-xs font-medium text-primary-500 hover:text-primary-400 flex items-center gap-1"
                            >
                              View historical appraisals <ChevronRight size={12} />
                            </button>
                          )}
                        </div>

                        {/* Active Goals / KPIs */}
                        <div className="bg-surface border border-border rounded-lg p-4">
                          <p className="text-xs text-text-muted mb-3 uppercase font-semibold">Active Goals & KPIs</p>
                          {goals && goals.length > 0 ? (
                            <div className="space-y-3">
                              {goals.slice(0, 3).map((goal: any, idx: number) => {
                                const current = parseFloat(goal.currentValue) || 0;
                                const target = parseFloat(goal.targetValue) || 100;
                                const percent = Math.min(Math.round((current / target) * 100), 100);
                                return (
                                  <div key={idx} className="space-y-1">
                                    <div className="flex justify-between text-xs">
                                      <span className="font-medium text-text-secondary truncate max-w-[70%]">{goal.title}</span>
                                      <span className="font-bold text-text-primary">{percent}%</span>
                                    </div>
                                    <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                                      <div className="bg-gradient-to-r from-primary-500 to-indigo-500 h-full rounded-full" style={{ width: `${percent}%` }} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-xs text-text-muted italic py-4 text-center">No active performance goals.</p>
                          )}
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Right Column (col-span-1) */}
                  <div className="space-y-6">
                    
                    {/* Salary & Payroll Structure */}
                    <div className="bg-surface-card border border-border rounded-xl p-6">
                      <h3 className="text-sm font-bold text-text-primary mb-4 flex items-center gap-2">
                        <Wallet size={16} className="text-primary-500" /> Salary & Pay Slips
                      </h3>

                      <div className="space-y-4">
                        {/* Current Salary assignment */}
                        <div className="bg-surface border border-border rounded-lg p-4">
                          <p className="text-xs text-text-muted mb-2 uppercase font-semibold">Current Assignment</p>
                          {salaryAssignment ? (
                            <div>
                              <p className="text-lg font-bold text-text-primary">₹{parseFloat(salaryAssignment.baseSalary).toLocaleString('en-IN')}</p>
                              <p className="text-xs text-text-secondary">Structure: {salaryAssignment.salaryStructure?.name || 'Standard'}</p>
                              <p className="text-[10px] text-text-muted">Effective From: {new Date(salaryAssignment.effectiveFrom).toLocaleDateString()}</p>
                            </div>
                          ) : (
                            <p className="text-sm text-text-muted italic py-1">No salary structure assigned.</p>
                          )}
                        </div>

                        {/* Recent slips */}
                        <div>
                          <p className="text-xs text-text-muted mb-2 uppercase font-semibold">Recent Salary Slips</p>
                          {salarySlips && salarySlips.length > 0 ? (
                            <div className="border border-border rounded-lg overflow-hidden bg-surface">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-surface-lighter text-text-muted font-semibold">
                                  <tr className="border-b border-border">
                                    <th className="px-3 py-2">Month</th>
                                    <th className="px-3 py-2">Net Pay</th>
                                    <th className="px-3 py-2 text-right">Action</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {salarySlips.slice(0, 4).map((slip: any) => (
                                    <tr key={slip.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                                      <td className="px-3 py-2 font-medium text-text-primary">{slip.month}</td>
                                      <td className="px-3 py-2 text-text-secondary font-semibold">₹{parseFloat(slip.netSalary).toLocaleString('en-IN')}</td>
                                      <td className="px-3 py-2 text-right">
                                        <button 
                                          onClick={() => setSelectedSlip(slip)}
                                          className="p-1 rounded bg-primary-500/10 text-primary-500 hover:bg-primary-500/20"
                                        >
                                          <Eye size={12} />
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="text-xs text-text-muted italic py-2 text-center bg-surface border border-border rounded-lg">No salary slips processed yet.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Leave Balance Details */}
                    <div className="bg-surface-card border border-border rounded-xl p-6">
                      <h3 className="text-sm font-bold text-text-primary mb-4 flex items-center gap-2">
                        <CalendarDays size={16} className="text-primary-500" /> Leaves & Applications
                      </h3>

                      <div className="space-y-4">
                        {/* Circular/Linear progress balance */}
                        <div className="space-y-3">
                          <p className="text-xs text-text-muted uppercase font-semibold">Allocations & Usage</p>
                          {leavesAlloc && leavesAlloc.length > 0 ? (
                            <div className="space-y-2">
                              {leavesAlloc.map((bal: any) => {
                                const allocated = bal.allocated || 0;
                                const used = bal.used || 0;
                                const pct = allocated > 0 ? Math.min(Math.round((used / allocated) * 100), 100) : 0;
                                return (
                                  <div key={bal.id} className="bg-surface border border-border rounded-lg p-3">
                                    <div className="flex justify-between text-xs mb-1">
                                      <span className="font-semibold text-text-secondary">{bal.leaveType?.name || 'Leaves'}</span>
                                      <span className="text-text-primary font-bold">{bal.balance} left <span className="text-[10px] text-text-muted font-normal">/ {allocated} days</span></span>
                                    </div>
                                    <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                                      <div className="bg-yellow-500 h-full rounded-full" style={{ width: `${100 - pct}%` }} />
                                    </div>
                                    <div className="flex justify-between text-[9px] text-text-muted mt-1">
                                      <span>Used: {used} d</span>
                                      <span>Allocated: {allocated} d</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-xs text-text-muted italic py-3 text-center bg-surface border border-border rounded-lg">No leave balances allocated.</p>
                          )}
                        </div>

                        {/* Recent applications */}
                        <div>
                          <p className="text-xs text-text-muted mb-2 uppercase font-semibold">Recent Requests</p>
                          {leaveRequests && leaveRequests.length > 0 ? (
                            <div className="border border-border rounded-lg overflow-hidden bg-surface">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-surface-lighter text-text-muted font-semibold">
                                  <tr className="border-b border-border">
                                    <th className="px-3 py-2">Dates</th>
                                    <th className="px-3 py-2">Days</th>
                                    <th className="px-3 py-2 text-right">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {leaveRequests.slice(0, 4).map((req: any) => {
                                    const reqStatus = req.workflowStatus || req.status || 'SUBMITTED';
                                    const statusBadgeColor = 
                                      reqStatus === 'APPROVED' || reqStatus === 'HR_APPROVED' || reqStatus === 'MANAGER_APPROVED' ? 'bg-green-500/10 text-green-500' :
                                      reqStatus === 'REJECTED' ? 'bg-red-500/10 text-red-500' : 'bg-yellow-500/10 text-yellow-500';
                                    
                                    return (
                                      <tr key={req.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                                        <td className="px-3 py-2 text-text-primary min-w-[70px] truncate">
                                          {new Date(req.startDate).toLocaleDateString('en', { month: 'short', day: 'numeric' })}
                                        </td>
                                        <td className="px-3 py-2 text-text-secondary">{req.numberOfDays} d</td>
                                        <td className="px-3 py-2 text-right">
                                          <span className={`inline-flex px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold ${statusBadgeColor}`}>
                                            {reqStatus.replace('_APPROVED', '')}
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="text-xs text-text-muted italic py-2 text-center bg-surface border border-border rounded-lg">No leave applications found.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expense Claims / Travel Log */}
                    <div className="bg-surface-card border border-border rounded-xl p-6">
                      <h3 className="text-sm font-bold text-text-primary mb-4 flex items-center gap-2">
                        <CreditCard size={16} className="text-primary-500" /> Recent Expense Claims
                      </h3>
                      {expenses && expenses.length > 0 ? (
                        <div className="border border-border rounded-lg overflow-hidden bg-surface text-xs">
                          <table className="w-full text-left">
                            <thead className="bg-surface-lighter text-text-muted font-semibold">
                              <tr className="border-b border-border">
                                <th className="px-3 py-2">Description</th>
                                <th className="px-3 py-2">Amount</th>
                                <th className="px-3 py-2 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {expenses.slice(0, 4).map((claim: any) => {
                                const claimStatus = claim.status || 'SUBMITTED';
                                const statusBadgeColor = 
                                  claimStatus === 'APPROVED' || claimStatus === 'PAID' ? 'bg-green-500/10 text-green-500' :
                                  claimStatus === 'REJECTED' ? 'bg-red-500/10 text-red-500' : 'bg-yellow-500/10 text-yellow-500';
                                return (
                                  <tr key={claim.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                                    <td className="px-3 py-2 font-medium text-text-primary truncate max-w-[100px]" title={claim.description || claim.purpose}>
                                      {claim.description || claim.purpose || 'Claim'}
                                    </td>
                                    <td className="px-3 py-2 text-text-secondary font-semibold">₹{parseFloat(claim.amount).toLocaleString('en-IN')}</td>
                                    <td className="px-3 py-2 text-right">
                                      <span className={`inline-flex px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold ${statusBadgeColor}`}>
                                        {claimStatus}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-xs text-text-muted italic py-3 text-center bg-surface border border-border rounded-lg">No claims found.</p>
                      )}
                    </div>

                  </div>

                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'profile_info' && (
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
                <InfoRow label="Remote Check-in" value={employee.allowRemoteCheckIn ? 'Enabled' : 'Disabled'} />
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

              <InfoCard title="Statutory Setup" icon={Wallet}>
                <InfoRow label="Salary Basis" value={employee.salaryBasis || 'GROSS'} />
                <InfoRow label="PF / UAN Number" value={employee.pfNumber || '—'} />
                <InfoRow label="PF Eligible" value={employee.pfEligible ? 'Yes' : 'No'} />
                {employee.pfEligible && <InfoRow label="PF % Override" value={employee.pfPercentage != null ? `${employee.pfPercentage}%` : 'Default'} />}
                <InfoRow label="ESI Number / IP" value={employee.esiNumber || '—'} />
                <InfoRow label="ESI Eligible" value={employee.esiEligible ? 'Yes' : 'No'} />
                {employee.esiEligible && <InfoRow label="ESI % Override" value={employee.esiPercentage != null ? `${employee.esiPercentage}%` : 'Default'} />}
                <InfoRow label="Skip Attendance LOP" value={employee.ignoreAttendance ? 'Yes (Fixed Salary)' : 'No (Calculated)'} />
              </InfoCard>
            </div>

            {/* Leave Balance Section */}
            <LeaveBalanceSection employeeId={employee.id} />
          </div>
        )}

        {activeTab === 'documents' && <EmployeeDocumentsTab employeeId={employee.id} onProfileUpdated={fetchEmployee} />}
        {activeTab === 'assets' && <EmployeeAssetsTab employeeId={employee.id} />}
        {activeTab === 'attendance_history' && <AttendanceHistoryTab employeeId={employee.id} />}
        {activeTab === 'history' && <EmployeeHistoryTab employeeId={employee.id} />}
      </div>

      {showExitModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold mb-4 text-error-600">Exit Employee</h3>
            <p className="text-sm text-text-muted mb-4">
              This will mark <strong>{employee.firstName} {employee.lastName}</strong> as EXITED and immediately deactivate their associated user account.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-1">Reason for Exit</label>
                <textarea 
                  value={exitReason} 
                  onChange={e => setExitReason(e.target.value)} 
                  className="w-full px-3 py-2 border border-border rounded-lg bg-surface" 
                  rows={3} 
                  placeholder="Resignation, Termination, etc."
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowExitModal(false)} className="px-4 py-2 text-text-secondary hover:text-text-primary">Cancel</button>
              <button onClick={handleCompleteExit} disabled={exiting} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-500 disabled:opacity-50">
                {exiting ? 'Processing...' : 'Confirm Exit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showEdit && <EditEmployeeModal employee={employee} onClose={() => setShowEdit(false)} onSuccess={() => { setShowEdit(false); fetchEmployee(); }} />}
      {showLeave && <AssignLeaveModal employeeId={employee.id} onClose={() => setShowLeave(false)} onSuccess={() => { setShowLeave(false); fetchEmployee(); }} />}
      {showSalary && <AssignSalaryModal employeeId={employee.id} onClose={() => setShowSalary(false)} onSuccess={() => { setShowSalary(false); fetchEmployee(); }} />}
      {selectedSlip && <SalarySlipModal slip={selectedSlip} onClose={() => setSelectedSlip(null)} />}
      {showRatingDetails && (
        <RatingDetailModal
          employeeId={employee.id}
          employeeName={`${employee.firstName} ${employee.lastName}`}
          onClose={() => setShowRatingDetails(false)}
        />
      )}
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
    allowRemoteCheckIn: employee.allowRemoteCheckIn ?? false,
    primaryCompanyId: employee.primaryCompanyId || '',
    officeId: employee.officeId || '',
    departmentId: employee.departmentId || '',
    designationId: employee.designationId || '',
    shiftId: employee.shiftAssignments?.[0]?.shiftId || '',
    holidayGroupId: employee.holidayGroupId || '',
    userId: employee.userId || '',
    roleId: '', // We don't fetch roleId, we'll just allow assigning a new one
    aadharNumber: employee.aadharNumber || '',
    panNumber: employee.panNumber || '',
    bankAccountNumber: employee.bankAccountNumber || '',
    bankName: employee.bankName || '',
    bankIfsc: employee.bankIfsc || '',
    perKmRate: employee.perKmRate || '',
    pfNumber: employee.pfNumber || '',
    esiNumber: employee.esiNumber || '',
    pfEligible: employee.pfEligible ?? true,
    pfPercentage: employee.pfPercentage || '',
    esiEligible: employee.esiEligible ?? true,
    esiPercentage: employee.esiPercentage || '',
    ignoreAttendance: employee.ignoreAttendance ?? false,
    salaryBasis: employee.salaryBasis || 'GROSS',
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
  const [roles, setRoles] = useState<any[]>([]);

  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data || []));
    api.get('/org/departments?pageSize=100').then(res => setDepartments(res.data.data || []));
    api.get('/org/designations?pageSize=100').then(res => setDesignations(res.data.data || []));
    api.get('/users?pageSize=1000').then(res => {
      const validUsers = (res.data.data || []).filter((u: any) => 
        !u.userRoles?.some((ur: any) => ur.role?.name === 'Super Admin' || ur.role?.name === 'SuperAdmin') &&
        (!u.employee || u.id === employee.userId)
      );
      setUsers(validUsers);
    });
    api.get('/roles').then(res => setRoles(res.data.data || []));
    api.get('/employees?pageSize=1000').then(res => setAllEmployees((res.data.data || []).filter((e: any) => e.id !== employee.id)));
  }, [employee]);

  // Autofill role when user is selected
  useEffect(() => {
    if (form.userId && !form.roleId) {
      const user = users.find(u => u.id === form.userId);
      if (user && user.userRoles && user.userRoles.length > 0) {
        setForm(prev => ({ ...prev, roleId: user.userRoles[0].roleId }));
      }
    }
  }, [form.userId, form.roleId, users]);

  // Filter users based on role selection
  const displayedUsers = users.filter(u => {
    if (!form.roleId) return true;
    return u.userRoles?.some((ur: any) => ur.roleId === form.roleId) || !u.userRoles || u.userRoles.length === 0;
  });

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
      if (payload.perKmRate) payload.perKmRate = parseFloat(payload.perKmRate);
      if (payload.pfPercentage) payload.pfPercentage = parseFloat(payload.pfPercentage);
      if (payload.esiPercentage) payload.esiPercentage = parseFloat(payload.esiPercentage);
      await api.put(`/employees/${employee.id}`, payload);
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-start justify-center p-4 pt-8 overflow-y-auto" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-4xl p-6 shadow-2xl mb-8 mt-4" onClick={(e) => e.stopPropagation()}>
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
                  <div className="col-span-1">
                    <label className="block text-xs text-text-muted mb-1">Link User Account (Optional)</label>
                    <select value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                       <option value="">No Account</option>
                       {displayedUsers.map(u => <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>)}
                    </select>
                  </div>
                  <div className="col-span-1">
                    <label className="block text-xs text-text-muted mb-1">Assign System Role</label>
                    <select value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500">
                       <option value="">No Change</option>
                       {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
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
                  <Field label="PAN Number" value={form.panNumber} onChange={v => setForm({ ...form, panNumber: v.toUpperCase() })} />
                  <Field label="Bank Name" value={form.bankName} onChange={v => setForm({ ...form, bankName: v })} />
                  <Field label="Bank Account" value={form.bankAccountNumber} onChange={v => setForm({ ...form, bankAccountNumber: v })} />
                  <Field label="PF / UAN Number" value={form.pfNumber} onChange={v => setForm({ ...form, pfNumber: v })} placeholder="e.g. 101234567890" />
                  <Field label="ESI Number / IP" value={form.esiNumber} onChange={v => setForm({ ...form, esiNumber: v })} placeholder="e.g. 31000000000000001" />
                  <div className="col-span-2">
                    <Field label="IFSC Code" value={form.bankIfsc} onChange={v => setForm({ ...form, bankIfsc: v })} />
                  </div>
                  <div className="col-span-2">
                    <Field label="Per KM Travel Rate (₹)" type="number" value={form.perKmRate} onChange={v => setForm({ ...form, perKmRate: v })} placeholder="e.g. 10.0" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-text-muted mb-1">Resume Upload</label>
                    <input type="file" onChange={async (e) => {
                      if (!e.target.files || !e.target.files[0]) return;
                      const file = e.target.files[0];
                      const formData = new FormData();
                      formData.append('file', file);
                      formData.append('employeeId', employee.id);
                      formData.append('documentType', 'OTHER');
                      try {
                        await api.post('/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' }});
                        alert('Document uploaded successfully. It is now visible in the Documents tab.');
                      } catch (err) {
                        alert('Document upload failed');
                      }
                    }} className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500 file:mr-2 file:py-0.5 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100" />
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
                    <SearchableEmployeeSelect 
                      employees={allEmployees} 
                      value={form.reportingManagerId} 
                      onChange={val => setForm({...form, reportingManagerId: val})} 
                      placeholder="No Manager" 
                    />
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

              {/* Allow Remote Check-In Toggle */}
              <div className="flex items-center justify-between py-3 px-4 bg-surface border border-border rounded-lg mt-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">Allow Remote Check-in</p>
                  <p className="text-xs text-text-muted">Enable if this employee can check in without location/geofence restriction</p>
                </div>
                <button type="button" onClick={() => setForm({ ...form, allowRemoteCheckIn: !form.allowRemoteCheckIn })}
                  className={`relative w-11 h-6 rounded-full transition-colors ${form.allowRemoteCheckIn ? 'bg-primary-600' : 'bg-gray-600'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.allowRemoteCheckIn ? 'translate-x-5' : ''}`} />
                </button>
              </div>

              {/* PF and ESI Toggles */}
              <section className="mt-5">
                <h3 className="text-sm font-semibold text-text-secondary mb-3 flex items-center gap-2">
                  <div className="w-1 h-4 bg-orange-500 rounded-full" /> Statutory Setup
                </h3>
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2 py-3 px-4 bg-surface border border-border rounded-lg">
                    <label className="text-sm font-medium text-text-primary mb-1">Salary Basis</label>
                    <select 
                      value={form.salaryBasis} 
                      onChange={(e) => setForm({ ...form, salaryBasis: e.target.value })}
                      className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="GROSS">Gross (Base for Statutory Deductions)</option>
                      <option value="CTC">CTC (Cost to Company)</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-2 py-3 px-4 bg-surface border border-border rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-text-primary">Eligible for PF</p>
                        <p className="text-xs text-text-muted">Include this employee in PF deductions</p>
                      </div>
                      <button type="button" onClick={() => setForm({ ...form, pfEligible: !form.pfEligible })}
                        className={`relative w-11 h-6 rounded-full transition-colors ${form.pfEligible ? 'bg-primary-600' : 'bg-gray-600'}`}>
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.pfEligible ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>
                    {form.pfEligible && (
                      <div className="mt-2">
                        <label className="text-xs text-text-muted mb-1 block">PF % Override (Optional, default uses structure)</label>
                        <input 
                          type="number" step="0.01" 
                          value={form.pfPercentage} 
                          onChange={(e) => setForm({ ...form, pfPercentage: e.target.value })}
                          placeholder="e.g. 12" 
                          className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" 
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2 py-3 px-4 bg-surface border border-border rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-text-primary">Eligible for ESI</p>
                        <p className="text-xs text-text-muted">Include this employee in ESI deductions</p>
                      </div>
                      <button type="button" onClick={() => setForm({ ...form, esiEligible: !form.esiEligible })}
                        className={`relative w-11 h-6 rounded-full transition-colors ${form.esiEligible ? 'bg-primary-600' : 'bg-gray-600'}`}>
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.esiEligible ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>
                    {form.esiEligible && (
                      <div className="mt-2">
                        <label className="text-xs text-text-muted mb-1 block">ESI % Override (Optional, default uses structure)</label>
                        <input 
                          type="number" step="0.01" 
                          value={form.esiPercentage} 
                          onChange={(e) => setForm({ ...form, esiPercentage: e.target.value })}
                          placeholder="e.g. 0.75" 
                          className="w-full px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" 
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between p-3 bg-background border border-border rounded-lg mt-4">
                      <div>
                        <p className="text-sm font-medium text-text-primary">Assume Full Attendance (Skip LOP)</p>
                        <p className="text-xs text-text-secondary">If checked, this employee always gets full salary regardless of attendance.</p>
                      </div>
                      <button type="button" onClick={() => setForm({ ...form, ignoreAttendance: !form.ignoreAttendance })}
                        className={`relative w-11 h-6 rounded-full transition-colors ${form.ignoreAttendance ? 'bg-primary-600' : 'bg-gray-600'}`}>
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${form.ignoreAttendance ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>
                  </div>
                </div>
              </section>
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

// ─── SALARY SLIP DETAILS MODAL ───────────────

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
// ─── ASSIGN SALARY MODAL ──────────────────────

function AssignSalaryModal({ employeeId, onClose, onSuccess }: { employeeId: string; onClose: () => void; onSuccess: () => void }) {
  const [structures, setStructures] = useState<any[]>([]);
  const [selectedStructureId, setSelectedStructureId] = useState('');
  const [baseSalary, setBaseSalary] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/payroll/structures').then(res => {
      const activeStructures = res.data.data.filter((s: any) => s.isActive);
      setStructures(activeStructures);
      if (activeStructures.length > 0) setSelectedStructureId(activeStructures[0].id);
      setLoading(false);
    }).catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/payroll/assignments', {
        employeeId,
        salaryStructureId: selectedStructureId,
        baseSalary: parseFloat(baseSalary),
        effectiveFrom
      });
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to assign salary');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-xl font-bold text-text-primary mb-6">Assign Salary Structure</h2>
        {loading ? (
          <div className="flex items-center justify-center py-10"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
        ) : structures.length === 0 ? (
          <p className="text-text-muted mb-6">No active salary structures found. Please create one in Payroll settings first.</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">Salary Structure</label>
              <select required value={selectedStructureId} onChange={e => setSelectedStructureId(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500">
                {structures.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">Base Salary (Annual/Monthly based on structure)</label>
              <input required type="number" min="0" step="0.01" value={baseSalary} onChange={e => setBaseSalary(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500" placeholder="e.g. 50000" />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">Effective From</label>
              <input required type="date" value={effectiveFrom} onChange={e => setEffectiveFrom(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-4 py-2 text-text-primary focus:outline-none focus:border-primary-500" />
            </div>
            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-border">
              <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50">
                {saving ? 'Assigning...' : 'Assign Salary'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ─── ATTENDANCE HISTORY TAB ─────────────────

function AttendanceHistoryTab({ employeeId }: { employeeId: string }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const { user } = useAuthStore();
  const isSuperAdmin = user?.roles?.some(r => r.name === 'Super Admin' || r.name === 'SuperAdmin' || r.name === 'Admin' || r.name === 'admin');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ status: '', checkInTime: '', checkOutTime: '' });
  const [saving, setSaving] = useState(false);

  const handleEditClick = (att: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(att.id);
    setEditForm({
      status: att.status || 'PRESENT',
      checkInTime: att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '',
      checkOutTime: att.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
    });
  };

  const handleSave = async (att: any, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setSaving(true);
      const formattedDate = att.date ? (typeof att.date === 'string' ? att.date.split('T')[0] : att.date.toISOString().split('T')[0]) : '';
      await api.put('/attendance/manual-update', {
        employeeId,
        records: [{
          date: formattedDate,
          status: editForm.status,
          checkInTime: editForm.checkInTime || undefined,
          checkOutTime: editForm.checkOutTime || undefined
        }]
      });
      setEditingId(null);
      // Let the useEffect reload by re-triggering (or we can manually refetch here)
      const { startDate, endDate } = getMonthDateRange(month);
      const res = await api.get('/attendance', { params: { employeeId, startDate, endDate, pageSize: 100 } });
      setRecords(res.data.data || []);
    } catch (err) {
      console.error(err);
      alert('Failed to update attendance');
    } finally {
      setSaving(false);
    }
  };
  const [month, setMonth] = useState(() => {
    const dateFilter = searchParams.get('dateFilter');
    if (dateFilter && dateFilter.includes('-')) {
      const parts = dateFilter.split('T')[0].split('-');
      if (parts.length >= 2) return `${parts[0]}-${parts[1]}`;
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => {
    setLoading(true);
    const { startDate, endDate } = getMonthDateRange(month);
    api.get('/attendance', {
      params: { employeeId, startDate, endDate, pageSize: 100 }
    })
      .then(res => setRecords(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [employeeId, month]);

  const present = records.filter(r => r.status === 'PRESENT').length;
  const absent = records.filter(r => r.status === 'ABSENT').length;
  const halfDay = records.filter(r => r.status === 'HALF_DAY').length;
  const onLeave = records.filter(r => r.status === 'ON_LEAVE').length;

  const statusColors: Record<string, string> = {
    PRESENT: 'bg-green-500/20 text-green-400 border-green-500/30',
    ABSENT: 'bg-red-500/20 text-red-400 border-red-500/30',
    HALF_DAY: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    ON_LEAVE: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    HOLIDAY: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  };

  const totalHours = records.reduce((sum, r) => sum + (r.workingHours || 0), 0);

  const exportToCSV = () => {
    if (!records.length) {
      alert('No records to export for this month.');
      return;
    }
    const headers = ['Date', 'Day', 'Status', 'Check In', 'Check Out', 'Hours', 'Late Mins', 'Early Leave Mins', 'Remarks', 'Check In Location', 'Check Out Location'];
    const csvContent = [
      headers.join(','),
      ...records.map(r => {
        const date = formatDisplayDate(r.date);
        const day = new Date(r.date).toLocaleDateString('en-IN', { weekday: 'short' });
        const checkIn = r.checkInTime ? formatDisplayTime(r.checkInTime) : '-';
        const checkOut = r.checkOutTime ? formatDisplayTime(r.checkOutTime) : '-';
        const remarks = r.remarks ? `"${r.remarks.replace(/"/g, '""')}"` : '-';
        const checkInLoc = (r.checkInLat && r.checkInLng) ? `https://maps.google.com/?q=${r.checkInLat},${r.checkInLng}` : '-';
        const checkOutLoc = (r.checkOutLat && r.checkOutLng) ? `https://maps.google.com/?q=${r.checkOutLat},${r.checkOutLng}` : '-';
        return `${date},${day},${r.status},${checkIn},${checkOut},${r.workingHours || 0},${r.lateMinutes || 0},${r.earlyLeaveMin || 0},${remarks},${checkInLoc},${checkOutLoc}`;
      })
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Attendance_${month}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Clock size={18} className="text-primary-500" /> Attendance History
        </h3>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value)}
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
          />
          <button
            onClick={exportToCSV}
            className="p-2 bg-surface border border-border rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
            title="Export to CSV"
          >
            <Download size={18} />
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Present', count: present, color: 'text-green-400' },
          { label: 'Absent', count: absent, color: 'text-red-400' },
          { label: 'Half Day', count: halfDay, color: 'text-yellow-400' },
          { label: 'On Leave', count: onLeave, color: 'text-blue-400' },
        ].map(s => (
          <div key={s.label} className="bg-surface-card border border-border rounded-xl p-4 text-center">
            <p className={`text-2xl font-bold ${s.color}`}>{s.count}</p>
            <p className="text-xs text-text-muted mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-surface-card border border-border rounded-xl p-3 flex items-center justify-between">
        <span className="text-sm text-text-secondary">Total Working Hours This Month</span>
        <span className="text-sm font-bold text-primary-400">{totalHours.toFixed(1)} hrs</span>
      </div>

      {/* Records Table */}
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Date', 'Day', 'Status', 'Check In', 'Check Out', 'Hours', 'Late', 'Remarks', 'Location'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase whitespace-nowrap">{h}</th>
                ))}
                {isSuperAdmin && (
                  <th className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase whitespace-nowrap">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-border">
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-surface-lighter rounded animate-pulse w-16" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-text-muted">
                    No attendance records for this month
                  </td>
                </tr>
              ) : records.map(att => {
                const isEditing = editingId === att.id;
                return (
                <tr
                  key={att.id}
                  onClick={() => !isEditing && navigate(`/attendance/${att.id}`)}
                  className={`border-b border-border transition-colors ${!isEditing ? 'hover:bg-surface-hover cursor-pointer' : 'bg-surface-hover'}`}
                >
                  <td className="px-4 py-3 text-sm text-text-primary whitespace-nowrap">
                    {new Date(att.date).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                    {new Date(att.date).toLocaleDateString('en', { weekday: 'short' })}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {isEditing ? (
                      <select 
                        value={editForm.status}
                        onChange={(e) => setEditForm(prev => ({ ...prev, status: e.target.value }))}
                        className="bg-surface border border-border rounded px-2 py-1 text-sm text-text-primary w-full"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <option value="PRESENT">PRESENT</option>
                        <option value="ABSENT">ABSENT</option>
                        <option value="HALF_DAY">HALF DAY</option>
                        <option value="ON_LEAVE">ON LEAVE</option>
                        <option value="HOLIDAY">HOLIDAY</option>
                        <option value="WEEK_OFF">WEEK OFF</option>
                      </select>
                    ) : (
                      <div className="flex flex-col">
                        <span className={`inline-flex items-center w-max px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColors[att.status] || 'bg-surface text-text-muted border-border'}`}>
                          {att.status?.replace('_', ' ')}
                        </span>
                        {att.isManual && (
                          <span className="text-[10px] text-text-muted mt-1 px-1">Manually Edited / System</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                    {isEditing ? (
                      <input 
                        type="time" 
                        value={editForm.checkInTime}
                        onChange={(e) => setEditForm(prev => ({ ...prev, checkInTime: e.target.value }))}
                        className="bg-surface border border-border rounded px-2 py-1 text-sm text-text-primary"
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      formatDisplayTime(att.checkInTime)
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                    {isEditing ? (
                      <input 
                        type="time" 
                        value={editForm.checkOutTime}
                        onChange={(e) => setEditForm(prev => ({ ...prev, checkOutTime: e.target.value }))}
                        className="bg-surface border border-border rounded px-2 py-1 text-sm text-text-primary"
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      formatDisplayTime(att.checkOutTime)
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                    {att.workingHours ? `${att.workingHours}h` : att.totalTimerSec ? `${(att.totalTimerSec / 3600).toFixed(1)}h` : '—'}
                  </td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap">
                    {att.lateMinutes && att.lateMinutes > 0 ? (
                      <span className="text-yellow-400">{att.lateMinutes}m late</span>
                    ) : (
                      <span className="text-green-400 text-xs">On time</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-text-secondary max-w-[200px] truncate" title={att.remarks}>
                    {att.remarks || '—'}
                  </td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap">
                    {att.checkInLat && att.checkInLng ? (
                      <span className="flex items-center gap-1 text-primary-400 text-xs">
                        <MapPin size={12} /> GPS
                      </span>
                    ) : (
                      <span className="text-text-muted text-xs">—</span>
                    )}
                  </td>
                  {isSuperAdmin && (
                    <td className="px-4 py-3 text-sm whitespace-nowrap">
                      {isEditing ? (
                        <div className="flex gap-2">
                          <button onClick={(e) => handleSave(att, e)} disabled={saving} className="text-green-500 hover:underline">
                            {saving ? 'Saving...' : 'Save'}
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); setEditingId(null); }} className="text-red-500 hover:underline">Cancel</button>
                        </div>
                      ) : (
                        <button onClick={(e) => handleEditClick(att, e)} className="text-primary-500 hover:underline flex items-center gap-1">
                          <Edit3 size={14} /> Edit
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              )})}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
