import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { transactionService } from '../services/transactionService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

export default function CheckoutPage() {
  const { transactionId } = useParams();
  const navigate = useNavigate();

  const [tx, setTx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash_hand'); // 'cash_hand' | 'mobile_money'
  const [meetingPlace, setMeetingPlace] = useState('Abidjan, remise en main propre');
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    transactionService
      .listMyTransactions()
      .then(({ sent, received }) => {
        if (!active) return;
        const all = [...(sent || []), ...(received || [])];
        const found = all.find((t) => String(t.id) === String(transactionId));
        if (!found) {
          setError('Négociation introuvable.');
          return;
        }
        setTx(found);
        if (found.status === 'completed') {
          setCompleted(true);
        }
      })
      .catch(() => {
        if (active) setError('Impossible de charger les détails de l’achat.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [transactionId]);

  async function handleConfirmPurchase(e) {
    e.preventDefault();
    if (!tx || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await transactionService.complete(tx.id);
      setCompleted(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de finaliser cet achat.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-reuse-gray">
        Préparation de votre commande...
      </div>
    );
  }

  if (error && !tx) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <Card className="p-8 text-center space-y-4">
          <p className="text-sm text-red-600">{error}</p>
          <Link to="/transactions">
            <Button variant="primary">Retour aux négociations</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const agreedPrice =
    tx.proposed_price !== null && tx.proposed_price !== undefined
      ? tx.proposed_price
      : tx.item_price;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <Link
        to="/transactions"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-reuse-gray hover:text-reuse-black"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour aux négociations
      </Link>

      {completed ? (
        <Card className="p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-reuse-lime mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-reuse-black" />
          </div>
          <Badge variant="lime">Achat confirmé</Badge>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-reuse-black">
            Félicitations ! Ton achat est validé
          </h1>
          <p className="text-sm text-reuse-gray max-w-lg mx-auto">
            L’article <strong>« {tx.item_title} »</strong> a été réservé/acheté au prix convenu de{' '}
            <strong className="text-reuse-olive">
              {Number(agreedPrice || 0).toLocaleString('fr-FR')} FCFA
            </strong>
            . Tu peux maintenant laisser un avis au vendeur ({tx.seller_name}).
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button variant="primary" onClick={() => navigate('/transactions')}>
              Suivre et laisser un avis
            </Button>
            <Link to="/marketplace">
              <Button variant="outline">Continuer sur le Marketplace</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid md:grid-cols-12 gap-6 items-start">
          {/* Colonne gauche : Détails paiement & remise */}
          <Card className="md:col-span-7 p-6 space-y-5">
            <div>
              <Badge variant="lime">
                <Sparkles className="w-3.5 h-3.5" />
                Négociation acceptée
              </Badge>
              <h1 className="font-display text-2xl font-extrabold text-reuse-black mt-2">
                Finaliser l’achat de l’article
              </h1>
              <p className="text-xs text-reuse-gray mt-1">
                Le vendeur <strong>{tx.seller_name}</strong> a accepté votre proposition. Confirmez
                votre mode de règlement pour valider l’achat.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleConfirmPurchase} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-reuse-black uppercase tracking-wide">
                  Mode de règlement souhaité
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash_hand')}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      paymentMethod === 'cash_hand'
                        ? 'border-reuse-olive bg-reuse-lime/25'
                        : 'border-reuse-border bg-white'
                    }`}
                  >
                    <Wallet className="w-5 h-5 text-reuse-olive shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-xs text-reuse-black">Espèces sur place</p>
                      <p className="text-[11px] text-reuse-gray">
                        Paiement après vérification de l’objet
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('mobile_money')}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      paymentMethod === 'mobile_money'
                        ? 'border-reuse-olive bg-reuse-lime/25'
                        : 'border-reuse-border bg-white'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 text-reuse-olive shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-xs text-reuse-black">
                        Wave / Orange Money
                      </p>
                      <p className="text-[11px] text-reuse-gray">
                        Transfert instantané lors de la remise
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-reuse-black uppercase tracking-wide">
                  Point de rencontre / précision
                </label>
                <div className="relative flex items-center">
                  <MapPin className="w-4 h-4 text-reuse-olive ml-3.5 absolute" />
                  <input
                    type="text"
                    value={meetingPlace}
                    onChange={(e) => setMeetingPlace(e.target.value)}
                    required
                    className="w-full rounded-2xl border border-reuse-border bg-reuse-surface pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-reuse-olive"
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-reuse-surface border border-reuse-border flex items-center gap-2.5 text-xs text-reuse-gray">
                <ShieldCheck className="w-4 h-4 text-reuse-olive shrink-0" />
                <span>
                  En confirmant, l’article est réservé à ton nom au tarif accepté de{' '}
                  <strong className="text-reuse-black">
                    {Number(agreedPrice || 0).toLocaleString('fr-FR')} FCFA
                  </strong>
                  .
                </span>
              </div>

              <Button
                type="submit"
                variant="lime"
                size="lg"
                className="w-full"
                disabled={submitting || tx.status !== 'accepted'}
              >
                <ShoppingBag className="w-4 h-4" />
                {submitting
                  ? 'Confirmation en cours...'
                  : `Confirmer l’achat (${Number(agreedPrice || 0).toLocaleString('fr-FR')} FCFA)`}
              </Button>
            </form>
          </Card>

          {/* Colonne droite : Récapitulatif de l'article */}
          <Card className="md:col-span-5 p-5 space-y-4">
            <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-reuse-tile">
              {tx.item_image ? (
                <img
                  src={resolveMediaUrl(tx.item_image)}
                  alt={tx.item_title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-reuse-gray">
                  Sans photo
                </div>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs text-reuse-gray">Vendeur : {tx.seller_name}</p>
              <h2 className="font-display font-bold text-lg text-reuse-black">{tx.item_title}</h2>
            </div>

            <div className="pt-3 border-t border-reuse-border space-y-1.5 text-sm">
              {tx.proposed_price !== null && tx.proposed_price !== tx.item_price && (
                <div className="flex justify-between text-xs text-reuse-gray">
                  <span>Prix initial</span>
                  <span className="line-through">
                    {Number(tx.item_price || 0).toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              )}
              <div className="flex justify-between items-baseline">
                <span className="font-semibold text-reuse-black">Total convenu</span>
                <span className="font-display text-xl font-extrabold text-reuse-olive">
                  {Number(agreedPrice || 0).toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
