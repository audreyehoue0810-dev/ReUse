import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Pencil, Trash2, Eye, MapPin, PackageOpen, Ban, RotateCcw } from 'lucide-react';
import { itemService } from '../services/itemService';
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

export default function MyListingsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function fetchMyItems() {
    setLoading(true);
    try {
      const data = await itemService.getMyItems();
      setItems(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de charger tes annonces.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMyItems();
  }, []);

  async function handleStatusChange(itemId, nextStatus) {
    try {
      await itemService.updateStatus(itemId, nextStatus);
      setItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, status: nextStatus } : item))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Erreur lors du changement de statut.');
    }
  }

  async function handleDelete(itemId) {
    if (!window.confirm('Supprimer définitivement cette annonce ?')) return;
    try {
      await itemService.deleteItem(itemId);
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de supprimer cette annonce.');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="lime">Espace vendeur</Badge>
          <h1 className="font-display text-3xl font-extrabold text-reuse-black mt-1">
            Mes annonces ({items.length})
          </h1>
        </div>

        <Link to="/publish">
          <Button variant="primary">
            <PlusCircle className="w-4 h-4" />
            Publier une annonce
          </Button>
        </Link>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-reuse-gray">Chargement...</div>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-reuse-tile mx-auto flex items-center justify-center">
            <PackageOpen className="w-7 h-7 text-reuse-olive" />
          </div>
          <h2 className="font-display text-xl font-bold">Tu n’as encore publié aucun article</h2>
          <p className="text-sm text-reuse-gray max-w-md mx-auto">
            Publie ton premier objet en quelques secondes pour le vendre, le donner ou l’échanger.
          </p>
          <Link to="/publish" className="inline-block">
            <Button variant="lime">Créer ma première annonce</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {items.map((item) => (
            <Card key={item.id} className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
              <Link
                to={`/items/${item.id}`}
                className="w-full sm:w-36 h-44 sm:h-36 rounded-2xl overflow-hidden bg-reuse-tile shrink-0"
              >
                {item.primary_image ? (
                  <img
                    src={resolveMediaUrl(item.primary_image)}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-reuse-gray">
                    Sans photo
                  </div>
                )}
              </Link>

              <div className="flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={item.transaction_type === 'gift' ? 'gift' : 'lime'}>
                      {TRANSACTION_TYPE_LABELS[item.transaction_type]}
                    </Badge>
                    <span className="text-xs text-reuse-gray inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" />
                      {item.views_count} vues
                    </span>
                  </div>

                  <Link
                    to={`/items/${item.id}`}
                    className="font-display font-bold text-lg text-reuse-black hover:underline block line-clamp-1"
                  >
                    {item.title}
                  </Link>

                  <p className="font-bold text-sm text-reuse-olive">
                    {formatPrice(item.price, item.transaction_type)}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-reuse-gray">
                    <span>{item.category_name}</span>
                    <span>• {CONDITION_LABELS[item.item_condition]}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {item.city}
                    </span>
                  </div>
                </div>

                {/* Contrôle de disponibilité + actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-reuse-border">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={item.status}
                      onChange={(e) => handleStatusChange(item.id, e.target.value)}
                      aria-label="Disponibilité"
                      className="rounded-full border border-reuse-border bg-reuse-surface px-3 py-1.5 text-xs font-semibold text-reuse-black focus:outline-none focus:border-reuse-olive"
                    >
                      {Object.entries(STATUS_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>

                    {item.status !== 'archived' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleStatusChange(item.id, 'archived')}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Plus disponible
                      </Button>
                    ) : (
                      <Button
                        variant="lime"
                        size="sm"
                        onClick={() => handleStatusChange(item.id, 'available')}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Remettre disponible
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Link to={`/items/${item.id}/edit`}>
                      <Button variant="outline" size="sm">
                        <Pencil className="w-3.5 h-3.5" />
                        Modifier
                      </Button>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label="Supprimer l’annonce"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-red-200 text-red-600 bg-red-50/60 hover:bg-red-100 text-xs font-semibold transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Supprimer
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
