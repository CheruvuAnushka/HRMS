import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  ArrowLeft, Phone, Mail, Calendar, MapPin, 
  Clock, CheckCircle, FileText, Plus, MessageSquare 
} from 'lucide-react';
import api from '../../lib/api';
import Modal from '../../components/ui/Modal';

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [lead, setLead] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  // Activity Modal State
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [activityData, setActivityData] = useState({
    type: 'PHONE_CALL',
    date: new Date().toISOString().slice(0, 16),
    subject: '',
    description: '',
    outcome: 'NEUTRAL'
  });

  useEffect(() => {
    fetchLeadAndConfig();
  }, [id]);

  const fetchLeadAndConfig = async () => {
    try {
      const [leadRes, configRes] = await Promise.all([
        api.get(`/sales/leads/${id}`),
        api.get('/sales/config')
      ]);
      setLead(leadRes.data);
      setConfig(configRes.data);
    } catch (error) {
      console.error('Error fetching lead details:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStageChange = async (stageId: string) => {
    try {
      await api.put(`/sales/leads/${id}`, { stageId });
      fetchLeadAndConfig();
    } catch (error) {
      console.error('Error updating stage:', error);
    }
  };

  const handleActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`/sales/leads/${id}/activities`, {
        ...activityData,
        date: new Date(activityData.date).toISOString()
      });
      setShowActivityModal(false);
      fetchLeadAndConfig();
      setActivityData({
        type: 'PHONE_CALL',
        date: new Date().toISOString().slice(0, 16),
        subject: '',
        description: '',
        outcome: 'NEUTRAL'
      });
    } catch (error) {
      console.error('Error creating activity:', error);
    }
  };

  if (loading) return <div className="p-8">Loading lead details...</div>;
  if (!lead) return <div className="p-8">Lead not found</div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Link to="/sales/leads" className="text-gray-500 hover:text-gray-700">
            <ArrowLeft className="w-6 h-6" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{lead.title}</h1>
            <p className="text-sm text-gray-500">
              {lead.contact?.companyName} • Added {new Date(lead.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
        <div className="flex space-x-3">
          <button className="px-4 py-2 bg-white border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50">
            Edit Lead
          </button>
          <button className="px-4 py-2 bg-blue-600 text-white rounded-md shadow-sm text-sm font-medium hover:bg-blue-700">
            Create Quotation
          </button>
        </div>
      </div>

      {/* Pipeline Stage Banner */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-sm font-medium text-gray-500 mb-4">Pipeline Stage</h3>
        <div className="flex items-center w-full">
          {config?.pipelineStages?.map((stage: any, index: number) => {
            const isCurrent = lead.stageId === stage.id;
            const currentIndex = config.pipelineStages.findIndex((s: any) => s.id === lead.stageId);
            const isCompleted = index < currentIndex;
            
            return (
              <React.Fragment key={stage.id}>
                <button 
                  onClick={() => handleStageChange(stage.id)}
                  className={`
                    relative flex items-center justify-center w-8 h-8 rounded-full border-2 text-sm font-medium
                    ${isCurrent ? `border-[${stage.colorCode}] bg-[${stage.colorCode}] text-white ring-2 ring-offset-2 ring-[${stage.colorCode}]` : ''}
                    ${isCompleted ? `border-[${stage.colorCode}] bg-[${stage.colorCode}] text-white` : ''}
                    ${!isCurrent && !isCompleted ? 'border-gray-300 bg-white text-gray-500 hover:border-gray-400' : ''}
                  `}
                  style={{ 
                    borderColor: isCurrent || isCompleted ? stage.colorCode : undefined,
                    backgroundColor: isCurrent || isCompleted ? stage.colorCode : undefined,
                  }}
                  title={stage.name}
                >
                  {isCompleted ? <CheckCircle className="w-5 h-5" /> : index + 1}
                </button>
                {index < config.pipelineStages.length - 1 && (
                  <div className={`flex-1 h-1 mx-2 rounded ${isCompleted ? 'bg-[${stage.colorCode}]' : 'bg-gray-200'}`}
                       style={{ backgroundColor: isCompleted ? stage.colorCode : undefined }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
        <div className="mt-3 text-center font-medium" style={{ color: lead.stage?.colorCode || '#374151' }}>
          {lead.stage?.name || 'Unstaged'}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Details & Contact */}
        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Contact Details</h2>
            <div className="space-y-3">
              <div className="flex items-center text-gray-600">
                <span className="font-medium mr-2">{lead.contact?.firstName} {lead.contact?.lastName}</span>
              </div>
              <div className="flex items-center text-sm text-gray-500">
                <Phone className="w-4 h-4 mr-2" /> {lead.contact?.phone}
              </div>
              {lead.contact?.email && (
                <div className="flex items-center text-sm text-gray-500">
                  <Mail className="w-4 h-4 mr-2" /> {lead.contact?.email}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">Solar Requirements</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500">Capacity</dt>
                <dd className="mt-1 text-sm text-gray-900">{lead.requiredCapacity || '-'} kW</dd>
              </div>
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500">Budget</dt>
                <dd className="mt-1 text-sm text-gray-900">{lead.budgetOffered ? `₹${lead.budgetOffered.toLocaleString('en-IN')}` : '-'}</dd>
              </div>
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500">Connection</dt>
                <dd className="mt-1 text-sm text-gray-900">{lead.connectionType || '-'}</dd>
              </div>
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500">K Number</dt>
                <dd className="mt-1 text-sm text-gray-900">{lead.kNumber || '-'}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right Column: Activities & History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b border-gray-200 flex justify-between items-center">
              <h2 className="text-lg font-medium text-gray-900">Activity & Follow-ups</h2>
              <button 
                onClick={() => setShowActivityModal(true)}
                className="flex items-center text-sm text-blue-600 hover:text-blue-900 font-medium"
              >
                <Plus className="w-4 h-4 mr-1" /> Log Activity
              </button>
            </div>
            <div className="p-6">
              {lead.activities?.length === 0 ? (
                <div className="text-center text-gray-500 py-4">No activities logged yet.</div>
              ) : (
                <div className="flow-root">
                  <ul className="-mb-8">
                    {lead.activities?.map((activity: any, activityIdx: number) => (
                      <li key={activity.id}>
                        <div className="relative pb-8">
                          {activityIdx !== lead.activities.length - 1 ? (
                            <span className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200" aria-hidden="true" />
                          ) : null}
                          <div className="relative flex space-x-3">
                            <div>
                              <span className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center ring-8 ring-white">
                                {activity.type === 'PHONE_CALL' ? <Phone className="w-4 h-4 text-blue-600" /> : 
                                 activity.type === 'VIRTUAL_MEETING' ? <MessageSquare className="w-4 h-4 text-blue-600" /> : 
                                 <Clock className="w-4 h-4 text-blue-600" />}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1 pt-1.5 flex justify-between space-x-4">
                              <div>
                                <p className="text-sm text-gray-900 font-medium">{activity.subject} <span className="text-gray-500 font-normal">({activity.type.replace('_', ' ')})</span></p>
                                <p className="text-sm text-gray-500 mt-1">{activity.description}</p>
                              </div>
                              <div className="text-right text-sm whitespace-nowrap text-gray-500">
                                <time dateTime={activity.date}>{new Date(activity.date).toLocaleString()}</time>
                                <p className="mt-1 text-xs">{activity.performedBy?.firstName}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* Log Activity Modal */}
      <Modal isOpen={showActivityModal} onClose={() => setShowActivityModal(false)} title="Log Follow-up Activity">
        <form onSubmit={handleActivitySubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Activity Type</label>
            <select
              value={activityData.type}
              onChange={e => setActivityData({...activityData, type: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            >
              <option value="PHONE_CALL">Phone Call</option>
              <option value="VIRTUAL_MEETING">Virtual Meeting</option>
              <option value="PHYSICAL_MEETING">Physical Meeting</option>
              <option value="EMAIL">Email</option>
              <option value="SITE_SURVEY">Site Survey</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Date & Time</label>
            <input
              type="datetime-local"
              required
              value={activityData.date}
              onChange={e => setActivityData({...activityData, date: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Subject</label>
            <input
              type="text"
              required
              placeholder="e.g. Discussed budget constraints"
              value={activityData.subject}
              onChange={e => setActivityData({...activityData, subject: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Description</label>
            <textarea
              rows={3}
              value={activityData.description}
              onChange={e => setActivityData({...activityData, description: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Outcome</label>
            <select
              value={activityData.outcome}
              onChange={e => setActivityData({...activityData, outcome: e.target.value})}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
            >
              <option value="POSITIVE">Positive</option>
              <option value="NEUTRAL">Neutral</option>
              <option value="NEGATIVE">Negative</option>
              <option value="RESCHEDULED">Rescheduled</option>
            </select>
          </div>
          <div className="pt-4 flex justify-end space-x-3">
            <button
              type="button"
              onClick={() => setShowActivityModal(false)}
              className="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
            >
              Log Activity
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
