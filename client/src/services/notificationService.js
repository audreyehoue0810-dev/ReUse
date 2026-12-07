import api from './api';

export const notificationService = {
  async listNotifications() {
    const { data } = await api.get('/notifications');
    return data;
  },

  async markAsRead(id) {
    const { data } = await api.patch(`/notifications/${id}/read`);
    return data;
  },

  async markAllAsRead() {
    const { data } = await api.patch('/notifications/read-all');
    return data;
  },
};
