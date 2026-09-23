import api from './api';

export interface AdvanceSalary {
  id: string;
  tenantId: string;
  employeeId: string;
  amount: string;
  emiAmount?: string | null;
  reason?: string | null;
  requestedMonth?: string | null;
  workflowStatus: 'DRAFT' | 'SUBMITTED' | 'RM_APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED';
  
  managerApprovedAmount?: string | null;
  managerEmiAmount?: string | null;
  managerRemark?: string | null;
  managerStatus?: string | null;

  hrApprovedAmount?: string | null;
  hrEmiAmount?: string | null;
  hrRemark?: string | null;
  hrManagerStatus?: string | null;

  approvedAmount?: string | null;
  finalEmiAmount?: string | null;
  recoveredAmount: string;

  isSettled: boolean;
  settledAt?: string | null;
  createdAt: string;
  updatedAt: string;

  employee?: {
    user: {
      name: string;
      avatar?: string | null;
    }
  };
}

export const advanceService = {
  getAdvances: async (params?: { companyId?: string; officeId?: string; month?: string }) => {
    const response = await api.get('/advances', { params });
    return response.data?.success ? (response.data.data as AdvanceSalary[]) : (response.data as AdvanceSalary[]);
  },

  requestAdvance: async (data: { amount: string; emiAmount?: string; reason?: string; requestedMonth?: string; employeeId?: string }) => {
    const response = await api.post('/advances', data);
    return response.data?.success ? response.data.data : response.data;
  },

  managerReview: async (id: string, data: { status: 'APPROVED' | 'REJECTED'; approvedAmount: string; emiAmount: string; remark: string }) => {
    const response = await api.put(`/advances/${id}/stage1`, data);
    return response.data?.success ? response.data.data : response.data;
  },

  hrReview: async (id: string, data: { status: 'APPROVED' | 'REJECTED'; approvedAmount: string; emiAmount: string; remark: string }) => {
    const response = await api.put(`/advances/${id}/stage2`, data);
    return response.data?.success ? response.data.data : response.data;
  },

  settleAdvance: async (id: string) => {
    const response = await api.put(`/advances/${id}/settle`);
    return response.data?.success ? response.data.data : response.data;
  },

  deleteAdvance: async (id: string) => {
    const response = await api.delete(`/advances/${id}`);
    return response.data?.success ? response.data.data : response.data;
  }
};
