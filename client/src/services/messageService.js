import api from './api';

export const messageService = {
  async listConversations() {
    const { data } = await api.get('/messages/conversations');
    return data.conversations;
  },

  async startOrGetConversation({ recipientId, itemId = null }) {
    const { data } = await api.post('/messages/conversations', {
      recipientId,
      itemId,
    });
    return data.conversationId;
  },

  async getConversationData(conversationId) {
    const { data } = await api.get(`/messages/conversations/${conversationId}`);
    return {
      messages: data.messages || [],
      activeTransaction: data.activeTransaction || null,
    };
  },

  async getMessages(conversationId) {
    const { data } = await api.get(`/messages/conversations/${conversationId}`);
    return data.messages;
  },

  async sendMessage(conversationId, payload) {
    const isString = typeof payload === 'string';
    const content = isString ? payload : payload?.content || '';
    const image = isString ? null : payload?.image || null;
    const assistantEnabled = isString ? true : payload?.assistantEnabled !== false;

    if (image) {
      const formData = new FormData();
      if (content) formData.append('content', content);
      formData.append('assistant_enabled', String(assistantEnabled));
      formData.append('image', image);
      const { data } = await api.post(`/messages/conversations/${conversationId}`, formData);
      return data;
    }

    const { data } = await api.post(`/messages/conversations/${conversationId}`, {
      content,
      assistant_enabled: assistantEnabled,
    });
    return data;
  },

  async deleteMessage(conversationId, messageId) {
    const { data } = await api.delete(
      `/messages/conversations/${conversationId}/messages/${messageId}`
    );
    return data;
  },

  async deleteConversation(conversationId) {
    const { data } = await api.delete(`/messages/conversations/${conversationId}`);
    return data;
  },
};
