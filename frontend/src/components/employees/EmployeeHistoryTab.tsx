import { useState, useEffect } from 'react';
import api from '../../services/api';
import { History, Activity } from 'lucide-react';

export default function EmployeeHistoryTab({ employeeId }: { employeeId: string }) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHistory = () => {
    setLoading(true);
    api.get(`/employees/${employeeId}/history`)
      .then(res => setHistory(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchHistory(); }, [employeeId]);

  if (loading) return <div className="text-center py-10"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold text-text-primary">Timeline & History</h3>
      </div>

      {history.length === 0 ? (
        <div className="text-center py-12 bg-surface-card border border-border rounded-xl">
           <History size={40} className="mx-auto text-text-muted mb-3 opacity-50" />
           <p className="text-sm text-text-muted">No history logs found for this employee.</p>
        </div>
      ) : (
        <div className="relative border-l border-border ml-3 space-y-6 pb-4">
          {history.map((log, i) => (
            <div key={log.id || i} className="relative pl-6">
              <div className="absolute -left-[5px] top-1.5 w-[9px] h-[9px] rounded-full bg-primary-500 ring-4 ring-surface" />
              <div className="bg-surface border border-border rounded-xl p-4">
                <div className="flex justify-between items-start mb-2">
                  <p className="text-sm font-bold text-text-primary flex items-center gap-2">
                    <Activity size={14} className="text-primary-500" /> {log.type || 'Activity'}
                  </p>
                  <p className="text-xs text-text-muted">
                    {new Date(log.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <p className="text-sm text-text-secondary">{log.details}</p>
                {log.changedBy && (
                  <p className="text-xs text-text-muted mt-2 border-t border-border pt-2">
                    Changed by: {log.changedBy.firstName} {log.changedBy.lastName}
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
