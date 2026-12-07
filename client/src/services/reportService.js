import api from './api';

export const reportService = {
  async createReport(payload) {
    const { data } = await api.post('/reports', payload);
    return data;
  },
};
