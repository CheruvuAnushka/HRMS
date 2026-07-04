import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Calendar, Plus, Edit2, Trash2, X } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

export default function HolidaysPage() {
  const { user } = useAuthStore();
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<any>(null);

  const fetchHolidays = () => {
    setLoading(true);
    api.get('/holidays', { params: { year: new Date().getFullYear(), pageSize: 100 } })
      .then((r) => setHolidays(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchHolidays();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this holiday?')) return;
    try {
      await api.delete(`/holidays/${id}`);
      fetchHolidays();
    } catch (err) {
      alert('Failed to delete holiday');
    }
  };

  const openEdit = (h: any) => {
    setEditingHoliday(h);
    setShowModal(true);
  };

  return (
    <div className="space-y-5 relative">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-text-primary">Holidays</h1>
        {isHR && (
          <button onClick={() => { setEditingHoliday(null); setShowModal(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
            <Plus size={16} /> Add Holiday
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? [1,2,3].map(i => <div key={i} className="h-24 bg-surface-card border border-border rounded-xl animate-pulse" />) :
        holidays.length === 0 ? <p className="text-text-muted col-span-full">No holidays found</p> :
        holidays.map((h) => (
          <div key={h.id} className="bg-surface-card border border-border rounded-xl p-4 hover:border-primary-500/50 transition-colors flex justify-between items-start">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-primary-500/10"><Calendar size={18} className="text-primary-400" /></div>
              <div>
                <p className="font-medium text-text-primary">{h.name}</p>
                <p className="text-xs text-text-muted">{new Date(h.date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                {h.description && <p className="text-xs text-text-secondary mt-1">{h.description}</p>}
              </div>
            </div>
            {isHR && (
              <div className="flex gap-2">
                <button onClick={() => openEdit(h)} className="p-1.5 text-text-muted hover:text-primary-500 rounded"><Edit2 size={14} /></button>
                <button onClick={() => handleDelete(h.id)} className="p-1.5 text-text-muted hover:text-error-500 rounded"><Trash2 size={14} /></button>
              </div>
            )}
          </div>
        ))}
      </div>

      {showModal && (
        <HolidayModal 
          holiday={editingHoliday} 
          onClose={() => setShowModal(false)} 
          onSuccess={() => { setShowModal(false); fetchHolidays(); }} 
        />
      )}
    </div>
  );
}

function HolidayModal({ holiday, onClose, onSuccess }: { holiday: any, onClose: () => void, onSuccess: () => void }) {
  const [form, setForm] = useState({
    name: holiday?.name || '',
    date: holiday?.date ? holiday.date.split('T')[0] : '',
    description: holiday?.description || ''
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (holiday) {
        await api.put(`/holidays/${holiday.id}`, form);
      } else {
        await api.post('/holidays', form);
      }
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-light border border-border rounded-xl w-full max-w-md p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-lg font-bold">{holiday ? 'Edit' : 'Add'} Holiday</h2>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-text-secondary mb-1">Holiday Name</label>
            <input required value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Date</label>
            <input required type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-sm text-text-secondary mb-1">Description (Optional)</label>
            <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={2} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-primary-500 resize-none" />
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button type="button" onClick={onClose} className="px-4 py-2 text-text-secondary hover:bg-surface rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 text-white rounded-lg disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Holiday'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
