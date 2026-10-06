import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { UserX } from 'lucide-react';

export default function ExitedEmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetchExitedEmployees();
  }, []);

  const fetchExitedEmployees = async () => {
    try {
      const res = await api.get('/employees?status=EXITED');
      setEmployees(res.data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-6">Loading...</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Exited Employees</h1>
          <p className="text-sm text-text-muted">View all employees who have exited</p>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-lighter text-text-muted font-semibold border-b border-border">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Exit Date</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {employees.map((emp) => (
              <tr 
                key={emp.id} 
                onClick={() => navigate(`/employees/${emp.id}`)}
                className="hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <td className="px-4 py-3 font-medium text-text-primary">
                  {emp.firstName} {emp.lastName}
                  <div className="text-xs text-text-muted">{emp.employeeCode}</div>
                </td>
                <td className="px-4 py-3 text-text-secondary">
                  {emp.exitDate ? new Date(emp.exitDate).toLocaleDateString() : 'N/A'}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex px-2 py-1 rounded text-xs font-medium bg-red-500/10 text-red-500">
                    <UserX size={14} className="mr-1" /> EXITED
                  </span>
                </td>
              </tr>
            ))}
            {employees.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-text-muted italic">
                  No exited employees found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
