import { useState, useEffect } from 'react';
import { Plus, Check, X, MapPin, Navigation, Download } from 'lucide-react';
import api from "../../services/api";
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import { exportToCSV } from '../../utils/export';

type TabType = 'my' | 'team' | 'all';

export default function TravelLogsPage() {
  const { user } = useAuthStore();
  const { companyId: globalCompany, officeId: globalOffice, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const roles = user?.roles || [];
  const isSuperAdmin = roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return name === 'SUPER ADMIN' || name === 'SUPERADMIN';
  });
  const isHR = isSuperAdmin || roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return r.isSuperHR || name.includes('HR') || name.includes('ADMIN');
  });
  const isManager = roles.some((r: any) => {
    const name = (r.name || '').toUpperCase();
    return name === 'MANAGER';
  });

  // Tab ordering: Super Admin/HR → 'All Logs' first, personal tab last
  const defaultTab: TabType = (isSuperAdmin || isHR) ? 'all' : isManager ? 'team' : 'my';
  const [activeTab, setActiveTab] = useState<TabType>(defaultTab);

  const [filterMonth, setFilterMonth] = useState(globalMonth);
  const [companyId, setCompanyId] = useState(globalCompany);
  const [officeId, setOfficeId] = useState(globalOffice);
  const [filterEmployeeId, setFilterEmployeeId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [employees, setEmployees] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);

  useEffect(() => {
    if (isManager || isHR || isSuperAdmin) {
      api.get('/employees?pageSize=100').then(res => setEmployees(res.data.data)).catch(console.error);
      api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
      api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
    }
  }, [isManager, isHR, isSuperAdmin]);

  useEffect(() => {
    fetchLogs(activeTab);
  }, [activeTab, filterMonth, companyId, officeId, filterEmployeeId, filterStatus]);

  const fetchLogs = async (tab: TabType) => {
    setLoading(true);
    try {
      let endpoint = '/travel-logs/my?pageSize=100';
      if (tab === 'team') endpoint = '/travel-logs/team?pageSize=100';
      if (tab === 'all') endpoint = '/travel-logs/all?pageSize=100';
      
      const params = new URLSearchParams();
      if (filterMonth) {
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
      await api.put(`/travel-logs/${id}/status`, { status: 'COMPLETED' });
      fetchLogs(activeTab);
    } catch (err) {
      console.error(err);
    }
  };

  const handleReject = async (id: string) => {
    const reason = prompt('Rejection reason:');
    if (!reason) return;
    try {
      await api.put(`/travel-logs/${id}/status`, { status: 'REJECTED', rejectionReason: reason });
      fetchLogs(activeTab);
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportSummary = async () => {
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const targetMonth = filterMonth || currentMonthStr;

    setExporting(true);
    try {
      const params: any = { month: targetMonth };
      if (filterEmployeeId && activeTab !== 'my') {
        params.employeeId = filterEmployeeId;
      }

      const res = await api.get('/travel-logs/monthly-summary', { params });
      const summaryItems: any[] = res.data.data?.items || [];

      if (!summaryItems.length) {
        alert(`No approved travel logs found for ${targetMonth}`);
        return;
      }

      const exportData = summaryItems.map(item => ({
        'Employee Code': item.employeeCode || 'N/A',
        'Employee Name': item.employeeName,
        'Department': item.department || '-',
        'Designation': item.designation || '-',
        'Month': item.month,
        'Approved Trips': item.totalTrips,
        'Total Approved KM': item.totalKm,
        'Rate Per KM (₹)': item.perKmRate,
        'Total Amount (₹)': item.totalAmount,
      }));

      exportToCSV(exportData, `travel_summary_${targetMonth}`);
    } catch (err: any) {
      console.error('Failed to export travel summary:', err);
      alert(err.response?.data?.message || 'Failed to export travel summary. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Travel Logs</h1>
          <p className="text-sm text-text-secondary">Log your daily travel for remote or multi-site work</p>
        </div>
        <div className="flex items-center gap-3">
          {(isManager || isHR) && (
            <button 
              onClick={handleExportSummary} 
              disabled={exporting}
              className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors disabled:opacity-50"
              title={`Export monthly summary for ${filterMonth || 'current month'}`}
            >
              <Download size={16} />
              <span>{exporting ? 'Exporting...' : 'Export Summary'}</span>
            </button>
          )}
          {!isSuperAdmin && (
            <button onClick={() => setShowAddModal(true)} className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 flex items-center gap-2 text-sm font-medium">
              <Plus size={16} /> Add Travel Log
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-center bg-surface p-2 border border-border rounded-xl">
        <div className="flex flex-wrap gap-3 items-center w-full lg:w-auto">
           <input 
             type="month" 
             value={filterMonth} 
             onChange={e => {
               setFilterMonth(e.target.value);
               setGlobalFilters({ customMonth: e.target.value });
             }} 
             className="px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" 
           />

           {(isHR || isSuperAdmin) && companies.length > 0 && (
             <select
               value={companyId}
               onChange={e => {
                 setCompanyId(e.target.value);
                 setOfficeId('');
                 setGlobalFilters({ companyId: e.target.value, officeId: '' });
               }}
               className="px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none min-w-[140px]"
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
                 setGlobalFilters({ officeId: e.target.value });
               }}
               className="px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none min-w-[140px]"
             >
               <option value="">All Offices</option>
               {offices.filter((o: any) => !companyId || o.companyId === companyId).map((o: any) => (
                 <option key={o.id} value={o.id}>{o.name}</option>
               ))}
             </select>
           )}
           
           {activeTab !== 'my' && (
             <select 
               value={filterEmployeeId}
               onChange={e => setFilterEmployeeId(e.target.value)}
               className="px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none min-w-[150px]"
             >
               <option value="">All Employees</option>
               {employees.map(emp => (
                 <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>
               ))}
             </select>
           )}

           <select
             value={filterStatus}
             onChange={e => setFilterStatus(e.target.value)}
             className="px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none min-w-[150px]"
           >
             <option value="">All Statuses</option>
             <option value="CHECKED_IN">Checked In</option>
             <option value="SUBMITTED">Submitted</option>
             <option value="COMPLETED">Completed</option>
             <option value="REJECTED">Rejected</option>
           </select>
        </div>

        {(isManager || isHR) && (
          <div className="flex bg-surface-light rounded-lg p-1 border border-border w-full lg:w-auto">
            {/* Super Admin: All Logs, Team Logs (NO My Logs) */}
            {isSuperAdmin ? (
              <>
                <button
                  onClick={() => setActiveTab('all')}
                  className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'all' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                >
                  All Logs
                </button>
                {isManager && (
                  <button
                    onClick={() => setActiveTab('team')}
                    className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'team' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    Team Logs
                  </button>
                )}
              </>
            ) : isHR ? (
              /* HR: All first, then Team, then My */
              <>
                <button
                  onClick={() => setActiveTab('all')}
                  className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'all' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                >
                  All Logs
                </button>
                <button
                  onClick={() => setActiveTab('team')}
                  className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'team' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                >
                  Team Logs
                </button>
                <button
                  onClick={() => { setActiveTab('my'); setFilterEmployeeId(''); }}
                  className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'my' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                >
                  My Logs
                </button>
              </>
            ) : (
              /* Manager only: Team first, My last */
              <>
                <button
                  onClick={() => setActiveTab('team')}
                  className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'team' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                >
                  Team Logs
                </button>
                <button
                  onClick={() => { setActiveTab('my'); setFilterEmployeeId(''); }}
                  className={`flex-1 lg:flex-none px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'my' ? 'bg-white text-primary-600 shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                >
                  My Logs
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-text-secondary">Loading logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-text-secondary">No travel logs found.</div>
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
                    <td className="py-3 px-4 text-sm text-text-secondary">{new Date(log.date).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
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
                      {log.workflowStatus === 'SUBMITTED' && activeTab !== 'my' && (
                        <div className="flex justify-end gap-2">
                          <button onClick={() => handleApprove(log.id)} className="p-1 text-success-500 hover:bg-success-500/10 rounded" title="Approve">
                            <Check size={16} />
                          </button>
                          <button onClick={() => handleReject(log.id)} className="p-1 text-error-500 hover:bg-error-500/10 rounded" title="Reject">
                            <X size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAddModal && <AddTravelLogModal onClose={() => setShowAddModal(false)} onSuccess={() => { setShowAddModal(false); fetchLogs(activeTab); }} />}
    </div>
  );
}

function AddTravelLogModal({ onClose, onSuccess }: { onClose: () => void, onSuccess: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [form, setForm] = useState({
    travelDate: new Date().toISOString().split('T')[0],
    fromLocation: '',
    toLocation: '',
    startKm: '',
    endKm: '',
    purpose: ''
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
        endPhotoUrl: endRes.data.data.url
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
