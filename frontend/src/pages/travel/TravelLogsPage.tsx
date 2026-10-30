import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Check, X, MapPin, Navigation, Download, Pencil, Trash2, Calendar } from 'lucide-react';
import api from "../../services/api";
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import { exportToCSV } from '../../utils/export';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';

type TabType = 'my' | 'team' | 'all';

export default function TravelLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEmployeeId = searchParams.get('employeeId') || '';
  const initialStartDate = searchParams.get('startDate') || '';
  const initialEndDate = searchParams.get('endDate') || '';
  const initialStatus = searchParams.get('status') || '';

  const { user } = useAuthStore();
  const { companyId: globalCompany, officeId: globalOffice, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingLog, setEditingLog] = useState<any | null>(null);

  const roles = user?.roles || [];
  const isSuperAdmin = roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return name === 'SUPER ADMIN' || name === 'SUPERADMIN' || name === 'ADMIN';
  }) || Boolean((user as any)?.isSuperAdmin);

  const isHR = isSuperAdmin || roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return r.isSuperHR || name.includes('HR') || name.includes('ADMIN');
  });

  const isManager = isHR || isSuperAdmin || roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return name.includes('MANAGER') || name.includes('LEAD') || name.includes('SUPERVISOR');
  }) || Boolean(user?.permissions?.includes('travel:approve'));

  // Tab ordering: Super Admin/HR → 'all' first, personal tab last
  const defaultTab: TabType = (isSuperAdmin || isHR) ? 'all' : isManager ? 'team' : 'my';
  const requestedTab = searchParams.get('tab') as TabType;
  const [activeTab, setActiveTab] = useState<TabType>(
    requestedTab && ['my', 'team', 'all'].includes(requestedTab) 
      ? requestedTab 
      : (initialEmployeeId && (isSuperAdmin || isHR || isManager) ? (isSuperAdmin || isHR ? 'all' : 'team') : defaultTab)
  );

  const [dateFilterType, setDateFilterType] = useState<'month' | 'range'>(
    (initialStartDate || initialEndDate) ? 'range' : 'month'
  );
  const [filterMonth, setFilterMonth] = useState(globalMonth);
  const [filterStartDate, setFilterStartDate] = useState(initialStartDate);
  const [filterEndDate, setFilterEndDate] = useState(initialEndDate);
  const [companyId, setCompanyId] = useState(globalCompany);
  const [officeId, setOfficeId] = useState(globalOffice);
  const [filterEmployeeId, setFilterEmployeeId] = useState(initialEmployeeId);
  const [filterStatus, setFilterStatus] = useState(initialStatus);
  const [employees, setEmployees] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);

  useEffect(() => {
    const empId = searchParams.get('employeeId');
    if (empId !== null && empId !== filterEmployeeId) setFilterEmployeeId(empId);
    const s = searchParams.get('startDate');
    if (s && s !== filterStartDate) setFilterStartDate(s);
    const e = searchParams.get('endDate');
    if (e && e !== filterEndDate) setFilterEndDate(e);
    if (s || e) setDateFilterType('range');
    const st = searchParams.get('status');
    if (st !== null && st !== filterStatus) setFilterStatus(st);
    const tb = searchParams.get('tab') as TabType;
    if (tb && ['my', 'team', 'all'].includes(tb) && tb !== activeTab) setActiveTab(tb);
  }, [searchParams]);

  const handleEmployeeChange = (empId: string) => {
    setFilterEmployeeId(empId);
    const params = new URLSearchParams(searchParams.toString());
    if (empId) params.set('employeeId', empId);
    else params.delete('employeeId');
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    if (globalCompany !== undefined) setCompanyId(globalCompany);
  }, [globalCompany]);

  useEffect(() => {
    if (globalOffice !== undefined) setOfficeId(globalOffice);
  }, [globalOffice]);

  useEffect(() => {
    if (globalMonth) setFilterMonth(globalMonth);
  }, [globalMonth]);

  useEffect(() => {
    if (isManager || isHR || isSuperAdmin) {
      api.get('/employees?pageSize=1000').then(res => setEmployees(res.data.data?.items || res.data.data || [])).catch(console.error);
      api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
      api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
    }
  }, [isManager, isHR, isSuperAdmin]);

  const selectableEmployees = employees.filter((e: any) => {
    if (officeId && e.officeId !== officeId && e.office?.id !== officeId) return false;
    if (companyId && 
      e.primaryCompanyId !== companyId &&
      e.office?.companyId !== companyId &&
      e.office?.company?.id !== companyId &&
      !e.employeeCompanies?.some((ec: any) => ec.companyId === companyId || ec.company?.id === companyId)
    ) return false;
    return true;
  });

  useEffect(() => {
    fetchLogs(activeTab);
  }, [activeTab, filterMonth, dateFilterType, filterStartDate, filterEndDate, companyId, officeId, filterEmployeeId, filterStatus]);

  const fetchLogs = async (tab: TabType) => {
    setLoading(true);
    try {
      let endpoint = '/travel-logs/my?pageSize=100';
      if (tab === 'team') endpoint = '/travel-logs/team?pageSize=100';
      if (tab === 'all') endpoint = '/travel-logs/all?pageSize=100';
      
      const params = new URLSearchParams();
      if (dateFilterType === 'range') {
        if (filterStartDate) params.append('startDate', filterStartDate);
        if (filterEndDate) params.append('endDate', filterEndDate);
      } else if (filterMonth) {
        const [y, m] = filterMonth.split('-');
        params.append('startDate', new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toISOString().split('T')[0]);
        params.append('endDate', new Date(Date.UTC(Number(y), Number(m), 0)).toISOString().split('T')[0]);
      }
      if (companyId && tab !== 'my') params.append('companyId', companyId);
      if (officeId && tab !== 'my') params.append('officeId', officeId);
      if (filterEmployeeId && tab !== 'my') params.append('employeeId', filterEmployeeId);
      if (filterStatus) {
        if (filterStatus === 'CHECKED_IN') {
          params.append('logStatus', filterStatus);
        } else {
          params.append('status', filterStatus);
        }
      }
      
      const res = await api.get(`${endpoint}${endpoint.includes('?') ? '&' : '?'}${params.toString()}`);
      setLogs(res.data.data?.items || res.data.data || []);
    } catch (error) {
      console.error(error);
    }
    setLoading(false);
  };

  const handleApprove = async (id: string) => {
    try {
      await api.put(`/travel-logs/${id}/status`, { status: 'APPROVED' });
      fetchLogs(activeTab);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || 'Failed to approve travel log');
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt('Rejection reason:');
    if (!reason) return;
    try {
      await api.put(`/travel-logs/${id}/status`, { status: 'REJECTED', rejectionReason: reason });
      fetchLogs(activeTab);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || 'Failed to reject travel log');
    }
  };

  const handleDeleteLog = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this travel log? This action cannot be undone.')) return;
    try {
      await api.delete(`/travel-logs/${id}`);
      fetchLogs(activeTab);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete travel log');
    }
  };

  const handleExportSummary = async () => {
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const targetMonth = filterMonth || currentMonthStr;

    setExporting(true);
    try {
      if (!filterEmployeeId && activeTab !== 'my') {
        // Multi-employee monthly summary export
        const summaryParams: any = {};
        if (companyId) summaryParams.companyId = companyId;
        if (officeId) summaryParams.officeId = officeId;
        if (dateFilterType === 'range' && (filterStartDate || filterEndDate)) {
          if (filterStartDate) summaryParams.startDate = filterStartDate;
          if (filterEndDate) summaryParams.endDate = filterEndDate;
        } else {
          summaryParams.month = targetMonth;
        }

        const res = await api.get('/travel-logs/monthly-summary', { params: summaryParams });
        const summaryItems: any[] = res.data.data?.items || [];

        if (!summaryItems.length) {
          alert(`No approved travel KM found for the selected period`);
          return;
        }

        const exportData = summaryItems.map(item => ({
          'Employee Code': String(item.employeeCode || 'N/A'),
          'Employee Name': String(item.employeeName || 'N/A'),
          'Department': item.department || '-',
          'Designation': item.designation || '-',
          'Period': dateFilterType === 'range' ? `${filterStartDate || 'Start'} to ${filterEndDate || 'End'}` : item.month,
          'Approved Trips': item.totalTrips,
          'Total Approved KM': item.totalKm,
          'Rate Per KM (₹)': item.perKmRate,
          'Total Amount (₹)': item.totalAmount,
        }));

        const exportFileName = dateFilterType === 'range'
          ? `travel_summary_${filterStartDate || 'start'}_to_${filterEndDate || 'end'}`
          : `travel_summary_${targetMonth}`;

        exportToCSV(exportData, exportFileName);
      } else {
        // Single employee date-by-date trip export
        const params = new URLSearchParams();
        params.append('pageSize', '5000');
        params.append('limit', '5000');

        if (filterEmployeeId) {
          params.append('employeeId', filterEmployeeId);
        }
        if (companyId && activeTab !== 'my') params.append('companyId', companyId);
        if (officeId && activeTab !== 'my') params.append('officeId', officeId);

        if (dateFilterType === 'range' && (filterStartDate || filterEndDate)) {
          if (filterStartDate) params.append('startDate', filterStartDate);
          if (filterEndDate) params.append('endDate', filterEndDate);
        } else {
          const [y, m] = targetMonth.split('-');
          params.append('startDate', new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toISOString().split('T')[0]);
          params.append('endDate', new Date(Date.UTC(Number(y), Number(m), 0)).toISOString().split('T')[0]);
        }

        if (filterStatus) {
          if (filterStatus === 'CHECKED_IN') {
            params.append('logStatus', filterStatus);
          } else {
            params.append('status', filterStatus);
          }
        }

        let endpoint = '/travel-logs/all';
        if (activeTab === 'team') endpoint = '/travel-logs/team';
        if (activeTab === 'my') endpoint = '/travel-logs/my';

        let targetLogs: any[] = [];
        try {
          const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}${params.toString()}`;
          const res = await api.get(url);
          targetLogs = Array.isArray(res.data?.data) 
            ? res.data.data 
            : (res.data?.data?.items || []);
        } catch (fetchErr) {
          console.warn('API query for export failed, falling back to loaded page logs:', fetchErr);
          if (logs && logs.length > 0) {
            targetLogs = logs;
          } else {
            throw fetchErr;
          }
        }

        // Fallback to loaded logs if server returned empty due to scope filtering but logs are present on page
        if (!targetLogs.length && logs && logs.length > 0) {
          targetLogs = logs;
        }

        if (!targetLogs.length) {
          alert(`No travel logs found for selected employee in the selected period`);
          return;
        }

        // Chronological order: earliest date to latest date, then time
        const sortedLogs = [...targetLogs].sort((a, b) => {
          const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
          if (dateDiff !== 0) return dateDiff;
          const timeA = new Date(a.checkInTime || a.createdAt).getTime();
          const timeB = new Date(b.checkInTime || b.createdAt).getTime();
          return (isNaN(timeA) ? 0 : timeA) - (isNaN(timeB) ? 0 : timeB);
        });

        const selectedEmp = employees.find((e: any) => e.id === filterEmployeeId);
        const firstLogEmp = sortedLogs[0]?.employee;
        const empName = selectedEmp 
          ? `${selectedEmp.firstName || ''} ${selectedEmp.lastName || ''}`.trim() 
          : (firstLogEmp?.firstName ? `${firstLogEmp.firstName || ''} ${firstLogEmp.lastName || ''}`.trim() : 'Employee');
        const empCode = selectedEmp?.employeeCode || firstLogEmp?.employeeCode || 'N/A';
        const defaultRate = Number(selectedEmp?.perKmRate || firstLogEmp?.perKmRate || 0);

        const exportData = sortedLogs.map(item => {
          const itemEmp = item.employee || selectedEmp;
          const km = Number(item.totalKm ?? ((item.endKm !== null && item.endKm !== undefined && item.startKm !== null && item.startKm !== undefined) ? Math.max(0, item.endKm - item.startKm) : 0));
          const roundedKm = Math.round(km * 100) / 100;
          const rate = Number(itemEmp?.perKmRate ?? defaultRate);
          const totalAmount = Math.round((roundedKm * rate) * 100) / 100;

          let dateStr = 'N/A';
          let dayOfWeek = '-';
          if (item.date) {
            try {
              const d = new Date(item.date);
              if (!isNaN(d.getTime())) {
                dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                dayOfWeek = d.toLocaleDateString('en-IN', { weekday: 'short' });
              }
            } catch {}
          }

          let startTime = '-';
          if (item.checkInTime || item.createdAt) {
            try {
              const d = new Date(item.checkInTime || item.createdAt);
              if (!isNaN(d.getTime())) {
                startTime = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
              }
            } catch {}
          }

          let endTime = (item.logStatus === 'CHECKED_IN' ? 'In Progress' : '-');
          if (item.checkOutTime) {
            try {
              const d = new Date(item.checkOutTime);
              if (!isNaN(d.getTime())) {
                endTime = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
              }
            } catch {}
          }

          const rawEmpCode = String(itemEmp?.employeeCode || empCode || 'N/A');
          const rawEmpName = String(
            itemEmp?.firstName
              ? `${itemEmp.firstName || ''} ${itemEmp.lastName || ''}`.trim()
              : (empName || 'Employee')
          );

          const deptName = typeof itemEmp?.department === 'object' && itemEmp?.department?.name
            ? itemEmp.department.name
            : (typeof itemEmp?.department === 'string' ? itemEmp.department : '-');

          const desigName = typeof itemEmp?.designation === 'object' && itemEmp?.designation?.name
            ? itemEmp.designation.name
            : (typeof itemEmp?.designation === 'string' ? itemEmp.designation : '-');

          return {
            'Employee Code': rawEmpCode,
            'Employee Name': rawEmpName,
            'Department': deptName,
            'Designation': desigName,
            'Date': dateStr,
            'Day': dayOfWeek,
            'Start Time': startTime,
            'End Time': endTime,
            'From Location': item.fromLocation || '-',
            'To Location': item.toLocation || '-',
            'Start KM': item.startKm ?? '-',
            'End KM': item.endKm ?? '-',
            'Total KM': roundedKm,
            'Rate Per KM (₹)': rate,
            'Total Amount (₹)': totalAmount,
            'Workflow Status': item.workflowStatus || '-',
            'Trip Status': item.logStatus || '-',
            'Purpose': item.purpose || '-'
          };
        });

        const cleanEmpName = String(empName || 'Employee').replace(/[^a-zA-Z0-9_-]/g, '_');
        const cleanEmpCode = empCode && String(empCode) !== 'N/A' ? `_${String(empCode).replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
        const periodSuffix = dateFilterType === 'range'
          ? `${filterStartDate || 'start'}_to_${filterEndDate || 'end'}`
          : targetMonth;

        const exportFileName = `travel_logs_${cleanEmpName}${cleanEmpCode}_${periodSuffix}`;
        exportToCSV(exportData, exportFileName);
      }
    } catch (err: any) {
      console.error('Failed to export travel summary:', err);
      alert(err.response?.data?.message || err.message || 'Failed to export travel summary. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Travel KM</h1>
          <p className="text-sm text-text-secondary">Log your daily travel for remote or multi-site work</p>
        </div>
        <div className="flex items-center gap-3">
          {(isManager || isHR) && (
            <button 
              onClick={handleExportSummary} 
              disabled={exporting}
              className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors disabled:opacity-50"
              title={filterEmployeeId ? `Export date-by-date travel logs for ${filterMonth || 'current period'}` : `Export monthly summary for ${filterMonth || 'current month'}`}
            >
              <Download size={16} />
              <span>{exporting ? 'Exporting...' : (filterEmployeeId ? 'Export Travel Logs' : 'Export Summary')}</span>
            </button>
          )}
          <button onClick={() => setShowAddModal(true)} className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 flex items-center gap-2 text-sm font-medium">
            <Plus size={16} /> Add Travel Log
          </button>
        </div>
      </div>

      {/* Tabs */}
      {(isManager || isHR) && (
        <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1 overflow-x-auto">
          {isSuperAdmin || isHR ? (
            <>
              <button
                onClick={() => setActiveTab('all')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${activeTab === 'all' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}
              >
                All Logs
              </button>
              <button
                onClick={() => setActiveTab('team')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${activeTab === 'team' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}
              >
                Team Logs
              </button>
              {user?.employee && (
                <button
                  onClick={() => { setActiveTab('my'); setFilterEmployeeId(''); }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${activeTab === 'my' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}
                >
                  My Logs
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveTab('team')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${activeTab === 'team' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}
              >
                Team Logs
              </button>
              <button
                onClick={() => { setActiveTab('my'); setFilterEmployeeId(''); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${activeTab === 'my' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}
              >
                My Logs
              </button>
            </>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Date Filter: Month vs Date Range Toggle */}
        <div className="flex items-center bg-surface border border-border rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setDateFilterType('month')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              dateFilterType === 'month'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Month
          </button>
          <button
            type="button"
            onClick={() => setDateFilterType('range')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              dateFilterType === 'range'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Date Range
          </button>
        </div>

        {dateFilterType === 'month' ? (
          <input 
            type="month" 
            value={filterMonth} 
            onChange={e => {
              setFilterMonth(e.target.value);
              setGlobalFilters({ customMonth: e.target.value });
            }} 
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" 
          />
        ) : (
          <div className="flex items-center gap-2 bg-surface border border-border rounded-lg px-2.5 py-1">
            <Calendar size={14} className="text-text-muted" />
            <input
              type="date"
              placeholder="From"
              value={filterStartDate}
              onChange={e => setFilterStartDate(e.target.value)}
              className="bg-transparent text-sm text-text-primary focus:outline-none"
            />
            <span className="text-text-muted text-xs">to</span>
            <input
              type="date"
              placeholder="To"
              value={filterEndDate}
              onChange={e => setFilterEndDate(e.target.value)}
              className="bg-transparent text-sm text-text-primary focus:outline-none"
            />
            {(filterStartDate || filterEndDate) && (
              <button
                type="button"
                onClick={() => { setFilterStartDate(''); setFilterEndDate(''); }}
                className="text-text-muted hover:text-text-primary p-0.5 rounded"
                title="Clear date range"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {(isHR || isSuperAdmin) && companies.length > 0 && (
          <select
            value={companyId}
            onChange={e => {
              setCompanyId(e.target.value);
              setOfficeId('');
              setFilterEmployeeId('');
              setGlobalFilters({ companyId: e.target.value, officeId: '' });
            }}
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-w-[140px]"
          >
            <option value="">All Companies</option>
            {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}

        {(isHR || isSuperAdmin) && offices.filter((o: any) => !companyId || o.companyId === companyId).length > 0 && (
          <select
            value={officeId}
            onChange={e => {
              setOfficeId(e.target.value);
              setFilterEmployeeId('');
              setGlobalFilters({ officeId: e.target.value });
            }}
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-w-[140px]"
          >
            <option value="">All Offices</option>
            {offices.filter((o: any) => !companyId || o.companyId === companyId).map((o: any) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        )}
        
        {activeTab !== 'my' && (
          <div className="w-full sm:w-64 min-w-[150px]">
            <SearchableEmployeeSelect
              employees={selectableEmployees}
              value={filterEmployeeId}
              onChange={handleEmployeeChange}
              placeholder="All Employees"
            />
          </div>
        )}

        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none min-w-[150px]"
        >
          <option value="">All Statuses</option>
          <option value="CHECKED_IN">Checked In</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="COMPLETED">Completed</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-text-secondary">Loading logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-text-secondary">No travel KM found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-surface-light border-b border-border">
                <tr>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Employee</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Date</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Route</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">KM</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Total</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Photos</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Status</th>
                  <th className="text-right py-3 px-4 text-xs font-semibold text-text-secondary uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-surface-hover transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-text-primary">{log.employee?.firstName} {log.employee?.lastName}</div>
                      <div className="text-xs text-text-secondary">{log.employee?.employeeCode}</div>
                    </td>
                    <td className="py-3 px-4 text-sm text-text-secondary">
                      <div className="font-medium text-text-primary">{new Date(log.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                      {(log.checkInTime || log.createdAt) && (
                        <div className="text-xs text-text-muted mt-0.5 flex items-center gap-1 font-mono">
                          <span>{new Date(log.checkInTime || log.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                          {log.checkOutTime ? (
                            <span>– {new Date(log.checkOutTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                          ) : (
                            <span className="text-amber-600 font-sans font-medium text-[11px]">(In Progress)</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 text-sm text-text-primary"><MapPin size={12} className="text-text-muted" /> {log.fromLocation}</div>
                      <div className="flex items-center gap-1 text-sm text-text-primary mt-1"><Navigation size={12} className="text-primary-500" /> {log.toLocation}</div>
                    </td>
                    <td className="py-3 px-4 text-sm">
                      <div>Start: {log.startKm}</div>
                      <div>End: {log.endKm}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-text-primary">{log.totalKm} km</div>
                      {log.employee?.perKmRate && (
                        <div className="text-xs text-text-secondary">₹{(log.totalKm * log.employee.perKmRate).toFixed(2)}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 flex gap-2">
                      {log.startPhotoUrl && <a href={api.defaults.baseURL?.replace('/api', '') + log.startPhotoUrl} target="_blank" rel="noreferrer" className="w-8 h-8 rounded bg-surface-light border border-border flex items-center justify-center hover:border-primary-500 overflow-hidden"><img src={api.defaults.baseURL?.replace('/api', '') + log.startPhotoUrl} className="w-full h-full object-cover" /></a>}
                      {log.endPhotoUrl && <a href={api.defaults.baseURL?.replace('/api', '') + log.endPhotoUrl} target="_blank" rel="noreferrer" className="w-8 h-8 rounded bg-surface-light border border-border flex items-center justify-center hover:border-primary-500 overflow-hidden"><img src={api.defaults.baseURL?.replace('/api', '') + log.endPhotoUrl} className="w-full h-full object-cover" /></a>}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                        log.workflowStatus === 'COMPLETED' ? 'bg-success-500/10 text-success-500' :
                        log.workflowStatus === 'REJECTED' ? 'bg-error-500/10 text-error-500' :
                        'bg-warning-500/10 text-warning-500'
                      }`}>
                        {log.workflowStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {log.workflowStatus === 'SUBMITTED' && activeTab !== 'my' && (
                          <>
                            <button onClick={() => handleApprove(log.id)} className="p-1.5 text-success-500 hover:bg-success-500/10 rounded-lg transition-colors" title="Approve">
                              <Check size={16} />
                            </button>
                            <button onClick={() => handleReject(log.id)} className="p-1.5 text-error-500 hover:bg-error-500/10 rounded-lg transition-colors" title="Reject">
                              <X size={16} />
                            </button>
                          </>
                        )}
                        {isSuperAdmin && (
                          <>
                            <button 
                              onClick={() => setEditingLog(log)} 
                              className="p-1.5 text-primary-500 hover:bg-primary-500/10 rounded-lg transition-colors" 
                              title="Edit Travel Log"
                            >
                              <Pencil size={16} />
                            </button>
                            <button 
                              onClick={() => handleDeleteLog(log.id)} 
                              className="p-1.5 text-error-500 hover:bg-error-500/10 rounded-lg transition-colors" 
                              title="Delete Travel Log"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAddModal && <AddTravelLogModal onClose={() => setShowAddModal(false)} onSuccess={() => { setShowAddModal(false); fetchLogs(activeTab); }} isAdmin={isSuperAdmin || isHR} employees={employees} />}
      {editingLog && <EditTravelLogModal log={editingLog} onClose={() => setEditingLog(null)} onSuccess={() => { setEditingLog(null); fetchLogs(activeTab); }} />}
    </div>
  );
}

function AddTravelLogModal({ onClose, onSuccess, isAdmin, employees }: { onClose: () => void, onSuccess: () => void, isAdmin?: boolean, employees?: any[] }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [form, setForm] = useState({
    travelDate: new Date().toISOString().split('T')[0],
    fromLocation: '',
    toLocation: '',
    startKm: '',
    endKm: '',
    purpose: '',
    employeeId: ''
  });

  const [startPhoto, setStartPhoto] = useState<File | null>(null);
  const [endPhoto, setEndPhoto] = useState<File | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startPhoto || !endPhoto) {
      setError('Start and End photos are mandatory');
      return;
    }
    
    setLoading(true);
    setError('');

    try {
      // 1. Upload start photo
      const startFormData = new FormData();
      startFormData.append('file', startPhoto);
      const startRes = await api.post('/travel-logs/upload', startFormData, { headers: { 'Content-Type': 'multipart/form-data' } });
      
      // 2. Upload end photo
      const endFormData = new FormData();
      endFormData.append('file', endPhoto);
      const endRes = await api.post('/travel-logs/upload', endFormData, { headers: { 'Content-Type': 'multipart/form-data' } });

      // 3. Create log
      await api.post('/travel-logs', {
        travelDate: form.travelDate,
        fromLocation: form.fromLocation,
        toLocation: form.toLocation,
        startKm: parseFloat(form.startKm),
        endKm: parseFloat(form.endKm),
        purpose: form.purpose,
        startPhotoUrl: startRes.data.data.url,
        endPhotoUrl: endRes.data.data.url,
        employeeId: form.employeeId || undefined
      });

      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit travel log');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-text-primary">Add Travel Log</h2>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary">&times;</button>
        </div>

        {error && <div className="mb-4 text-sm text-error-500 bg-error-500/10 p-3 rounded-lg border border-error-500/20">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {isAdmin && (
              <div className="col-span-2">
                <label className="block text-sm text-text-secondary mb-1">Employee</label>
                <SearchableEmployeeSelect
                  employees={employees || []}
                  value={form.employeeId}
                  onChange={val => setForm({...form, employeeId: val})}
                  placeholder="Select Employee (Optional - for logging on behalf)"
                />
              </div>
            )}
            <div className="col-span-2">
              <label className="block text-sm text-text-secondary mb-1">Travel Date *</label>
              <input type="date" required value={form.travelDate} onChange={e => setForm({...form, travelDate: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" />
            </div>

            <div>
              <label className="block text-sm text-text-secondary mb-1">From Location *</label>
              <input required value={form.fromLocation} onChange={e => setForm({...form, fromLocation: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" placeholder="e.g. Home" />
            </div>
            
            <div>
              <label className="block text-sm text-text-secondary mb-1">To Location *</label>
              <input required value={form.toLocation} onChange={e => setForm({...form, toLocation: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" placeholder="e.g. Site A" />
            </div>

            <div>
              <label className="block text-sm text-text-secondary mb-1">Start KM Reading *</label>
              <input type="number" required min="0" step="0.1" value={form.startKm} onChange={e => setForm({...form, startKm: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" />
            </div>

            <div>
              <label className="block text-sm text-text-secondary mb-1">End KM Reading *</label>
              <input type="number" required min="0" step="0.1" value={form.endKm} onChange={e => setForm({...form, endKm: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" />
            </div>

            <div>
              <label className="block text-sm text-text-secondary mb-1">Start Odometer Photo *</label>
              <input type="file" required accept="image/*" capture="environment" onChange={e => setStartPhoto(e.target.files?.[0] || null)} className="w-full text-sm text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100 cursor-pointer" />
            </div>

            <div>
              <label className="block text-sm text-text-secondary mb-1">End Odometer Photo *</label>
              <input type="file" required accept="image/*" capture="environment" onChange={e => setEndPhoto(e.target.files?.[0] || null)} className="w-full text-sm text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100 cursor-pointer" />
            </div>

            <div className="col-span-2">
              <label className="block text-sm text-text-secondary mb-1">Purpose (Optional)</label>
              <input value={form.purpose} onChange={e => setForm({...form, purpose: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500" placeholder="e.g. Client meeting" />
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-border">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary hover:bg-surface rounded-lg border border-border">Cancel</button>
            <button type="submit" disabled={loading} className="px-6 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 flex items-center gap-2">
              {loading ? 'Submitting...' : 'Submit Log'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditTravelLogModal({ 
  log, 
  onClose, 
  onSuccess 
}: { 
  log: any; 
  onClose: () => void; 
  onSuccess: () => void; 
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [form, setForm] = useState({
    travelDate: log.date ? new Date(log.date).toISOString().split('T')[0] : '',
    fromLocation: log.fromLocation || '',
    toLocation: log.toLocation || '',
    startKm: log.startKm !== undefined && log.startKm !== null ? String(log.startKm) : '',
    endKm: log.endKm !== undefined && log.endKm !== null ? String(log.endKm) : '',
    purpose: log.purpose || '',
    workflowStatus: log.workflowStatus || 'SUBMITTED',
    logStatus: log.logStatus || 'CHECKED_OUT',
    rejectionReason: log.rejectionReason || '',
  });

  const [startPhotoFile, setStartPhotoFile] = useState<File | null>(null);
  const [endPhotoFile, setEndPhotoFile] = useState<File | null>(null);

  const startVal = parseFloat(form.startKm);
  const endVal = parseFloat(form.endKm);
  const calculatedKm = (!isNaN(startVal) && !isNaN(endVal) && endVal >= startVal) 
    ? (endVal - startVal).toFixed(1) 
    : '0';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fromLocation.trim() || !form.toLocation.trim()) {
      setError('From and To locations are required');
      return;
    }
    if (isNaN(startVal) || isNaN(endVal)) {
      setError('Start and End KM readings must be valid numbers');
      return;
    }
    if (endVal < startVal) {
      setError('End KM must be greater than or equal to Start KM');
      return;
    }

    setLoading(true);
    setError('');

    try {
      let startPhotoUrl = log.startPhotoUrl;
      let endPhotoUrl = log.endPhotoUrl;

      // 1. Upload start photo if newly selected
      if (startPhotoFile) {
        const startFormData = new FormData();
        startFormData.append('file', startPhotoFile);
        const startRes = await api.post('/travel-logs/upload', startFormData, { 
          headers: { 'Content-Type': 'multipart/form-data' } 
        });
        startPhotoUrl = startRes.data.data.url;
      }

      // 2. Upload end photo if newly selected
      if (endPhotoFile) {
        const endFormData = new FormData();
        endFormData.append('file', endPhotoFile);
        const endRes = await api.post('/travel-logs/upload', endFormData, { 
          headers: { 'Content-Type': 'multipart/form-data' } 
        });
        endPhotoUrl = endRes.data.data.url;
      }

      // 3. Update log
      await api.put(`/travel-logs/${log.id}`, {
        travelDate: form.travelDate,
        fromLocation: form.fromLocation,
        toLocation: form.toLocation,
        startKm: startVal,
        endKm: endVal,
        purpose: form.purpose,
        startPhotoUrl,
        endPhotoUrl,
        workflowStatus: form.workflowStatus,
        logStatus: form.logStatus,
        rejectionReason: form.workflowStatus === 'REJECTED' ? form.rejectionReason : null,
      });

      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update travel log');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-xl p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Edit Travel Log</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Employee: {log.employee?.firstName} {log.employee?.lastName} ({log.employee?.employeeCode || 'N/A'})
            </p>
          </div>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary text-xl font-bold p-1">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 text-sm text-error-500 bg-error-500/10 p-3 rounded-lg border border-error-500/20">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Travel Date *</label>
              <input 
                type="date" 
                required 
                value={form.travelDate} 
                onChange={e => setForm({ ...form, travelDate: e.target.value })} 
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">From Location *</label>
              <input 
                required 
                value={form.fromLocation} 
                onChange={e => setForm({ ...form, fromLocation: e.target.value })} 
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
                placeholder="e.g. Office / Site A" 
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">To Location *</label>
              <input 
                required 
                value={form.toLocation} 
                onChange={e => setForm({ ...form, toLocation: e.target.value })} 
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
                placeholder="e.g. Client Site / Plant" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Start KM Reading *</label>
              <input 
                type="number" 
                required 
                min="0" 
                step="0.1" 
                value={form.startKm} 
                onChange={e => setForm({ ...form, startKm: e.target.value })} 
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">End KM Reading *</label>
              <input 
                type="number" 
                required 
                min="0" 
                step="0.1" 
                value={form.endKm} 
                onChange={e => setForm({ ...form, endKm: e.target.value })} 
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
              />
            </div>

            <div className="col-span-1 sm:col-span-2 bg-surface p-3 rounded-lg border border-border flex items-center justify-between">
              <div>
                <span className="text-xs text-text-muted">Calculated Total Distance:</span>
                <span className="ml-2 font-bold text-text-primary text-base">{calculatedKm} KM</span>
              </div>
              {log.employee?.perKmRate && (
                <div className="text-xs text-text-secondary">
                  Estimated Payout: <span className="font-semibold text-primary-500">₹{(Number(calculatedKm) * log.employee.perKmRate).toFixed(2)}</span> (₹{log.employee.perKmRate}/KM)
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Workflow Status</label>
              <select 
                value={form.workflowStatus} 
                onChange={e => setForm({ ...form, workflowStatus: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary"
              >
                <option value="SUBMITTED">Submitted (Pending Approval)</option>
                <option value="COMPLETED">Completed (Approved)</option>
                <option value="REJECTED">Rejected</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Log Status</label>
              <select 
                value={form.logStatus} 
                onChange={e => setForm({ ...form, logStatus: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary"
              >
                <option value="CHECKED_IN">Checked In</option>
                <option value="CHECKED_OUT">Checked Out</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            {form.workflowStatus === 'REJECTED' && (
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Rejection Reason</label>
                <input 
                  value={form.rejectionReason} 
                  onChange={e => setForm({ ...form, rejectionReason: e.target.value })}
                  className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
                  placeholder="Enter rejection reason..."
                />
              </div>
            )}

            <div className="col-span-1 sm:col-span-2">
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Purpose</label>
              <input 
                value={form.purpose} 
                onChange={e => setForm({ ...form, purpose: e.target.value })} 
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none text-text-primary" 
                placeholder="e.g. Client visit, Site inspection" 
              />
            </div>

            {/* Photos */}
            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">Start Odometer Photo</label>
              {log.startPhotoUrl && (
                <div className="mb-2 flex items-center gap-2">
                  <a 
                    href={api.defaults.baseURL?.replace('/api', '') + log.startPhotoUrl} 
                    target="_blank" 
                    rel="noreferrer"
                    className="w-12 h-12 rounded bg-surface border border-border overflow-hidden block hover:border-primary-500"
                  >
                    <img 
                      src={api.defaults.baseURL?.replace('/api', '') + log.startPhotoUrl} 
                      className="w-full h-full object-cover" 
                      alt="Start Odometer" 
                    />
                  </a>
                  <span className="text-xs text-text-muted">Current photo attached</span>
                </div>
              )}
              <input 
                type="file" 
                accept="image/*" 
                onChange={e => setStartPhotoFile(e.target.files?.[0] || null)} 
                className="w-full text-xs text-text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100 cursor-pointer" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary uppercase mb-1">End Odometer Photo</label>
              {log.endPhotoUrl && (
                <div className="mb-2 flex items-center gap-2">
                  <a 
                    href={api.defaults.baseURL?.replace('/api', '') + log.endPhotoUrl} 
                    target="_blank" 
                    rel="noreferrer"
                    className="w-12 h-12 rounded bg-surface border border-border overflow-hidden block hover:border-primary-500"
                  >
                    <img 
                      src={api.defaults.baseURL?.replace('/api', '') + log.endPhotoUrl} 
                      className="w-full h-full object-cover" 
                      alt="End Odometer" 
                    />
                  </a>
                  <span className="text-xs text-text-muted">Current photo attached</span>
                </div>
              )}
              <input 
                type="file" 
                accept="image/*" 
                onChange={e => setEndPhotoFile(e.target.files?.[0] || null)} 
                className="w-full text-xs text-text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100 cursor-pointer" 
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-border">
            <button 
              type="button" 
              onClick={onClose} 
              className="px-4 py-2 text-sm text-text-secondary hover:bg-surface rounded-lg border border-border"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              disabled={loading} 
              className="px-6 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
