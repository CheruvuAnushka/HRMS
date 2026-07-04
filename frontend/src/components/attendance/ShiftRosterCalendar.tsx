import { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Edit2 } from 'lucide-react';
import api from '../../services/api';

export default function ShiftRosterCalendar() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/attendance/shifts'),
      api.get('/employees')
    ])
      .then(([_shiftsRes, empRes]) => {
        setEmployees(empRes.data.data?.data || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="animate-pulse h-64 bg-surface-lighter rounded-xl"></div>;
  }

  return (
    <div className="bg-surface-card border border-border rounded-xl p-4 md:p-6 overflow-hidden">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <CalendarIcon size={20} className="text-primary-500" />
          Shift Roster
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border">
              <th className="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Employee</th>
              <th className="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Primary Shift</th>
              <th className="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Assigned Office</th>
              <th className="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {employees.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-center py-8 text-text-muted">No employees found.</td>
              </tr>
            ) : (
              employees.map((emp) => {
                const activeShift = emp.shiftAssignments?.[0]?.shift;
                return (
                  <tr key={emp.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-500/20 text-primary-600 flex items-center justify-center font-bold text-xs">
                          {emp.firstName[0]}{emp.lastName[0]}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-text-primary">{emp.firstName} {emp.lastName}</p>
                          <p className="text-xs text-text-muted">{emp.department?.name || 'No Dept'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {activeShift ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-text-primary">{activeShift.name}</span>
                          <span className="text-xs text-text-muted">{activeShift.startTime} - {activeShift.endTime}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-text-muted italic">Default / None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary">
                      {emp.office?.name || 'Not Assigned'}
                    </td>
                    <td className="px-4 py-3">
                      <button className="text-primary-500 hover:text-primary-600 text-sm flex items-center gap-1 font-medium transition-colors">
                        <Edit2 size={14} /> Assign Shift
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
