import { useState, useEffect } from 'react';
import api from '../../services/api';
import { Laptop, Monitor, Smartphone, Server } from 'lucide-react';

export default function EmployeeAssetsTab({ employeeId }: { employeeId: string }) {
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAssets = () => {
    setLoading(true);
    api.get(`/assets/employee/${employeeId}`)
      .then(res => setAssets(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAssets(); }, [employeeId]);

  const getAssetIcon = (category: string) => {
    switch (category) {
      case 'LAPTOP': return <Laptop size={20} />;
      case 'MONITOR': return <Monitor size={20} />;
      case 'MOBILE': return <Smartphone size={20} />;
      default: return <Server size={20} />;
    }
  };

  if (loading) return <div className="text-center py-10"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold text-text-primary">Assigned Assets</h3>
      </div>

      {assets.length === 0 ? (
        <div className="text-center py-12 bg-surface-card border border-border rounded-xl">
           <Laptop size={40} className="mx-auto text-text-muted mb-3 opacity-50" />
           <p className="text-sm text-text-muted">No assets assigned to this employee.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assets.map(ea => (
            <div key={ea.id} className="bg-surface border border-border rounded-xl p-4 flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary-500/10 text-primary-500 flex items-center justify-center shrink-0">
                {getAssetIcon(ea.asset.category)}
              </div>
              <div>
                <p className="text-sm font-bold text-text-primary">{ea.asset.name}</p>
                <p className="text-xs text-text-muted mb-2">S/N: {ea.asset.serialNumber}</p>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-text-secondary">Assigned: {new Date(ea.assignmentDate).toLocaleDateString()}</span>
                  {ea.notes && <span className="text-xs text-text-secondary italic">"{ea.notes}"</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
