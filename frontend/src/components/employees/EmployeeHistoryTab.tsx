import { useState, useEffect } from 'react';
import api from '../../services/api';
import { History, Activity, Clock, ArrowRight } from 'lucide-react';

const FIELD_LABELS: Record<string, string> = {
  CREATED: 'Employee Created',
  EXIT_REQUEST_CREATED: 'Exit Requested',
  EXIT_COMPLETED: 'Exit Completed',
  shiftId: 'Shift Changed',
  departmentId: 'Department Changed',
  designationId: 'Designation Changed',
  reportingManagerId: 'Reporting Manager Changed',
  officeId: 'Office Changed',
  primaryCompanyId: 'Company Changed',
  allowRemoteCheckIn: 'Remote Check-in Permission',
  allowMultipleCheckIn: 'Multiple Check-in Permission',
  status: 'Status Changed',
  firstName: 'First Name Changed',
  lastName: 'Last Name Changed',
  email: 'Email Changed',
  phone: 'Phone Changed',
  employmentType: 'Employment Type Changed',
  joiningDate: 'Joining Date Changed',
  TRANSFER_OFFICEID: 'Transfer — Office',
  TRANSFER_DEPARTMENTID: 'Transfer — Department',
  TRANSFER_PRIMARYCOMPANYID: 'Transfer — Company',
  TRANSFER_DESIGNATIONID: 'Transfer — Designation',
  TRANSFER_REPORTINGMANAGERID: 'Transfer — Reporting Manager',
};

const FIELD_COLORS: Record<string, string> = {
  CREATED: 'bg-green-500',
  EXIT_REQUEST_CREATED: 'bg-yellow-500',
  EXIT_COMPLETED: 'bg-red-500',
  shiftId: 'bg-blue-500',
  allowRemoteCheckIn: 'bg-indigo-500',
  allowMultipleCheckIn: 'bg-indigo-500',
  status: 'bg-purple-500',
};

function getLabel(field: string): string {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  if (field.startsWith('TRANSFER_')) return `Transfer — ${field.replace('TRANSFER_', '').toLowerCase()}`;
  return field.replace(/([A-Z])/g, ' $1').trim();
}

function getColor(field: string): string {
  return FIELD_COLORS[field] || 'bg-primary-500';
}

function formatValue(field: string, value: string | null | undefined): string {
  if (!value) return '—';
  if (value === 'true') return 'Enabled';
  if (value === 'false') return 'Disabled';
  if (field === 'joiningDate' || field === 'effectiveDate') {
    try { return new Date(value).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return value; }
  }
  return value;
}

export default function EmployeeHistoryTab({ employeeId }: { employeeId: string }) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/employees/${employeeId}/history`)
      .then(res => setHistory(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [employeeId]);

  if (loading) return (
    <div className="flex items-center justify-center py-10">
      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <History size={18} className="text-primary-500" /> Employee Timeline
        </h3>
        <span className="text-xs text-text-muted">{history.length} events</span>
      </div>

      {history.length === 0 ? (
        <div className="text-center py-12 bg-surface-card border border-border rounded-xl">
          <History size={40} className="mx-auto text-text-muted mb-3 opacity-50" />
          <p className="text-sm text-text-muted">No history logs found for this employee.</p>
        </div>
      ) : (
        <div className="relative border-l-2 border-border ml-4 space-y-5 pb-4">
          {history.map((log, i) => (
            <div key={log.id || i} className="relative pl-7">
              <div className={`absolute -left-[7px] top-2 w-3 h-3 rounded-full ${getColor(log.fieldChanged)} ring-4 ring-surface shadow`} />

              <div className="bg-surface-card border border-border rounded-xl p-4 hover:border-primary-500/30 transition-colors">
                <div className="flex justify-between items-start gap-2 mb-2">
                  <p className="text-sm font-semibold text-text-primary flex items-center gap-2">
                    <Activity size={14} className="text-primary-500 shrink-0" />
                    {getLabel(log.fieldChanged)}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-text-muted shrink-0">
                    <Clock size={11} />
                    {new Date(log.createdAt).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {' '}
                    {new Date(log.createdAt).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>

                {/* Changed Value */}
                {(log.oldValue || log.newValue) && log.fieldChanged !== 'CREATED' && (
                  <div className="flex items-center gap-2 mt-2 text-xs text-text-secondary bg-surface rounded-lg px-3 py-2">
                    {log.oldValue && (
                      <span className="line-through text-text-muted">{formatValue(log.fieldChanged, log.oldValue)}</span>
                    )}
                    {log.oldValue && log.newValue && (
                      <ArrowRight size={12} className="text-text-muted shrink-0" />
                    )}
                    {log.newValue && (
                      <span className="font-medium text-text-primary">{formatValue(log.fieldChanged, log.newValue)}</span>
                    )}
                  </div>
                )}

                {/* Remarks */}
                {log.remarks && (
                  <p className="text-xs text-text-muted mt-2 italic">"{log.remarks}"</p>
                )}

                {/* Effective Date */}
                {log.effectiveDate && log.fieldChanged.startsWith('TRANSFER_') && (
                  <p className="text-[11px] text-text-muted mt-1">
                    Effective: {new Date(log.effectiveDate).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                )}

                {/* Changed By */}
                {log.changedBy && (
                  <p className="text-xs text-text-muted mt-2 pt-2 border-t border-border">
                    Changed by: {log.changedBy}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
