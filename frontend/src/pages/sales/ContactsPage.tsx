import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Mail, Phone, Building2, MoreVertical, User, Briefcase, Calendar, Clock, ArrowUpRight, Download } from 'lucide-react';
import api from '../../services/api';
import Modal from '../../components/ui/Modal';
import { exportToCSV } from '../../utils/export';

const INPUT_CLS = 'block w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors';
const LABEL_CLS = 'block text-sm font-medium text-text-secondary mb-1';

export default function ContactsPage() {
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    companyName: '',
    address: '',
    notes: '',
  });

  useEffect(() => { fetchContacts(); }, []);

  const fetchContacts = async () => {
    try {
      const res = await api.get('/sales/contacts');
      setContacts(res.data);
    } catch (err) {
      console.error('Error fetching contacts:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post('/sales/contacts', formData);
      setShowModal(false);
      setFormData({ firstName: '', lastName: '', email: '', phone: '', companyName: '', address: '', notes: '' });
      fetchContacts();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to save contact.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredContacts = contacts.filter(c =>
    `${c.firstName} ${c.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
    (c.companyName && c.companyName.toLowerCase().includes(search.toLowerCase())) ||
    (c.phone && c.phone.includes(search))
  );

  const handleExportContacts = () => {
    if (!filteredContacts.length) return;
    const exportData = filteredContacts.map((c: any) => ({
      'First Name': c.firstName || '',
      'Last Name': c.lastName || '',
      'Company Name': c.companyName || '',
      'Phone': c.phone || '',
      'Email': c.email || '',
      'GSTIN': c.gstin || '',
      'Address': c.address || '',
      'Total Leads': c.leads?.length || 0,
      'Notes': c.notes || '',
      'Created Date': c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '',
    }));
    exportToCSV(exportData, `Contacts_Export_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Contacts</h1>
          <p className="text-sm text-text-muted mt-0.5">{contacts.length} total contacts</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportContacts}
            disabled={filteredContacts.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Export filtered contacts to CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export CSV
          </button>
          <button
            onClick={() => { setShowModal(true); setError(''); }}
            className="flex items-center gap-2 px-3.5 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-semibold text-xs transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Contact
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-surface-card rounded-xl border border-border shadow-sm">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input
              type="text"
              placeholder="Search by name, company or phone..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-text-muted">Loading contacts...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-surface-lighter">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Contact Person</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Company</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Contact Details</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Deals / Leads</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Next Follow-up</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-text-muted uppercase tracking-wider">Added On</th>
                  <th className="px-4 py-3.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredContacts.map(contact => (
                  <tr key={contact.id} className="hover:bg-surface-hover transition-colors">
                    {/* Contact Person */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-sm font-semibold text-primary-700">
                            {contact.firstName?.[0]}{contact.lastName?.[0]}
                          </span>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-text-primary">
                            {contact.firstName} {contact.lastName}
                          </div>
                          {contact.notes && (
                            <div className="text-xs text-text-muted mt-0.5 truncate max-w-[180px]">{contact.notes}</div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Company */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                        <Building2 className="w-4 h-4 text-text-muted flex-shrink-0" />
                        <span className="truncate max-w-[150px]">{contact.companyName || <span className="text-text-muted italic">—</span>}</span>
                      </div>
                    </td>

                    {/* Contact Details */}
                    <td className="px-5 py-4">
                      <div className="space-y-1">
                        {contact.phone && (
                          <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                            <Phone className="w-3.5 h-3.5 text-text-muted flex-shrink-0" />
                            <span>{contact.phone}</span>
                          </div>
                        )}
                        {contact.email && (
                          <div className="flex items-center gap-1.5 text-sm text-text-secondary">
                            <Mail className="w-3.5 h-3.5 text-text-muted flex-shrink-0" />
                            <span className="truncate max-w-[170px]">{contact.email}</span>
                          </div>
                        )}
                        {!contact.phone && !contact.email && <span className="text-xs text-text-muted italic">—</span>}
                      </div>
                    </td>

                    {/* Deals / Leads */}
                    <td className="px-5 py-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${contact.leadCount > 0 ? 'bg-primary-50 text-primary-700 border border-primary-200' : 'bg-slate-100 text-slate-500'}`}>
                            <Briefcase className="w-3 h-3 mr-1" />
                            {contact.leadCount || 0} {contact.leadCount === 1 ? 'Lead' : 'Leads'}
                          </span>
                        </div>
                        {contact.leads && contact.leads.length > 0 && (
                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                            {contact.leads.map((l: any) => (
                              <Link
                                key={l.id}
                                to={`/sales/leads/${l.id}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-surface hover:bg-primary-50 text-slate-700 hover:text-primary-700 border border-border transition-colors group"
                                title={`${l.title} (${l.stage || l.status}) • Rep: ${l.assignedTo}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${l.status === 'WON' ? 'bg-emerald-500' : l.status === 'LOST' ? 'bg-rose-500' : 'bg-blue-500'}`} />
                                <span className="truncate max-w-[90px]">{l.title}</span>
                                <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Next Follow-up */}
                    <td className="px-5 py-4">
                      {contact.upcomingFollowUp ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <Calendar className="w-3.5 h-3.5 text-primary-600 flex-shrink-0" />
                            <span>{new Date(contact.upcomingFollowUp.nextFollowUp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-text-muted">
                            <User className="w-3 h-3 text-slate-400 flex-shrink-0" />
                            <span className="truncate max-w-[160px]">
                              With: <strong className="text-slate-700">{contact.upcomingFollowUp.performedBy ? `${contact.upcomingFollowUp.performedBy.firstName} ${contact.upcomingFollowUp.performedBy.lastName}` : 'Assigned Rep'}</strong>
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 bg-slate-50 rounded px-1.5 py-0.5 border border-slate-200 truncate max-w-[180px]" title={contact.upcomingFollowUp.subject || contact.upcomingFollowUp.type}>
                            🎯 {contact.upcomingFollowUp.subject || contact.upcomingFollowUp.type.replace(/_/g, ' ')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic flex items-center gap-1">
                          <Clock className="w-3 h-3" /> No pending follow-up
                        </span>
                      )}
                    </td>

                    {/* Added On */}
                    <td className="px-5 py-4 text-xs text-text-muted whitespace-nowrap">
                      {new Date(contact.createdAt).toLocaleDateString('en-IN')}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-4 text-right">
                      <button className="text-text-muted hover:text-text-primary transition-colors p-1 rounded">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredContacts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <User className="w-12 h-12 text-text-muted mx-auto mb-3 opacity-50" />
                      <p className="text-text-primary font-medium">No contacts found</p>
                      <p className="text-text-muted text-sm mt-1">
                        {search ? 'Try a different search.' : 'Add your first contact to start building your network.'}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Contact Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Add New Contact" maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-danger-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">{error}</div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>First Name *</label>
              <input type="text" required placeholder="Rajesh" value={formData.firstName}
                onChange={e => setFormData({ ...formData, firstName: e.target.value })}
                className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Last Name</label>
              <input type="text" placeholder="Kumar" value={formData.lastName}
                onChange={e => setFormData({ ...formData, lastName: e.target.value })}
                className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Company Name</label>
            <input type="text" placeholder="ABC Pvt Ltd" value={formData.companyName}
              onChange={e => setFormData({ ...formData, companyName: e.target.value })}
              className={INPUT_CLS} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>Phone *</label>
              <input type="tel" required placeholder="+91 9876543210" value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>Email</label>
              <input type="email" placeholder="rajesh@abc.com" value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Address</label>
            <input type="text" placeholder="City, State" value={formData.address}
              onChange={e => setFormData({ ...formData, address: e.target.value })}
              className={INPUT_CLS} />
          </div>

          <div>
            <label className={LABEL_CLS}>Notes</label>
            <textarea rows={2} placeholder="Any notes about this contact..." value={formData.notes}
              onChange={e => setFormData({ ...formData, notes: e.target.value })}
              className={INPUT_CLS + ' resize-none'} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowModal(false)}
              className="px-4 py-2.5 border border-border rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-lighter transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors disabled:opacity-60 shadow-sm">
              {submitting ? 'Saving...' : 'Save Contact'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
