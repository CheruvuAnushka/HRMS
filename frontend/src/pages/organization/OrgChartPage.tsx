import { useEffect, useState, useRef } from 'react';
import api from '../../services/api';
import { Users, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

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
  const [forceExpand, setForceExpand] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);

  const exportAsImage = () => {
    if (!chartRef.current) return;
    setForceExpand(true);
    setTimeout(async () => {
      const element = chartRef.current!;
      const canvas = await html2canvas(element, { 
        backgroundColor: '#ffffff',
        scale: 2,
        width: element.scrollWidth,
        height: element.scrollHeight,
        scrollX: 0,
        scrollY: 0,
        windowWidth: element.scrollWidth,
        windowHeight: element.scrollHeight
      });
      const image = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = image;
      link.download = 'org_chart.png';
      link.click();
      setForceExpand(false);
    }, 500);
  };

  const exportAsPDF = () => {
    if (!chartRef.current) return;
    setForceExpand(true);
    setTimeout(async () => {
      const element = chartRef.current!;
      const canvas = await html2canvas(element, { 
        backgroundColor: '#ffffff',
        scale: 2,
        width: element.scrollWidth,
        height: element.scrollHeight,
        scrollX: 0,
        scrollY: 0,
        windowWidth: element.scrollWidth,
        windowHeight: element.scrollHeight
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
        unit: 'px',
        format: [canvas.width / 2, canvas.height / 2]
      });
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
      pdf.save('org_chart.pdf');
      setForceExpand(false);
    }, 500);
  };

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

  const OrgNode = ({ node, isRoot = false, forceExpand = false, isFirst = false, isLast = false, isOnly = true }: { node: Employee; isRoot?: boolean; forceExpand?: boolean; isFirst?: boolean; isLast?: boolean; isOnly?: boolean }) => {
    const hasChildren = node.children && node.children.length > 0;
    const [isExpanded, setIsExpanded] = useState(isRoot);
    const showChildren = hasChildren && (isExpanded || forceExpand);
    
    // Pick a color based on the first letter of their name
    const colors = ['bg-[#14b8a6]', 'bg-[#3b82f6]', 'bg-[#6366f1]', 'bg-[#a855f7]', 'bg-[#ec4899]'];
    const charCode = node.firstName.charCodeAt(0) || 0;
    const colorClass = colors[charCode % colors.length];

    return (
      <div className="flex items-center relative">
        {/* Connection lines for this node (from its parent) */}
        {!isRoot && (
          <>
            {/* Vertical line segment connecting this node to its siblings */}
            {!isOnly && (
              <div className="absolute left-0 w-[2px] bg-[#d1d5db]"
                   style={{
                     top: isFirst ? '50%' : '0',
                     bottom: isLast ? '50%' : '0'
                   }}
              ></div>
            )}
            
            {/* Horizontal line entering this node */}
            <div className="w-6 h-[2px] bg-[#d1d5db] relative"></div>
          </>
        )}
  
        {/* The Node Card */}
        <div className="relative z-10 flex items-center bg-[#ffffff] border border-[#e5e7eb] rounded-full pr-8 pl-2 py-2 shadow-sm min-w-[200px]">
          {/* Avatar */}
          <div className={`w-10 h-10 rounded-full ${colorClass} flex items-center justify-center text-[#ffffff] font-bold mr-3 flex-shrink-0`}>
            {node.firstName[0]}{node.lastName[0]}
          </div>
          {/* Text */}
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-[#1f2937]">{node.firstName} {node.lastName}</span>
            <span className="text-xs font-medium text-[#2563eb]">{node.designation?.name || 'Employee'}</span>
          </div>
  
          {/* Expand/Collapse Button */}
          {hasChildren && (
            <button 
              onClick={() => setIsExpanded(!isExpanded)}
              className="absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full bg-[#3b82f6] text-[#ffffff] flex items-center justify-center shadow-md hover:bg-[#2563eb] transition-colors"
            >
              {showChildren ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            </button>
          )}
        </div>
  
        {/* Children container */}
        {showChildren && (
          <div className="flex items-center">
            {/* Horizontal line leaving this parent */}
            <div className="w-6 h-[2px] bg-[#d1d5db]"></div>
            
            <div className="flex flex-col gap-4 relative py-2">
              {node.children!.map((child, index, arr) => (
                <OrgNode 
                  key={child.id} 
                  node={child} 
                  isFirst={index === 0}
                  isLast={index === arr.length - 1}
                  isOnly={arr.length === 1}
                  forceExpand={forceExpand}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex justify-between items-center">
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
        <div className="flex gap-2">
          <button onClick={exportAsImage} className="flex items-center gap-2 px-3 py-1.5 text-sm bg-surface border border-border rounded-lg hover:bg-surface-hover text-text-secondary transition-colors">
            <Download size={16} /> PNG
          </button>
          <button onClick={exportAsPDF} className="flex items-center gap-2 px-3 py-1.5 text-sm bg-surface border border-border rounded-lg hover:bg-surface-hover text-text-secondary transition-colors">
            <Download size={16} /> PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500"></div>
        </div>
      ) : (
        <div className="flex-1 bg-[#ffffff] border border-border rounded-xl p-10 overflow-auto">
          <div ref={chartRef} className="min-w-max flex justify-start items-center pb-20 pt-10 px-10 bg-[#ffffff] h-full" style={{ color: '#1f2937' }}>
            {rootNodes.length > 0 ? (
              <div className="flex flex-col gap-12">
                {rootNodes.map((root, i, arr) => (
                  <OrgNode 
                    key={root.id} 
                    node={root} 
                    isRoot={true} 
                    forceExpand={forceExpand} 
                    isFirst={i === 0}
                    isLast={i === arr.length - 1}
                    isOnly={arr.length === 1}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center text-[#6b7280] mt-20 w-full">
                No organization structure found.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
