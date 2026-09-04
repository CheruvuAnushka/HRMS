import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Calendar } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

export default function HolidaysPage() {
  const [holidays, setHolidays] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const user = useAuthStore(s => s.user);

  const fetchHolidays = () => {
    setLoading(true);
    const params: any = { year: new Date().getFullYear(), pageSize: 100 };
    if (user?.employee?.holidayGroupId) {
      params.holidayGroupId = user.employee.holidayGroupId;
    }
    api.get('/holidays', { params })
      .then((r) => setHolidays(r.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchHolidays();
  }, []);



  return (
    <div className="space-y-5 relative">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-text-primary">Holidays</h1>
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

          </div>
        ))}
      </div>

    </div>
  );
}
