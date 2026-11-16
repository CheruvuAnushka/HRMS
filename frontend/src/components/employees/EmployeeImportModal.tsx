import { useState, useRef } from 'react';
import { X, Upload, Download, CheckCircle, AlertCircle, AlertTriangle, FileSpreadsheet, Loader2, ArrowRight, RotateCcw } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../contexts/ToastContext';

interface ImportDetailItem {
  row: number;
  employeeCode?: string;
  name: string;
  email?: string;
  status: 'IMPORTED' | 'SKIPPED' | 'FAILED';
  action: 'CREATED_USER_AND_EMPLOYEE' | 'LINKED_EXISTING_USER' | 'ALREADY_EXISTS' | 'VALIDATION_ERROR' | 'SYSTEM_ERROR';
  message: string;
}

interface ImportSummaryResult {
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  details: ImportDetailItem[];
}

interface EmployeeImportModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export default function EmployeeImportModal({ onClose, onSuccess }: EmployeeImportModalProps) {
  const { addToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [result, setResult] = useState<ImportSummaryResult | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IMPORTED' | 'SKIPPED' | 'FAILED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Download official template
  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const response = await api.get('/employees/import/template', {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Employee_Import_Template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      addToast('success', 'Import template downloaded successfully');
    } catch (err: any) {
      console.error('Failed to download template', err);
      addToast('error', err.response?.data?.message || 'Failed to download template. Please try again.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  // 2. File Selection & Drag-and-drop
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      validateAndSetFile(selected);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const validateAndSetFile = (f: File) => {
    const validExts = ['.xlsx', '.xls', '.csv'];
    const lowerName = f.name.toLowerCase();
    const isSupported = validExts.some(ext => lowerName.endsWith(ext));
    if (!isSupported) {
      addToast('error', 'Please select a valid Excel (.xlsx, .xls) or CSV file.');
      return;
    }
    setFile(f);
    setResult(null);
  };

  // 3. Upload & Process Import
  const handleUpload = async () => {
    if (!file) {
      addToast('error', 'Please select a file to import.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.post('/employees/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const data: ImportSummaryResult = res.data.data;
      setResult(data);
      if (data.imported > 0) {
        addToast('success', `Successfully imported ${data.imported} employees!`);
      } else if (data.skipped > 0 && data.failed === 0) {
        addToast('info', `All ${data.skipped} rows already exist in the system.`);
      } else {
        addToast('info', 'Import completed with some errors. Please check the summary below.');
      }
    } catch (err: any) {
      console.error('Import failed', err);
      addToast('error', err.response?.data?.message || 'Failed to process import file.');
    } finally {
      setUploading(false);
    }
  };

  // Filter detail items
  const filteredDetails = result?.details.filter(d => {
    const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter;
    const matchesSearch = !searchQuery ||
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.employeeCode && d.employeeCode.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (d.email && d.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      d.message.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  }) || [];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface-card border border-border rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="p-5 border-b border-border flex items-center justify-between bg-surface">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-500/10 text-primary-500 flex items-center justify-center shrink-0">
              <Upload size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text-primary">Bulk Import Employees</h2>
              <p className="text-xs text-text-muted">Upload an Excel or CSV file to onboard multiple employees with user linking</p>
            </div>
          </div>
          <button
            onClick={() => {
              if (result && result.imported > 0) {
                onSuccess();
              }
              onClose();
            }}
            className="p-2 text-text-muted hover:text-text-primary hover:bg-surface-hover rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex-1 overflow-y-auto space-y-6">
          
          {!result ? (
            <>
              {/* Step 1: Download Template Callout */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-primary-500/10 via-primary-500/5 to-transparent border border-primary-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet size={18} className="text-primary-500" />
                    <span className="text-sm font-bold text-text-primary">Step 1: Download Standard Template</span>
                  </div>
                  <p className="text-xs text-text-muted max-w-xl">
                    Use our verified template containing formatted columns, sample rows, and system reference values for departments, offices, and shifts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  disabled={downloadingTemplate}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-surface hover:bg-surface-hover border border-border text-text-primary rounded-lg text-xs font-semibold shadow-sm transition-colors shrink-0"
                >
                  {downloadingTemplate ? (
                    <><Loader2 size={14} className="animate-spin text-primary-500" /> Downloading...</>
                  ) : (
                    <><Download size={14} className="text-primary-500" /> Download Template (.xlsx)</>
                  )}
                </button>
              </div>

              {/* How User Account Linking Works */}
              <div className="p-4 rounded-xl bg-surface border border-border space-y-2.5">
                <span className="text-xs font-bold text-text-primary uppercase tracking-wider block">
                  ⚙️ How Automatic Account Linking Works
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-surface-card border border-border rounded-lg space-y-1">
                    <span className="font-semibold text-amber-500 flex items-center gap-1.5">
                      <AlertTriangle size={14} /> Case 1: Employee Exists
                    </span>
                    <p className="text-text-muted">
                      If an employee with this Code or Email is already active, the row is safely skipped and flagged in the summary.
                    </p>
                  </div>
                  <div className="p-3 bg-surface-card border border-border rounded-lg space-y-1">
                    <span className="font-semibold text-emerald-500 flex items-center gap-1.5">
                      <CheckCircle size={14} /> Case 2: User Exists
                    </span>
                    <p className="text-text-muted">
                      If a system user account exists for that email, the new employee profile will automatically connect to it.
                    </p>
                  </div>
                  <div className="p-3 bg-surface-card border border-border rounded-lg space-y-1">
                    <span className="font-semibold text-blue-500 flex items-center gap-1.5">
                      <ArrowRight size={14} /> Case 3: New User
                    </span>
                    <p className="text-text-muted">
                      If no user exists, a new login user is created with default password <span className="font-mono font-semibold">Welcome@123</span> and linked.
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 2: Drag & Drop File Upload */}
              <div className="space-y-2">
                <span className="text-sm font-bold text-text-primary block">Step 2: Upload Completed File</span>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 ${
                    dragOver
                      ? 'border-primary-500 bg-primary-500/10'
                      : file
                      ? 'border-emerald-500/50 bg-emerald-500/5'
                      : 'border-border hover:border-primary-500/50 hover:bg-surface'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${file ? 'bg-emerald-500/20 text-emerald-500' : 'bg-primary-500/10 text-primary-500'}`}>
                    {file ? <CheckCircle size={24} /> : <Upload size={24} />}
                  </div>

                  {file ? (
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-text-primary">{file.name}</p>
                      <p className="text-xs text-text-muted">{(file.size / 1024).toFixed(1)} KB • Click or drop to replace</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-text-primary">
                        Drag and drop your Excel or CSV file here, or <span className="text-primary-500 underline">browse</span>
                      </p>
                      <p className="text-xs text-text-muted">Supported formats: .xlsx, .xls, .csv</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Results & Summary View */
            <div className="space-y-5 animate-in fade-in duration-300">
              
              {/* Stat Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-surface border border-border rounded-xl">
                  <span className="text-xs text-text-muted uppercase font-bold tracking-wider">Total Rows</span>
                  <p className="text-2xl font-extrabold text-text-primary mt-1">{result.total}</p>
                </div>
                <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 uppercase font-bold tracking-wider">Imported</span>
                  <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{result.imported}</p>
                </div>
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                  <span className="text-xs text-amber-600 dark:text-amber-400 uppercase font-bold tracking-wider">Skipped</span>
                  <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">{result.skipped}</p>
                </div>
                <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl">
                  <span className="text-xs text-rose-600 dark:text-rose-400 uppercase font-bold tracking-wider">Failed</span>
                  <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">{result.failed}</p>
                </div>
              </div>

              {/* Filter Tabs & Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 bg-surface border border-border rounded-lg">
                  <button
                    onClick={() => setStatusFilter('ALL')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${statusFilter === 'ALL' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    All ({result.details.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('IMPORTED')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${statusFilter === 'IMPORTED' ? 'bg-emerald-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    Imported ({result.imported})
                  </button>
                  <button
                    onClick={() => setStatusFilter('SKIPPED')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${statusFilter === 'SKIPPED' ? 'bg-amber-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    Skipped ({result.skipped})
                  </button>
                  <button
                    onClick={() => setStatusFilter('FAILED')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${statusFilter === 'FAILED' ? 'bg-rose-600 text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}
                  >
                    Failed ({result.failed})
                  </button>
                </div>

                <input
                  type="text"
                  placeholder="Filter by name, code, or message..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-surface border border-border rounded-lg text-text-primary focus:ring-2 focus:ring-primary-500 w-full sm:w-64"
                />
              </div>

              {/* Detailed Results Table */}
              <div className="border border-border rounded-xl overflow-hidden bg-surface max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-card border-b border-border text-text-muted uppercase text-[10px] font-bold tracking-wider sticky top-0">
                    <tr>
                      <th className="p-3 w-14">Row</th>
                      <th className="p-3 w-28">Emp Code</th>
                      <th className="p-3 w-40">Name</th>
                      <th className="p-3 w-28">Status</th>
                      <th className="p-3">Details / Action Message</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredDetails.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-text-muted">
                          No rows match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredDetails.map((item, idx) => (
                        <tr key={idx} className="hover:bg-surface-hover/50 transition-colors">
                          <td className="p-3 font-mono text-text-muted">{item.row}</td>
                          <td className="p-3 font-mono font-semibold text-text-primary">{item.employeeCode || '-'}</td>
                          <td className="p-3 font-semibold text-text-primary">
                            <div>{item.name}</div>
                            {item.email && <div className="text-[11px] text-text-muted font-normal">{item.email}</div>}
                          </td>
                          <td className="p-3">
                            {item.status === 'IMPORTED' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle size={11} /> Imported
                              </span>
                            )}
                            {item.status === 'SKIPPED' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                <AlertTriangle size={11} /> Skipped
                              </span>
                            )}
                            {item.status === 'FAILED' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                <AlertCircle size={11} /> Failed
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-text-secondary leading-snug">
                            {item.message}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-5 border-t border-border bg-surface flex items-center justify-between">
          {!result ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm text-text-secondary bg-surface border border-border rounded-lg hover:bg-surface-hover transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpload}
                disabled={!file || uploading}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-primary-600 to-primary-500 text-white rounded-lg text-sm font-semibold hover:from-primary-500 hover:to-primary-400 disabled:opacity-50 transition-all shadow-lg shadow-primary-600/25 cursor-pointer"
              >
                {uploading ? (
                  <><Loader2 size={16} className="animate-spin" /> Processing Import...</>
                ) : (
                  <><Upload size={16} /> Import Employees Now</>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setResult(null);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm text-text-secondary bg-surface border border-border rounded-lg hover:bg-surface-hover transition-colors font-medium"
              >
                <RotateCcw size={15} /> Import Another File
              </button>
              <button
                type="button"
                onClick={() => {
                  if (result.imported > 0) onSuccess();
                  onClose();
                }}
                className="inline-flex items-center gap-2 px-6 py-2 bg-primary-600 text-white rounded-lg text-sm font-semibold hover:bg-primary-500 transition-colors shadow-lg shadow-primary-600/25"
              >
                <CheckCircle size={16} /> Done & Refresh List
              </button>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
