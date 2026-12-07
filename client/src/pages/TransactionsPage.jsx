import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X, Star, ArrowRightLeft, CheckCircle2, Ban, MessageSquare, PackageX, ShoppingBag } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { transactionService } from '../services/transactionService';
import { itemService } from '../services/itemService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

const TX_TYPE_LABELS = {
  buy: 'Achat direct',
  offer: 'Offre de prix',
  gift_request: 'Demande de don',
  exchange: 'Proposition d’échange',
};

const TX_STATUS_LABELS = {
  pending: 'En attente',
  accepted: 'Acceptée',
  rejected: 'Refusée',
  completed: 'Terminée',
  cancelled: 'Annulée',
};

export default function TransactionsPage() {
  const { socket } = useSocket();
  const [tab, setTab] = useState('received'); // 'received' | 'sent'
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  // Formulaire d'évaluation en ligne
  const [reviewingTxId, setReviewingTxId] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const loadTransactions = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const data = await transactionService.listMyTransactions();
      setReceived(data.received || []);
      setSent(data.sent || []);
    } catch {
      // Ignore erreur
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTransactions(true);
  }, [loadTransactions]);

  const hasPendingSent = sent.some((t) => t.status === 'pending');

  useEffect(() => {
    const onTxUpdated = () => {
      loadTransactions(false);
    };
    if (socket) {
      socket.on('transaction:updated', onTxUpdated);
    }
    const timer = hasPendingSent ? setInterval(() => loadTransactions(false), 3000) : null;
    return () => {
      if (socket) socket.off('transaction:updated', onTxUpdated);
      if (timer) clearInterval(timer);
    };
  }, [socket, hasPendingSent, loadTransactions]);

  async function handleRespond(id, decision) {
    try {
      const res = await transactionService.respond(id, decision);
      setFeedback(res.message);
      await loadTransactions();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleComplete(id) {
    try {
      const res = await transactionService.complete(id);
      setFeedback(res.message);
      await loadTransactions();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleCancel(id) {
    try {
      const res = await transactionService.cancel(id);
      setFeedback(res.message);
      await loadTransactions();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleMarkItemUnavailable(itemId) {
    if (!window.confirm('Marquer cet article comme plus disponible ? Les demandes ouvertes seront informées.')) {
      return;
    }
    try {
      const res = await itemService.updateStatus(itemId, 'archived');
      setFeedback(res.message);
      await loadTransactions();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Impossible de mettre l’article indisponible.');
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    try {
      const res = await transactionService.createReview({
        transaction_id: reviewingTxId,
        rating,
        comment,
      });
      setFeedback(res.message);
      setReviewingTxId(null);
      setComment('');
      await loadTransactions();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Impossible d’enregistrer l’avis.');
    }
  }

  const list = tab === 'received' ? received : sent;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <Badge variant="lime">Négociations &amp; Échanges</Badge>
          <h1 className="font-display text-3xl font-extrabold text-reuse-black mt-1">
            Mes transactions
          </h1>
        </div>

        <div className="inline-flex p-1 rounded-full bg-white border border-reuse-border shadow-sm self-start">
          <button
            type="button"
            onClick={() => setTab('received')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
              tab === 'received' ? 'bg-reuse-olive text-white' : 'text-reuse-gray'
            }`}
          >
            Demandes reçues ({received.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('sent')}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
              tab === 'sent' ? 'bg-reuse-olive text-white' : 'text-reuse-gray'
            }`}
          >
            Demandes envoyées ({sent.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-reuse-lime/40 border border-reuse-olive/20 text-xs font-semibold text-reuse-black">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-reuse-gray">Chargement...</div>
      ) : list.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <ArrowRightLeft className="w-8 h-8 text-reuse-olive mx-auto" />
          <h2 className="font-display text-lg font-bold">
            {tab === 'received'
              ? 'Aucune proposition reçue pour le moment'
              : 'Tu n’as encore envoyé aucune demande'}
          </h2>
          <p className="text-sm text-reuse-gray">
            Explore le Marketplace pour acheter, négocier un prix, demander un don ou proposer un échange.
          </p>
          <Link to="/marketplace" className="inline-block">
            <Button variant="primary" size="sm">
              Explorer le Marketplace
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((tx) => {
            const partnerName = tab === 'received' ? tx.buyer_name : tx.seller_name;
            return (
              <Card key={tx.id} className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <Link
                      to={`/items/${tx.item_id}`}
                      className="w-20 h-20 rounded-2xl bg-reuse-tile overflow-hidden shrink-0"
                    >
                      {tx.item_image && (
                        <img
                          src={resolveMediaUrl(tx.item_image)}
                          alt={tx.item_title}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </Link>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="lime">{TX_TYPE_LABELS[tx.type]}</Badge>
                        <Badge
                          variant={
                            tx.status === 'accepted' || tx.status === 'completed'
                              ? 'olive'
                              : 'neutral'
                          }
                        >
                          {TX_STATUS_LABELS[tx.status]}
                        </Badge>
                      </div>

                      <Link
                        to={`/items/${tx.item_id}`}
                        className="font-display font-bold text-base text-reuse-black hover:underline block"
                      >
                        {tx.item_title}
                      </Link>

                      <p className="text-xs text-reuse-gray">
                        {tab === 'received' ? 'Demandé par' : 'Vendeur'} :{' '}
                        <strong className="text-reuse-black">{partnerName}</strong>
                        {tx.proposed_price !== null && (
                          <span>
                            {' '}
                            • Montant proposé :{' '}
                            <strong className="text-reuse-olive">
                              {tx.proposed_price.toLocaleString('fr-FR')} FCFA
                            </strong>
                          </span>
                        )}
                      </p>

                      {tx.type === 'exchange' && (
                        <p className="text-xs text-reuse-black bg-reuse-surface px-3 py-1 rounded-xl inline-block">
                          Échange proposé :{' '}
                          {tx.exchange_item_title || tx.exchange_description}
                        </p>
                      )}

                      {tx.message && (
                        <p className="text-xs text-reuse-gray italic">« {tx.message} »</p>
                      )}
                    </div>
                  </div>

                  {/* Actions selon le rôle et le statut */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={`/messages?itemId=${tx.item_id}&recipientId=${
                        tab === 'received' ? tx.buyer_id : tx.seller_id
                      }`}
                    >
                      <Button variant="outline" size="sm">
                        <MessageSquare className="w-4 h-4" />
                        {tab === 'received' ? 'Discuter avec le client' : 'Discuter avec le vendeur'}
                      </Button>
                    </Link>

                    {tab === 'received' && tx.status === 'pending' && (
                      <>
                        <Button
                          variant="lime"
                          size="sm"
                          onClick={() => handleRespond(tx.id, 'accepted')}
                        >
                          <Check className="w-4 h-4" />
                          Accepter
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRespond(tx.id, 'rejected')}
                        >
                          <X className="w-4 h-4" />
                          Refuser
                        </Button>
                      </>
                    )}

                    {tab === 'received' && ['pending', 'accepted'].includes(tx.status) &&
                      tx.item_status !== 'archived' && tx.item_status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleMarkItemUnavailable(tx.item_id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors"
                        >
                          <PackageX className="w-3.5 h-3.5" />
                          Article plus disponible
                        </button>
                      )}

                    {tab === 'sent' && tx.status === 'pending' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCancel(tx.id)}
                      >
                        <Ban className="w-4 h-4" />
                        Annuler
                      </Button>
                    )}

                    {tab === 'sent' && tx.status === 'accepted' && (
                      <Link to={`/checkout/${tx.id}`}>
                        <Button variant="lime" size="sm">
                          <ShoppingBag className="w-4 h-4" />
                          Acheter l’article
                        </Button>
                      </Link>
                    )}

                    {tx.status === 'accepted' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleComplete(tx.id)}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Confirmer la remise
                      </Button>
                    )}

                    {tx.status === 'completed' && !tx.has_reviewed && (
                      <Button
                        variant="lime"
                        size="sm"
                        onClick={() => {
                          setReviewingTxId(tx.id);
                          setRating(5);
                        }}
                      >
                        <Star className="w-4 h-4" />
                        Laisser un avis
                      </Button>
                    )}
                  </div>
                </div>

                {/* Formulaire d'avis inline */}
                {reviewingTxId === tx.id && (
                  <form
                    onSubmit={handleSubmitReview}
                    className="p-4 rounded-2xl bg-reuse-surface border border-reuse-border space-y-3"
                  >
                    <p className="font-semibold text-xs">
                      Évaluer ton échange avec {partnerName}
                    </p>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className={`p-1.5 rounded-lg ${
                            star <= rating ? 'text-amber-500' : 'text-reuse-gray/40'
                          }`}
                        >
                          <Star className="w-5 h-5 fill-current" />
                        </button>
                      ))}
                      <span className="text-xs font-semibold">{rating} / 5</span>
                    </div>
                    <input
                      type="text"
                      placeholder="Commentaire (ponctualité, état conforme...)"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      className="w-full rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button type="submit" variant="primary" size="sm">
                        Publier l’avis
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReviewingTxId(null)}
                      >
                        Annuler
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
