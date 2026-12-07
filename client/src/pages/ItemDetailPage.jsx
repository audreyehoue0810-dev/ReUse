import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';
import {
  ArrowLeft,
  Heart,
  MapPin,
  Eye,
  Star,
  MessageSquare,
  ShoppingBag,
  Gift,
  Repeat,
  Pencil,
  Flag,
  Tag,
  CheckCircle2,
  Trash2,
  Ban,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { itemService } from '../services/itemService';
import { favoriteService } from '../services/favoriteService';
import { transactionService } from '../services/transactionService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import {
  CONDITION_LABELS,
  STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
  formatPrice,
} from '../utils/itemLabels';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ReportModal from '../components/ui/ReportModal';

export default function ItemDetailPage() {
  const { id } = useParams();
  const { user, isAuthenticated } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [item, setItem] = useState(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // État du panneau Transaction / Négociation
  const [showTxPanel, setShowTxPanel] = useState(false);
  const [txMode, setTxMode] = useState('buy'); // 'buy' | 'offer' | 'gift_request' | 'exchange'
  const [proposedPrice, setProposedPrice] = useState('');
  const [myItems, setMyItems] = useState([]);
  const [exchangeItemId, setExchangeItemId] = useState('');
  const [exchangeDescription, setExchangeDescription] = useState('');
  const [txMessage, setTxMessage] = useState('');
  const [txSubmitting, setTxSubmitting] = useState(false);
  const [txFeedback, setTxFeedback] = useState({ type: '', text: '' });
  const [existingTx, setExistingTx] = useState(null);
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const waitingTxIdRef = useRef(null);
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    itemService
      .getItemById(id)
      .then((data) => {
        if (!active) return;
        setItem(data);
        setActiveImageIdx(0);
        if (data.transaction_type === 'gift') setTxMode('gift_request');
        else if (data.transaction_type === 'exchange') setTxMode('exchange');
        else setTxMode('buy');
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Annonce introuvable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const syncTxStatus = useCallback(async () => {
    if (!isAuthenticated || !item?.id || user?.id === item.user_id) return;
    try {
      const { sent } = await transactionService.listMyTransactions();
      const match = (sent || []).find(
        (t) => t.item_id === item.id && ['pending', 'accepted', 'rejected'].includes(t.status)
      );
      setExistingTx(match || null);
      if (match?.proposed_price) {
        setProposedPrice((prev) => prev || String(match.proposed_price));
      }
      if (match?.status === 'accepted' && waitingTxIdRef.current === match.id) {
        waitingTxIdRef.current = null;
        setTxFeedback((prev) => ({
          ...prev,
          type: 'success',
          text: 'Offre acceptée par le vendeur ! Redirection vers la page de paiement pour finaliser...',
        }));
        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = setTimeout(() => {
          navigate(`/checkout/${match.id}`);
        }, 5000);
      }
    } catch {
      // Ignore erreur ponctuelle
    }
  }, [isAuthenticated, item?.id, item?.user_id, user?.id, navigate]);

  // Charge les articles disponibles et l'éventuelle négociation en cours de l'utilisateur
  useEffect(() => {
    if (!isAuthenticated || !item?.id) return;

    if (item.transaction_type === 'exchange') {
      itemService
        .getMyItems()
        .then((rows) => setMyItems(rows.filter((r) => r.status === 'available')))
        .catch(() => {});
    }

    if (user?.id !== item.user_id) {
      syncTxStatus();
    }
  }, [isAuthenticated, item?.id, item?.transaction_type, item?.user_id, user?.id, syncTxStatus]);

  // Surveille l'acceptation automatique sous 20s en temps réel (Socket.IO + polling de secours)
  useEffect(() => {
    if (!isAuthenticated || !item?.id || user?.id === item.user_id) return undefined;

    const handleTxUpdate = () => {
      syncTxStatus();
    };
    if (socket) {
      socket.on('transaction:updated', handleTxUpdate);
    }

    const pollInterval =
      existingTx?.status === 'pending' ? setInterval(syncTxStatus, 2000) : null;

    return () => {
      if (socket) socket.off('transaction:updated', handleTxUpdate);
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [isAuthenticated, item?.id, item?.user_id, user?.id, socket, existingTx?.status, syncTxStatus]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  async function handleToggleFavorite() {
    if (!isAuthenticated) {
      return navigate('/login');
    }
    try {
      const res = await favoriteService.toggleFavorite(item.id);
      setItem((prev) => ({ ...prev, is_favorite: res.is_favorite }));
    } catch {
      // Ignore erreur ponctuelle
    }
  }

  function handleOpenTxPanel(initialMode) {
    if (!isAuthenticated) {
      return navigate('/login');
    }
    setTxMode(initialMode);
    setTxFeedback({ type: '', text: '' });
    setShowTxPanel(true);
  }

  async function handleSubmitTransaction(e) {
    e.preventDefault();
    setTxFeedback({ type: '', text: '' });
    setTxSubmitting(true);

    try {
      const res = await transactionService.createTransaction({
        item_id: item.id,
        type: txMode,
        proposed_price: txMode === 'offer' ? Number(proposedPrice) : null,
        exchange_item_id: txMode === 'exchange' && exchangeItemId ? Number(exchangeItemId) : null,
        exchange_description: txMode === 'exchange' ? exchangeDescription : null,
        message: txMessage,
        source: 'item_page',
      });
      if (txMode === 'offer' || txMode === 'buy') {
        waitingTxIdRef.current = res.transactionId;
      }
      setTxFeedback({
        type: 'success',
        text: res.message,
        conversationId: res.conversationId || null,
      });
      setTxMessage('');
      if (txMode !== 'offer') {
        setProposedPrice('');
      }
      setExchangeDescription('');
      await syncTxStatus();
    } catch (err) {
      setTxFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible d’envoyer ta proposition.',
      });
    } finally {
      setTxSubmitting(false);
    }
  }

  async function handleOwnerStatusToggle(nextStatus) {
    if (ownerBusy || !item) return;
    setOwnerBusy(true);
    setTxFeedback({ type: '', text: '' });
    try {
      const res = await itemService.updateStatus(item.id, nextStatus);
      setItem((prev) => ({ ...prev, status: nextStatus }));
      setTxFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setTxFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de changer la disponibilité.',
      });
    } finally {
      setOwnerBusy(false);
    }
  }

  async function handleDeleteOwnItem() {
    if (ownerBusy || !item) return;
    if (!window.confirm('Supprimer définitivement cette annonce ?')) return;
    setOwnerBusy(true);
    try {
      await itemService.deleteItem(item.id);
      navigate('/my-listings');
    } catch (err) {
      setTxFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de supprimer cette annonce.',
      });
      setOwnerBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center text-sm text-reuse-gray">
        Chargement de l’article...
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <Card className="p-8 text-center space-y-4">
          <p className="text-sm text-red-600">{error || 'Article introuvable.'}</p>
          <Link to="/marketplace">
            <Button variant="outline">Retour au Marketplace</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const isOwner = Boolean(user && user.id === item.user_id);
  const images = item.images || [];
  const mainImage = images[activeImageIdx]?.image_url;
  const hasCoords = item.latitude !== null && item.longitude !== null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <Link
        to="/marketplace"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-reuse-gray hover:text-reuse-black"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour au Marketplace
      </Link>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Colonne gauche : Galerie + Description + Carte */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="p-4 space-y-3">
            <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-reuse-tile relative">
              {mainImage ? (
                <img
                  src={resolveMediaUrl(mainImage)}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-reuse-gray">
                  Aucune photo disponible
                </div>
              )}

              <button
                type="button"
                onClick={handleToggleFavorite}
                aria-label="Favori"
                className="absolute top-3 right-3 w-11 h-11 rounded-full bg-white/95 shadow-md flex items-center justify-center hover:scale-105 transition-transform"
              >
                <Heart
                  className={`w-5 h-5 ${
                    item.is_favorite ? 'text-reuse-heart fill-current' : 'text-reuse-black'
                  }`}
                />
              </button>
            </div>

            {images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-20 h-20 rounded-xl overflow-hidden shrink-0 border-2 transition-all ${
                      idx === activeImageIdx
                        ? 'border-reuse-olive scale-[0.98]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={resolveMediaUrl(img.image_url)}
                      alt={`Miniature ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-3">
            <h2 className="font-display text-lg font-bold">Description</h2>
            <p className="text-sm text-reuse-gray leading-relaxed whitespace-pre-line">
              {item.description}
            </p>
          </Card>

          {hasCoords && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold">Localisation de l’objet</h2>
                <span className="text-xs text-reuse-gray inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-reuse-olive" />
                  {item.city}
                </span>
              </div>
              <div className="h-56 w-full rounded-2xl overflow-hidden border border-reuse-border relative z-0">
                <MapContainer
                  center={[Number(item.latitude), Number(item.longitude)]}
                  zoom={13}
                  className="h-full w-full"
                >
                  <TileLayer
                    attribution="&copy; OpenStreetMap"
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[Number(item.latitude), Number(item.longitude)]} />
                </MapContainer>
              </div>
            </Card>
          )}
        </div>

        {/* Colonne droite : Prix, Négociation / Transaction, Messagerie & Vendeur */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={item.transaction_type === 'gift' ? 'gift' : 'lime'}>
                {TRANSACTION_TYPE_LABELS[item.transaction_type]}
              </Badge>
              <Badge variant="neutral">{CONDITION_LABELS[item.item_condition]}</Badge>
              <Badge variant={item.status === 'available' ? 'olive' : 'neutral'}>
                {STATUS_LABELS[item.status]}
              </Badge>
            </div>

            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-reuse-black">
                {item.title}
              </h1>
              <p className="font-display text-2xl font-extrabold text-reuse-olive">
                {formatPrice(item.price, item.transaction_type)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-reuse-gray py-2 border-y border-reuse-border">
              <span>{item.category_name}</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-reuse-olive" />
                {item.city}
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />
                {item.views_count} vues
              </span>
            </div>

            {isOwner ? (
              <div className="space-y-2.5">
                {txFeedback.text && (
                  <div
                    className={`p-3 rounded-xl text-xs border ${
                      txFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {txFeedback.text}
                  </div>
                )}

                <Link to={`/items/${item.id}/edit`} className="block">
                  <Button variant="primary" className="w-full">
                    <Pencil className="w-4 h-4" />
                    Modifier mon annonce
                  </Button>
                </Link>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link to="/transactions" className="block">
                    <Button variant="lime" className="w-full" size="sm">
                      Offres reçues
                    </Button>
                  </Link>
                  <Link to="/messages" className="block">
                    <Button variant="outline" className="w-full" size="sm">
                      Messages clients
                    </Button>
                  </Link>
                </div>

                {item.status !== 'archived' ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={ownerBusy}
                    onClick={() => handleOwnerStatusToggle('archived')}
                  >
                    <Ban className="w-4 h-4" />
                    Marquer article plus disponible
                  </Button>
                ) : (
                  <Button
                    variant="lime"
                    className="w-full"
                    disabled={ownerBusy}
                    onClick={() => handleOwnerStatusToggle('available')}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Remettre l’article disponible
                  </Button>
                )}

                <button
                  type="button"
                  disabled={ownerBusy}
                  onClick={handleDeleteOwnItem}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-red-200 bg-red-50/70 text-red-600 hover:bg-red-100 text-xs font-semibold transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Supprimer cette annonce
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                    {existingTx && (
                      <div className="p-3 rounded-2xl bg-reuse-lime/35 border border-reuse-olive/20 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-reuse-black">
                            Négociation en cours ({existingTx.status === 'accepted' ? 'Acceptée' : 'En attente'})
                          </p>
                          {existingTx.proposed_price !== null && (
                            <p className="text-reuse-olive font-bold">
                              Offre actuelle : {existingTx.proposed_price.toLocaleString('fr-FR')} FCFA
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {existingTx.status === 'accepted' && (
                            <Link to={`/checkout/${existingTx.id}`}>
                              <Button variant="lime" size="sm">
                                Acheter maintenant →
                              </Button>
                            </Link>
                          )}
                          <Link to="/transactions" className="font-semibold underline text-reuse-black">
                            Voir dans Négociations
                          </Link>
                        </div>
                      </div>
                    )}

                    {item.status === 'available' ? (
                      item.transaction_type === 'sale' ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          <Button
                            variant="primary"
                            onClick={() => handleOpenTxPanel('buy')}
                          >
                            <ShoppingBag className="w-4 h-4" />
                            Acheter
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => handleOpenTxPanel('offer')}
                          >
                            <Tag className="w-4 h-4" />
                            {existingTx?.type === 'offer' && existingTx?.status === 'pending'
                              ? 'Modifier l’offre'
                              : 'Négocier'}
                          </Button>
                        </div>
                      ) : item.transaction_type === 'gift' ? (
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full"
                      onClick={() => handleOpenTxPanel('gift_request')}
                    >
                      <Gift className="w-4 h-4" />
                      Demander gratuitement
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full"
                      onClick={() => handleOpenTxPanel('exchange')}
                    >
                      <Repeat className="w-4 h-4" />
                      Proposer un échange
                    </Button>
                  )
                ) : (
                  <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 text-center">
                    {item.status === 'archived' || item.status === 'completed'
                      ? 'Article plus disponible.'
                      : `Cet article est actuellement ${STATUS_LABELS[item.status].toLowerCase()}.`}
                  </div>
                )}

                {/* Panneau interactif de proposition / négociation */}
                {showTxPanel && (
                  <form
                    onSubmit={handleSubmitTransaction}
                    className="p-4 rounded-2xl bg-reuse-surface border border-reuse-border space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-display font-bold text-sm">
                        {txMode === 'buy' && 'Confirmer l’achat'}
                        {txMode === 'offer' && 'Faire une offre de prix'}
                        {txMode === 'gift_request' && 'Demander ce don'}
                        {txMode === 'exchange' && 'Proposer un échange'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowTxPanel(false)}
                        className="text-xs text-reuse-gray hover:text-reuse-black"
                      >
                        Fermer
                      </button>
                    </div>

                    {txFeedback.text && (
                      <div
                        className={`p-3 rounded-xl text-xs space-y-1 border ${
                          txFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        <p className="font-medium flex items-center gap-1.5">
                          {txFeedback.type === 'success' && <CheckCircle2 className="w-4 h-4" />}
                          {txFeedback.text}
                        </p>
                        {txFeedback.type === 'success' && (
                          <div className="flex flex-wrap gap-3 pt-1">
                            <Link
                              to={
                                txFeedback.conversationId
                                  ? `/messages?conversationId=${txFeedback.conversationId}`
                                  : `/messages?itemId=${item.id}&recipientId=${item.user_id}`
                              }
                              className="underline font-semibold inline-block text-reuse-olive"
                            >
                              Voir la réponse en Messagerie →
                            </Link>
                            <Link to="/transactions" className="underline font-semibold inline-block">
                              Suivre dans Négociations →
                            </Link>
                          </div>
                        )}
                      </div>
                    )}

                    {txMode === 'buy' && (
                      <p className="text-xs text-reuse-gray">
                        Montant :{' '}
                        <strong className="text-reuse-black">
                          {formatPrice(item.price, item.transaction_type)}
                        </strong>
                      </p>
                    )}

                    {txMode === 'offer' && (
                      <Input
                        label="Ton prix proposé (FCFA)"
                        type="number"
                        min="0.01"
                        step="any"
                        placeholder={`Ex : ${Math.max(500, Math.round(item.price * 0.85))}`}
                        value={proposedPrice}
                        onChange={(e) => setProposedPrice(e.target.value)}
                        required
                      />
                    )}

                    {txMode === 'exchange' && (
                      <div className="space-y-3">
                        {myItems.length > 0 && (
                          <div className="flex flex-col gap-1">
                            <label className="text-xs font-medium text-reuse-black">
                              Choisir l’un de tes articles (optionnel)
                            </label>
                            <select
                              value={exchangeItemId}
                              onChange={(e) => setExchangeItemId(e.target.value)}
                              className="w-full rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs"
                            >
                              <option value="">-- Aucun article sélectionné --</option>
                              {myItems.map((mine) => (
                                <option key={mine.id} value={mine.id}>
                                  {mine.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className="flex flex-col gap-1">
                          <label className="text-xs font-medium text-reuse-black">
                            Décris l’objet proposé en échange
                          </label>
                          <input
                            type="text"
                            placeholder="Ex : Chaise ergonomique en très bon état..."
                            value={exchangeDescription}
                            onChange={(e) => setExchangeDescription(e.target.value)}
                            className="w-full rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    <textarea
                      rows={2}
                      placeholder="Ajoute un petit mot pour le vendeur (disponibilités, lieu de rencontre...)"
                      value={txMessage}
                      onChange={(e) => setTxMessage(e.target.value)}
                      className="w-full rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs focus:outline-none focus:border-reuse-black"
                    />

                    <Button type="submit" variant="lime" className="w-full" disabled={txSubmitting}>
                      {txSubmitting ? 'Envoi en cours...' : 'Envoyer la proposition'}
                    </Button>
                  </form>
                )}

                <Button
                  variant="lime"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    if (!isAuthenticated) return navigate('/login');
                    navigate(`/messages?itemId=${item.id}&recipientId=${item.user_id}`);
                  }}
                >
                  <MessageSquare className="w-4 h-4" />
                  Contacter le vendeur
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) return navigate('/login');
                    setReportOpen(true);
                  }}
                  className="w-full pt-1 inline-flex items-center justify-center gap-1.5 text-xs text-reuse-gray hover:text-red-600"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Signaler cette annonce
                </button>
              </div>
            )}
          </Card>

          {/* Carte vendeur */}
          <Card className="p-5">
            <Link to={`/users/${item.user_id}`} className="flex items-center justify-between gap-3 group">
              <div className="flex items-center gap-3.5">
                {item.seller_avatar ? (
                  <img
                    src={resolveMediaUrl(item.seller_avatar)}
                    alt={item.seller_name}
                    className="w-12 h-12 rounded-full object-cover border border-reuse-border shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-reuse-olive text-reuse-lime flex items-center justify-center font-display font-bold text-lg shrink-0">
                    {(item.seller_name || 'U')[0].toUpperCase()}
                  </div>
                )}

                <div>
                  <p className="font-display font-bold text-sm text-reuse-black group-hover:underline">
                    {item.seller_name}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-reuse-gray">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                      {item.seller_reviews_count > 0
                        ? `${item.seller_rating} (${item.seller_reviews_count} avis)`
                        : 'Nouveau membre'}
                    </span>
                    {item.seller_city && <span>• {item.seller_city}</span>}
                  </div>
                </div>
              </div>

              <span className="text-xs font-semibold text-reuse-olive">Voir profil →</span>
            </Link>
          </Card>
        </div>
      </div>

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="item"
        targetId={item.id}
        targetLabel={item.title}
      />
    </div>
  );
}
