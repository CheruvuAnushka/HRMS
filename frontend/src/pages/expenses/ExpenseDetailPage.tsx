import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Wallet, ArrowLeft, Calendar } from 'lucide-react';

export default function ExpenseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [claim, setClaim] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // There is no explicit GET /expense-claims/:id. The route has /expense-claims that supports filtering.
    // Wait, let's check backend... travel-expense.routes.ts has GET /expense-claims, but does it have /:id? 
    // I will fetch all and find, or just fetch with ID if the backend supports it.
    // Since backend may not have /expense-claims/:id, I'll fetch list and find.
    api.get('/travel-expense/expense-claims?pageSize=1000')
      .then(res => {
        const found = res.data.data.find((c: any) => c.id === id);
        if (found) setClaim(found);
        else navigate('/expenses');
      })
      .catch(() => navigate('/expenses'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>;
  if (!claim) return null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <button onClick={() => navigate('/expenses')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Expenses
      </button>

      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-start justify-between">
          <div className="flex gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary-500/10 flex items-center justify-center text-primary-500">
              <Wallet size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">{claim.title}</h1>
              <p className="text-sm text-text-secondary mt-1">Claimed by: {claim.employee?.firstName} {claim.employee?.lastName}</p>
            </div>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${
            claim.workflowStatus === 'HR_APPROVED' ? 'bg-green-500/20 text-green-400' :
            claim.workflowStatus === 'REJECTED' ? 'bg-red-500/20 text-red-400' :
            claim.workflowStatus === 'MANAGER_APPROVED' ? 'bg-yellow-500/20 text-yellow-400' :
            'bg-blue-500/20 text-blue-400'
          }`}>{claim.workflowStatus}</span>
        </div>

        <div className="grid grid-cols-3 gap-6 mt-8">
          <div>
            <p className="text-xs text-text-muted mb-1">Total Amount</p>
            <p className="text-lg font-bold text-text-primary">₹{claim.totalAmount}</p>
          </div>
          <div>
            <p className="text-xs text-text-muted mb-1">Date Submitted</p>
            <p className="text-sm font-medium text-text-primary flex items-center gap-2">
              <Calendar size={14} className="text-text-secondary" />
              {new Date(claim.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
      </div>

      <h3 className="text-lg font-bold text-text-primary">Line Items</h3>
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-surface-light border-b border-border text-xs text-text-muted uppercase font-medium">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Amount</th>
            </tr>
          </thead>
          <tbody className="text-sm divide-y divide-border">
            {claim.items?.map((item: any) => (
              <tr key={item.id} className="hover:bg-surface transition-colors">
                <td className="px-4 py-3 text-text-secondary">{new Date(item.date).toLocaleDateString()}</td>
                <td className="px-4 py-3 font-medium text-text-primary">{item.expenseType?.name}</td>
                <td className="px-4 py-3 text-text-secondary">{item.description || '—'}</td>
                <td className="px-4 py-3 font-bold text-text-primary">₹{item.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
