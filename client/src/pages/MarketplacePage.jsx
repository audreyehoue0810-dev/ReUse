import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, LayoutGrid, Map as MapIcon, LocateFixed, RotateCcw } from 'lucide-react';
import { itemService } from '../services/itemService';
import { useDebounce } from '../hooks/useDebounce';
import ItemCard from '../components/listings/ItemCard';
import MarketplaceMap from '../components/listings/MarketplaceMap';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function MarketplacePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'map'

  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    category: searchParams.get('category') || '',
    type: searchParams.get('type') || '',
    condition: searchParams.get('condition') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    city: searchParams.get('city') || '',
    sort: searchParams.get('sort') || 'newest',
  });

  const [userLocation, setUserLocation] = useState(null);
  const [radius, setRadius] = useState('25');

  const debouncedQ = useDebounce(filters.q, 350);
  const debouncedCity = useDebounce(filters.city, 350);

  useEffect(() => {
    itemService.listCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const params = {
      ...(debouncedQ ? { q: debouncedQ } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.condition ? { condition: filters.condition } : {}),
      ...(filters.minPrice !== '' ? { minPrice: filters.minPrice } : {}),
      ...(filters.maxPrice !== '' ? { maxPrice: filters.maxPrice } : {}),
      ...(debouncedCity ? { city: debouncedCity } : {}),
      sort: filters.sort || 'newest',
      limit: 80,
      ...(userLocation
        ? { lat: userLocation.lat, lng: userLocation.lng, radius }
        : {}),
    };

    // Synchronise les filtres principaux dans l'URL
    const nextUrlParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value && !(key === 'sort' && value === 'newest')) {
        nextUrlParams.set(key, value);
      }
    });
    setSearchParams(nextUrlParams, { replace: true });

    itemService
      .listItems(params)
      .then((data) => {
        if (active) setItems(data);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    debouncedQ,
    debouncedCity,
    filters.category,
    filters.type,
    filters.condition,
    filters.minPrice,
    filters.maxPrice,
    filters.sort,
    userLocation,
    radius,
    setSearchParams,
  ]);

  function handleActivateGPS() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setFilters((prev) => ({ ...prev, sort: 'distance' }));
      },
      () => {}
    );
  }

  function handleResetFilters() {
    setFilters({
      q: '',
      category: '',
      type: '',
      condition: '',
      minPrice: '',
      maxPrice: '',
      city: '',
      sort: 'newest',
    });
    setUserLocation(null);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* En-tête */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Badge variant="lime">Catalogue ReUse</Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-reuse-black">
            Marketplace
          </h1>
          <p className="text-sm text-reuse-gray">
            {items.length} article{items.length > 1 ? 's' : ''} disponible
            {items.length > 1 ? 's' : ''}
          </p>
        </div>

        {/* Bascule Grille / Carte */}
        <div className="inline-flex items-center p-1 rounded-full bg-white border border-reuse-border shadow-sm self-start">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
              viewMode === 'grid'
                ? 'bg-reuse-olive text-white'
                : 'text-reuse-gray hover:text-reuse-black'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Grille
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
              viewMode === 'map'
                ? 'bg-reuse-olive text-white'
                : 'text-reuse-gray hover:text-reuse-black'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Carte
          </button>
        </div>
      </div>

      {/* Barre de recherche et filtres */}
      <Card className="p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-reuse-gray absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Rechercher un article..."
              value={filters.q}
              onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
              className="w-full rounded-xl border border-reuse-border bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-reuse-black"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={filters.category}
              onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
              className="w-full rounded-xl border border-reuse-border bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-reuse-black"
            >
              <option value="">Toutes catégories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={filters.type}
              onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
              className="w-full rounded-xl border border-reuse-border bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-reuse-black"
            >
              <option value="">Tous types</option>
              <option value="sale">Vente</option>
              <option value="gift">Don gratuit</option>
              <option value="exchange">Échange</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={filters.sort}
              onChange={(e) => setFilters((p) => ({ ...p, sort: e.target.value }))}
              className="w-full rounded-xl border border-reuse-border bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-reuse-black"
            >
              <option value="newest">Plus récents</option>
              <option value="popular">Populaires</option>
              <option value="price_asc">Prix croissant</option>
              <option value="price_desc">Prix décroissant</option>
              {userLocation && <option value="distance">Plus proches</option>}
            </select>
          </div>
        </div>

        {/* Deuxième rangée de filtres avancés */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t border-reuse-border items-center">
          <select
            value={filters.condition}
            onChange={(e) => setFilters((p) => ({ ...p, condition: e.target.value }))}
            className="rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs font-medium focus:outline-none focus:border-reuse-black"
          >
            <option value="">Tous états</option>
            <option value="new">Neuf</option>
            <option value="like_new">Très bon état</option>
            <option value="good">Bon état</option>
            <option value="fair">État satisfaisant</option>
          </select>

          <input
            type="number"
            min="0"
            step="any"
            placeholder="Prix min (FCFA)"
            value={filters.minPrice}
            onChange={(e) => setFilters((p) => ({ ...p, minPrice: e.target.value }))}
            className="rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs focus:outline-none focus:border-reuse-black"
          />

          <input
            type="number"
            min="0"
            step="any"
            placeholder="Prix max (FCFA)"
            value={filters.maxPrice}
            onChange={(e) => setFilters((p) => ({ ...p, maxPrice: e.target.value }))}
            className="rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs focus:outline-none focus:border-reuse-black"
          />

          <input
            type="text"
            placeholder="Ville / Commune"
            value={filters.city}
            onChange={(e) => setFilters((p) => ({ ...p, city: e.target.value }))}
            className="rounded-xl border border-reuse-border bg-white px-3 py-2 text-xs focus:outline-none focus:border-reuse-black"
          />

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant={userLocation ? 'lime' : 'outline'}
              size="sm"
              className="w-full"
              onClick={handleActivateGPS}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {userLocation ? 'GPS actif' : 'Autour de moi'}
            </Button>
            {userLocation && (
              <select
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                className="rounded-xl border border-reuse-border bg-white px-2 py-2 text-xs"
              >
                <option value="5">5 km</option>
                <option value="10">10 km</option>
                <option value="25">25 km</option>
                <option value="50">50 km</option>
              </select>
            )}
          </div>

          <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
            <RotateCcw className="w-3.5 h-3.5" />
            Réinitialiser
          </Button>
        </div>
      </Card>

      {/* Résultats */}
      {loading ? (
        <div className="py-16 text-center text-sm text-reuse-gray">
          Recherche des annonces...
        </div>
      ) : viewMode === 'map' ? (
        <MarketplaceMap items={items} userLocation={userLocation} />
      ) : items.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <SlidersHorizontal className="w-8 h-8 text-reuse-olive mx-auto" />
          <h2 className="font-display text-lg font-bold">
            Aucun article ne correspond à ces critères
          </h2>
          <p className="text-sm text-reuse-gray">
            Essaie d’élargir les filtres ou de réinitialiser la recherche.
          </p>
          <Button variant="outline" size="sm" onClick={handleResetFilters}>
            Effacer les filtres
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
