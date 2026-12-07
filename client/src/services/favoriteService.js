import api from './api';

export const favoriteService = {
  async listFavorites() {
    const { data } = await api.get('/favorites');
    return data.items;
  },

  async toggleFavorite(itemId) {
    const { data } = await api.post(`/favorites/${itemId}`);
    return data;
  },
};
