import React, { useState, useEffect } from 'react';
import { Plus, Search, Filter, Calendar, DollarSign, User as UserIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import Modal from '../../components/ui/Modal';

export default function LeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    contactId: '',
    source: 'REFERRAL',
    priority: 'MEDIUM',
    requiredCapacity: '',
    budgetOffered: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [leadsRes, contactsRes, configRes] = await Promise.all([
        api.get('/sales/leads'),
        api.get('/sales/contacts'),
        api.get('/sales/config')
      ]);
      setLeads(leadsRes.data);
      setContacts(contactsRes.data);
      setConfig(configRes.data);
    } catch (error) {
      console.error('Error fetching leads data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        requiredCapacity: formData.requiredCapacity ? parseFloat(formData.requiredCapacity) : null,
        budgetOffered: formData.budgetOffered ? parseFloat(formData.budgetOffered) : null,
        stageId: config?.pipelineStages?.[0]?.id // Default to first stage
      };
      
      await api.post('/sales/leads', payload);
      setShowModal(false);
      fetchData();
      setFormData({ title: '', contactId: '', source: 'REFERRAL', priority: 'MEDIUM', requiredCapacity: '', budgetOffered: '' });
    } catch (error) {
      console.error('Error creating lead:', error);
    }
  };

  const filteredLeads = leads.filter(l => 
    l.title.toLowerCase().includes(search.toLowerCase()) || 
    (l.contact?.firstName && l.contact.firstName.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Leads & Opportunities</h1>
        <button 
          onClick={() => setShowModal(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          <Plus className="w-5 h-5 mr-2" />
          New Lead
        </button>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search leads..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 block w-full rounded-md border-gray-300 shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>
          <button className="flex items-center text-gray-600 hover:text-gray-900">
            <Filter className="w-5 h-5 mr-2" />
            Filter
          </button>
        </div>
        
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading leads...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Lead Details</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Stage & Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Potential Value</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned To</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <Link to={`/sales/leads/${lead.id}`} className="text-sm font-medium text-blue-600 hover:text-blue-900">
                          {lead.title}
                        </Link>
                        <div className="text-xs text-gray-500 flex items-center mt-1">
                          <Calendar className="w-3 h-3 mr-1" />
                          {new Date(lead.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {lead.contact?.firstName} {lead.contact?.lastName}
                      </div>
                      <div className="text-xs text-gray-500">
                        {lead.contact?.companyName}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col space-y-1">
                        <span 
                          className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full w-max"
                          style={{ 
                            backgroundColor: lead.stage?.colorCode ? `${lead.stage.colorCode}20` : '#f3f4f6', 
                            color: lead.stage?.colorCode || '#374151' 
                          }}
                        >
                          {lead.stage?.name || 'Unstaged'}
                        </span>
                        <span className="text-xs text-gray-500 font-medium">
                          Status: {lead.status}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 flex items-center">
                        <DollarSign className="w-4 h-4 text-gray-400 mr-1" />
                        {lead.budgetOffered ? lead.budgetOffered.toLocaleString('en-IN') : '-'}
                      </div>
                      {lead.requiredCapacity && (
                        <div className="text-xs text-gray-500 mt-1">
                          Cap: {lead.requiredCapacity} kW
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center">
                        <UserIcon className="w-4 h-4 mr-1.5 text-gray-400" />
                        {lead.assignedTo ? `${lead.assignedTo.firstName} ${lead.assignedTo.lastName}` : 'Unassigned'}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredLeads.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                      No leads found. Create a new lead to start selling.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Lead Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create New Lead">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Lead Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. 50kW Commercial Rooftop"
              value={formData.title}
              onChange={e => setFormData({...formData, title: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Client / Contact *</label>
            <select
              required
              value={formData.contactId}
              onChange={e => setFormData({...formData, contactId: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            >
              <option value="">Select a contact</option>
              {contacts.map(c => (
                <option key={c.id} value={c.id}>{c.firstName} {c.lastName} {c.companyName ? `(${c.companyName})` : ''}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Required Capacity (kW)</label>
              <input
                type="number"
                step="0.1"
                value={formData.requiredCapacity}
                onChange={e => setFormData({...formData, requiredCapacity: e.target.value})}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Estimated Budget (₹)</label>
              <input
                type="number"
                value={formData.budgetOffered}
                onChange={e => setFormData({...formData, budgetOffered: e.target.value})}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Lead Source</label>
              <select
                value={formData.source}
                onChange={e => setFormData({...formData, source: e.target.value})}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
              >
                <option value="REFERRAL">Referral</option>
                <option value="ONLINE">Online/Website</option>
                <option value="WALK_IN">Walk In</option>
                <option value="COLD_CALL">Cold Call</option>
                <option value="SOCIAL_MEDIA">Social Media</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Priority</label>
              <select
                value={formData.priority}
                onChange={e => setFormData({...formData, priority: e.target.value})}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>
          <div className="pt-4 flex justify-end space-x-3">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
            >
              Create Lead
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
