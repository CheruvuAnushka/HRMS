import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { ArrowLeft, Clock, MapPin, Timer, User, Camera } from 'lucide-react';
import { getImageUrl } from '../../utils/image';
import { getAddressFromCoordinates } from '../../utils/geocode';
import { formatDisplayDate, formatDisplayTime } from '../../utils/date';

export default function AttendanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [record, setRecord] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    api.get(`/attendance/${id}`)
      .then(res => setRecord(res.data.data))
      .catch(() => navigate('/attendance'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div className="flex items-center justify-center py-32"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500" /></div>;
  }
  if (!record) return <div className="text-center py-20 text-text-muted">Record not found.</div>;

  const statusColors: Record<string, string> = {
    PRESENT: 'bg-green-500/20 text-green-400',
    ABSENT: 'bg-red-500/20 text-red-400',
    HALF_DAY: 'bg-yellow-500/20 text-yellow-400',
    ON_LEAVE: 'bg-blue-500/20 text-blue-400',
    HOLIDAY: 'bg-purple-500/20 text-purple-400',
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <button onClick={() => navigate('/attendance')}
        className="flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
        <ArrowLeft size={16} /> Back to Attendance
      </button>

      {/* Header */}
      <div className="bg-surface-card border border-border rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Attendance Record</h1>
            <p className="text-sm text-text-muted mt-1">
              {(() => {
                const parts = typeof record.date === 'string' && record.date.includes('-') ? record.date.split('T')[0].split('-').map(Number) : null;
                return parts ? new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : formatDisplayDate(record.date);
              })()}
            </p>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-sm font-semibold ${statusColors[record.status] || ''}`}>
            {record.status?.replace('_', ' ')}
          </span>
        </div>

        {record.employee && (
          <div className="flex items-center gap-3 mb-6 p-3 bg-surface border border-border rounded-xl">
            <div className="p-2 rounded-lg bg-primary-500/10"><User size={18} className="text-primary-400" /></div>
            <div>
              <p className="text-sm font-medium text-text-primary">{record.employee.firstName} {record.employee.lastName}</p>
              <p className="text-xs text-text-muted">{record.employee.department?.name || ''} · {record.employee.office?.name || ''}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <InfoBox icon={Clock} label="Check In" value={record.checkInTime ? formatDisplayTime(record.checkInTime) : 'Not recorded'} />
          <InfoBox icon={Clock} label="Check Out" value={record.checkOutTime ? formatDisplayTime(record.checkOutTime) : 'Not recorded'} />
          <InfoBox icon={Timer} label="Working Hours" value={record.workingHours ? `${record.workingHours} hours` : '—'} />
          <InfoBox icon={Timer} label="Late Minutes" value={record.lateMinutes ? `${record.lateMinutes} min` : 'On time'} />
        </div>

        {(record.checkInLat || record.checkOutLat) && (
          <div className="mt-4 p-4 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-4">
              <MapPin size={16} className="text-text-muted" />
              <span className="text-sm font-medium text-text-primary">Location Data</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {record.checkInLat && record.checkInLng && (
                <LocationMap lat={record.checkInLat} lng={record.checkInLng} label="Check-in Location" />
              )}
              {record.checkOutLat && record.checkOutLng && (
                <LocationMap lat={record.checkOutLat} lng={record.checkOutLng} label="Check-out Location" />
              )}
            </div>
          </div>
        )}

        {(record.checkInImage || record.checkOutImage) && (
          <div className="mt-4 p-3 bg-surface border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <Camera size={14} className="text-text-muted" />
              <span className="text-xs font-medium text-text-secondary">Selfie Captures</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {record.checkInImage && (
                <div>
                  <p className="text-xs text-text-muted mb-1">Check In</p>
                  {record.checkInImage ? (
                    <img src={getImageUrl(record.checkInImage)} alt="Check In" className="w-full h-32 object-cover rounded-lg border border-border" />
                  ) : (
                    <div className="w-full h-32 bg-surface-light rounded-lg border border-border flex items-center justify-center text-text-muted text-sm">No photo</div>
                  )}
                </div>
              )}
              {record.checkOutTime && (
                <div>
                  <p className="text-xs text-text-muted mb-1">Check Out</p>
                  {record.checkOutImage ? (
                    <img src={getImageUrl(record.checkOutImage)} alt="Check Out" className="w-full h-32 object-cover rounded-lg border border-border" />
                  ) : (
                    <div className="w-full h-32 bg-surface-light rounded-lg border border-border flex items-center justify-center text-text-muted text-sm">No photo</div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {record.remarks && (
          <div className="mt-4 p-3 bg-surface border border-border rounded-xl">
            <p className="text-xs font-medium text-text-secondary mb-1">Remarks</p>
            <p className="text-sm text-text-primary">{record.remarks}</p>
          </div>
        )}

        {record.sessions && record.sessions.length > 0 && (
          <div className="mt-8 border-t border-border pt-6">
            <h3 className="text-lg font-bold text-text-primary mb-4">Multiple Check-ins</h3>
            <div className="space-y-4">
              {record.sessions.map((session: any, i: number) => (
                <div key={session.id} className="p-4 bg-surface-lighter rounded-xl border border-border">
                  <div className="flex items-center gap-3 mb-4">
                     <span className="bg-primary-100 text-primary-700 text-xs font-bold px-2 py-1 rounded">Session {i + 1}</span>
                     <span className="text-sm font-medium text-text-primary">
                       {session.checkInTime ? formatDisplayTime(session.checkInTime) : ''} 
                       {session.checkOutTime ? ` - ${formatDisplayTime(session.checkOutTime)}` : ' - Ongoing'}
                     </span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Maps */}
                    <div className="space-y-4">
                      {session.checkInLat && session.checkInLng && <LocationMap lat={session.checkInLat} lng={session.checkInLng} label="Check-in Location" />}
                      {session.checkOutLat && session.checkOutLng && <LocationMap lat={session.checkOutLat} lng={session.checkOutLng} label="Check-out Location" />}
                    </div>
                    {/* Selfies */}
                    <div className="space-y-4">
                      {session.checkInImage && (
                        <div>
                          <p className="text-xs text-text-muted mb-1">Check In Image</p>
                          {session.checkInImage ? (
                            <img src={getImageUrl(session.checkInImage)} alt="Check In" className="w-full h-32 object-cover rounded-lg border border-border" />
                          ) : (
                            <div className="w-full h-32 bg-surface-light rounded-lg border border-border flex items-center justify-center text-text-muted text-sm">No photo</div>
                          )}
                        </div>
                      )}
                      {session.checkOutTime && (
                        <div>
                          <p className="text-xs text-text-muted mb-1">Check Out Image</p>
                          {session.checkOutImage ? (
                            <img src={getImageUrl(session.checkOutImage)} alt="Check Out" className="w-full h-32 object-cover rounded-lg border border-border" />
                          ) : (
                            <div className="w-full h-32 bg-surface-light rounded-lg border border-border flex items-center justify-center text-text-muted text-sm">No photo</div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoBox({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="p-4 bg-surface border border-border rounded-xl">
      <div className="flex items-center gap-2 mb-2">
        <Icon size={14} className="text-text-muted" />
        <span className="text-xs text-text-muted">{label}</span>
      </div>
      <p className="text-sm font-medium text-text-primary">{value}</p>
    </div>
  );
}

function LocationMap({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  const [loading, setLoading] = useState(true);
  const [address, setAddress] = useState<string>('Loading address...');
  const url = `https://maps.google.com/maps?q=${lat},${lng}&hl=en&z=15&output=embed`;

  useEffect(() => {
    getAddressFromCoordinates(lat, lng).then(setAddress);
  }, [lat, lng]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-text-primary">{label}</p>
      <div className="relative w-full h-40 bg-surface-light border border-border rounded-lg overflow-hidden">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-light">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" />
          </div>
        )}
        <iframe
          width="100%"
          height="100%"
          frameBorder="0"
          scrolling="no"
          marginHeight={0}
          marginWidth={0}
          src={url}
          onLoad={() => setLoading(false)}
          className="relative z-10"
        />
      </div>
      <p className="text-sm text-text-primary mt-2">
         {address}
      </p>
      <p className="text-[10px] text-text-muted mt-1">
         Lat: {lat.toFixed(6)}, Lng: {lng.toFixed(6)}
      </p>
    </div>
  );
}
