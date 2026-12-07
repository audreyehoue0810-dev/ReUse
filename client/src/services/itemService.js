import api from './api';

export const itemService = {
  async listCategories() {
    const { data } = await api.get('/categories');
    return data.categories;
  },

  async listItems(params = {}) {
    const { data } = await api.get('/items', { params });
    return data.items;
  },

  async getMyItems() {
    const { data } = await api.get('/items/my');
    return data.items;
  },

  async getItemById(id) {
    const { data } = await api.get(`/items/${id}`);
    return data.item;
  },

  async createItem(formData) {
    const { data } = await api.post('/items', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async updateItem(id, formData) {
    const { data } = await api.put(`/items/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async updateStatus(id, status) {
    const { data } = await api.patch(`/items/${id}/status`, { status });
    return data;
  },

  async deleteItem(id) {
    const { data } = await api.delete(`/items/${id}`);
    return data;
  },
};
