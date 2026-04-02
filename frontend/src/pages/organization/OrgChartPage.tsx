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
  user?: { userRoles?: Array<{ role: { name: string } }> };
  children?: Employee[];
}

export default function OrgChartPage() {
  const [tree, setTree] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/employees')
      .then(res => {
         const employees: Employee[] = res.data.data;
         const map = new Map<string, Employee>();
         employees.forEach(e => {
           e.children = [];
           map.set(e.id, e);
         });
         
         const rootNodes: Employee[] = [];
         
         employees.forEach(e => {
           if (e.reportingManagerId && map.has(e.reportingManagerId)) {
             map.get(e.reportingManagerId)!.children!.push(e);
           } else {
             rootNodes.push(e);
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
      <div key={node.id} className="flex flex-row items-center relative">
        <div className="bg-surface-card border border-border hover:border-primary-500/50 rounded-xl p-4 min-w-[220px] max-w-[220px] text-center shadow-lg shadow-black/5 z-10 transition-colors cursor-pointer">
          <div className="w-12 h-12 mx-auto rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center text-white mb-3 shadow-md">
            <span className="font-bold text-lg">{node.firstName[0]}{node.lastName[0]}</span>
          </div>
          <h3 className="text-[15px] font-bold text-text-primary truncate">{node.firstName} {node.lastName}</h3>
          <p className="text-xs text-primary-500 font-medium mt-0.5 truncate">{roleName}</p>
          {(node.department || node.office) && (
            <p className="text-[11px] text-text-muted mt-2 truncate">
              {node.department?.name || ''} {node.office?.name ? `· ${node.office.name}` : ''}
            </p>
          )}
        </div>
        
        {node.children && node.children.length > 0 && (
          <div className="flex flex-col pl-8 relative justify-center">
            {/* Horizontal line extending from parent */}
            <div className="absolute top-1/2 left-0 w-8 h-px bg-border -translate-y-1/2"></div>
            
            {node.children.map((child, i) => (
              <div key={child.id} className="relative flex flex-row items-center py-4 pl-8">
                {/* Horizontal line extending to child */}
                <div className="absolute top-1/2 left-0 w-8 h-px bg-border -translate-y-1/2"></div>
                
                {/* Vertical branch connection */}
                <div 
                  className={`absolute left-0 w-px bg-border
                    ${node.children!.length === 1 ? 'hidden' : ''}
                    ${i === 0 ? 'h-1/2 bottom-0' : i === node.children!.length - 1 ? 'h-1/2 top-0' : 'h-full top-0'}
                  `}
                ></div>

                {renderNode(child)}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Organization Chart</h1>
        <p className="text-sm text-text-muted mt-1">Hierarchical tree view of all employees</p>
      </div>
      
      {loading ? (
         <div className="flex-1 flex items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500"/></div>
      ) : (
         <div className="flex-1 bg-surface-light border border-border rounded-xl p-8 overflow-auto relative">
           <div className="flex min-w-max pb-10">
             {tree.length > 0 ? tree.map(root => renderNode(root)) : <p className="text-text-muted mt-20">No organizational data found.</p>}
           </div>
         </div>
      )}
    </div>
  );
}
