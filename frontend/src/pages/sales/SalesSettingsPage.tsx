import React, { useState, useEffect } from 'react';
import api from '../../lib/api';

export default function SalesSettingsPage() {
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const response = await api.get('/sales/config');
      setConfig(response.data);
    } catch (error) {
      console.error('Error fetching sales config:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Sales Settings</h1>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">
          Save Changes
        </button>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900 mb-4">General Settings</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700">Quotation Prefix</label>
              <input 
                type="text" 
                defaultValue={config?.quotationPrefix || 'QTN'}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm" 
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Next Quotation Number</label>
              <input 
                type="number" 
                defaultValue={config?.nextQuotationNumber || 1}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm" 
              />
            </div>
          </div>
        </div>

        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Pipeline Stages</h2>
          <div className="space-y-4">
            {config?.pipelineStages?.map((stage: any) => (
              <div key={stage.id} className="flex items-center space-x-4">
                <input 
                  type="text" 
                  defaultValue={stage.name}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm" 
                />
                <input 
                  type="color" 
                  defaultValue={stage.colorCode}
                  className="h-9 w-12 rounded-md border border-gray-300 p-1" 
                />
                <button className="text-red-600 hover:text-red-900 text-sm font-medium">Remove</button>
              </div>
            ))}
            <button className="text-blue-600 hover:text-blue-900 text-sm font-medium">+ Add Stage</button>
          </div>
        </div>
      </div>
    </div>
  );
}
