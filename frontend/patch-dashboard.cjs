const fs = require('fs');
const path = require('path');
const file = path.join('/Users/arushishrivastava/Downloads/HRMS-Cityscene/frontend/src/pages/DashboardPage.tsx');
let content = fs.readFileSync(file, 'utf8');

// Add states for modals
content = content.replace(
  `const [attendanceModal, setAttendanceModal] = useState<{ title: string; status: string } | null>(null);`,
  `const [attendanceModal, setAttendanceModal] = useState<{ title: string; status: string } | null>(null);
  const [leaveModal, setLeaveModal] = useState<{ title: string; type: string } | null>(null);
  const [expenseModal, setExpenseModal] = useState<{ title: string; type: string } | null>(null);`
);

// Update StatusCard for Leave Requests
content = content.replace(
  `subLinks={[
                  { label: "Pending", count: stats.leaves.pending, color: "yellow" },
                  { label: "Approved", count: stats.leaves.approved, color: "green" },
                  { label: "Rejected", count: stats.leaves.rejected, color: "red" }
                ]}`,
  `subLinks={[
                  { label: "Pending", count: stats.leaves.pending, color: "yellow", onClick: () => setLeaveModal({ title: "Pending Leave Requests", type: "PENDING" }) },
                  { label: "Approved", count: stats.leaves.approved, color: "green", onClick: () => setLeaveModal({ title: "Approved Leave Requests", type: "APPROVED" }) },
                  { label: "Rejected", count: stats.leaves.rejected, color: "red", onClick: () => setLeaveModal({ title: "Rejected Leave Requests", type: "REJECTED" }) }
                ]}`
);

// Update StatusCard for Expenses & Claims
content = content.replace(
  `subLinks={[
                  { label: "Pending", count: stats.expenses.pending, color: "yellow" },
                  { label: "Approved", count: stats.expenses.approved, color: "green" }
                ]}`,
  `subLinks={[
                  { label: "Pending", count: stats.expenses.pending, color: "yellow", onClick: () => setExpenseModal({ title: "Pending Expenses", type: "PENDING" }) },
                  { label: "Approved", count: stats.expenses.approved, color: "green", onClick: () => setExpenseModal({ title: "Approved Expenses", type: "APPROVED" }) }
                ]}`
);

// Add modal renders
content = content.replace(
  `{attendanceModal && (
        <DashboardAttendanceModal`,
  `{leaveModal && (
        <DashboardLeaveModal
          title={leaveModal.title}
          type={leaveModal.type}
          onClose={() => setLeaveModal(null)}
          navigate={navigate}
        />
      )}
      {expenseModal && (
        <DashboardExpenseModal
          title={expenseModal.title}
          type={expenseModal.type}
          onClose={() => setExpenseModal(null)}
          navigate={navigate}
        />
      )}
      {attendanceModal && (
        <DashboardAttendanceModal`
);

// Append Modal Components
const modalsCode = `
function DashboardLeaveModal({ title, type, onClose, navigate }: { title: string, type: string, onClose: () => void, navigate: any }) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get('/leave/applications', { params: { pageSize: 2000 } })
      .then(res => {
         let data = res.data.data || [];
         if (type === 'PENDING') {
           data = data.filter((r: any) => r.workflowStatus === 'SUBMITTED' || r.workflowStatus === 'RM_APPROVED');
         } else if (type === 'APPROVED') {
           data = data.filter((r: any) => r.workflowStatus === 'HR_APPROVED' || r.workflowStatus === 'COMPLETED');
         } else if (type === 'REJECTED') {
           data = data.filter((r: any) => r.workflowStatus === 'REJECTED');
         }
         setRecords(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [type]);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
       <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
             <h2 className="text-lg font-bold text-text-primary">{title}</h2>
             <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors">
               <span className="text-gray-500 font-bold px-1">✕</span>
             </button>
          </div>
          <div className="overflow-y-auto flex-1 border border-border rounded-xl">
             <table className="w-full text-left">
               <thead className="sticky top-0 bg-surface-card shadow-sm z-10">
                 <tr className="border-b border-border">
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Employee</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Dates</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Status</th>
                 </tr>
               </thead>
               <tbody>
                 {loading ? (
                   <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></td></tr>
                 ) : records.length === 0 ? (
                   <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm">No leaves found</td></tr>
                 ) : records.map(r => (
                   <tr key={r.id} className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => navigate(\`/leave\`)}>
                     <td className="px-4 py-3 text-sm font-medium text-text-primary">{r.employee?.firstName} {r.employee?.lastName}</td>
                     <td className="px-4 py-3 text-xs text-text-secondary">
                        {new Date(r.startDate).toLocaleDateString()} - {new Date(r.endDate).toLocaleDateString()}
                     </td>
                     <td className="px-4 py-3 text-sm">
                       <span className={\`px-2 py-0.5 rounded text-xs font-semibold \${r.workflowStatus === 'COMPLETED' || r.workflowStatus === 'HR_APPROVED' ? 'bg-green-100 text-green-700' : r.workflowStatus === 'REJECTED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}\`}>
                         {r.workflowStatus.replace('_', ' ')}
                       </span>
                     </td>
                   </tr>
                 ))}
               </tbody>
             </table>
          </div>
       </div>
    </div>
  )
}

function DashboardExpenseModal({ title, type, onClose, navigate }: { title: string, type: string, onClose: () => void, navigate: any }) {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get('/travel-expense/expense-claims', { params: { pageSize: 2000 } })
      .then(res => {
         let data = res.data.data || [];
         if (type === 'PENDING') {
           data = data.filter((r: any) => r.workflowStatus !== 'COMPLETED' && r.workflowStatus !== 'REJECTED');
         } else if (type === 'APPROVED') {
           data = data.filter((r: any) => r.workflowStatus === 'COMPLETED');
         } else if (type === 'REJECTED') {
           data = data.filter((r: any) => r.workflowStatus === 'REJECTED');
         }
         setRecords(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [type]);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
       <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
             <h2 className="text-lg font-bold text-text-primary">{title}</h2>
             <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors">
               <span className="text-gray-500 font-bold px-1">✕</span>
             </button>
          </div>
          <div className="overflow-y-auto flex-1 border border-border rounded-xl">
             <table className="w-full text-left">
               <thead className="sticky top-0 bg-surface-card shadow-sm z-10">
                 <tr className="border-b border-border">
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Employee</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Amount</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Status</th>
                 </tr>
               </thead>
               <tbody>
                 {loading ? (
                   <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></td></tr>
                 ) : records.length === 0 ? (
                   <tr><td colSpan={3} className="px-4 py-8 text-center text-text-muted text-sm">No expenses found</td></tr>
                 ) : records.map(r => (
                   <tr key={r.id} className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => navigate(\`/travel-expense\`)}>
                     <td className="px-4 py-3 text-sm font-medium text-text-primary">{r.employee?.firstName} {r.employee?.lastName}</td>
                     <td className="px-4 py-3 text-xs text-text-secondary">
                        ₹{r.approvedAmount || r.totalAmount || 0}
                     </td>
                     <td className="px-4 py-3 text-sm">
                       <span className={\`px-2 py-0.5 rounded text-xs font-semibold \${r.workflowStatus === 'COMPLETED' ? 'bg-green-100 text-green-700' : r.workflowStatus === 'REJECTED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}\`}>
                         {r.workflowStatus.replace('_', ' ')}
                       </span>
                     </td>
                   </tr>
                 ))}
               </tbody>
             </table>
          </div>
       </div>
    </div>
  )
}
`;

fs.writeFileSync(file, content + modalsCode);
