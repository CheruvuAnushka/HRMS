import { useState, useEffect } from 'react';
import api from '../../services/api';
import { FileText, Download, Trash2, Upload, User, ShieldCheck, HeartPulse } from 'lucide-react';

interface EmployeeDocumentsTabProps {
  employeeId: string;
  onProfileUpdated?: () => void;
}

export default function EmployeeDocumentsTab({ employeeId, onProfileUpdated }: EmployeeDocumentsTabProps) {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingType, setUploadingType] = useState<string | null>(null);

  const fetchDocs = () => {
    setLoading(true);
    api.get(`/documents?employeeId=${employeeId}`)
      .then(res => setDocuments(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchDocs(); }, [employeeId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, docType: string = 'OTHER') => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append('file', file);
    formData.append('employeeId', employeeId);
    formData.append('documentType', docType);

    try {
      setUploadingType(docType);
      await api.post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      fetchDocs();
      if (docType === 'PROFILE_PICTURE' || docType === 'AVATAR') {
        if (onProfileUpdated) onProfileUpdated();
      }
    } catch (err) {
      alert('Upload failed. Please try again.');
    } finally {
      setUploadingType(null);
      e.target.value = '';
    }
  };

  const handleDownload = async (id: string, name: string) => {
    try {
      const res = await api.get(`/documents/${id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', name);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Download failed');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this document?')) return;
    try {
      await api.delete(`/documents/${id}`);
      fetchDocs();
    } catch (err) {
      alert('Delete failed');
    }
  };

  const getDocTypeBadge = (type: string) => {
    switch (type) {
      case 'PROFILE_PICTURE':
      case 'AVATAR':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">Profile Picture</span>;
      case 'PF_FORM':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">PF Form</span>;
      case 'ESI_FORM':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">ESI Form</span>;
      case 'AADHAR':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Aadhar</span>;
      case 'PAN':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">PAN</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">Document</span>;
    }
  };

  if (loading) return <div className="text-center py-10"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></div>;

  return (
    <div className="space-y-5">
      {/* Header and Quick Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-text-primary">Employee Documents</h3>
          <p className="text-xs text-text-muted">Manage profile photo, PF & ESI statutory forms, and credentials.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Upload Profile Picture */}
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold transition-colors">
            <User size={14} /> Upload Profile Picture
            <input 
              type="file" 
              accept="image/*" 
              className="hidden" 
              disabled={uploadingType !== null} 
              onChange={(e) => handleUpload(e, 'PROFILE_PICTURE')} 
            />
          </label>

          {/* Upload PF Form */}
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors">
            <ShieldCheck size={14} /> Upload PF Form
            <input 
              type="file" 
              accept=".pdf,.png,.jpg,.jpeg" 
              className="hidden" 
              disabled={uploadingType !== null} 
              onChange={(e) => handleUpload(e, 'PF_FORM')} 
            />
          </label>

          {/* Upload ESI Form */}
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-lg text-xs font-semibold transition-colors">
            <HeartPulse size={14} /> Upload ESI Form
            <input 
              type="file" 
              accept=".pdf,.png,.jpg,.jpeg" 
              className="hidden" 
              disabled={uploadingType !== null} 
              onChange={(e) => handleUpload(e, 'ESI_FORM')} 
            />
          </label>

          {/* Upload General Document */}
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-primary-600 text-white hover:bg-primary-500 rounded-lg text-xs font-semibold transition-colors shadow-xs">
            <Upload size={14} /> Other Document
            <input 
              type="file" 
              className="hidden" 
              disabled={uploadingType !== null} 
              onChange={(e) => handleUpload(e, 'OTHER')} 
            />
          </label>
        </div>
      </div>

      {uploadingType && (
        <div className="p-3 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 rounded-xl text-xs text-primary-700 dark:text-primary-300 flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-2 border-primary-600 border-t-transparent rounded-full animate-spin shrink-0" />
          <span>Uploading {uploadingType.replace('_', ' ')}...</span>
        </div>
      )}

      {documents.length === 0 ? (
        <div className="text-center py-12 bg-surface-card border border-border rounded-xl">
           <FileText size={40} className="mx-auto text-text-muted mb-3 opacity-50" />
           <p className="text-sm font-medium text-text-primary">No documents uploaded yet</p>
           <p className="text-xs text-text-muted mt-1">Upload profile pictures, PF / ESI enrollment forms, or identity proofs using the buttons above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map(doc => (
            <div key={doc.id} className="bg-surface border border-border rounded-xl p-4 flex items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-primary-500/10 text-primary-500 flex items-center justify-center shrink-0">
                  {doc.documentType === 'PROFILE_PICTURE' || doc.documentType === 'AVATAR' ? (
                    <User size={20} />
                  ) : doc.documentType === 'PF_FORM' ? (
                    <ShieldCheck size={20} className="text-emerald-600" />
                  ) : doc.documentType === 'ESI_FORM' ? (
                    <HeartPulse size={20} className="text-purple-600" />
                  ) : (
                    <FileText size={20} />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-text-primary truncate" title={doc.name}>{doc.name}</p>
                  <div className="flex items-center gap-2">
                    {getDocTypeBadge(doc.documentType)}
                    <span className="text-[11px] text-text-muted">{new Date(doc.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => handleDownload(doc.id, doc.name)} className="p-2 text-text-secondary hover:text-primary-500 hover:bg-primary-500/10 rounded-lg transition-colors" title="Download">
                  <Download size={16} />
                </button>
                <button onClick={() => handleDelete(doc.id)} className="p-2 text-text-secondary hover:text-error-500 hover:bg-error-500/10 rounded-lg transition-colors" title="Delete">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
