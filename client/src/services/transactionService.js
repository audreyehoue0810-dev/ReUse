import api from './api';

export const transactionService = {
  async listMyTransactions() {
    const { data } = await api.get('/transactions');
    return data;
  },

  async createTransaction(payload) {
    const { data } = await api.post('/transactions', payload);
    return data;
  },

  async respond(transactionId, decision) {
    const { data } = await api.patch(`/transactions/${transactionId}/respond`, {
      decision,
    });
    return data;
  },

  async complete(transactionId) {
    const { data } = await api.patch(`/transactions/${transactionId}/complete`);
    return data;
  },

  async cancel(transactionId) {
    const { data } = await api.patch(`/transactions/${transactionId}/cancel`);
    return data;
  },

  async createReview(payload) {
    const { data } = await api.post('/reviews', payload);
    return data;
  },
};
