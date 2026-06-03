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
  children?: Employee[];
}

export default function OrgChartPage() {
  const [tree, setTree] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/employees')
      .then((res) => {
        const employees: Employee[] = res.data.data;

        const employeeMap = new Map<string, Employee>();

        employees.forEach((employee) => {
          employee.children = [];
          employeeMap.set(employee.id, employee);
        });

        const rootNodes: Employee[] = [];

        employees.forEach((employee) => {
          if (
            employee.reportingManagerId &&
            employeeMap.has(employee.reportingManagerId)
          ) {
            employeeMap
              .get(employee.reportingManagerId)!
              .children!
              .push(employee);
          } else {
            rootNodes.push(employee);
          }
        });

        setTree(rootNodes);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const renderNode = (node: Employee) => {
    const roleName = node.designation?.name || 'Employee';

    return (
      <div
        key={node.id}
        className="flex flex-row items-center gap-8"
      >
        {/* Employee Card */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 w-[240px] text-center shadow-md hover:shadow-lg transition-all">
          <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-r from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-lg mb-3">
            {node.firstName[0]}
            {node.lastName[0]}
          </div>

          <h3 className="font-semibold text-gray-800">
            {node.firstName} {node.lastName}
          </h3>

          <p className="text-sm text-blue-600 font-medium mt-1">
            {roleName}
          </p>

          {(node.department || node.office) && (
            <p className="text-xs text-gray-500 mt-2">
              {node.department?.name || ''}
              {node.office?.name
                ? ` • ${node.office.name}`
                : ''}
            </p>
          )}
        </div>

        {/* Children */}
        {node.children && node.children.length > 0 && (
          <>
            {/* Connecting Line */}
            <div className="w-10 h-[2px] bg-gray-300"></div>

            <div className="flex flex-row gap-8 items-center">
              {node.children.map((child) => (
                <div
                  key={child.id}
                  className="flex flex-row items-center gap-8"
                >
                  {renderNode(child)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">
          Organization Chart
        </h1>

        <p className="text-sm text-text-muted mt-1">
          Horizontal employee hierarchy
        </p>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500"></div>
        </div>
      ) : (
        <div className="flex-1 bg-surface-light border border-border rounded-xl p-8 overflow-auto">
          <div className="flex flex-row gap-12 min-w-max">
            {tree.length > 0 ? (
              tree.map((root) => (
                <div key={root.id}>
                  {renderNode(root)}
                </div>
              ))
            ) : (
              <p className="text-text-muted">
                No organizational data found.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
