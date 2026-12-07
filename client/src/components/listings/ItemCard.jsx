import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { favoriteService } from '../../services/favoriteService';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import {
  CONDITION_LABELS,
  TRANSACTION_TYPE_LABELS,
  formatPrice,
} from '../../utils/itemLabels';
import Badge from '../ui/Badge';

/**
 * Carte produit épurée inspirée du design éditorial ReUse (tuile #ECEDE7, cœur #E93D6B).
 */
export default function ItemCard({ item, onFavoriteChange }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [isFavorite, setIsFavorite] = useState(Boolean(item.is_favorite));
  const [toggling, setToggling] = useState(false);

  async function handleToggleFavorite(e) {
    e.preventDefault();
    e.stopPropagation();

    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    if (toggling) return;
    setToggling(true);
    try {
      const res = await favoriteService.toggleFavorite(item.id);
      setIsFavorite(res.is_favorite);
      if (onFavoriteChange) {
        onFavoriteChange(item.id, res.is_favorite);
      }
    } catch {
      // Silencieux en cas d'erreur réseau ponctuelle
    } finally {
      setToggling(false);
    }
  }

  const badgeVariant =
    item.transaction_type === 'gift'
      ? 'gift'
      : item.transaction_type === 'exchange'
        ? 'exchange'
        : 'lime';

  return (
    <Link
      to={`/items/${item.id}`}
      className="group h-full bg-white/95 border border-reuse-border rounded-3xl p-3.5 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover flex flex-col gap-3"
    >
      {/* Zone image façon tuile maquette */}
      <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-reuse-tile">
        {item.primary_image ? (
          <img
            src={resolveMediaUrl(item.primary_image)}
            alt={item.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-reuse-gray">
            Aucune photo
          </div>
        )}

        <div className="absolute top-2.5 left-2.5">
          <Badge variant={badgeVariant}>
            {TRANSACTION_TYPE_LABELS[item.transaction_type]}
          </Badge>
        </div>

        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow-sm transition-transform hover:scale-110"
        >
          <Heart
            className={`w-4 h-4 ${
              isFavorite ? 'text-reuse-heart fill-current' : 'text-reuse-black'
            }`}
          />
        </button>
      </div>

      {/* Infos article */}
      <div className="px-1 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display font-bold text-base text-reuse-black line-clamp-1">
              {item.title}
            </h3>
          </div>
          <p className="text-xs text-reuse-gray">
            {item.category_name} • {CONDITION_LABELS[item.item_condition]}
          </p>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="font-display font-extrabold text-base text-reuse-olive">
            {formatPrice(item.price, item.transaction_type)}
          </span>
          <span className="text-xs text-reuse-gray inline-flex items-center gap-1 max-w-[130px] truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-reuse-olive" />
            {item.city}
            {item.distance_km !== null && item.distance_km !== undefined
              ? ` (${item.distance_km} km)`
              : ''}
          </span>
        </div>
      </div>
    </Link>
  );
}
