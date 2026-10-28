import { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import SearchableEmployeeSelect from '../../components/common/SearchableEmployeeSelect';
import { useAuthStore } from '../../stores/authStore';
import { useFilterStore } from '../../stores/filterStore';
import { exportToCSV } from '../../utils/export';
import { Calendar, Clock, FileText, Users, Plus, CheckCircle, XCircle, AlertCircle, Download, X } from 'lucide-react';
import ManualAttendanceModal from './ManualAttendanceModal';
import { getLocalDateStr, getMonthDateRange, formatDisplayDate, formatDisplayTime } from '../../utils/date';

type Tab = 'my-records' | 'all-records' | 'my-requests' | 'team-requests' | 'raw-logs';

export default function AttendancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuthStore();
  const isSuperAdmin = user?.roles?.some(r => r.name === 'Super Admin' || r.name === 'SuperAdmin');
  const isHR = user?.roles?.some(r => r.isSuperHR || r.name === 'HR Manager');
  const isManager = user?.roles?.some(r => r.name === 'Manager');

  // Tab ordering rules:
  //   Super Admin            → company-wide tabs ONLY (no personal attendance/requests)
  //   Super HR / HR          → company-wide tabs FIRST, personal tabs LAST
  //   Manager only           → team tabs FIRST, personal tabs LAST
  //   Regular employee       → personal tabs only
  let tabs: { key: Tab; label: string; icon: any }[];
  if (isSuperAdmin) {
    tabs = [
      { key: 'all-records', label: 'Company Attendance', icon: Users },
      { key: 'team-requests', label: 'All Requests', icon: FileText },
      { key: 'raw-logs', label: 'Raw Punches', icon: Clock },
    ];
  } else if (isHR) {
    tabs = [
      { key: 'all-records', label: 'Company Attendance', icon: Users },
      { key: 'team-requests', label: 'All Requests', icon: FileText },
      { key: 'raw-logs', label: 'Raw Punches', icon: Clock },
      { key: 'my-records', label: 'My Attendance', icon: Calendar },
      { key: 'my-requests', label: 'My Requests', icon: FileText },
    ];
  } else if (isManager) {
    tabs = [
      { key: 'all-records', label: 'Team Attendance', icon: Users },
      { key: 'team-requests', label: 'Team Requests', icon: Users },
      { key: 'my-records', label: 'My Attendance', icon: Calendar },
      { key: 'my-requests', label: 'My Requests', icon: FileText },
    ];
  } else {
    tabs = [
      { key: 'my-records', label: 'My Attendance', icon: Calendar },
      { key: 'my-requests', label: 'My Requests', icon: FileText },
      { key: 'raw-logs', label: 'Raw Punches', icon: Clock },
    ];
  }

  const requestedTab = searchParams.get('tab') as Tab;
  const tab = (tabs.some(t => t.key === requestedTab) ? requestedTab : tabs[0].key);
  
  const setTab = (newTab: Tab) => {
    setSearchParams({ tab: newTab });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Attendance</h1>
          <p className="text-sm text-text-muted mt-1">View attendance records and manage requests</p>
        </div>
        <div className="flex items-center gap-3">
          {isSuperAdmin && <ManualOverrideButton />}
          {tab === 'my-requests' && (
            <AddRequestButton />
          )}
        </div>
      </div>

      {/* Tabs */}
      {tabs.length > 1 && (
        <div className="flex gap-1 bg-surface-card border border-border rounded-xl p-1 overflow-x-auto">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === key ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'
              } whitespace-nowrap flex-shrink-0`}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      )}

      {/* Tab Content */}
      {tab === 'my-records' && <MyAttendanceTab />}
      {(tab as any) === 'all-records' && <AllRecordsTab />}
      {tab === 'my-requests' && <MyRequestsTab />}
      {tab === 'team-requests' && <TeamRequestsTab isHR={!!isHR} />}
      {tab === 'raw-logs' && <RawPunchesTab isHR={!!isHR} />}
    </div>
  );
}

// ─── MY ATTENDANCE TAB ──────────────────────

function MyAttendanceTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'list' | 'week' | 'month'>('list');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'ALL');
  const [dateFilter, setDateFilter] = useState(() => {
    const s = searchParams.get('startDate');
    const e = searchParams.get('endDate');
    if (s && e && s === e) return s;
    return getLocalDateStr();
  });
  const [month, setMonth] = useState(() => {
    const startParam = searchParams.get('startDate');
    if (startParam && startParam.includes('-')) {
      const parts = startParam.split('T')[0].split('-');
      if (parts.length >= 2) return `${parts[0]}-${parts[1]}`;
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;

    if (view === 'list') {
      if (dateFilter && params.get('startDate') !== dateFilter) {
        params.set('startDate', dateFilter);
        params.set('endDate', dateFilter);
        changed = true;
      }
    } else {
      const { startDate: startD, endDate: endD } = getMonthDateRange(month);
      if (params.get('startDate') !== startD || params.get('endDate') !== endD) {
        params.set('startDate', startD);
        params.set('endDate', endD);
        changed = true;
      }
    }

    if (statusFilter !== 'ALL' && params.get('status') !== statusFilter) {
      params.set('status', statusFilter);
      changed = true;
    } else if (statusFilter === 'ALL' && params.has('status')) {
      params.delete('status');
      changed = true;
    }

    if (changed) {
      setSearchParams(params, { replace: true });
    }
  }, [dateFilter, month, statusFilter, view]);


  useEffect(() => {
    setLoading(true);
    const { startDate, endDate } = getMonthDateRange(month);
    api.get('/attendance/my-attendance', { params: { startDate, endDate } })
      .then(res => setRecords(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [month]);

  // Stats
  const present = records.filter(r => r.status === 'PRESENT').length;
  const absent = records.filter(r => r.status === 'ABSENT').length;
  const halfDay = records.filter(r => r.status === 'HALF_DAY').length;
  const onLeave = records.filter(r => r.status === 'ON_LEAVE').length;

  const filteredRecords = records.filter(r => {
    if (view === 'list' && dateFilter && !r.date?.startsWith(dateFilter)) return false;
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'LATE') return (r.lateMinutes || 0) > 0;
    return r.status === statusFilter;
  });

  const handleExport = () => {
    const exportData = filteredRecords.map(att => ({
      Date: formatDisplayDate(att.date),
      Day: new Date(att.date).toLocaleDateString('en-IN', { weekday: 'short' }),
      Status: att.status,
      CheckIn: formatDisplayTime(att.checkInTime),
      CheckOut: formatDisplayTime(att.checkOutTime),
      Hours: att.workingHours || '',
      LateMinutes: att.lateMinutes || 0,
      EarlyLeaveMin: att.earlyLeaveMin || 0
    }));
    exportToCSV(exportData, `attendance_${month}`);
  };

  return (
    <div className="space-y-4">
      {/* Month picker & View Toggle & Stats */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <input 
            type={view === 'list' ? "date" : "month"} 
            value={view === 'list' ? dateFilter : month} 
            onChange={e => {
              if (view === 'list') {
                setDateFilter(e.target.value);
                const newMonth = e.target.value.substring(0, 7);
                if (newMonth !== month) setMonth(newMonth);
              } else {
                setMonth(e.target.value);
              }
            }}
            className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
          
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
            <option value="ALL">All Status</option>
            <option value="PRESENT">Present</option>
            <option value="LATE">Late</option>
            <option value="ABSENT">Absent</option>
            <option value="HALF_DAY">Half Day</option>
            <option value="ON_LEAVE">On Leave</option>
          </select>
          
          <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:border-text-muted transition-colors">
            <Download size={16} /> Export
          </button>
          
          <div className="flex bg-surface border border-border rounded-lg p-1">
            <button onClick={() => setView('list')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${view === 'list' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}>List</button>
            <button onClick={() => setView('week')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${view === 'week' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}>Week</button>
            <button onClick={() => setView('month')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${view === 'month' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}>Month</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 md:gap-3">
          <StatBadge label="Present" value={present} color="green" />
          <StatBadge label="Absent" value={absent} color="red" />
          <StatBadge label="Half Day" value={halfDay} color="yellow" />
          <StatBadge label="Leave" value={onLeave} color="blue" />
        </div>
      </div>

      {view === 'list' && (
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              {['Date', 'Day', 'Status', 'Check In', 'Check Out', 'Hours'].map(h => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-border">
                  {Array.from({ length: 6 }).map((_, j) => (
                    <td key={j} className="px-4 py-3"><div className="h-4 bg-surface-lighter rounded animate-pulse w-16" /></td>
                  ))}
                </tr>
              ))
            ) : filteredRecords.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-12 text-text-muted">No records found</td></tr>
            ) : filteredRecords.map(att => (
              <tr key={att.id}
                onClick={() => navigate(`/attendance/${att.id}`)}
                className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer">
                <td className="px-4 py-3 text-sm text-text-primary whitespace-nowrap">{formatDisplayDate(att.date)}</td>
                <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{new Date(att.date).toLocaleDateString('en-IN', { weekday: 'short' })}</td>
                <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={att.status} /></td>
                <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{formatDisplayTime(att.checkInTime)}</td>
                <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{formatDisplayTime(att.checkOutTime)}</td>
                <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.workingHours ? `${att.workingHours}h` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      )}

      {view === 'week' && <WeeklyAttendanceView records={filteredRecords} month={month} navigate={navigate} />}
      {view === 'month' && <MonthlyAttendanceView records={filteredRecords} month={month} navigate={navigate} />}
    </div>
  );
}

function EmployeeListModal({ title, records, onClose, navigate }: { title: string, records: any[], onClose: () => void, navigate: any }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
       <div className="bg-surface-light border border-border rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4">
             <h2 className="text-lg font-bold text-text-primary">{title}</h2>
             <button onClick={onClose} className="p-2 hover:bg-surface-hover rounded-full transition-colors"><X size={20} /></button>
          </div>
          <div className="overflow-y-auto flex-1 border border-border rounded-xl">
             <table className="w-full text-left">
               <thead className="sticky top-0 bg-surface-card shadow-sm z-10">
                 <tr className="border-b border-border">
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Employee</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase hidden md:table-cell">Check-in Address</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase hidden md:table-cell">Check-out Address</th>
                   <th className="px-4 py-3 text-xs font-medium text-text-muted uppercase">Status</th>
                 </tr>
               </thead>
               <tbody>
                 {records.length === 0 ? (
                   <tr><td colSpan={4} className="px-4 py-8 text-center text-text-muted text-sm">No employees found</td></tr>
                 ) : records.map(r => (
                   <AttendanceTableRow key={r.id} record={r} navigate={navigate} />
                 ))}
               </tbody>
             </table>
          </div>
       </div>
    </div>
  )
}

function WeeklyAttendanceView({ records, month, navigate }: { records: any[], month: string, navigate: any }) {
  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();
  const firstDay = new Date(year, m - 1, 1).getDay();
  const [selectedModal, setSelectedModal] = useState<{title: string, records: any[]} | null>(null);
  
  const grid: any[] = [];
  for (let i = 0; i < firstDay; i++) {
     grid.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
     const dateStr = `${year}-${String(m).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
     const dayRecords = records.filter(r => r.date?.startsWith(dateStr));
     grid.push({ day: i, records: dayRecords, dateStr });
  }

  const weeks: any[][] = [];
  let currentWeek: any[] = [];
  grid.forEach((day, i) => {
    currentWeek.push(day);
    if (currentWeek.length === 7 || i === grid.length - 1) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  });

  return (
    <div className="space-y-4">
      {weeks.map((week, idx) => (
        <div key={idx} className="bg-surface-card border border-border rounded-xl p-4 overflow-x-auto">
          <h3 className="text-xs font-semibold text-text-secondary uppercase mb-3">Week {idx + 1}</h3>
          <div className="flex gap-2 min-w-max">
            {week.map((d, j) => {
               const isAggregate = d && (d.records.length > 1 || records.length > daysInMonth);
               const hasRecords = d && d.records.length > 0;
               let presentCount = 0;
               let absentCount = 0;
               if (isAggregate) {
                 presentCount = d.records.filter((r: any) => r.status === 'PRESENT' || r.status === 'HALF_DAY').length;
                 absentCount = d.records.filter((r: any) => r.status === 'ABSENT' || r.status === 'ON_LEAVE').length;
               }

               return (
                 <div key={j}
                    onClick={() => !isAggregate && hasRecords ? navigate(`/attendance/${d.records[0].id}`) : null}
                    className={`flex-1 min-w-[120px] p-4 border border-border rounded-lg flex flex-col items-center transition-colors ${hasRecords ? (!isAggregate ? 'cursor-pointer hover:border-primary-500' : '') : 'opacity-50'}`}>
                    <p className="text-xs font-medium text-text-muted mb-1">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][j]}</p>
                    {d ? (
                      <>
                        <p className="text-lg font-bold text-text-primary mb-2">{d.day}</p>
                        {hasRecords ? (
                          isAggregate ? (
                            <div className="text-center w-full mt-2">
                              <p className="text-xs text-green-500 font-medium whitespace-nowrap mb-1 cursor-pointer hover:underline"
                                onClick={(e) => { e.stopPropagation(); setSelectedModal({ title: `Present on ${d.dateStr}`, records: d.records.filter((r:any) => r.status === 'PRESENT' || r.status === 'HALF_DAY') }) }}>
                                {presentCount} Present
                              </p>
                              <p className="text-xs text-red-500 font-medium whitespace-nowrap cursor-pointer hover:underline"
                                onClick={(e) => { e.stopPropagation(); setSelectedModal({ title: `Absent on ${d.dateStr}`, records: d.records.filter((r:any) => r.status === 'ABSENT' || r.status === 'ON_LEAVE') }) }}>
                                {absentCount} Absent
                              </p>
                            </div>
                          ) : (
                            <>
                              <StatusBadge status={d.records[0].status} />
                              <p className="text-[10px] text-text-muted mt-3">
                                {d.records[0].checkInTime ? new Date(d.records[0].checkInTime).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit'}) : 'No punch'}
                              </p>
                            </>
                          )
                        ) : (
                          <p className="text-xs text-text-muted mt-2">—</p>
                        )}
                      </>
                    ) : (
                      <p className="text-lg font-medium text-text-muted mt-5">—</p>
                    )}
                 </div>
               );
            })}
          </div>
        </div>
      ))}
      {selectedModal && <EmployeeListModal title={selectedModal.title} records={selectedModal.records} onClose={() => setSelectedModal(null)} navigate={navigate} />}
    </div>
  );
}

function MonthlyAttendanceView({ records, month, navigate }: { records: any[], month: string, navigate: any }) {
  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();
  const firstDay = new Date(year, m - 1, 1).getDay();
  const [selectedModal, setSelectedModal] = useState<{title: string, records: any[]} | null>(null);
  
  const grid: any[] = [];
  for (let i = 0; i < firstDay; i++) {
     grid.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
     const dateStr = `${year}-${String(m).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
     const dayRecords = records.filter(r => r.date?.startsWith(dateStr));
     grid.push({ day: i, records: dayRecords, dateStr });
  }

  const dotColors: Record<string, string> = {
    PRESENT: 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]',
    ABSENT: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]',
    HALF_DAY: 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.6)]',
    ON_LEAVE: 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]',
    HOLIDAY: 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.6)]',
  };

  return (
    <div className="bg-surface-card border border-border rounded-xl p-4 md:p-6">
       <div className="grid grid-cols-7 gap-2 mb-4">
         {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
           <div key={d} className="text-center text-xs font-semibold text-text-muted uppercase tracking-wider">{d}</div>
         ))}
       </div>
       <div className="grid grid-cols-7 gap-2 md:gap-3">
         {grid.map((d, i) => {
           if (!d) return <div key={i} className="bg-transparent border-transparent" />;
           
           const isAggregate = d.records.length > 1 || records.length > daysInMonth; // If total records in month > days, we are in aggregate mode
           const hasRecords = d.records.length > 0;
           
           let presentCount = 0;
           let absentCount = 0;
           if (isAggregate) {
             presentCount = d.records.filter((r: any) => r.status === 'PRESENT' || r.status === 'HALF_DAY').length;
             absentCount = d.records.filter((r: any) => r.status === 'ABSENT' || r.status === 'ON_LEAVE').length;
           }

           return (
             <div key={i} 
               onClick={() => !isAggregate && hasRecords ? navigate(`/attendance/${d.records[0].id}`) : null}
               className={`aspect-square border rounded-xl p-2 md:p-3 flex flex-col relative transition-all duration-200 ${
                 hasRecords 
                    ? `bg-surface border-border hover:border-primary-500 ${!isAggregate ? 'hover:-translate-y-1 hover:shadow-lg cursor-pointer' : ''}` 
                    : 'bg-surface border-border opacity-60'
               }`}>
               <span className={`text-xs md:text-sm font-semibold ${hasRecords ? 'text-text-primary' : 'text-text-muted'}`}>{d.day}</span>
               <div className="flex-1 flex flex-col items-center justify-center mt-1 gap-1">
                 {hasRecords ? (
                    isAggregate ? (
                      <div className="text-center w-full">
                        <div className="text-[10px] md:text-xs text-green-500 font-medium whitespace-nowrap cursor-pointer hover:underline"
                             onClick={(e) => { e.stopPropagation(); setSelectedModal({ title: `Present on ${d.dateStr}`, records: d.records.filter((r:any) => r.status === 'PRESENT' || r.status === 'HALF_DAY') }) }}>
                          {presentCount} Present
                        </div>
                        <div className="text-[10px] md:text-xs text-red-500 font-medium whitespace-nowrap cursor-pointer hover:underline mt-1"
                             onClick={(e) => { e.stopPropagation(); setSelectedModal({ title: `Absent on ${d.dateStr}`, records: d.records.filter((r:any) => r.status === 'ABSENT' || r.status === 'ON_LEAVE') }) }}>
                          {absentCount} Absent
                        </div>
                      </div>
                    ) : (
                      <div className={`w-2.5 h-2.5 md:w-3.5 md:h-3.5 rounded-full ${dotColors[d.records[0].status] || 'bg-gray-500'}`} title={d.records[0].status} />
                    )
                 ) : (
                    <div className="w-1 h-1 md:w-1.5 md:h-1.5 rounded-full bg-border" />
                 )}
               </div>
             </div>
           );
         })}
       </div>
       <div className="mt-6 flex flex-wrap justify-center gap-4 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-xs text-text-muted"><div className="w-2.5 h-2.5 rounded-full bg-green-500" /> Present</div>
          <div className="flex items-center gap-2 text-xs text-text-muted"><div className="w-2.5 h-2.5 rounded-full bg-red-500" /> Absent</div>
          <div className="flex items-center gap-2 text-xs text-text-muted"><div className="w-2.5 h-2.5 rounded-full bg-yellow-500" /> Half Day</div>
          <div className="flex items-center gap-2 text-xs text-text-muted"><div className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Leave</div>
       </div>
       {selectedModal && <EmployeeListModal title={selectedModal.title} records={selectedModal.records} onClose={() => setSelectedModal(null)} navigate={navigate} />}
    </div>
  );
}

// ─── RAW PUNCHES TAB ────────────────────────

function RawPunchesTab({ isHR }: { isHR: boolean }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const navigate = useNavigate();

  

  useEffect(() => {
    if (isHR) {
      api.get('/employees?pageSize=1000').then(res => setEmployees(res.data.data || []));
    }
  }, [isHR]);

  useEffect(() => {
    setLoading(true);
    const { startDate, endDate } = getMonthDateRange(month);
    
    const endpoint = isHR && selectedEmployeeId ? '/attendance' : '/attendance/my-attendance';
    const params: any = { startDate, endDate, pageSize: 2000 };
    if (isHR && selectedEmployeeId) params.employeeId = selectedEmployeeId;

    api.get(endpoint, { params })
      .then(res => {
         const data = res.data.data || [];
         const explodingLogs: any[] = [];
         data.forEach((r: any) => {
             if (r.sessions && r.sessions.length > 0) {
                 r.sessions.forEach((s: any) => {
                     if (s.checkInTime) {
                        explodingLogs.push({ id: `${s.id}-in`, type: 'Check In', time: s.checkInTime, parentId: r.id, employee: r.employee });
                     }
                     if (s.checkOutTime) {
                        explodingLogs.push({ id: `${s.id}-out`, type: 'Check Out', time: s.checkOutTime, parentId: r.id, employee: r.employee });
                     }
                 });
             } else {
                 if (r.checkInTime) {
                    explodingLogs.push({ id: `${r.id}-in`, type: 'Check In', time: r.checkInTime, parentId: r.id, employee: r.employee });
                 }
                 if (r.checkOutTime) {
                    explodingLogs.push({ id: `${r.id}-out`, type: 'Check Out', time: r.checkOutTime, parentId: r.id, employee: r.employee });
                 }
             }
         });
         setLogs(explodingLogs.sort((a,b) => new Date(b.time).getTime() - new Date(a.time).getTime()));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [month, isHR, selectedEmployeeId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 bg-surface-card border border-border p-4 rounded-xl shadow-sm">
        <input type="month" value={month} onChange={e => setMonth(e.target.value)}
          className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
        
        {isHR && (
          <div className="w-64"><SearchableEmployeeSelect 
            employees={employees} 
            value={selectedEmployeeId} 
            onChange={setSelectedEmployeeId} 
            placeholder="All Employees" 
          /></div>
        )}
      </div>
      <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              {['Date', 'Employee', 'Time', 'Punch Type', 'Linked Attendance'].map(h => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
             {loading ? (
                <tr><td colSpan={5} className="text-center py-12 text-text-muted"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500 mx-auto" /></td></tr>
             ) : logs.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-12 text-text-muted">No raw punches found</td></tr>
             ) : logs.map(l => (
                <tr key={l.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3 text-sm text-text-primary">{formatDisplayDate(l.time)}</td>
                  <td className="px-4 py-3 text-sm font-medium text-text-primary">{l.employee ? `${l.employee.firstName} ${l.employee.lastName}` : 'Me'}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{new Date(l.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</td>
                  <td className="px-4 py-3 text-sm">
                     <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${l.type === 'Check In' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                       {l.type}
                     </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                     <button onClick={() => navigate(`/attendance/${l.parentId}`)} className="text-primary-500 hover:underline flex items-center gap-1">
                       <FileText size={14} /> View Record
                     </button>
                  </td>
                </tr>
             ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── MY REQUESTS TAB ────────────────────────

function MyRequestsTab() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    const params: any = {};
    if (filter) params.status = filter;
    
    if (month) {
      const { startDate, endDate } = getMonthDateRange(month);
      params.startDate = startDate;
      params.endDate = endDate;
    }

    api.get('/attendance/requests/my', { params })
      .then(res => setRequests(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filter, month]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {['', 'SUBMITTED', 'RM_APPROVED', 'HR_APPROVED', 'REJECTED'].map(s => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
              }`}>
              {s ? s.replace(/_/g, ' ') : 'All'}
            </button>
          ))}
        </div>
        <input 
          type="month" 
          value={month} 
          onChange={e => setMonth(e.target.value)}
          className="px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none w-full sm:w-auto" 
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <FileText size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">No attendance requests yet. Click "New Request" to create one.</p>
        </div>
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Date', 'Type', 'Requested Status', 'Reason', 'Approval Status'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {requests.map(req => (
                <tr key={req.id}
                  onClick={() => navigate(`/attendance/requests/${req.id}`)}
                  className="border-b border-border hover:bg-surface-hover transition-colors cursor-pointer">
                  <td className="px-4 py-3 text-sm text-text-primary">{new Date(req.date).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{req.requestType?.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3"><StatusBadge status={req.requestedStatus} /></td>
                  <td className="px-4 py-3 text-sm text-text-secondary truncate max-w-[200px]">{req.reason}</td>
                  <td className="px-4 py-3"><WorkflowBadge status={req.workflowStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}



// ─── TEAM REQUESTS & ROSTER TAB ──────────────────────

function TeamRequestsTab({ isHR }: { isHR: boolean }) {
  const { customMonth: globalMonth, companyId: globalCompany, officeId: globalOffice, setGlobalFilters } = useFilterStore();
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [month, setMonth] = useState(globalMonth);
  const [companyId, setCompanyId] = useState(globalCompany);
  const [officeId, setOfficeId] = useState(globalOffice);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
    api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (globalCompany !== undefined) setCompanyId(globalCompany);
  }, [globalCompany]);

  useEffect(() => {
    if (globalOffice !== undefined) setOfficeId(globalOffice);
  }, [globalOffice]);

  const fetchRequests = () => {
    setLoading(true);
    const params: any = {};
    if (filter) params.status = filter;
    if (companyId) params.companyId = companyId;
    if (officeId) params.officeId = officeId;
    if (month) {
      const { startDate, endDate } = getMonthDateRange(month);
      params.startDate = startDate;
      params.endDate = endDate;
    }
    
    api.get('/attendance/requests/team', { params })
      .then(res => setRequests(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRequests(); }, [filter, month, companyId, officeId]);

  const handleAction = async (id: string, status: string) => {
    try {
      await api.put(`/attendance/requests/${id}/status`, { status });
      fetchRequests();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  return (
    <div className="space-y-6">
      
      <div className="bg-surface-card border border-border rounded-xl p-4 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-text-primary">Pending Requests</h3>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <input 
              type="month" 
              value={month} 
              onChange={e => {
                setMonth(e.target.value);
                setGlobalFilters({ customMonth: e.target.value });
              }}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" 
            />
            {companies.length > 0 && (
              <select
                value={companyId}
                onChange={e => {
                  setCompanyId(e.target.value);
                  setOfficeId('');
                  setGlobalFilters({ companyId: e.target.value, officeId: '' });
                }}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value="">All Companies</option>
                {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            {offices.filter((o: any) => !companyId || o.companyId === companyId).length > 0 && (
              <select
                value={officeId}
                onChange={e => {
                  setOfficeId(e.target.value);
                  setGlobalFilters({ officeId: e.target.value });
                }}
                className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
              >
                <option value="">All Offices</option>
                {offices.filter((o: any) => !companyId || o.companyId === companyId).map((o: any) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>
        
        {/* Filter */}
        <div className="flex flex-wrap gap-2">
        {['', 'SUBMITTED', 'RM_APPROVED', 'HR_APPROVED', 'REJECTED'].map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filter === s ? 'bg-primary-600 text-white' : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover'
            }`}>
            {s ? s.replace(/_/g, ' ') : 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" /></div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <Users size={40} className="mx-auto mb-3 opacity-40" />
          <p className="text-sm">{isHR ? 'No attendance requests from any employee.' : 'No attendance requests from your reportees.'}</p>
        </div>
      ) : (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                {['Employee', 'Date', 'Type', 'Reason', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {requests.map(req => (
                <tr key={req.id} className="border-b border-border hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-text-primary">{req.employee?.firstName} {req.employee?.lastName}</p>
                      <p className="text-xs text-text-muted">{req.employee?.department?.name || ''}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary cursor-pointer hover:text-primary-400"
                    onClick={() => navigate(`/attendance/requests/${req.id}`)}>
                    {new Date(req.date).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-4 py-3 text-sm text-text-secondary">{req.requestType?.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-sm text-text-secondary truncate max-w-[180px]">{req.reason}</td>
                  <td className="px-4 py-3"><WorkflowBadge status={req.workflowStatus} /></td>
                  <td className="px-4 py-3">
                    {(req.workflowStatus === 'SUBMITTED' || req.workflowStatus === 'RM_APPROVED') && (
                      <div className="flex gap-1.5">
                        <button onClick={() => handleAction(req.id, isHR ? 'HR_APPROVED' : 'RM_APPROVED')}
                          className="p-1.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors" title="Approve">
                          <CheckCircle size={16} />
                        </button>
                        <button onClick={() => handleAction(req.id, 'REJECTED')}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors" title="Reject">
                          <XCircle size={16} />
                        </button>
                      </div>
                    )}
                    {req.workflowStatus === 'HR_APPROVED' && <span className="text-xs text-green-400">Approved</span>}
                    {req.workflowStatus === 'REJECTED' && <span className="text-xs text-red-400">Rejected</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </div>
  );
}

// ─── ADD REQUEST BUTTON + MODAL ─────────────

function AddRequestButton() {
  const [showModal, setShowModal] = useState(false);
  return (
    <>
      <button onClick={() => setShowModal(true)}
        className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500 text-sm font-medium">
        <Plus size={16} /> New Request
      </button>
      {showModal && <AddRequestModal onClose={() => setShowModal(false)} onSuccess={() => { setShowModal(false); window.location.reload(); }} />}
    </>
  );
}

// ─── MANUAL OVERRIDE BUTTON ─────────────

function ManualOverrideButton() {
  const [showModal, setShowModal] = useState(false);
  return (
    <>
      <button onClick={() => setShowModal(true)}
        className="flex items-center gap-2 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-500 text-sm font-medium">
        Manual Override
      </button>
      {showModal && <ManualAttendanceModal onClose={() => setShowModal(false)} onSuccess={() => { setShowModal(false); window.location.reload(); }} />}
    </>
  );
}

function AddRequestModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [form, setForm] = useState({
    date: getLocalDateStr(),
    requestType: 'CORRECTION',
    requestedStatus: 'PRESENT',
    checkInTime: '09:00',
    checkOutTime: '18:00',
    reason: '',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const dateStr = form.date;
      await api.post('/attendance/requests', {
        date: dateStr,
        requestType: form.requestType,
        requestedStatus: form.requestedStatus,
        checkInTime: `${dateStr}T${form.checkInTime}:00`,
        checkOutTime: `${dateStr}T${form.checkOutTime}:00`,
        reason: form.reason,
      });
      onSuccess();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed');
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-text-primary mb-4">Attendance Request</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Date *</label>
              <input required type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Request Type *</label>
              <select value={form.requestType} onChange={e => setForm({ ...form, requestType: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
                <option value="CORRECTION">Correction</option>
                <option value="REGULARIZATION">Regularization</option>
                <option value="WORK_FROM_HOME">Work From Home</option>
                <option value="OVERTIME">Overtime</option>
                <option value="COMPENSATORY_OFF">Complimentary Off</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Requested Status</label>
            <select value={form.requestedStatus} onChange={e => setForm({ ...form, requestedStatus: e.target.value })}
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
              <option value="PRESENT">Present</option>
              <option value="HALF_DAY">Half Day</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-text-muted mb-1">Check In Time</label>
              <input type="time" value={form.checkInTime} onChange={e => setForm({ ...form, checkInTime: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs text-text-muted mb-1">Check Out Time</label>
              <input type="time" value={form.checkOutTime} onChange={e => setForm({ ...form, checkOutTime: e.target.value })}
                className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-text-muted mb-1">Reason *</label>
            <textarea required value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} rows={3}
              placeholder="Explain your attendance request..."
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-text-secondary border border-border rounded-lg hover:bg-surface-hover">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 disabled:opacity-50 font-medium">
              {loading ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}



// ─── ALL RECORDS TAB (HR ONLY) ────────────────
function AllRecordsTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { companyId: globalCompany, officeId: globalOffice, customMonth: globalMonth, setGlobalFilters } = useFilterStore();
  const [records, setRecords] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(searchParams.get('companyId') || globalCompany);
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>(searchParams.get('officeId') || globalOffice);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(searchParams.get('employeeId') || '');
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'list' | 'week' | 'month'>(() => {
    const s = searchParams.get('startDate');
    const e = searchParams.get('endDate');
    if (s && e && s !== e) return 'month';
    return 'list';
  });
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'ALL');
  const [dateFilter, setDateFilter] = useState(() => {
    const s = searchParams.get('startDate');
    const e = searchParams.get('endDate');
    if (s && e && s === e) return s;
    return getLocalDateStr();
  });
  const [month, setMonth] = useState(() => {
    const startParam = searchParams.get('startDate');
    if (startParam && startParam.includes('-')) {
      const parts = startParam.split('T')[0].split('-');
      if (parts.length >= 2) return `${parts[0]}-${parts[1]}`;
    }
    return globalMonth || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  });
  const navigate = useNavigate();
  const initialCompanyRef = useRef(selectedCompanyId);
  const initialOfficeRef = useRef(selectedOfficeId);

  // Keep selectedEmployeeId and status in sync if searchParams change
  useEffect(() => {
    const empId = searchParams.get('employeeId');
    if (empId !== null && empId !== selectedEmployeeId) {
      setSelectedEmployeeId(empId);
    }
    const st = searchParams.get('status');
    if (st !== null && st !== statusFilter) {
      setStatusFilter(st);
    }
  }, [searchParams]);

  // Load company/office lists
  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data || [])).catch(() => {});
    api.get('/org/offices').then(res => setOffices(res.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (globalCompany !== undefined) setSelectedCompanyId(globalCompany);
  }, [globalCompany]);

  useEffect(() => {
    if (globalOffice !== undefined) setSelectedOfficeId(globalOffice);
  }, [globalOffice]);

  useEffect(() => {
    if (initialCompanyRef.current !== selectedCompanyId || initialOfficeRef.current !== selectedOfficeId) {
      initialCompanyRef.current = selectedCompanyId;
      initialOfficeRef.current = selectedOfficeId;
      setSelectedEmployeeId('');
    }
  }, [selectedCompanyId, selectedOfficeId]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;

    if (view === 'list') {
      if (dateFilter && params.get('startDate') !== dateFilter) {
        params.set('startDate', dateFilter);
        params.set('endDate', dateFilter);
        changed = true;
      }
    } else {
      const { startDate: startD, endDate: endD } = getMonthDateRange(month);
      if (params.get('startDate') !== startD || params.get('endDate') !== endD) {
        params.set('startDate', startD);
        params.set('endDate', endD);
        changed = true;
      }
    }

    if (statusFilter !== 'ALL' && params.get('status') !== statusFilter) {
      params.set('status', statusFilter);
      changed = true;
    } else if (statusFilter === 'ALL' && params.has('status')) {
      params.delete('status');
      changed = true;
    }

    if (changed) {
      setSearchParams(params, { replace: true });
    }
  }, [dateFilter, month, statusFilter, view]);


  useEffect(() => {
    api.get('/employees?pageSize=1000').then(res => setEmployees(res.data.data?.items || res.data.data || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const { startDate, endDate } = getMonthDateRange(month);
    
    const params: any = { startDate, endDate, pageSize: 2000 };
    if (selectedEmployeeId) params.employeeId = selectedEmployeeId;
    if (selectedCompanyId) params.companyId = selectedCompanyId;
    if (selectedOfficeId) params.officeId = selectedOfficeId;

    api.get('/attendance', { params })
      .then(res => setRecords(res.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [month, selectedEmployeeId, selectedCompanyId, selectedOfficeId]);

  const selectableEmployees = employees.filter((e: any) => {
    if (selectedEmployeeId && e.id === selectedEmployeeId) return true;
    if (selectedOfficeId && e.officeId !== selectedOfficeId && e.office?.id !== selectedOfficeId) return false;
    if (selectedCompanyId && 
      e.primaryCompanyId !== selectedCompanyId &&
      e.office?.companyId !== selectedCompanyId &&
      e.office?.company?.id !== selectedCompanyId &&
      !e.employeeCompanies?.some((ec: any) => ec.companyId === selectedCompanyId || ec.company?.id === selectedCompanyId)
    ) return false;
    return true;
  });

  const filteredRecords = (() => {
    let baseRecords = records.filter(r => {
      if (selectedEmployeeId && r.employeeId !== selectedEmployeeId) return false;
      if (view === 'list' && dateFilter && !r.date?.startsWith(dateFilter)) return false;
      if (selectedOfficeId && r.employee?.officeId && r.employee.officeId !== selectedOfficeId && r.employee?.office?.id !== selectedOfficeId) return false;
      if (selectedCompanyId) {
        const emp = r.employee;
        if (emp) {
          const compMatch = 
            emp.primaryCompanyId === selectedCompanyId ||
            emp.office?.companyId === selectedCompanyId ||
            emp.office?.company?.id === selectedCompanyId ||
            emp.employeeCompanies?.some((ec: any) => ec.companyId === selectedCompanyId || ec.company?.id === selectedCompanyId);
          if (!compMatch) return false;
        }
      }
      return true;
    });

    const todayStr = getLocalDateStr();
    if (view === 'list' && dateFilter === todayStr) {
      const existingEmployeeIds = new Set(baseRecords.map(r => r.employeeId));
      let empsToCheck = selectableEmployees;
      if (selectedEmployeeId) {
         empsToCheck = empsToCheck.filter((e: any) => e.id === selectedEmployeeId);
      }
      
      const syntheticRecords = empsToCheck
        .filter((emp: any) => !existingEmployeeIds.has(emp.id))
        .map((emp: any) => ({
          id: 'synthetic-' + emp.id,
          employeeId: emp.id,
          employee: emp,
          date: dateFilter,
          status: 'NOT_CHECKED_IN',
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
          isSynthetic: true
        }));
      
      baseRecords = [...baseRecords, ...syntheticRecords];
    }

    const filtered = baseRecords.filter(r => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'LATE') return (r.lateMinutes || 0) > 0;
      if (statusFilter === 'ABSENT') return r.status === 'ABSENT';
      return r.status === statusFilter;
    });

    if (view === 'list') {
      return [...filtered].sort((a, b) => {
        // Sorting Requirement:
        // 1. Employees who checked in recently (most recent check-in first)
        // 2. Employees on leave
        // 3. Employees absent or not checked in
        // 4. Any other
        const getPriority = (rec: any) => {
          if (rec.checkInTime || rec.status === 'PRESENT' || rec.status === 'HALF_DAY') return 1;
          if (rec.status === 'ON_LEAVE' || rec.status === 'LEAVE') return 2;
          if (rec.status === 'ABSENT' || rec.status === 'NOT_CHECKED_IN') return 3;
          return 4;
        };

        const prioA = getPriority(a);
        const prioB = getPriority(b);
        if (prioA !== prioB) return prioA - prioB;

        // Group 1: Most recently checked in first
        if (prioA === 1) {
          const timeA = a.checkInTime ? new Date(a.checkInTime).getTime() : 0;
          const timeB = b.checkInTime ? new Date(b.checkInTime).getTime() : 0;
          if (timeA !== timeB) return timeB - timeA;
        }

        // Fallback: Alphabetical by employee name
        const nameA = `${a.employee?.firstName || ''} ${a.employee?.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.employee?.firstName || ''} ${b.employee?.lastName || ''}`.trim().toLowerCase();
        return nameA.localeCompare(nameB);
      });
    }

    return filtered;
  })();

  const handleApproveRemote = async (id: string) => {
    if (!window.confirm('Approve this remote check-in?')) return;
    try {
      await api.put(`/attendance/${id}/approve-remote`);
      setRecords(records.map(r => r.id === id ? { ...r, isPendingRemoteApproval: false, status: 'PRESENT' } : r));
    } catch (e) {
      alert('Failed to approve');
    }
  };

  const handleRejectRemote = async (id: string) => {
    const reason = window.prompt('Reason for rejection:');
    if (!reason) return;
    try {
      await api.put(`/attendance/${id}/reject-remote`, { reason });
      setRecords(records.map(r => r.id === id ? { ...r, isPendingRemoteApproval: false, status: 'ABSENT' } : r));
    } catch (e) {
      alert('Failed to reject');
    }
  };

  const handleEmployeeChange = (empId: string) => {
    setSelectedEmployeeId(empId);
    const params = new URLSearchParams(searchParams.toString());
    if (empId) {
      params.set('employeeId', empId);
    } else {
      params.delete('employeeId');
    }
    setSearchParams(params, { replace: true });
  };

  const handleExport = () => {
    if (!selectedEmployeeId) {
      // Multiple employees -> group by employee and aggregate
      const employeeMap: Record<string, any> = {};
      filteredRecords.forEach(att => {
        const empCode = att.employee?.employeeCode || 'N/A';
        const empName = `${att.employee?.firstName} ${att.employee?.lastName}`;
        const key = `${empCode}_${empName}`;
        
        if (!employeeMap[key]) {
          employeeMap[key] = {
            'Employee Code': empCode,
            Employee: empName,
            Present: 0,
            Absent: 0,
            'Half Day': 0,
            Leave: 0,
            'Total Late Mins': 0
          };
        }
        
        if (att.status === 'PRESENT') employeeMap[key].Present += 1;
        if (att.status === 'ABSENT') employeeMap[key].Absent += 1;
        if (att.status === 'HALF_DAY') employeeMap[key]['Half Day'] += 1;
        if (att.status === 'LEAVE') employeeMap[key].Leave += 1;
        employeeMap[key]['Total Late Mins'] += (att.lateMinutes || 0);
      });
      exportToCSV(Object.values(employeeMap), `company_attendance_summary_${month}`);
    } else {
      // Single employee -> date-wise everyday data
      const exportData = filteredRecords.map(att => ({
        Date: formatDisplayDate(att.date),
        EmployeeCode: att.employee?.employeeCode,
        Employee: `${att.employee?.firstName} ${att.employee?.lastName}`,
        Status: att.status,
        CheckIn: formatDisplayTime(att.checkInTime),
        CheckOut: formatDisplayTime(att.checkOutTime),
        Hours: att.workingHours || '',
        LateMinutes: att.lateMinutes || 0
      }));
      exportToCSV(exportData, `company_attendance_${month}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-surface-card border border-border p-4 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <input 
            type={view === 'list' ? "date" : "month"} 
            value={view === 'list' ? dateFilter : month} 
            onChange={e => {
              if (view === 'list') {
                setDateFilter(e.target.value);
                const newMonth = e.target.value.substring(0, 7);
                if (newMonth !== month) {
                  setMonth(newMonth);
                  setGlobalFilters({ customMonth: newMonth });
                }
              } else {
                setMonth(e.target.value);
                setGlobalFilters({ customMonth: e.target.value });
              }
            }}
            className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none" />

          {companies.length > 0 && (
            <select
              value={selectedCompanyId}
              onChange={e => {
                setSelectedCompanyId(e.target.value);
                setSelectedOfficeId('');
                setGlobalFilters({ companyId: e.target.value, officeId: '' });
              }}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All Companies</option>
              {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}

          {offices.filter((o: any) => !selectedCompanyId || o.companyId === selectedCompanyId).length > 0 && (
            <select
              value={selectedOfficeId}
              onChange={e => {
                setSelectedOfficeId(e.target.value);
                setGlobalFilters({ officeId: e.target.value });
              }}
              className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none"
            >
              <option value="">All Offices</option>
              {offices.filter((o: any) => !selectedCompanyId || o.companyId === selectedCompanyId).map((o: any) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          )}
          
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-1.5 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 focus:outline-none">
            <option value="ALL">All Status</option>
            <option value="PRESENT">Present</option>
            <option value="LATE">Late</option>
            <option value="ABSENT">Absent</option>
            <option value="HALF_DAY">Half Day</option>
            <option value="ON_LEAVE">On Leave</option>
            <option value="NOT_CHECKED_IN">Not Checked In</option>
          </select>
          
          <div className="w-64">
            <SearchableEmployeeSelect 
              employees={selectableEmployees} 
              value={selectedEmployeeId} 
              onChange={handleEmployeeChange} 
              placeholder="All Employees" 
            />
          </div>
          
          <button onClick={handleExport} className="flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:border-text-muted transition-colors">
            <Download size={16} /> Export
          </button>
        </div>

        <div className="flex bg-surface border border-border rounded-lg p-1">
          <button onClick={() => setView('list')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${view === 'list' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}>List</button>
          <button onClick={() => setView('week')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${view === 'week' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}>Week</button>
          <button onClick={() => setView('month')} className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${view === 'month' ? 'bg-primary-600 text-white' : 'text-text-secondary hover:bg-surface-hover'}`}>Month</button>
        </div>
      </div>

      {view === 'list' && (
        <div className="bg-surface-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-surface-light">
                  {['Date', 'Employee', 'Code', 'Status', 'Check In', 'Check Out', 'Hours', ''].map((h, i) => (
                    <th key={i} className="text-left px-4 py-3 text-xs font-medium text-text-muted uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-border">
                      {Array.from({ length: 8 }).map((_, j) => (
                        <td key={j} className="px-4 py-3"><div className="h-4 bg-surface-lighter rounded animate-pulse w-16" /></td>
                      ))}
                    </tr>
                  ))
                ) : filteredRecords.length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-12 text-text-muted">No records found</td></tr>
                ) : filteredRecords.map(att => (
                  <tr key={att.id}
                    className="border-b border-border hover:bg-surface-hover transition-colors">
                    <td 
                      onClick={() => !att.isSynthetic && navigate(`/attendance/${att.id}`)}
                      className={`px-4 py-3 text-sm text-text-primary whitespace-nowrap ${!att.isSynthetic ? 'cursor-pointer' : ''}`}
                    >
                      {new Date(att.date).toLocaleDateString('en', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td 
                      onClick={() => navigate(`/employees/${att.employeeId}?tab=attendance_history&dateFilter=${dateFilter}`)}
                      className="px-4 py-3 text-sm text-primary-600 font-medium cursor-pointer hover:underline"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold no-underline">
                          {att.employee?.firstName?.[0]}{att.employee?.lastName?.[0]}
                        </div>
                        {att.employee?.firstName} {att.employee?.lastName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.employee?.employeeCode || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={att.status} />
                      {att.isPendingRemoteApproval && <span className="ml-2 inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30">PENDING REMOTE</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{formatDisplayTime(att.checkInTime)}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{formatDisplayTime(att.checkOutTime)}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">{att.workingHours ? `${att.workingHours}h` : '—'}</td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                      {att.lateMinutes > 0 && <span className="text-red-500 flex items-center gap-1"><Clock size={12} /> {att.lateMinutes}m</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-text-secondary whitespace-nowrap">
                      {att.isPendingRemoteApproval && (
                        <div className="flex gap-2">
                          <button onClick={(e) => { e.stopPropagation(); handleApproveRemote(att.id); }} className="text-green-500 hover:text-green-400"><CheckCircle size={16} /></button>
                          <button onClick={(e) => { e.stopPropagation(); handleRejectRemote(att.id); }} className="text-red-500 hover:text-red-400"><XCircle size={16} /></button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'week' && <WeeklyAttendanceView records={records} month={month} navigate={navigate} />}
      {view === 'month' && <MonthlyAttendanceView records={records} month={month} navigate={navigate} />}
    </div>
  );
}

// ─── SHARED COMPONENTS ──────────────────────

const statusConfig: Record<string, { bg: string; text: string }> = {
  PRESENT: { bg: 'bg-green-500/15', text: 'text-green-400' },
  ABSENT: { bg: 'bg-red-500/15', text: 'text-red-400' },
  HALF_DAY: { bg: 'bg-yellow-500/15', text: 'text-yellow-400' },
  ON_LEAVE: { bg: 'bg-blue-500/15', text: 'text-blue-400' },
  HOLIDAY: { bg: 'bg-purple-500/15', text: 'text-purple-400' },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = statusConfig[status] || { bg: 'bg-gray-500/15', text: 'text-gray-400' };
  return <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.text}`}>{status?.replace('_', ' ')}</span>;
}

const workflowConfig: Record<string, { bg: string; text: string; icon: any }> = {
  SUBMITTED: { bg: 'bg-blue-500/15', text: 'text-blue-400', icon: Clock },
  RM_APPROVED: { bg: 'bg-yellow-500/15', text: 'text-yellow-400', icon: CheckCircle },
  HR_APPROVED: { bg: 'bg-green-500/15', text: 'text-green-400', icon: CheckCircle },
  REJECTED: { bg: 'bg-red-500/15', text: 'text-red-400', icon: XCircle },
};

function WorkflowBadge({ status }: { status: string }) {
  const cfg = workflowConfig[status] || { bg: 'bg-gray-500/15', text: 'text-gray-400', icon: AlertCircle };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.text}`}>
      <Icon size={12} /> {status?.replace('_', ' ')}
    </span>
  );
}

function StatBadge({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    green: 'bg-green-500/10 text-green-400 border-green-500/20',
    red: 'bg-red-500/10 text-red-400 border-red-500/20',
    yellow: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${colors[color]}`}>
      {label}: <span className="font-bold">{value}</span>
    </span>
  );
}

function AttendanceTableRow({ record, navigate }: { record: any, navigate: any }) {
  const [inAddress, setInAddress] = useState<string>('');
  const [outAddress, setOutAddress] = useState<string>('');

  useEffect(() => {
    if (record.checkInLat && record.checkInLng) {
      import('../../utils/geocode').then(({ getAddressFromCoordinates }) => {
        getAddressFromCoordinates(record.checkInLat, record.checkInLng).then(setInAddress);
      });
    }
    if (record.checkOutLat && record.checkOutLng) {
      import('../../utils/geocode').then(({ getAddressFromCoordinates }) => {
        getAddressFromCoordinates(record.checkOutLat, record.checkOutLng).then(setOutAddress);
      });
    }
  }, [record]);

  return (
    <tr className="border-b border-border hover:bg-surface-hover cursor-pointer transition-colors" onClick={() => navigate(`/attendance/${record.id}`)}>
      <td className="px-4 py-3 text-sm font-medium text-text-primary">{record.employee?.firstName} {record.employee?.lastName}</td>
      <td className="px-4 py-3 text-xs text-text-muted hidden md:table-cell max-w-[200px] truncate" title={inAddress}>{inAddress || '—'}</td>
      <td className="px-4 py-3 text-xs text-text-muted hidden md:table-cell max-w-[200px] truncate" title={outAddress}>{outAddress || '—'}</td>
      <td className="px-4 py-3 text-sm"><StatusBadge status={record.status} /></td>
    </tr>
  );
}
