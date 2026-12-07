import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Send,
  MessageSquare,
  ExternalLink,
  Tag,
  ArrowRightLeft,
  ImagePlus,
  X,
  Bot,
  Check,
  CheckCircle2,
  Repeat,
  Gift,
  Trash2,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { messageService } from '../services/messageService';
import { transactionService } from '../services/transactionService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { formatPrice } from '../utils/itemLabels';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

const TX_STATUS_LABELS = {
  pending: 'Offre en attente',
  accepted: 'Offre acceptée',
  rejected: 'Offre refusée',
  completed: 'Remise terminée',
  cancelled: 'Annulée',
};

export default function MessagesPage() {
  const { user } = useAuth();
  const { socket, refreshUnreadCounts } = useSocket();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [activeTransaction, setActiveTransaction] = useState(null);
  const [text, setText] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [assistantEnabled, setAssistantEnabled] = useState(true);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  // Négociation directe depuis la conversation
  const [showOfferBox, setShowOfferBox] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerFeedback, setOfferFeedback] = useState('');
  const [offerSubmitting, setOfferSubmitting] = useState(false);

  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const activeConvIdRef = useRef(null);
  const prevTxStatusRef = useRef(undefined);
  const redirectTimerRef = useRef(null);
  const startedKeyRef = useRef('');

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  const refreshActiveThread = useCallback(
    async (convId) => {
      if (!convId) return;
      try {
        const data = await messageService.getConversationData(convId);
        if (activeConvIdRef.current !== convId) return;
        setMessages(data.messages);
        setActiveTransaction(data.activeTransaction);

        const nextStatus = data.activeTransaction?.status || null;
        const prevStatus = prevTxStatusRef.current;
        prevTxStatusRef.current = nextStatus;

        // Si l'offre vient tout juste de passer à "accepted" pendant la discussion en cours,
        // redirige automatiquement l'acheteur vers la page d'achat
        if (
          prevStatus !== undefined &&
          prevStatus !== 'accepted' &&
          nextStatus === 'accepted' &&
          data.activeTransaction?.buyer_id === user?.id
        ) {
          setOfferFeedback('Offre acceptée ! Redirection vers la page de paiement pour finaliser...');
          if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
          redirectTimerRef.current = setTimeout(() => {
            navigate(`/checkout/${data.activeTransaction.id}`);
          }, 5000);
        }
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            const last = data.messages[data.messages.length - 1];
            return {
              ...c,
              unread_count: 0,
              last_message: last
                ? last.content || (last.image_url ? 'Photo envoyée' : c.last_message)
                : c.last_message,
            };
          })
        );
        refreshUnreadCounts();
      } catch {
        // Ignore
      }
    },
    [refreshUnreadCounts, navigate, user?.id]
  );

  useEffect(() => {
    let active = true;
    const recipientId = searchParams.get('recipientId');
    const itemId = searchParams.get('itemId');
    const convIdParam = searchParams.get('conversationId');

    async function init() {
      setLoadingConvs(true);
      try {
        let targetConvId = convIdParam ? Number(convIdParam) : null;

        if (recipientId && Number(recipientId) !== user?.id) {
          const startKey = `${user?.id || ''}:${recipientId}:${itemId || ''}`;
          if (startedKeyRef.current !== startKey) {
            startedKeyRef.current = startKey;
            targetConvId = await messageService.startOrGetConversation({
              recipientId: Number(recipientId),
              itemId: itemId ? Number(itemId) : null,
            });
            setSearchParams({ conversationId: String(targetConvId) }, { replace: true });
          }
        }

        const list = await messageService.listConversations();
        if (!active) return;
        setConversations(list);

        if (targetConvId) {
          setActiveConvId(targetConvId);
        } else if (list.length > 0) {
          setActiveConvId(list[0].id);
        }
      } catch {
        // Ignore
      } finally {
        if (active) setLoadingConvs(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [searchParams, setSearchParams, user?.id]);

  useEffect(() => {
    if (!activeConvId) return;
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    prevTxStatusRef.current = undefined;
    setMessages([]);
    setActiveTransaction(null);
    setShowOfferBox(false);
    setOfferFeedback('');
    setSendError('');

    refreshActiveThread(activeConvId);

    if (socket) {
      socket.emit('conversation:join', activeConvId);
      const handleNewMessage = (msg) => {
        if (msg.conversation_id !== activeConvId) return;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConvId
              ? { ...c, last_message: msg.content || (msg.image_url ? 'Photo envoyée' : '') }
              : c
          )
        );
        if (msg.is_assistant) {
          refreshActiveThread(activeConvId);
        }
      };
      socket.on('message:new', handleNewMessage);

      const handleDeletedMessage = ({ conversationId, messageId }) => {
        if (conversationId !== activeConvId) return;
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      };
      socket.on('message:deleted', handleDeletedMessage);

      const handleTxUpdated = ({ conversationId }) => {
        if (conversationId !== activeConvId) return;
        refreshActiveThread(activeConvId);
      };
      socket.on('transaction:updated', handleTxUpdated);

      return () => {
        socket.emit('conversation:leave', activeConvId);
        socket.off('message:new', handleNewMessage);
        socket.off('message:deleted', handleDeletedMessage);
        socket.off('transaction:updated', handleTxUpdated);
      };
    }
  }, [activeConvId, socket, refreshActiveThread]);

  const awaitingValidationFromChat = messages.some(
    (m) => m.is_assistant && /veuillez patienter/i.test(m.content || '')
  );

  useEffect(() => {
    if (!activeConvId) return;
    const isPendingBuyerTx =
      activeTransaction?.status === 'pending' && activeTransaction?.buyer_id === user?.id;
    const isChatNegotiationConcluding =
      (!activeTransaction || activeTransaction?.status === 'pending') &&
      awaitingValidationFromChat;
    if (!isPendingBuyerTx && !isChatNegotiationConcluding) {
      return;
    }
    const interval = setInterval(() => {
      refreshActiveThread(activeConvId);
    }, 2000);
    return () => clearInterval(interval);
  }, [
    activeConvId,
    activeTransaction,
    awaitingValidationFromChat,
    user?.id,
    refreshActiveThread,
  ]);

  useEffect(() => {
    const box = messagesContainerRef.current;
    if (box) {
      box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  function handleSelectImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setSendError('La photo ne doit pas dépasser 3 Mo.');
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
    setSendError('');
  }

  function clearSelectedImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setSelectedImage(null);
    setImagePreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function scheduleAssistantSync(convId) {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      refreshActiveThread(convId);
    }, 1500);
  }

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if ((!trimmed && !selectedImage) || !activeConvId || sending) return;

    setSending(true);
    setSendError('');
    try {
      const res = await messageService.sendMessage(activeConvId, {
        content: trimmed,
        image: selectedImage,
        assistantEnabled,
      });
      const created = res.message;
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? { ...c, last_message: created.content || 'Photo envoyée' }
            : c
        )
      );
      setText('');
      clearSelectedImage();
      if (res.assistantWillReply) {
        scheduleAssistantSync(activeConvId);
      }
    } catch (err) {
      setSendError(err.response?.data?.message || 'Impossible d’envoyer le message.');
    } finally {
      setSending(false);
    }
  }

  async function handleSendOfferFromChat(e) {
    e.preventDefault();
    if (!activeConv?.item_id || !offerAmount || offerSubmitting) return;
    setOfferFeedback('');
    setOfferSubmitting(true);
    try {
      const txRes = await transactionService.createTransaction({
        item_id: activeConv.item_id,
        type: 'offer',
        proposed_price: Number(offerAmount),
        message: 'Offre proposée depuis la messagerie.',
        source: 'item_page',
      });
      setOfferAmount('');
      setShowOfferBox(false);
      setOfferFeedback(
        txRes.message ||
          'Offre envoyée (en attente) : le vendeur va accepter dans quelques secondes...'
      );
      await refreshActiveThread(activeConvId);
      scheduleAssistantSync(activeConvId);
    } catch (err) {
      setOfferFeedback(err.response?.data?.message || 'Impossible d’envoyer cette offre.');
    } finally {
      setOfferSubmitting(false);
    }
  }

  async function handleQuickTxRespond(decision) {
    if (!activeTransaction?.id) return;
    setOfferFeedback('');
    try {
      const res = await transactionService.respond(activeTransaction.id, decision);
      setOfferFeedback(res.message);
      await refreshActiveThread(activeConvId);
    } catch (err) {
      setOfferFeedback(err.response?.data?.message || 'Action impossible.');
    }
  }

  async function handleDeleteMessage(messageId) {
    if (!activeConvId) return;
    try {
      await messageService.deleteMessage(activeConvId, messageId);
      setMessages((prev) => {
        const remaining = prev.filter((m) => m.id !== messageId);
        const last = remaining[remaining.length - 1];
        setConversations((convs) =>
          convs.map((c) =>
            c.id === activeConvId
              ? {
                  ...c,
                  last_message: last
                    ? last.content || (last.image_url ? 'Photo envoyée' : '')
                    : '',
                }
              : c
          )
        );
        return remaining;
      });
    } catch (err) {
      setSendError(err.response?.data?.message || 'Impossible de supprimer ce message.');
    }
  }

  async function handleDeleteConversation() {
    if (!activeConvId) return;
    if (!window.confirm('Supprimer toute cette conversation ?')) return;
    try {
      await messageService.deleteConversation(activeConvId);
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== activeConvId);
        setActiveConvId(remaining.length > 0 ? remaining[0].id : null);
        return remaining;
      });
      setMessages([]);
      setActiveTransaction(null);
      refreshUnreadCounts();
    } catch (err) {
      setSendError(err.response?.data?.message || 'Impossible de supprimer cette conversation.');
    }
  }

  const activeConv = conversations.find((c) => c.id === activeConvId);
  const isUserItemOwner = Boolean(
    activeConv?.item_owner_id && user?.id && activeConv.item_owner_id === user.id
  );
  const isBuyerForConvItem = Boolean(
    activeConv?.item_id && (!activeConv.item_owner_id || activeConv.item_owner_id !== user?.id)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-extrabold text-reuse-black">
            Messagerie &amp; Négociations
          </h1>
          <Badge variant="lime">Temps réel Socket.IO • Assistant vendeur</Badge>
        </div>

        <Link to="/transactions">
          <Button variant="outline" size="sm">
            <ArrowRightLeft className="w-4 h-4" />
            Voir mes négociations
          </Button>
        </Link>
      </div>

      <Card className="overflow-hidden grid grid-cols-1 md:grid-cols-12 md:h-[440px]">
        {/* Colonne gauche : Conversations */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-reuse-border bg-reuse-surface/60 flex flex-col max-h-[210px] md:max-h-none md:h-full overflow-hidden">
          <div className="p-4 border-b border-reuse-border font-display font-bold text-sm">
            Conversations ({conversations.length})
          </div>

          {loadingConvs ? (
            <div className="p-6 text-center text-xs text-reuse-gray">Chargement...</div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-xs text-reuse-gray">
              <MessageSquare className="w-7 h-7 mx-auto text-reuse-olive/60" />
              <p>Aucune conversation pour le moment.</p>
              <p>
                Ouvre une annonce sur le Marketplace et clique sur{' '}
                <strong>« Contacter le vendeur »</strong>.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-reuse-border overflow-y-auto flex-1">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`w-full text-left p-4 flex items-center gap-3 transition-colors ${
                      isSelected ? 'bg-white' : 'hover:bg-white/70'
                    }`}
                  >
                    {conv.partner_avatar ? (
                      <div className="inline-flex items-center justify-center rounded-2xl overflow-hidden bg-reuse-surface border border-reuse-border shrink-0">
                        <img
                          src={resolveMediaUrl(conv.partner_avatar)}
                          alt={conv.partner_name}
                          className="block w-auto h-auto max-w-[48px] max-h-[48px] object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-reuse-olive text-reuse-lime flex items-center justify-center font-bold shrink-0">
                        {(conv.partner_name || 'U')[0].toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-reuse-black truncate">
                          {conv.partner_name}
                        </p>
                        {conv.unread_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-reuse-lime text-reuse-black text-[10px] font-bold">
                            {conv.unread_count}
                          </span>
                        )}
                      </div>
                      {conv.item_title && (
                        <p className="text-[11px] font-medium text-reuse-olive truncate">
                          {conv.item_title}
                        </p>
                      )}
                      <p className="text-xs text-reuse-gray truncate">
                        {conv.last_message || 'Nouvelle conversation'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Colonne droite : Fil de discussion */}
        <section className="md:col-span-8 flex flex-col bg-white h-[400px] md:h-full overflow-hidden">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-sm text-reuse-gray space-y-2">
              <MessageSquare className="w-10 h-10 text-reuse-olive/40" />
              <p>Sélectionne une conversation pour afficher les messages.</p>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-reuse-border flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-reuse-olive text-reuse-lime flex items-center justify-center font-bold shrink-0 overflow-hidden">
                    {activeConv.partner_avatar ? (
                      <img
                        src={resolveMediaUrl(activeConv.partner_avatar)}
                        alt={activeConv.partner_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (activeConv.partner_name || 'U')[0].toUpperCase()
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display font-bold text-base text-reuse-black">
                        {activeConv.partner_name}
                      </p>
                    {isBuyerForConvItem && (
                      <button
                        type="button"
                        onClick={() => setAssistantEnabled((v) => !v)}
                        title="Activer ou désactiver la réponse automatique de l’assistant vendeur"
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                          assistantEnabled
                            ? 'bg-reuse-lime/60 border-reuse-olive/20 text-reuse-black'
                            : 'bg-reuse-surface border-reuse-border text-reuse-gray'
                        }`}
                      >
                        <Bot className="w-3 h-3" />
                        Assistant vendeur : {assistantEnabled ? 'Actif' : 'Pause'}
                      </button>
                    )}
                  </div>
                  {activeConv.item_title && (
                    <p className="text-xs text-reuse-gray">
                      À propos de :{' '}
                      <strong className="text-reuse-black">{activeConv.item_title}</strong>
                      {activeConv.item_type && (
                        <span> ({formatPrice(activeConv.item_price, activeConv.item_type)})</span>
                      )}
                    </p>
                  )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isBuyerForConvItem && activeConv.item_type === 'sale' && (
                    <Button
                      variant="lime"
                      size="sm"
                      onClick={() => setShowOfferBox((v) => !v)}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      {activeTransaction?.type === 'offer' && activeTransaction?.status === 'pending'
                        ? 'Modifier mon offre'
                        : 'Négocier le prix'}
                    </Button>
                  )}
                  {isBuyerForConvItem && activeConv.item_type === 'exchange' && (
                    <Link to={`/items/${activeConv.item_id}`}>
                      <Button variant="lime" size="sm">
                        <Repeat className="w-3.5 h-3.5" />
                        Proposer un échange
                      </Button>
                    </Link>
                  )}
                  {isBuyerForConvItem && activeConv.item_type === 'gift' && (
                    <Link to={`/items/${activeConv.item_id}`}>
                      <Button variant="lime" size="sm">
                        <Gift className="w-3.5 h-3.5" />
                        Demander ce don
                      </Button>
                    </Link>
                  )}
                  {activeConv.item_id && (
                    <Link to={`/items/${activeConv.item_id}`}>
                      <Button variant="outline" size="sm">
                        Voir l’annonce
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleDeleteConversation}
                    title="Supprimer cette conversation"
                    aria-label="Supprimer cette conversation"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 bg-red-50/60 text-red-600 hover:bg-red-100 text-xs font-semibold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer
                  </button>
                </div>
              </div>

              {/* Bandeau d'état de négociation en direct dans le chat */}
              {activeTransaction && (
                <div className="px-4 py-2.5 bg-reuse-surface border-b border-reuse-border flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        activeTransaction.status === 'accepted' || activeTransaction.status === 'completed'
                          ? 'lime'
                          : 'neutral'
                      }
                    >
                      {TX_STATUS_LABELS[activeTransaction.status] || activeTransaction.status}
                    </Badge>
                    {activeTransaction.proposed_price !== null && (
                      <span className="font-semibold text-reuse-black">
                        Offre : {activeTransaction.proposed_price.toLocaleString('fr-FR')} FCFA
                      </span>
                    )}
                    {activeTransaction.exchange_description && (
                      <span className="text-reuse-gray">
                        ({activeTransaction.exchange_description})
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isBuyerForConvItem && activeTransaction.status === 'accepted' && (
                      <Link to={`/checkout/${activeTransaction.id}`}>
                        <Button variant="lime" size="sm">
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Acheter l’article (
                          {Number(
                            activeTransaction.proposed_price ?? activeConv.item_price ?? 0
                          ).toLocaleString('fr-FR')}{' '}
                          FCFA)
                        </Button>
                      </Link>
                    )}
                    {isUserItemOwner && activeTransaction.status === 'pending' && (
                      <>
                        <Button
                          variant="lime"
                          size="sm"
                          onClick={() => handleQuickTxRespond('accepted')}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accepter
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleQuickTxRespond('rejected')}
                        >
                          <X className="w-3.5 h-3.5" />
                          Refuser
                        </Button>
                      </>
                    )}
                    <Link to="/transactions" className="font-semibold text-reuse-olive hover:underline">
                      Gérer dans Négociations →
                    </Link>
                  </div>
                </div>
              )}

              {/* Panneau de négociation directe dans le chat */}
              {showOfferBox && (
                <form
                  onSubmit={handleSendOfferFromChat}
                  className="px-4 py-3 bg-reuse-surface border-b border-reuse-border flex flex-wrap items-center gap-2.5"
                >
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    placeholder={`Montant proposé (prix affiché : ${Number(
                      activeConv.item_price || 0
                    ).toLocaleString('fr-FR')} FCFA)`}
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(e.target.value)}
                    required
                    className="flex-1 min-w-[210px] rounded-full border border-reuse-border bg-white px-4 py-2 text-xs focus:outline-none focus:border-reuse-olive"
                  />
                  <Button type="submit" variant="primary" size="sm" disabled={offerSubmitting}>
                    {offerSubmitting ? 'Envoi...' : 'Envoyer l’offre'}
                  </Button>
                </form>
              )}

              {offerFeedback && (
                <div className="px-4 py-2 bg-reuse-lime/40 text-xs font-medium text-reuse-black border-b border-reuse-border flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-reuse-olive shrink-0" />
                  <span>{offerFeedback}</span>
                </div>
              )}

              {/* Historique messages (scroll interne uniquement, sans bouger la page) */}
              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 p-4 space-y-2.5 overflow-y-auto bg-reuse-surface/35"
              >
                {messages.length === 0 ? (
                  <p className="text-center text-xs text-reuse-gray py-6">
                    Démarre la discussion ci-dessous pour poser une question, envoyer une photo ou négocier le prix.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === user?.id && !msg.is_assistant;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm space-y-2 shadow-sm ${
                            isMine
                              ? 'bg-reuse-olive text-white rounded-br-sm'
                              : msg.is_assistant
                              ? 'bg-reuse-canvas border border-reuse-olive/25 text-reuse-black rounded-bl-sm'
                              : 'bg-white border border-reuse-border text-reuse-black rounded-bl-sm'
                          }`}
                        >
                          {msg.is_assistant && (
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-reuse-lime/70 text-[10px] font-bold text-reuse-black">
                              <Bot className="w-3 h-3" />
                              Assistant vendeur • Réponse automatique
                            </div>
                          )}

                          {msg.image_url && (
                            <a
                              href={resolveMediaUrl(msg.image_url)}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-xl overflow-hidden bg-black/5"
                            >
                              <img
                                src={resolveMediaUrl(msg.image_url)}
                                alt="Pièce jointe"
                                className="max-h-56 w-auto rounded-xl object-cover"
                              />
                            </a>
                          )}

                          {msg.content && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.content}
                            </p>
                          )}

                          <div
                            className={`flex items-center gap-2 pt-0.5 ${
                              isMine ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <p
                              className={`text-[10px] ${
                                isMine ? 'text-white/70' : 'text-reuse-gray'
                              }`}
                            >
                              {new Date(msg.created_at).toLocaleTimeString('fr-FR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                            {isMine && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                title="Supprimer ce message"
                                aria-label="Supprimer ce message"
                                className="p-1 rounded-full text-white/65 hover:text-white hover:bg-white/15 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Aperçu image sélectionnée avant envoi */}
              {imagePreview && (
                <div className="px-4 py-2 border-t border-reuse-border bg-reuse-surface flex items-center gap-3">
                  <img
                    src={imagePreview}
                    alt="Aperçu"
                    className="w-12 h-12 rounded-xl object-cover border border-reuse-border"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-reuse-black truncate">
                      {selectedImage?.name}
                    </p>
                    <p className="text-[11px] text-reuse-gray">Photo prête à être envoyée</p>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedImage}
                    aria-label="Retirer la photo"
                    className="p-1.5 rounded-full hover:bg-white text-reuse-gray hover:text-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {sendError && (
                <div className="px-4 py-2 bg-red-50 text-xs text-red-700 border-t border-red-200">
                  {sendError}
                </div>
              )}

              {/* Zone d'envoi texte + photo */}
              <form
                onSubmit={handleSend}
                className="p-3.5 border-t border-reuse-border flex items-center gap-2 bg-white"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleSelectImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Joindre une photo (JPG, PNG, WebP — max 3 Mo)"
                  aria-label="Joindre une photo"
                  className="p-2.5 rounded-full border border-reuse-border bg-reuse-surface text-reuse-olive hover:bg-reuse-lime/40 transition-colors shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  placeholder="Écris ton message ou propose un prix..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="flex-1 rounded-full border border-reuse-border bg-reuse-surface px-4 py-2.5 text-sm focus:outline-none focus:border-reuse-olive"
                />
                <Button
                  type="submit"
                  variant="lime"
                  disabled={sending || (!text.trim() && !selectedImage)}
                >
                  <Send className="w-4 h-4" />
                  Envoyer
                </Button>
              </form>
            </>
          )}
        </section>
      </Card>
    </div>
  );
}
