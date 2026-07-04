import { useState, useEffect } from 'react';
import api from '../../services/api';
import { FileText, Download, Trash2, Upload } from 'lucide-react';

export default function EmployeeDocumentsTab({ employeeId }: { employeeId: string }) {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDocs = () => {
    setLoading(true);
    api.get(`/documents?employeeId=${employeeId}`)
      .then(res => setDocuments(res.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchDocs(); }, [employeeId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append('file', file);
    formData.append('employeeId', employeeId);
    formData.append('documentType', 'OTHER');

    try {
      await api.post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      fetchDocs();
    } catch (err) {
      alert('Upload failed');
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

  if (loading) return <div className="text-center py-10"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500 mx-auto" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold text-text-primary">Documents</h3>
        <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-500 transition-colors">
          <Upload size={16} /> Upload Document
          <input type="file" className="hidden" onChange={handleUpload} />
        </label>
      </div>

      {documents.length === 0 ? (
        <div className="text-center py-12 bg-surface-card border border-border rounded-xl">
           <FileText size={40} className="mx-auto text-text-muted mb-3 opacity-50" />
           <p className="text-sm text-text-muted">No documents found for this employee.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map(doc => (
            <div key={doc.id} className="bg-surface border border-border rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-primary-500/10 text-primary-500 flex items-center justify-center shrink-0">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate" title={doc.name}>{doc.name}</p>
                  <p className="text-xs text-text-muted">{new Date(doc.createdAt).toLocaleDateString()}</p>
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
