import { Link } from 'react-router-dom';
import ReUseWordmark from '../ui/ReUseWordmark';

export default function Footer() {
  return (
    <footer className="bg-reuse-olive text-white mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-white/10">
          <div className="space-y-3 md:col-span-2">
            <Link to="/" className="inline-flex items-center">
              <ReUseWordmark variant="dark" className="text-3xl" />
            </Link>
            <p className="text-sm text-white/75 max-w-md leading-relaxed">
              Donnez une seconde vie à vos objets. Vendez, donnez ou échangez localement
              pour construire une économie circulaire accessible à tous.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold mb-3 text-reuse-lime">Plateforme</h4>
            <ul className="space-y-2 text-sm text-white/75">
              <li><Link to="/marketplace" className="hover:text-white transition-colors">Marketplace</Link></li>
              <li><Link to="/publish" className="hover:text-white transition-colors">Publier une annonce</Link></li>
              <li><Link to="/favorites" className="hover:text-white transition-colors">Favoris</Link></li>
              <li><Link to="/messages" className="hover:text-white transition-colors">Messagerie</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold mb-3 text-reuse-lime">Compte</h4>
            <ul className="space-y-2 text-sm text-white/75">
              <li><Link to="/login" className="hover:text-white transition-colors">Connexion</Link></li>
              <li><Link to="/register" className="hover:text-white transition-colors">Inscription</Link></li>
              <li><Link to="/profile" className="hover:text-white transition-colors">Profil</Link></li>
              <li><Link to="/settings" className="hover:text-white transition-colors">Paramètres</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/60">
          <p>© {new Date().getFullYear()} ReUse — Plateforme d’économie circulaire.</p>
          <p>Design Editorial Olive &amp; Lime • React + Node.js + MySQL</p>
        </div>
      </div>
    </footer>
  );
}
