import { useEffect, useState } from 'react';
import api from '../../services/api';

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  reportingManagerId: string | null;
  department?: { name: string };
  office?: { name: string };
  designation?: { name: string };
}

export default function OrgChartPage() {
  const [ceo, setCeo] = useState<Employee | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/employees')
      .then((res) => {
        const allEmployees: Employee[] = res.data.data;

        const topEmployee = allEmployees.find(
          (emp) =>
            `${emp.firstName} ${emp.lastName}`.toLowerCase() ===
            'dharmendra singh'
        );

        if (topEmployee) {
          setCeo(topEmployee);
          setEmployees(
            allEmployees.filter(
              (emp) => emp.id !== topEmployee.id
            )
          );
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const EmployeeCard = ({ employee }: { employee: Employee }) => (
    <div className="bg-white border border-gray-200 rounded-xl p-4 w-[240px] text-center shadow-md hover:shadow-lg transition-all">
      <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-r from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-lg mb-3">
        {employee.firstName[0]}
        {employee.lastName[0]}
      </div>

      <h3 className="font-semibold text-gray-800">
        {employee.firstName} {employee.lastName}
      </h3>

      <p className="text-sm text-blue-600 font-medium mt-1">
        {employee.designation?.name || 'Employee'}
      </p>

      {(employee.department || employee.office) && (
        <p className="text-xs text-gray-500 mt-2">
          {employee.department?.name || ''}
          {employee.office?.name
            ? ` • ${employee.office.name}`
            : ''}
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">
          Organization Chart
        </h1>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500"></div>
        </div>
      ) : (
        <div className="flex-1 bg-surface-light border border-border rounded-xl p-10 overflow-auto">
          {ceo ? (
            <div className="flex flex-col items-center w-max mx-auto">

              {/* CEO */}
              <EmployeeCard employee={ceo} />

              {/* CEO Vertical Line */}
              <div className="w-[2px] h-12 bg-gray-400"></div>

              {/* Horizontal Line */}
              <div
                className="h-[2px] bg-gray-400"
                style={{
                  width: `${employees.length * 290}px`,
                }}
              ></div>

              {/* Employee Cards */}
              <div className="flex gap-12 justify-center mt-0">
                {employees.map((employee) => (
                  <div
                    key={employee.id}
                    className="flex flex-col items-center"
                  >
                    {/* Vertical Connector */}
                    <div className="w-[2px] h-10 bg-gray-400"></div>

                    <EmployeeCard employee={employee} />
                  </div>
                ))}
              </div>

            </div>
          ) : (
            <div className="text-center text-red-500">
              Dharmendra Singh not found in employees list.
            </div>
          )}
        </div>
      )}
    </div>
  );
}