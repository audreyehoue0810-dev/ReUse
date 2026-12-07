import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles,
  Repeat,
  Gift,
  ShoppingBag,
  ShieldCheck,
  MapPin,
  Heart,
  Search,
  TrendingUp,
  Clock,
  Laptop,
  Monitor,
  Shirt,
  Armchair,
  BookOpen,
  Bike,
  Plug,
  Watch,
  Sparkles as SparklesIcon,
  Baby,
  Package,
} from 'lucide-react';
import { itemService } from '../services/itemService';
import { getCategoryImageUrl } from '../utils/categoryImages';
import ItemCard from '../components/listings/ItemCard';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';

const CATEGORY_ICONS = {
  Laptop,
  Monitor,
  Shirt,
  Armchair,
  BookOpen,
  Bike,
  Plug,
  Watch,
  Sparkles: SparklesIcon,
  Baby,
  Package,
};

export default function HomePage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [categories, setCategories] = useState([]);
  const [recentItems, setRecentItems] = useState([]);
  const [popularItems, setPopularItems] = useState([]);
  const [saleItems, setSaleItems] = useState([]);
  const [giftItems, setGiftItems] = useState([]);
  const [exchangeItems, setExchangeItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(true);

  useEffect(() => {
    let active = true;

    Promise.all([
      itemService.listCategories().catch(() => []),
      itemService.listItems({ sort: 'newest', limit: 4 }).catch(() => []),
      itemService.listItems({ sort: 'popular', limit: 4 }).catch(() => []),
      itemService.listItems({ type: 'sale', limit: 4 }).catch(() => []),
      itemService.listItems({ type: 'gift', limit: 4 }).catch(() => []),
      itemService.listItems({ type: 'exchange', limit: 4 }).catch(() => []),
    ])
      .then(([cats, recent, popular, sales, gifts, exchanges]) => {
        if (!active) return;
        setCategories(cats);
        setRecentItems(recent);
        setPopularItems(popular);
        setSaleItems(sales);
        setGiftItems(gifts);
        setExchangeItems(exchanges);
      })
      .finally(() => {
        if (active) setLoadingItems(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleQuickSearch(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/marketplace?q=${encodeURIComponent(q)}` : '/marketplace');
  }

  const circulationModes = [
    {
      key: 'sale',
      title: 'Vente directe & Négociation',
      subtitle: 'Des articles à prix juste ou négociables',
      icon: ShoppingBag,
      iconBg: 'bg-reuse-olive text-reuse-lime',
      link: '/marketplace?type=sale',
      cta: 'Voir toutes les ventes',
      items: saleItems,
    },
    {
      key: 'gift',
      title: 'Dons gratuits',
      subtitle: 'Offerts gratuitement par la communauté',
      icon: Gift,
      iconBg: 'bg-reuse-lime text-reuse-black',
      link: '/marketplace?type=gift',
      cta: 'Voir tous les dons',
      items: giftItems,
    },
    {
      key: 'exchange',
      title: 'Échanges d’objets',
      subtitle: 'Troquez directement vos articles inutilisés',
      icon: Repeat,
      iconBg: 'bg-reuse-olive text-reuse-lime',
      link: '/marketplace?type=exchange',
      cta: 'Voir tous les échanges',
      items: exchangeItems,
    },
  ];

  return (
    <div className="space-y-16 pb-10">
      {/* Hero Section Editorial Olive & Lime */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 lg:pt-14">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge variant="lime">
              <Sparkles className="w-3.5 h-3.5" />
              Économie circulaire • Seconde main locale
            </Badge>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] text-reuse-black">
              Donnez une{' '}
              <span className="bg-reuse-lime px-3 py-0.5 rounded-2xl inline-block">
                seconde vie
              </span>{' '}
              à vos objets.
            </h1>

            <p className="text-base sm:text-lg text-reuse-gray max-w-2xl leading-relaxed">
              Vendez à prix juste, donnez gratuitement ou échangez près de chez vous.
              ReUse connecte les particuliers dans une marketplace claire, locale et sécurisée.
            </p>

            {/* Barre de recherche rapide */}
            <form
              onSubmit={handleQuickSearch}
              className="flex flex-col sm:flex-row gap-2.5 max-w-xl bg-white p-2 rounded-3xl sm:rounded-full border border-reuse-border shadow-card"
            >
              <div className="relative flex-1 flex items-center">
                <Search className="w-4 h-4 text-reuse-gray ml-4 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un vélo, un téléphone, un livre..."
                  className="w-full bg-transparent px-3 py-2 text-sm text-reuse-black placeholder:text-reuse-gray/70 focus:outline-none"
                />
              </div>
              <Button type="submit" variant="primary" size="md">
                Rechercher
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          </div>

          {/* Carte Vitrine Modes de réutilisation */}
          <div className="lg:col-span-5">
            <Card className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-3xl font-display font-extrabold text-reuse-black">3</span>
                  <p className="text-xs font-medium text-reuse-gray">Modes de circulation</p>
                </div>
                <Link to="/publish">
                  <Button variant="lime" size="sm">
                    Publier un objet
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Link
                  to="/marketplace?type=sale"
                  className="rounded-2xl bg-reuse-tile p-4 space-y-3 relative hover:ring-2 hover:ring-reuse-olive/20 transition-all"
                >
                  <span className="absolute top-3 right-3 text-reuse-heart">
                    <Heart className="w-4 h-4 fill-current" />
                  </span>
                  <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-sm">
                    <ShoppingBag className="w-5 h-5 text-reuse-olive" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-reuse-black">Vente directe</p>
                    <p className="text-xs text-reuse-gray">Ou offre de prix</p>
                  </div>
                </Link>

                <Link
                  to="/marketplace?type=gift"
                  className="rounded-2xl bg-reuse-tile p-4 space-y-3 relative hover:ring-2 hover:ring-reuse-olive/20 transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-reuse-lime flex items-center justify-center shadow-sm">
                    <Gift className="w-5 h-5 text-reuse-black" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-reuse-black">Don gratuit</p>
                    <p className="text-xs text-reuse-gray">0 FCFA • Entraide</p>
                  </div>
                </Link>
              </div>

              <Link
                to="/marketplace?type=exchange"
                className="rounded-2xl bg-reuse-surface border border-reuse-border p-4 flex items-center justify-between gap-3 hover:border-reuse-olive transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-reuse-olive text-reuse-lime flex items-center justify-center">
                    <Repeat className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-reuse-black">Échange d’objets</p>
                    <p className="text-xs text-reuse-gray">Troc local entre membres</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-reuse-olive" />
              </Link>
            </Card>
          </div>
        </div>
      </section>

      {/* Catégories rapides */}
      {categories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-reuse-black">
              Parcourir par catégorie
            </h2>
            <Link
              to="/marketplace"
              className="text-xs font-semibold text-reuse-olive hover:underline inline-flex items-center gap-1"
            >
              Tout voir <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
            {categories.map((cat) => {
              const catImg = getCategoryImageUrl(cat.slug);
              const CatIcon = CATEGORY_ICONS[cat.icon_name] || Package;
              return (
                <Link
                  key={cat.id}
                  to={`/marketplace?category=${cat.slug}`}
                  className="group rounded-3xl bg-white border border-reuse-border p-3 shadow-card hover:-translate-y-1 hover:shadow-card-hover transition-all flex flex-col gap-2.5"
                >
                  <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-reuse-tile flex items-center justify-center">
                    {catImg ? (
                      <img
                        src={catImg}
                        alt={cat.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <CatIcon className="w-9 h-9 text-reuse-olive/75 transition-transform duration-300 group-hover:scale-110" />
                    )}
                  </div>
                  <div className="px-0.5 space-y-0.5">
                    <p className="font-display font-bold text-xs sm:text-sm text-reuse-black line-clamp-1">
                      {cat.name}
                    </p>
                    <p className="text-[11px] text-reuse-gray">
                      {cat.items_count} annonce{cat.items_count > 1 ? 's' : ''}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Articles par mode de circulation (Ventes, Dons, Échanges) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {circulationModes.map((mode) => {
          if (mode.items.length === 0) return null;
          const Icon = mode.icon;
          return (
            <div key={mode.key} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${mode.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-reuse-black">
                      {mode.title}
                    </h2>
                    <p className="text-xs text-reuse-gray">{mode.subtitle}</p>
                  </div>
                </div>
                <Link to={mode.link}>
                  <Button variant="outline" size="sm">
                    {mode.cta}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {mode.items.map((item) => (
                  <ItemCard key={item.id} item={item} />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Annonces récentes */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-reuse-lime flex items-center justify-center">
              <Clock className="w-4 h-4 text-reuse-black" />
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-reuse-black">
              Récemment publiés
            </h2>
          </div>
          <Link to="/marketplace?sort=newest">
            <Button variant="outline" size="sm">
              Voir plus
            </Button>
          </Link>
        </div>

        {loadingItems ? (
          <div className="py-10 text-center text-sm text-reuse-gray">
            Chargement des annonces...
          </div>
        ) : recentItems.length === 0 ? (
          <Card className="p-8 text-center space-y-3">
            <p className="font-semibold text-reuse-black">
              Aucune annonce publiée pour le moment.
            </p>
            <p className="text-sm text-reuse-gray">
              Sois la première personne à publier un article sur ReUse !
            </p>
            <Link to="/publish" className="inline-block">
              <Button variant="lime" size="sm">
                Publier un article
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentItems.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Annonces populaires */}
      {popularItems.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-reuse-olive flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-reuse-lime" />
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-reuse-black">
                Annonces populaires
              </h2>
            </div>
            <Link to="/marketplace?sort=popular">
              <Button variant="outline" size="sm">
                Explorer
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {popularItems.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Piliers de confiance */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card hoverable className="p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-reuse-lime flex items-center justify-center">
              <MapPin className="w-5 h-5 text-reuse-black" />
            </div>
            <h3 className="font-display text-lg font-bold">Proximité locale</h3>
            <p className="text-sm text-reuse-gray leading-relaxed">
              Repérez facilement les annonces autour de vous sur carte interactive OpenStreetMap.
            </p>
          </Card>

          <Card hoverable className="p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-reuse-olive flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-reuse-lime" />
            </div>
            <h3 className="font-display text-lg font-bold">Confiance &amp; Modération</h3>
            <p className="text-sm text-reuse-gray leading-relaxed">
              Avis vérifiés après transaction, remise encadrée, signalements et modération.
            </p>
          </Card>

          <Card hoverable className="p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-reuse-lime flex items-center justify-center">
              <Repeat className="w-5 h-5 text-reuse-black" />
            </div>
            <h3 className="font-display text-lg font-bold">3 modes de circulation</h3>
            <p className="text-sm text-reuse-gray leading-relaxed">
              Achetez, demandez un don ou proposez un échange dans un suivi unifié.
            </p>
          </Card>
        </div>
      </section>
    </div>
  );
}
