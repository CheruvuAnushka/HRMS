import React, { useState, useEffect } from 'react';
import { Settings, Plus, Trash2, Save, CheckCircle, AlertCircle } from 'lucide-react';
import api from '../../services/api';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';
const LABEL_CLS = 'block text-sm font-medium text-text-secondary mb-1';

const DEFAULT_STAGES = [
  { name: 'New Enquiry', colorCode: '#6366f1' },
  { name: 'Site Survey', colorCode: '#f59e0b' },
  { name: 'Proposal Sent', colorCode: '#3b82f6' },
  { name: 'Negotiation', colorCode: '#8b5cf6' },
  { name: 'Won', colorCode: '#22c55e' },
  { name: 'Lost', colorCode: '#ef4444' },
];

export default function SalesSettingsPage() {
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [generalForm, setGeneralForm] = useState({
    quotationPrefix: 'QTN',
    nextQuotationNumber: 1,
    companyName: '',
    gstin: '',
  });

  const [stages, setStages] = useState<{ id?: string; name: string; colorCode: string; order?: number }[]>([]);

  useEffect(() => { fetchConfig(); }, []);

  const fetchConfig = async () => {
    try {
      const res = await api.get('/sales/config');
      const data = res.data;
      setConfig(data);
      setGeneralForm({
        quotationPrefix: data.quotationPrefix || 'QTN',
        nextQuotationNumber: data.nextQuotationNumber || 1,
        companyName: data.companyName || '',
        gstin: data.gstin || '',
      });
      if (data.pipelineStages && data.pipelineStages.length > 0) {
        setStages(data.pipelineStages);
      } else {
        setStages(DEFAULT_STAGES.map((s, i) => ({ ...s, order: i })));
      }
    } catch (err) {
      console.error('Error fetching config:', err);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.put('/sales/config', {
        quotationPrefix: generalForm.quotationPrefix,
        nextQuotationNumber: generalForm.nextQuotationNumber,
        companyName: generalForm.companyName,
        gstin: generalForm.gstin,
        pipelineStages: stages.map((s, i) => ({ ...s, order: i })),
      });
      showToast('success', 'Settings saved successfully!');
      fetchConfig();
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const addStage = () => setStages(prev => [...prev, { name: '', colorCode: '#6366f1' }]);

  const removeStage = (index: number) => setStages(prev => prev.filter((_, i) => i !== index));

  const updateStage = (index: number, field: string, value: string) =>
    setStages(prev => prev.map((s, i) => i === index ? { ...s, [field]: value } : s));

  if (loading) {
    return (
      <div className="p-12 text-center text-text-muted">Loading settings...</div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-white text-sm font-medium
          ${toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Sales Settings</h1>
          <p className="text-sm text-text-muted mt-0.5">Configure your sales pipeline, quotation format, and company details.</p>
        </div>
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm transition-colors shadow-sm disabled:opacity-60">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {/* Setup Guide Banner */}
      {(!config?.pipelineStages || config.pipelineStages.length === 0) && (
        <div className="bg-primary-50 border border-primary-200 rounded-xl p-5">
          <div className="flex items-start gap-3">
            <Settings className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-primary-800">👋 Welcome! Complete your setup first</p>
              <p className="text-sm text-primary-700 mt-1">
                Configure your <strong>Pipeline Stages</strong> below — these define the journey a lead takes from enquiry to close (e.g. "New Enquiry → Site Survey → Won"). We've pre-filled some defaults for you.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* General Settings */}
      <div className="bg-surface-card rounded-xl border border-border shadow-sm">
        <div className="px-6 py-4 border-b border-border">
          <h2 className="text-base font-semibold text-text-primary">General Settings</h2>
          <p className="text-sm text-text-muted mt-0.5">Quotation numbering and company details for PDF generation</p>
        </div>
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className={LABEL_CLS}>Quotation Prefix</label>
            <input type="text" value={generalForm.quotationPrefix}
              onChange={e => setGeneralForm({ ...generalForm, quotationPrefix: e.target.value })}
              placeholder="e.g. SKS-QTN"
              className={INPUT_CLS} />
            <p className="text-xs text-text-muted mt-1">Quotations will be numbered like: <strong>{generalForm.quotationPrefix}-{String(generalForm.nextQuotationNumber).padStart(3, '0')}</strong></p>
          </div>
          <div>
            <label className={LABEL_CLS}>Next Quotation Number</label>
            <input type="number" min="1" value={generalForm.nextQuotationNumber}
              onChange={e => setGeneralForm({ ...generalForm, nextQuotationNumber: parseInt(e.target.value) })}
              className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>Company Name (for Quotation)</label>
            <input type="text" value={generalForm.companyName}
              onChange={e => setGeneralForm({ ...generalForm, companyName: e.target.value })}
              placeholder="SK Solar Energy Pvt Ltd"
              className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>GST Number</label>
            <input type="text" value={generalForm.gstin}
              onChange={e => setGeneralForm({ ...generalForm, gstin: e.target.value })}
              placeholder="22AAAAA0000A1Z5"
              className={INPUT_CLS} />
          </div>
        </div>
      </div>

      {/* Pipeline Stages */}
      <div className="bg-surface-card rounded-xl border border-border shadow-sm">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-text-primary">Pipeline Stages</h2>
            <p className="text-sm text-text-muted mt-0.5">Define the stages a lead moves through. Drag to reorder (coming soon).</p>
          </div>
          <button onClick={addStage}
            className="flex items-center gap-1.5 text-sm text-primary-600 hover:text-primary-700 font-medium">
            <Plus className="w-4 h-4" />
            Add Stage
          </button>
        </div>
        <div className="p-6 space-y-3">
          {stages.map((stage, index) => (
            <div key={index} className="flex items-center gap-3">
              <div className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: stage.colorCode }}>
                {index + 1}
              </div>
              <input
                type="text"
                value={stage.name}
                onChange={e => updateStage(index, 'name', e.target.value)}
                placeholder="Stage name"
                className={INPUT_CLS + ' flex-1'}
              />
              <div className="flex items-center gap-2 flex-shrink-0">
                <input
                  type="color"
                  value={stage.colorCode}
                  onChange={e => updateStage(index, 'colorCode', e.target.value)}
                  className="h-9 w-10 rounded-lg border border-border cursor-pointer p-0.5 bg-surface"
                  title="Pick stage color"
                />
                <button onClick={() => removeStage(index)}
                  className="p-2 text-text-muted hover:text-red-500 transition-colors rounded-lg hover:bg-red-50">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          {stages.length === 0 && (
            <div className="text-center py-8 text-text-muted">
              <p className="text-sm">No stages configured. Click "Add Stage" to start.</p>
            </div>
          )}
        </div>
      </div>

      {/* Save button at bottom too */}
      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm transition-colors shadow-sm disabled:opacity-60">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>
    </div>
  );
}
