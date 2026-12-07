import api from './api';

export const adminService = {
  async getStats() {
    const { data } = await api.get('/admin/stats');
    return data.stats;
  },

  async listUsers() {
    const { data } = await api.get('/admin/users');
    return data.users;
  },

  async toggleUserActive(userId) {
    const { data } = await api.patch(`/admin/users/${userId}/status`);
    return data;
  },

  async listItems() {
    const { data } = await api.get('/admin/items');
    return data.items;
  },

  async deleteItem(itemId) {
    const { data } = await api.delete(`/admin/items/${itemId}`);
    return data;
  },

  async createCategory(payload) {
    const { data } = await api.post('/admin/categories', payload);
    return data.category;
  },

  async deleteCategory(categoryId) {
    const { data } = await api.delete(`/admin/categories/${categoryId}`);
    return data;
  },

  async listReports() {
    const { data } = await api.get('/admin/reports');
    return data.reports;
  },

  async handleReport(reportId, status, action = 'none') {
    const { data } = await api.patch(`/admin/reports/${reportId}`, { status, action });
    return data;
  },
};
