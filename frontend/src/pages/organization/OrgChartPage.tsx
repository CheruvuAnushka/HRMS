import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Users, ChevronDown, ChevronUp } from 'lucide-react';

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
  const [rootNodes, setRootNodes] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/employees?pageSize=1000') // fetch all to build tree
      .then((res) => {
        const allEmployees: Employee[] = res.data.data;
        const employeeMap = new Map<string, Employee>();
        
        allEmployees.forEach(emp => {
          emp.children = [];
          employeeMap.set(emp.id, emp);
        });

        const roots: Employee[] = [];

        allEmployees.forEach(emp => {
          if (emp.reportingManagerId && employeeMap.has(emp.reportingManagerId)) {
            employeeMap.get(emp.reportingManagerId)!.children!.push(emp);
          } else {
            roots.push(emp);
          }
        });

        setRootNodes(roots);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const EmployeeCard = ({ employee }: { employee: Employee }) => (
    <div className="bg-surface-card border border-border rounded-xl p-4 w-[240px] text-center shadow-sm hover:shadow-md transition-all relative z-10">
      <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-white font-bold text-lg mb-3 shadow-inner">
        {employee.firstName[0]}
        {employee.lastName[0]}
      </div>

      <h3 className="font-semibold text-text-primary text-sm">
        {employee.firstName} {employee.lastName}
      </h3>

      <p className="text-xs text-primary-600 font-medium mt-1">
        {employee.designation?.name || 'Employee'}
      </p>

      {(employee.department || employee.office) && (
        <p className="text-[11px] text-text-muted mt-2 border-t border-border pt-2">
          {employee.department?.name || ''}
          {employee.department && employee.office ? ' • ' : ''}
          {employee.office?.name || ''}
        </p>
      )}
    </div>
  );

  const OrgNode = ({ node, isRoot = false }: { node: Employee; isRoot?: boolean }) => {
    const hasChildren = node.children && node.children.length > 0;
    const [isExpanded, setIsExpanded] = useState(isRoot);
    
    return (
      <div className="flex flex-col items-center">
        <div className="relative flex flex-col items-center">
          <EmployeeCard employee={node} />
          {hasChildren && (
            <button 
              onClick={() => setIsExpanded(!isExpanded)}
              className="absolute -bottom-3 z-20 w-6 h-6 rounded-full bg-primary-600 text-white flex items-center justify-center shadow-md hover:bg-primary-500 transition-colors border-2 border-surface-card"
            >
              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>
        
        {hasChildren && isExpanded && (
          <>
            {/* Vertical line down from current node */}
            <div className="w-[2px] h-8 bg-border"></div>
            
            <div className="relative flex justify-center">
              {/* Horizontal line connecting children */}
              {node.children!.length > 1 && (
                <div className="absolute top-0 h-[2px] bg-border" 
                     style={{ 
                       left: `calc(50% / ${node.children!.length})`, 
                       right: `calc(50% / ${node.children!.length})`,
                       width: `calc(100% - 100% / ${node.children!.length})` 
                     }}></div>
              )}
              
              <div className="flex gap-8 pt-[2px]">
                {node.children!.map((child) => (
                  <div key={child.id} className="relative flex flex-col items-center">
                    {/* Vertical line down to child */}
                    <div className="w-[2px] h-8 bg-border"></div>
                    <OrgNode node={child} />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-primary-500/10 rounded-lg text-primary-500">
          <Users size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Organization Hierarchy
          </h1>
          <p className="text-sm text-text-muted">Visual representation of reporting lines</p>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500"></div>
        </div>
      ) : (
        <div className="flex-1 bg-surface-light border border-border rounded-xl p-10 overflow-auto">
          <div className="min-w-max flex justify-center pb-20">
            {rootNodes.length > 0 ? (
              <div className="flex gap-16">
                {rootNodes.map(root => (
                  <OrgNode key={root.id} node={root} isRoot={true} />
                ))}
              </div>
            ) : (
              <div className="text-center text-text-muted mt-20">
                No organization structure found.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}