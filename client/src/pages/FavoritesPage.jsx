import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { favoriteService } from '../services/favoriteService';
import ItemCard from '../components/listings/ItemCard';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

export default function FavoritesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    favoriteService
      .listFavorites()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  function handleFavoriteChange(itemId, isFavorite) {
    if (!isFavorite) {
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div>
        <Badge variant="lime">Ma sélection</Badge>
        <h1 className="font-display text-3xl font-extrabold text-reuse-black mt-1">
          Mes favoris ({items.length})
        </h1>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-reuse-gray">Chargement...</div>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-reuse-tile mx-auto flex items-center justify-center">
            <Heart className="w-6 h-6 text-reuse-heart" />
          </div>
          <h2 className="font-display text-lg font-bold">Aucun favori enregistré</h2>
          <p className="text-sm text-reuse-gray">
            Clique sur le cœur d’une annonce dans le Marketplace pour la retrouver ici.
          </p>
          <Link to="/marketplace" className="inline-block">
            <Button variant="primary">Explorer le Marketplace</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onFavoriteChange={handleFavoriteChange}
            />
          ))}
        </div>
      )}
    </div>
  );
}
