import api from './api';

export const authService = {
  async register(payload) {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },

  async login(payload) {
    const { data } = await api.post('/auth/login', payload);
    return data;
  },

  async getMe() {
    const { data } = await api.get('/auth/me');
    return data;
  },

  async forgotPassword(email) {
    const { data } = await api.post('/auth/forgot-password', { email });
    return data;
  },

  async resetPassword(payload) {
    const { data } = await api.post('/auth/reset-password', payload);
    return data;
  },

  async getPublicProfile(userId) {
    const { data } = await api.get(`/users/${userId}`);
    return data;
  },

  async updateProfile(payload) {
    const { data } = await api.put('/users/me', payload);
    return data;
  },

  async updateAvatar(file) {
    const formData = new FormData();
    formData.append('avatar', file);
    const { data } = await api.put('/users/me/avatar', formData);
    return data;
  },

  async deleteAvatar() {
    const { data } = await api.delete('/users/me/avatar');
    return data;
  },

  async changePassword(payload) {
    const { data } = await api.put('/users/me/password', payload);
    return data;
  },
};
