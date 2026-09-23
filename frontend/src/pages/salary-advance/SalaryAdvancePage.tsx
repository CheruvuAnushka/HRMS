import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Banknote, Plus, CheckCircle, 
  Clock, User, Trash2, X 
} from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import api from '../../services/api';
import { advanceService } from '../../services/advance.service';
import type { AdvanceSalary } from '../../services/advance.service';

type TabType = 'my' | 'team' | 'all';

export default function SalaryAdvancePage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { companyId: globalCompany, officeId: globalOffice, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [reviewModalData, setReviewModalData] = useState<AdvanceSalary | null>(null);

  const [companyId, setCompanyId] = useState(globalCompany);
  const [officeId, setOfficeId] = useState(globalOffice);
  const [month, setMonth] = useState(globalMonth);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);

  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
    api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
  }, []);

  const { data: advances = [], isLoading } = useQuery({
    queryKey: ['advances', companyId, officeId, month],
    queryFn: () => advanceService.getAdvances({
      companyId: companyId || undefined,
      officeId: officeId || undefined,
      month: month || undefined,
    })
  });

  const roles = user?.roles || [];
  const isSuperAdmin = roles.some((r: any) => r.name === 'Super Admin' || r.name === 'SuperAdmin');
  const isHR = isSuperAdmin || roles.some((r: any) => r.isSuperHR || r.name === 'HR Manager');
  const isManager = roles.some((r: any) => r.name === 'Manager');

  const { data: employees = [] } = useQuery({
    queryKey: ['employees-for-advance'],
    queryFn: async () => {
      const res = await api.get('/employees?limit=300');
      return res.data?.data || res.data?.employees || [];
    },
    enabled: isSuperAdmin || isHR
  });

  // Super Admin / Super HR land on 'all' by default, Manager on 'team', Employee on 'my'
  const defaultTab: TabType = (isSuperAdmin || isHR) ? 'all' : isManager ? 'team' : 'my';
  const [activeTab, setActiveTab] = useState<TabType>(defaultTab);

  // Filters
  const myAdvances = advances.filter((a: AdvanceSalary) => a.employeeId === user?.employeeId);
  const teamAdvances = advances.filter((a: AdvanceSalary) => a.employeeId !== user?.employeeId && a.workflowStatus === 'SUBMITTED');
  const allAdvances = advances.filter((a: AdvanceSalary) => a.employeeId !== user?.employeeId && a.workflowStatus !== 'SUBMITTED');

  let currentList = myAdvances;
  if (activeTab === 'team') currentList = teamAdvances;
  if (activeTab === 'all') currentList = allAdvances;

  const requestMutation = useMutation({
    mutationFn: advanceService.requestAdvance,
    onSuccess: () => {
      alert('Advance requested successfully!');
      queryClient.invalidateQueries({ queryKey: ['advances'] });
      setIsRequestModalOpen(false);
    },
    onError: (error: any) => alert(error.response?.data?.message || 'Failed to request advance')
  });

  const settleMutation = useMutation({
    mutationFn: advanceService.settleAdvance,
    onSuccess: () => {
      alert('Advance settled successfully');
      queryClient.invalidateQueries({ queryKey: ['advances'] });
    },
    onError: (error: any) => alert(error.response?.data?.message || 'Failed to settle advance')
  });

  const deleteMutation = useMutation({
    mutationFn: advanceService.deleteAdvance,
    onSuccess: () => {
      alert('Advance deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['advances'] });
    },
    onError: (error: any) => alert(error.response?.data?.message || 'Failed to delete advance')
  });

  const handleSettle = (id: string) => {
    if (window.confirm('Are you sure you want to manually settle this advance? This will stop further EMI deductions.')) {
      settleMutation.mutate(id);
    }
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this advance? This action cannot be undone.')) {
      deleteMutation.mutate(id);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT': return <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs font-medium">Draft</span>;
      case 'SUBMITTED': return <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-medium">Pending RM</span>;
      case 'RM_APPROVED': return <span className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs font-medium">Pending HR</span>;
      case 'COMPLETED': return <span className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium">Approved</span>;
      case 'REJECTED': return <span className="px-2 py-1 bg-red-100 text-red-800 rounded text-xs font-medium">Rejected</span>;
      case 'CANCELLED': return <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs font-medium">Cancelled</span>;
      default: return <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs font-medium">{status}</span>;
    }
  };

  if (isLoading) {
    return <div className="p-8 text-center text-gray-500">Loading salary advances...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center">
            <Banknote className="w-6 h-6 mr-2 text-primary-600" />
            Salary Advances
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Request and track your salary advances.
          </p>
        </div>
        <button
          onClick={() => setIsRequestModalOpen(true)}
          className="inline-flex items-center px-4 py-2 bg-blue-600 border border-transparent rounded-md shadow-sm text-sm font-medium text-white hover:bg-blue-700 focus:outline-none"
        >
          <Plus className="w-4 h-4 mr-2" />
          {isSuperAdmin || isHR ? 'Grant / Add Advance' : 'Request Advance'}
        </button>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-gray-200">
        <nav className="-mb-px flex space-x-6">
          {/* Super Admin / HR: All Advances first */}
          {(isSuperAdmin || isHR) && (
            <button
              onClick={() => setActiveTab('all')}
              className={`${
                activeTab === 'all'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
            >
              <Banknote className="w-4 h-4 mr-2" />
              All Advances
            </button>
          )}

          {/* Team Requests: for Manager or HR */}
          {(isManager || isHR) && (
            <button
              onClick={() => setActiveTab('team')}
              className={`${
                activeTab === 'team'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
            >
              <Clock className="w-4 h-4 mr-2" />
              Team Requests
              {teamAdvances.length > 0 && (
                <span className="ml-2 bg-blue-100 text-blue-600 py-0.5 px-2 rounded-full text-xs">
                  {teamAdvances.length}
                </span>
              )}
            </button>
          )}

          {/* My Requests: ONLY if NOT Super Admin (Super Admin has no personal requests) */}
          {!isSuperAdmin && (
            <button
              onClick={() => setActiveTab('my')}
              className={`${
                activeTab === 'my'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center`}
            >
              <User className="w-4 h-4 mr-2" />
              My Requests
            </button>
          )}
        </nav>

        {/* Filters: Month, Company, Office */}
        <div className="flex flex-wrap items-center gap-2 pb-2 md:pb-0">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setGlobalFilters({ customMonth: e.target.value });
            }}
            className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
          />

          {(isHR || isSuperAdmin) && companies.length > 0 && (
            <select
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setOfficeId('');
                setGlobalFilters({ companyId: e.target.value, officeId: '' });
              }}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All Companies</option>
              {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}

          {(isHR || isSuperAdmin) && offices.filter((o: any) => !companyId || o.companyId === companyId).length > 0 && (
            <select
              value={officeId}
              onChange={(e) => {
                setOfficeId(e.target.value);
                setGlobalFilters({ officeId: e.target.value });
              }}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All Offices</option>
              {offices.filter((o: any) => !companyId || o.companyId === companyId).map((o: any) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* List */}
      <div className="bg-white shadow overflow-hidden sm:rounded-md">
        <ul className="divide-y divide-gray-200">
          {currentList.length === 0 ? (
            <li className="px-6 py-12 text-center text-gray-500">
              No salary advances found.
            </li>
          ) : (
            currentList.map((advance: AdvanceSalary) => (
              <li key={advance.id} className="px-6 py-4 hover:bg-gray-50">
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-medium text-blue-600 truncate">
                        {advance.employee?.user?.name || 'Employee'}
                      </p>
                      <div className="ml-2 flex-shrink-0 flex">
                        {getStatusBadge(advance.workflowStatus)}
                      </div>
                    </div>
                    <div className="mt-2 flex justify-between">
                      <div className="sm:flex sm:flex-col sm:space-y-1 text-sm text-gray-500">
                        <p>
                          <span className="font-medium text-gray-900">Requested:</span> ₹{advance.amount} 
                          {advance.emiAmount && ` (EMI: ₹${advance.emiAmount})`}
                        </p>
                        {advance.hrApprovedAmount && (
                          <p>
                            <span className="font-medium text-gray-900">Approved:</span> ₹{advance.hrApprovedAmount}
                            {advance.hrEmiAmount && ` (EMI: ₹${advance.hrEmiAmount})`}
                          </p>
                        )}
                        <p className="text-gray-600 italic">"{advance.reason}"</p>
                        <p className="text-xs mt-1">Requested on: {new Date(advance.createdAt).toLocaleDateString()}</p>
                      </div>
                      
                      {/* Recovery Status */}
                      {(advance.workflowStatus === 'COMPLETED' || advance.isSettled) && (
                        <div className="text-right text-sm">
                          <p className="text-gray-500 mb-1">Recovery Status</p>
                          <div className="flex items-center justify-end font-medium">
                            <span className="text-green-600">₹{parseFloat(advance.recoveredAmount).toLocaleString()}</span>
                            <span className="text-gray-400 mx-1">/</span>
                            <span className="text-gray-900">₹{parseFloat(advance.hrApprovedAmount || advance.amount).toLocaleString()}</span>
                          </div>
                          {advance.isSettled && (
                            <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Settled
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Remarks Section */}
                    {(advance.managerRemark || advance.hrRemark) && (
                      <div className="mt-3 bg-gray-50 rounded-md p-3 space-y-2">
                        {advance.managerRemark && (
                          <div className="bg-white p-2 rounded border border-gray-200">
                            <p className="text-xs text-gray-500 font-semibold mb-1">Manager Note ({advance.managerStatus}):</p>
                            <p className="text-gray-700 text-sm">{advance.managerRemark}</p>
                            <p className="text-xs text-gray-400 mt-1">Suggested Amount: ₹{advance.managerApprovedAmount} | EMI: ₹{advance.managerEmiAmount}</p>
                          </div>
                        )}
                        {advance.hrRemark && (
                          <div className="bg-white p-2 rounded border border-gray-200">
                            <p className="text-xs text-gray-500 font-semibold mb-1">HR Note ({advance.hrManagerStatus}):</p>
                            <p className="text-gray-700 text-sm">{advance.hrRemark}</p>
                            <p className="text-xs text-gray-400 mt-1">Final Amount: ₹{advance.hrApprovedAmount} | Final EMI: ₹{advance.hrEmiAmount}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex justify-end space-x-3">
                  {/* Delete Button (Only if HR/Admin, and recoveredAmount is 0) */}
                  {isHR && parseFloat(advance.recoveredAmount) === 0 && (
                    <button 
                      onClick={() => handleDelete(advance.id)}
                      className="inline-flex items-center px-3 py-1.5 border border-red-300 text-red-700 rounded-md bg-white hover:bg-red-50 text-sm font-medium"
                    >
                      <Trash2 className="w-4 h-4 mr-1" /> Delete
                    </button>
                  )}
                  {/* Settle Button (If partially recovered and not settled) */}
                  {isHR && !advance.isSettled && parseFloat(advance.recoveredAmount) > 0 && (
                    <button 
                      onClick={() => handleSettle(advance.id)}
                      className="inline-flex items-center px-3 py-1.5 border border-gray-300 text-gray-700 rounded-md bg-white hover:bg-gray-50 text-sm font-medium"
                    >
                      <CheckCircle className="w-4 h-4 mr-1" /> Manual Settle
                    </button>
                  )}
                  {/* Review Buttons */}
                  {activeTab === 'team' && advance.workflowStatus === 'SUBMITTED' && (
                    <button 
                      onClick={() => setReviewModalData(advance)}
                      className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
                    >
                      Review Request
                    </button>
                  )}
                  {activeTab === 'all' && advance.workflowStatus === 'RM_APPROVED' && (
                    <button 
                      onClick={() => setReviewModalData(advance)}
                      className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
                    >
                      Finalize Request
                    </button>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      </div>

      {/* Request Modal */}
      {isRequestModalOpen && (
        <RequestModal 
          isSuperAdmin={isSuperAdmin}
          isHR={isHR}
          employees={employees}
          onClose={() => setIsRequestModalOpen(false)} 
          onSubmit={(data: any) => requestMutation.mutate(data)}
          isLoading={requestMutation.isPending}
        />
      )}

      {/* Review Modal */}
      {reviewModalData && (
        <ReviewModal
          advance={reviewModalData}
          stage={reviewModalData.workflowStatus === 'SUBMITTED' ? 1 : 2}
          onClose={() => setReviewModalData(null)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['advances'] });
            setReviewModalData(null);
          }}
        />
      )}
    </div>
  );
}

function RequestModal({ onClose, onSubmit, isLoading, isSuperAdmin, isHR, employees = [] }: any) {
  const [employeeId, setEmployeeId] = useState('');
  const [amount, setAmount] = useState('');
  const [emiAmount, setEmiAmount] = useState('');
  const [reason, setReason] = useState('');
  const [requestedMonth, _setRequestedMonth] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((isSuperAdmin || isHR) && !employeeId) {
      alert('Please select an employee');
      return;
    }
    onSubmit({ 
      amount, 
      emiAmount: emiAmount ? emiAmount : undefined, 
      reason, 
      requestedMonth: requestedMonth || undefined,
      employeeId: (isSuperAdmin || isHR) ? employeeId : undefined 
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div 
        className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 relative z-10 my-8" 
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5 pb-3 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 flex items-center">
            <Banknote className="w-5 h-5 mr-2 text-primary-600" />
            {isSuperAdmin || isHR ? 'Grant / Add Salary Advance' : 'Request Salary Advance'}
          </h3>
          <button 
            type="button" 
            onClick={onClose} 
            className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {(isSuperAdmin || isHR) && (
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Select Employee <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={employeeId}
                onChange={e => setEmployeeId(e.target.value)}
                className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2.5 px-3 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
              >
                <option value="">-- Choose Employee --</option>
                {employees.map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode ? `[${emp.employeeCode}] ` : ''}
                    {emp.user?.firstName || emp.firstName || 'Employee'} {emp.user?.lastName || emp.lastName || ''}
                    {emp.department?.name ? ` (${emp.department.name})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Total Amount Required (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              required
              min="1"
              placeholder="e.g. 15000"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2 px-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Monthly Deduction Installment (EMI) (₹)
            </label>
            <input
              type="number"
              min="1"
              placeholder="e.g. 5000 (Defaults to full amount if blank)"
              value={emiAmount}
              onChange={e => setEmiAmount(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2 px-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
            <p className="text-xs text-gray-500 mt-1">If not specified, the entire advance will be deducted in the next salary cycle.</p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Reason / Remarks <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={e => setReason(e.target.value)}
              required
              placeholder="Provide reason for salary advance..."
              className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2 px-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>

          <div className="flex justify-end space-x-3 pt-4 border-t border-gray-100 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="bg-white py-2 px-4 border border-gray-300 rounded-lg shadow-xs text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex justify-center py-2 px-5 border border-transparent shadow-xs text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50"
            >
              {isLoading ? 'Processing...' : (isSuperAdmin || isHR ? 'Grant Advance' : 'Submit Request')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReviewModal({ advance, stage, onClose, onSuccess }: any) {
  const [approvedAmount, setApprovedAmount] = useState(
    stage === 1 ? advance.amount : advance.managerApprovedAmount || advance.amount
  );
  const [emiAmount, setEmiAmount] = useState(
    stage === 1 ? advance.emiAmount || '' : advance.managerEmiAmount || advance.emiAmount || ''
  );
  const [remark, setRemark] = useState('');

  const mutation = useMutation({
    mutationFn: (data: any) => stage === 1 ? advanceService.managerReview(advance.id, data) : advanceService.hrReview(advance.id, data),
    onSuccess: () => {
      alert('Review submitted successfully');
      onSuccess();
    },
    onError: (error: any) => alert(error.response?.data?.message || 'Failed to submit review')
  });

  const handleAction = (status: 'APPROVED' | 'REJECTED') => {
    if (!remark.trim()) {
      alert('Remark is required');
      return;
    }
    mutation.mutate({ status, approvedAmount, emiAmount, remark });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div 
        className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 relative z-10 my-8" 
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-900">{stage === 1 ? "Manager Review" : "HR Final Review"}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 text-sm">
            <p><span className="font-semibold text-gray-700">Requested Amount:</span> ₹{advance.amount}</p>
            <p><span className="font-semibold text-gray-700">Requested EMI:</span> ₹{advance.emiAmount || 'N/A'}</p>
            <p><span className="font-semibold text-gray-700">Reason:</span> {advance.reason}</p>
            {stage === 2 && (
              <div className="mt-2 pt-2 border-t border-gray-200">
                <p className="text-gray-600 font-semibold">Manager's Notes:</p>
                <p>{advance.managerRemark}</p>
                <p className="text-xs text-gray-500 mt-1">Suggested Amount: ₹{advance.managerApprovedAmount} | EMI: ₹{advance.managerEmiAmount}</p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Approved Amount (₹)</label>
            <input
              type="number"
              required
              value={approvedAmount}
              onChange={e => setApprovedAmount(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2 px-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Approved Monthly Installment (EMI) (₹)</label>
            <input
              type="number"
              required
              value={emiAmount}
              onChange={e => setEmiAmount(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2 px-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Remark (Required)</label>
            <textarea
              rows={3}
              value={remark}
              onChange={e => setRemark(e.target.value)}
              placeholder="Explain any changes to amount or EMI..."
              required
              className="mt-1 block w-full border border-gray-300 rounded-lg shadow-xs py-2 px-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>
          <div className="flex justify-end space-x-3 pt-4 border-t border-gray-100 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="bg-white py-2 px-4 border border-gray-300 rounded-lg shadow-xs text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleAction('REJECTED')}
              disabled={mutation.isPending}
              className="inline-flex justify-center py-2 px-4 border border-transparent shadow-xs text-sm font-medium rounded-lg text-red-700 bg-red-100 hover:bg-red-200 focus:outline-none disabled:opacity-50"
            >
              Reject
            </button>
            <button
              type="button"
              onClick={() => handleAction('APPROVED')}
              disabled={mutation.isPending}
              className="inline-flex justify-center py-2 px-5 border border-transparent shadow-xs text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving...' : 'Approve'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
