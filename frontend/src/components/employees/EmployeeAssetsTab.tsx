import { useState, useEffect } from 'react';
import api from '../../services/api';
import { Laptop, Monitor, Smartphone, Server } from 'lucide-react';

export default function EmployeeAssetsTab({ employeeId }: { employeeId: string }) {
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Assign Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [availableAssets, setAvailableAssets] = useState<any[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Return Modal State
  const [showReturnModal, setShowReturnModal] = useState<any>(null);
  const [returnCondition, setReturnCondition] = useState('GOOD');
  const [returnNotes, setReturnNotes] = useState('');
  const [returning, setReturning] = useState(false);

  const fetchAssets = () => {
    setLoading(true);
    api.get(`/assets/employee/${employeeId}`)
      .then(res => setAssets(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAssets(); }, [employeeId]);

  const handleOpenAssign = () => {
    api.get('/assets?isAvailable=true&pageSize=1000').then(res => {
      // Filter for NEW, GOOD, FAIR condition
      const goodAssets = (res.data.data || []).filter((a: any) => ['NEW', 'GOOD', 'FAIR'].includes(a.condition));
      setAvailableAssets(goodAssets);
      setShowAssignModal(true);
    });
  };

  const handleAssign = async () => {
    if (!selectedAssetId) return;
    setAssigning(true);
    try {
      await api.post('/assets/assign', { employeeId, assetId: selectedAssetId, notes: assignNotes });
      setShowAssignModal(false);
      setSelectedAssetId('');
      setAssignNotes('');
      fetchAssets();
    } catch (err) {
      alert('Failed to assign asset');
    }
    setAssigning(false);
  };

  const handleReturn = async () => {
    if (!showReturnModal) return;
    setReturning(true);
    try {
      await api.post(`/assets/return/${showReturnModal.id}`, { returnCondition, notes: returnNotes });
      setShowReturnModal(null);
      setReturnCondition('GOOD');
      setReturnNotes('');
      fetchAssets();
    } catch (err) {
      alert('Failed to return asset');
    }
    setReturning(false);
  };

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
        <button onClick={handleOpenAssign} className="px-3 py-1.5 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-sm font-medium transition-colors">Assign Asset</button>
      </div>

      {assets.length === 0 ? (
        <div className="text-center py-12 bg-surface-card border border-border rounded-xl">
           <Laptop size={40} className="mx-auto text-text-muted mb-3 opacity-50" />
           <p className="text-sm text-text-muted">No assets assigned to this employee.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assets.map(ea => (
            <div key={ea.id} className="bg-surface border border-border rounded-xl p-4 flex flex-col justify-between">
              <div className="flex items-start gap-4">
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
              <div className="mt-4 pt-4 border-t border-border flex justify-end">
                <button onClick={() => setShowReturnModal(ea)} className="text-sm px-3 py-1.5 bg-error-500/10 text-error-600 hover:bg-error-500/20 rounded-lg transition-colors font-medium">Return Asset</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Assign Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold mb-4">Assign Asset</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-1">Select Asset (Only NEW, GOOD, FAIR condition)</label>
                <select value={selectedAssetId} onChange={e => setSelectedAssetId(e.target.value)} className="w-full px-3 py-2 border border-border rounded-lg bg-surface">
                  <option value="">-- Select Asset --</option>
                  {availableAssets.map(a => <option key={a.id} value={a.id}>{a.name} ({a.serialNumber})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-1">Notes</label>
                <textarea value={assignNotes} onChange={e => setAssignNotes(e.target.value)} className="w-full px-3 py-2 border border-border rounded-lg bg-surface" rows={3}></textarea>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowAssignModal(false)} className="px-4 py-2 text-text-secondary">Cancel</button>
              <button onClick={handleAssign} disabled={!selectedAssetId || assigning} className="px-4 py-2 bg-primary-600 text-white rounded-lg disabled:opacity-50">Assign</button>
            </div>
          </div>
        </div>
      )}

      {/* Return Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold mb-4">Return Asset</h3>
            <p className="text-sm text-text-muted mb-4">Returning {showReturnModal.asset.name} ({showReturnModal.asset.serialNumber})</p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-text-secondary mb-1">Return Condition</label>
                <select value={returnCondition} onChange={e => setReturnCondition(e.target.value)} className="w-full px-3 py-2 border border-border rounded-lg bg-surface">
                  <option value="GOOD">Good</option>
                  <option value="FAIR">Fair</option>
                  <option value="POOR">Poor</option>
                  <option value="BROKEN">Broken</option>
                  <option value="LOST">Lost</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-1">Notes / Damage Details</label>
                <textarea value={returnNotes} onChange={e => setReturnNotes(e.target.value)} className="w-full px-3 py-2 border border-border rounded-lg bg-surface" rows={3}></textarea>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowReturnModal(null)} className="px-4 py-2 text-text-secondary">Cancel</button>
              <button onClick={handleReturn} disabled={returning} className="px-4 py-2 bg-error-600 text-white rounded-lg disabled:opacity-50">Confirm Return</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
