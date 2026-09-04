import { useState, useEffect } from 'react';
import { X, CheckCircle, Plus, Trash2 } from 'lucide-react';
import api from '../../services/api';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';

interface RecordEntry {
  id: string;
  date: string;
  status: string;
  remarks: string;
  checkInTime: string;
  checkOutTime: string;
}

export default function ManualAttendanceModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [employees, setEmployees] = useState<{ id: string; firstName: string; lastName: string; employeeCode: string }[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  
  const [employeeId, setEmployeeId] = useState('');
  const [records, setRecords] = useState<RecordEntry[]>([{
    id: Math.random().toString(36).substr(2, 9),
    date: new Date().toISOString().split('T')[0],
    status: 'PRESENT',
    remarks: '',
    checkInTime: '',
    checkOutTime: ''
  }]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/employees', { params: { pageSize: 1000 } })
      .then(res => {
        const data = res.data.data;
        const employeeList = Array.isArray(data) ? data : (data?.items || []);
        setEmployees(employeeList);
      })
      .catch(err => {
        console.error('Failed to load employees:', err);
      })
      .finally(() => setLoadingEmployees(false));
  }, []);

  const handleAddRecord = () => {
    setRecords([
      ...records, 
      {
        id: Math.random().toString(36).substr(2, 9),
        date: new Date().toISOString().split('T')[0],
        status: 'PRESENT',
        remarks: '',
        checkInTime: '',
        checkOutTime: ''
      }
    ]);
  };

  const handleRemoveRecord = (id: string) => {
    if (records.length === 1) return;
    setRecords(records.filter(r => r.id !== id));
  };

  const handleRecordChange = (id: string, field: keyof RecordEntry, value: string) => {
    setRecords(records.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      setError('Please select an employee.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await api.put('/attendance/manual-update', { employeeId, records });
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update attendance manually.');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] p-6 shadow-2xl flex flex-col relative" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6 sticky top-0 bg-surface-light z-10 pb-2 border-b border-border shrink-0">
          <h2 className="text-xl font-bold text-text-primary">Manual Attendance Override</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors text-text-muted hover:text-text-primary">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg shrink-0">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="space-y-6 overflow-y-auto pr-2 pb-2">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">Employee</label>
            <SearchableEmployeeSelect
              employees={employees}
              value={employeeId}
              onChange={(val) => {
                setEmployeeId(val);
                setError('');
              }}
              disabled={loadingEmployees}
              placeholder={loadingEmployees ? 'Loading employees...' : 'Select Employee'}
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-text-primary">Attendance Records</label>
              <button 
                type="button" 
                onClick={handleAddRecord}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors"
              >
                <Plus size={14} /> Add Date
              </button>
            </div>

            {records.map((record) => (
              <div key={record.id} className="p-4 bg-surface rounded-xl border border-border relative space-y-4">
                {records.length > 1 && (
                  <button 
                    type="button"
                    onClick={() => handleRemoveRecord(record.id)}
                    className="absolute top-2 right-2 p-1.5 text-text-muted hover:text-danger-500 hover:bg-danger-50 rounded-md transition-colors"
                    title="Remove entry"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1">Date *</label>
                    <input
                      type="date"
                      required
                      value={record.date}
                      max={new Date().toISOString().split('T')[0]}
                      onChange={e => handleRecordChange(record.id, 'date', e.target.value)}
                      className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1">Status *</label>
                    <select
                      required
                      value={record.status}
                      onChange={e => handleRecordChange(record.id, 'status', e.target.value)}
                      className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="PRESENT">Present</option>
                      <option value="ABSENT">Absent</option>
                      <option value="HALF_DAY">Half Day</option>
                      <option value="ON_LEAVE">On Leave</option>
                      <option value="HOLIDAY">Holiday</option>
                      <option value="WEEK_OFF">Week Off</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1">Check-in Time (Optional)</label>
                    <input
                      type="time"
                      value={record.checkInTime}
                      onChange={e => handleRecordChange(record.id, 'checkInTime', e.target.value)}
                      className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-secondary mb-1">Check-out Time (Optional)</label>
                    <input
                      type="time"
                      value={record.checkOutTime}
                      onChange={e => handleRecordChange(record.id, 'checkOutTime', e.target.value)}
                      className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Remarks (Optional)</label>
                  <input
                    type="text"
                    value={record.remarks}
                    onChange={e => handleRecordChange(record.id, 'remarks', e.target.value)}
                    placeholder="Reason for manual override"
                    className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>
            ))}
          </div>
          </div>


          <div className="pt-4 flex justify-end gap-3 shrink-0 bg-surface-light border-t border-border mt-4">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading || loadingEmployees} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium disabled:opacity-50">
              {loading ? 'Saving...' : <><CheckCircle size={16} /> Save Changes</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
