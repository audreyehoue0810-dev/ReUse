export const TRANSACTION_TYPE_LABELS = {
  sale: 'Vente',
  gift: 'Don gratuit',
  exchange: 'Échange',
};

export const CONDITION_LABELS = {
  new: 'Neuf',
  like_new: 'Très bon état',
  good: 'Bon état',
  fair: 'État satisfaisant',
};

export const STATUS_LABELS = {
  available: 'Disponible',
  reserved: 'Réservé',
  completed: 'Terminé',
  archived: 'Article plus disponible',
};

export function formatPrice(price, transactionType) {
  if (transactionType === 'gift') return 'Gratuit';
  if (transactionType === 'exchange') return 'Échange';
  const num = Number(price || 0);
  return `${num.toLocaleString('fr-FR')} FCFA`;
}
