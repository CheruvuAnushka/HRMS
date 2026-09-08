import React, { useState, useEffect } from 'react';
import {
  Target, Users, TrendingUp, IndianRupee, Percent,
  Trophy, Clock, AlertCircle, CheckCircle2, Zap,
  ChevronRight, Phone, Calendar, BarChart3, ArrowUpRight, ArrowDownRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, FunnelChart, Funnel, LabelList
} from 'recharts';

const STAGE_COLORS = ['#6366f1','#f59e0b','#3b82f6','#8b5cf6','#22c55e','#ef4444','#14b8a6','#f97316'];

const PRIORITY_CLS: Record<string, string> = {
  LOW:    'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH:   'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700 animate-pulse',
};
const STATUS_CLS: Record<string, string> = {
  OPEN:    'bg-blue-100 text-blue-700',
  WON:     'bg-green-100 text-green-700',
  LOST:    'bg-red-100 text-red-700',
  ON_HOLD: 'bg-yellow-100 text-yellow-700',
};

function KpiCard({
  icon: Icon, label, value, sub, color, trend
}: { icon: any; label: string; value: string; sub?: string; color: string; trend?: number }) {
  return (
    <div className="bg-surface-card rounded-2xl border border-border shadow-sm p-5 flex flex-col gap-3 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-5 h-5" />
        </div>
        {trend !== undefined && (
          <span className={`flex items-center gap-0.5 text-xs font-semibold ${trend >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            {trend >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
            {Math.abs(trend).toFixed(0)}%
          </span>
        )}
      </div>
      <div>
        <p className="text-2xl font-bold text-text-primary tracking-tight">{value}</p>
        <p className="text-sm font-medium text-text-muted mt-0.5">{label}</p>
        {sub && <p className="text-xs text-text-muted mt-1 opacity-75">{sub}</p>}
      </div>
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload?.length) {
    return (
      <div className="bg-surface-card border border-border rounded-xl shadow-lg px-4 py-2.5 text-sm">
        <p className="font-semibold text-text-primary">{label}</p>
        <p className="text-text-muted">{payload[0].value} lead{payload[0].value !== 1 ? 's' : ''}</p>
      </div>
    );
  }
  return null;
};

export default function SalesDashboardPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [leadsRes, configRes] = await Promise.all([
        api.get('/sales/leads'),
        api.get('/sales/config'),
      ]);
      setLeads(leadsRes.data);
      setConfig(configRes.data);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-28 bg-surface-card rounded-2xl border border-border" />
        ))}
      </div>
    );
  }

  // ── Derived Stats ──
  const total = leads.length;
  const open = leads.filter(l => l.status === 'OPEN').length;
  const won = leads.filter(l => l.status === 'WON').length;
  const lost = leads.filter(l => l.status === 'LOST').length;
  const onHold = leads.filter(l => l.status === 'ON_HOLD').length;
  const conversionRate = total > 0 ? (won / total) * 100 : 0;

  const totalWonValue = leads
    .filter(l => l.status === 'WON')
    .reduce((sum, l) => sum + (l.budgetOffered || 0), 0);

  const totalPipelineValue = leads
    .filter(l => l.status === 'OPEN')
    .reduce((sum, l) => sum + (l.budgetOffered || 0), 0);

  const urgentLeads = leads.filter(l => l.priority === 'URGENT' && l.status === 'OPEN');

  // ── Stage Breakdown ──
  const stageMap: Record<string, { name: string; count: number; color: string }> = {};
  const stages = config?.pipelineStages || [];
  stages.forEach((s: any, i: number) => {
    stageMap[s.id] = { name: s.name, count: 0, color: s.colorCode || STAGE_COLORS[i % STAGE_COLORS.length] };
  });
  leads.filter(l => l.status === 'OPEN').forEach((l: any) => {
    if (l.stageId && stageMap[l.stageId]) stageMap[l.stageId].count++;
    else if (!l.stageId) {
      if (!stageMap['__unstaged__']) stageMap['__unstaged__'] = { name: 'Unstaged', count: 0, color: '#9ca3af' };
      stageMap['__unstaged__'].count++;
    }
  });
  const stageData = Object.values(stageMap).filter(s => s.count > 0);

  // ── Status Breakdown for pie ──
  const statusData = [
    { name: 'Open', value: open, color: '#3b82f6' },
    { name: 'Won', value: won, color: '#22c55e' },
    { name: 'Lost', value: lost, color: '#ef4444' },
    { name: 'On Hold', value: onHold, color: '#f59e0b' },
  ].filter(d => d.value > 0);

  // ── Recent Leads ──
  const recentLeads = [...leads]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  // ── Source breakdown ──
  const sourceMap: Record<string, number> = {};
  leads.forEach(l => { const src = l.source || 'Unknown'; sourceMap[src] = (sourceMap[src] || 0) + 1; });
  const sourceData = Object.entries(sourceMap).map(([name, value]) => ({ name: name.replace(/_/g, ' '), value }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Sales Dashboard</h1>
          <p className="text-sm text-text-muted mt-0.5">Real-time overview of your pipeline</p>
        </div>
        <Link to="/sales/leads/new" className="hidden">New Lead</Link>
      </div>

      {/* Urgent Alert */}
      {urgentLeads.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold text-red-800">
                {urgentLeads.length} urgent lead{urgentLeads.length > 1 ? 's' : ''} need your attention
              </p>
              <p className="text-xs text-red-600 mt-0.5">
                {urgentLeads.map(l => l.title).join(', ')}
              </p>
            </div>
          </div>
          <Link to="/sales/leads" className="text-xs font-semibold text-red-700 hover:text-red-800 flex items-center gap-1">
            View <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Target}       label="Total Leads"       value={String(total)}
          sub={`${open} active · ${onHold} on hold`}
          color="bg-blue-100 text-blue-600" />
        <KpiCard icon={Trophy}       label="Deals Won"         value={String(won)}
          sub={won > 0 ? `₹${(totalWonValue/100000).toFixed(1)}L closed` : 'No closed deals yet'}
          color="bg-green-100 text-green-600"
          trend={conversionRate} />
        <KpiCard icon={IndianRupee}  label="Pipeline Value"    value={totalPipelineValue > 0 ? `₹${(totalPipelineValue/100000).toFixed(1)}L` : '₹0'}
          sub={`Across ${open} open leads`}
          color="bg-purple-100 text-purple-600" />
        <KpiCard icon={Percent}      label="Conversion Rate"   value={`${conversionRate.toFixed(1)}%`}
          sub={`${won} won out of ${total} total`}
          color="bg-indigo-100 text-indigo-600" />
      </div>

      {total === 0 ? (
        /* Empty State */
        <div className="bg-surface-card rounded-2xl border border-border shadow-sm p-16 text-center">
          <div className="w-20 h-20 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <BarChart3 className="w-10 h-10 text-primary-400" />
          </div>
          <h3 className="text-lg font-semibold text-text-primary mb-2">No leads yet</h3>
          <p className="text-text-muted text-sm max-w-sm mx-auto mb-6">
            Set up your pipeline stages in Settings, add contacts, then create your first lead to start tracking.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link to="/sales/settings"
              className="px-4 py-2 border border-border rounded-xl text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">
              Go to Settings
            </Link>
            <Link to="/sales/leads"
              className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium hover:bg-primary-700 transition-colors">
              Create First Lead
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Stage Bar Chart */}
            <div className="lg:col-span-2 bg-surface-card rounded-2xl border border-border shadow-sm p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-base font-semibold text-text-primary">Active Leads by Stage</h2>
                <span className="text-xs text-text-muted bg-surface px-2.5 py-1 rounded-lg border border-border">
                  {open} open leads
                </span>
              </div>
              {stageData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-text-muted text-sm">
                  No open leads in any stage
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stageData} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
                      <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--color-surface-lighter)' }} />
                      <Bar dataKey="count" radius={[0, 8, 8, 0]} maxBarSize={28}>
                        {stageData.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Status Pie */}
            <div className="bg-surface-card rounded-2xl border border-border shadow-sm p-6">
              <h2 className="text-base font-semibold text-text-primary mb-5">Deal Status</h2>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusData} cx="50%" cy="50%"
                      innerRadius={42} outerRadius={70} paddingAngle={4} dataKey="value">
                      {statusData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {statusData.map(d => (
                  <div key={d.name} className="flex items-center gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="text-text-muted">{d.name}</span>
                    <span className="font-semibold text-text-primary ml-auto">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Row: Recent + Source */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Leads */}
            <div className="lg:col-span-2 bg-surface-card rounded-2xl border border-border shadow-sm">
              <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                <h2 className="text-base font-semibold text-text-primary">Recent Leads</h2>
                <Link to="/sales/leads" className="text-xs text-primary-600 font-semibold hover:text-primary-700 flex items-center gap-1">
                  View all <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-border">
                {recentLeads.map(lead => {
                  const stage = stages.find((s: any) => s.id === lead.stageId);
                  return (
                    <Link key={lead.id} to={`/sales/leads/${lead.id}`}
                      className="flex items-center gap-4 px-6 py-3.5 hover:bg-surface-lighter transition-colors group">
                      <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold text-white"
                        style={{ backgroundColor: stage?.colorCode || '#9ca3af' }}>
                        {lead.title[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-text-primary truncate group-hover:text-primary-600 transition-colors">
                          {lead.title}
                        </p>
                        <p className="text-xs text-text-muted mt-0.5">
                          {lead.contact?.firstName} {lead.contact?.lastName}
                          {lead.budgetOffered && <span> · ₹{Number(lead.budgetOffered).toLocaleString('en-IN')}</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {stage && (
                          <span className="text-xs px-2 py-0.5 rounded-full font-medium text-white"
                            style={{ backgroundColor: stage.colorCode }}>
                            {stage.name}
                          </span>
                        )}
                        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${STATUS_CLS[lead.status] || ''}`}>
                          {lead.status}
                        </span>
                        <ChevronRight className="w-4 h-4 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Lead Sources */}
            <div className="bg-surface-card rounded-2xl border border-border shadow-sm p-6">
              <h2 className="text-base font-semibold text-text-primary mb-5">Lead Sources</h2>
              {sourceData.length === 0 ? (
                <p className="text-sm text-text-muted">No source data</p>
              ) : (
                <div className="space-y-3">
                  {sourceData.sort((a, b) => b.value - a.value).map((src, i) => (
                    <div key={src.name}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-text-secondary font-medium">{src.name}</span>
                        <span className="font-semibold text-text-primary">{src.value}</span>
                      </div>
                      <div className="h-1.5 bg-surface rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${(src.value / total) * 100}%`,
                            backgroundColor: STAGE_COLORS[i % STAGE_COLORS.length]
                          }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick stats at bottom */}
              <div className="mt-6 pt-4 border-t border-border space-y-2.5">
                {[
                  { icon: CheckCircle2, label: 'Avg capacity', value: leads.filter(l => l.requiredCapacity).length > 0
                    ? `${(leads.filter(l => l.requiredCapacity).reduce((s, l) => s + l.requiredCapacity, 0) / leads.filter(l => l.requiredCapacity).length).toFixed(1)} kW`
                    : '—', color: 'text-green-600' },
                  { icon: Zap, label: 'With K-Number', value: `${leads.filter(l => l.kNumber).length} leads`, color: 'text-yellow-600' },
                  { icon: Calendar, label: 'Added this month', value: `${leads.filter(l => {
                    const d = new Date(l.createdAt);
                    const now = new Date();
                    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                  }).length}`, color: 'text-blue-600' },
                ].map(({ icon: Icon, label, value, color }) => (
                  <div key={label} className="flex items-center gap-2.5 text-sm">
                    <Icon className={`w-4 h-4 ${color} flex-shrink-0`} />
                    <span className="text-text-muted flex-1">{label}</span>
                    <span className="font-semibold text-text-primary">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
