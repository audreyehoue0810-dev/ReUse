import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  Heart,
  MessageSquare,
  Bell,
  Menu,
  X,
  User,
  LogOut,
  Settings,
  Shield,
  ArrowRightLeft,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import Button from '../ui/Button';
import ReUseWordmark from '../ui/ReUseWordmark';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { unreadMessages, unreadNotifications } = useSocket();
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors inline-flex items-center gap-1.5 ${
      isActive ? 'text-reuse-black font-semibold' : 'text-reuse-gray hover:text-reuse-black'
    }`;

  function handleLogout() {
    logout();
    setMobileOpen(false);
    navigate('/');
  }

  const avatarSrc = resolveMediaUrl(user?.avatar_url);

  return (
    <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-reuse-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Logo typographique ReUse (sans icône écologique) */}
        <Link to="/" className="flex items-center group shrink-0">
          <ReUseWordmark
            variant="light"
            className="text-[28px] sm:text-[31px] transition-transform group-hover:scale-[1.03]"
          />
        </Link>

        {/* Navigation Desktop : visible dès md pour garder Négociations et Messagerie accessibles sur laptop */}
        <nav className="hidden md:flex items-center gap-4 lg:gap-6">
          <NavLink to="/" className={navLinkClass}>
            Accueil
          </NavLink>
          <NavLink to="/marketplace" className={navLinkClass}>
            Marketplace
          </NavLink>
          <NavLink to="/transactions" className={navLinkClass}>
            <ArrowRightLeft className="w-3.5 h-3.5 text-reuse-olive" />
            Négociations
          </NavLink>
          <NavLink to="/messages" className={navLinkClass}>
            <MessageSquare className="w-3.5 h-3.5 text-reuse-olive" />
            Messagerie
            {unreadMessages > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-reuse-heart text-white text-[10px] font-bold leading-none">
                {unreadMessages > 9 ? '9+' : unreadMessages}
              </span>
            )}
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/my-listings" className={navLinkClass}>
              Mes annonces
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              <Shield className="w-3.5 h-3.5 text-reuse-olive" />
              Admin
            </NavLink>
          )}
        </nav>

        {/* Actions Desktop */}
        <div className="hidden md:flex items-center gap-1.5 lg:gap-2">
          {isAuthenticated && (
            <>
              <Link
                to="/favorites"
                aria-label="Favoris"
                title="Favoris"
                className="p-2.5 rounded-full text-reuse-black hover:bg-reuse-surface transition-colors"
              >
                <Heart className="w-5 h-5" />
              </Link>
              <Link
                to="/notifications"
                aria-label="Notifications"
                title="Notifications"
                className="relative p-2.5 rounded-full text-reuse-black hover:bg-reuse-surface transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-reuse-lime text-reuse-black text-[10px] font-bold flex items-center justify-center border border-reuse-olive/20">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </Link>
            </>
          )}

          <Link to="/publish" className="ml-1">
            <Button variant="lime" size="sm">
              <PlusCircle className="w-4 h-4" />
              Publier
            </Button>
          </Link>

          {isAuthenticated ? (
            <div className="flex items-center gap-1.5 ml-1">
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-reuse-border bg-white hover:border-reuse-olive transition-colors"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={user.name}
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-reuse-olive text-reuse-lime flex items-center justify-center text-xs font-bold">
                    {(user?.name || 'U')[0].toUpperCase()}
                  </div>
                )}
                <span className="text-xs font-semibold max-w-[110px] truncate">
                  {user.name}
                </span>
              </Link>
              <Link
                to="/settings"
                aria-label="Paramètres"
                className="p-2 rounded-full text-reuse-gray hover:text-reuse-black hover:bg-reuse-surface transition-colors"
              >
                <Settings className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Déconnexion"
                title="Déconnexion"
                className="p-2 rounded-full text-reuse-gray hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link to="/login">
              <Button variant="primary" size="sm">
                <User className="w-4 h-4" />
                Connexion
              </Button>
            </Link>
          )}
        </div>

        {/* Bouton Menu Mobile */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2 rounded-xl border border-reuse-border text-reuse-black bg-white"
          aria-label="Ouvrir le menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Menu Mobile */}
      {mobileOpen && (
        <div className="md:hidden border-t border-reuse-border bg-white px-4 py-4 space-y-3">
          <div className="flex flex-col gap-2">
            <Link to="/" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
              Accueil
            </Link>
            <Link to="/marketplace" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
              Marketplace
            </Link>
            <Link to="/transactions" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
              Négociations &amp; Transactions
            </Link>
            <Link to="/messages" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
              Messagerie {unreadMessages > 0 ? `(${unreadMessages})` : ''}
            </Link>
            {isAuthenticated && (
              <>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
                  Mon profil
                </Link>
                <Link to="/my-listings" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
                  Mes annonces
                </Link>
                <Link to="/favorites" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
                  Favoris
                </Link>
                <Link to="/notifications" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
                  Notifications {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
                </Link>
                <Link to="/settings" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-medium">
                  Paramètres
                </Link>
                {isAdmin && (
                  <Link to="/admin" onClick={() => setMobileOpen(false)} className="py-2 text-sm font-semibold text-reuse-olive">
                    Dashboard Admin
                  </Link>
                )}
              </>
            )}
          </div>
          <div className="pt-2 flex flex-col gap-2 border-t border-reuse-border">
            <Link to="/publish" onClick={() => setMobileOpen(false)}>
              <Button variant="lime" className="w-full">
                <PlusCircle className="w-4 h-4" />
                Publier un article
              </Button>
            </Link>
            {isAuthenticated ? (
              <Button variant="outline" className="w-full" onClick={handleLogout}>
                <LogOut className="w-4 h-4" />
                Déconnexion
              </Button>
            ) : (
              <Link to="/login" onClick={() => setMobileOpen(false)}>
                <Button variant="primary" className="w-full">
                  Connexion / Inscription
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
