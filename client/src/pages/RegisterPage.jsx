import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, MapPin, ArrowRight, Camera, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { compressImageFile } from '../utils/compressImage';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function RegisterPage() {
  const { register, setUser, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    city: '',
    password: '',
    confirmPassword: '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  if (isAuthenticated) {
    return <Navigate to="/profile" replace />;
  }

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleAvatarSelect(e) {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(rawFile.type)) {
      return setError('Photo de profil : format JPG, PNG ou WebP uniquement.');
    }
    const file = await compressImageFile(rawFile, { maxDimension: 900, quality: 0.85 });
    if (file.size > 4 * 1024 * 1024) {
      return setError('Photo de profil : 4 Mo maximum.');
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  function clearAvatar() {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(null);
    setAvatarPreview('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (form.password.length < 8) {
      return setError('Le mot de passe doit contenir au moins 8 caractères.');
    }
    if (form.password !== form.confirmPassword) {
      return setError('Les deux mots de passe ne correspondent pas.');
    }

    setSubmitting(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        city: form.city,
        password: form.password,
      });
      if (avatarFile) {
        try {
          const avRes = await authService.updateAvatar(avatarFile);
          if (avRes?.user) setUser(avRes.user);
        } catch {
          // L'inscription reste validée même si l'upload photo optionnel échoue
        }
      }
      navigate('/profile');
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de créer le compte.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-14">
      <Card className="p-8 space-y-6">
        <div className="space-y-2 text-center">
          <Badge variant="lime">Rejoindre la communauté</Badge>
          <h1 className="font-display text-3xl font-extrabold text-reuse-black">
            Créer un compte ReUse
          </h1>
          <p className="text-sm text-reuse-gray">
            Vends, donne ou échange tes objets en toute confiance.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Photo de profil optionnelle à l'inscription */}
          <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-reuse-surface border border-reuse-border">
            <div className="relative shrink-0">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Aperçu photo de profil"
                  className="w-16 h-16 rounded-full object-cover border-2 border-reuse-lime"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-reuse-olive text-reuse-lime flex items-center justify-center">
                  <Camera className="w-6 h-6" />
                </div>
              )}
              {avatarPreview && (
                <button
                  type="button"
                  onClick={clearAvatar}
                  aria-label="Retirer la photo"
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-reuse-black text-white flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="space-y-1 flex-1 min-w-0">
              <p className="text-xs font-semibold text-reuse-black">Photo de profil (optionnel)</p>
              <p className="text-[11px] text-reuse-gray">Visible sur ton profil client ou vendeur • JPG, PNG, WebP</p>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-reuse-olive hover:underline cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleAvatarSelect}
                />
                <Camera className="w-3.5 h-3.5" />
                {avatarPreview ? 'Changer la photo' : 'Choisir une photo'}
              </label>
            </div>
          </div>

          <Input
            label="Nom complet"
            name="name"
            placeholder="Ex : Awa Koné"
            icon={User}
            value={form.name}
            onChange={handleChange}
            required
          />

          <Input
            label="Adresse email"
            name="email"
            type="email"
            placeholder="awa@exemple.com"
            icon={Mail}
            value={form.email}
            onChange={handleChange}
            required
          />

          <Input
            label="Ville / Commune (optionnel)"
            name="city"
            placeholder="Ex : Abidjan, Cocody"
            icon={MapPin}
            value={form.city}
            onChange={handleChange}
          />

          <Input
            label="Mot de passe (8 caractères min.)"
            name="password"
            type="password"
            placeholder="••••••••"
            icon={Lock}
            value={form.password}
            onChange={handleChange}
            required
          />

          <Input
            label="Confirmer le mot de passe"
            name="confirmPassword"
            type="password"
            placeholder="••••••••"
            icon={Lock}
            value={form.confirmPassword}
            onChange={handleChange}
            required
          />

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Création en cours...' : 'Créer mon compte'}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        <p className="text-center text-sm text-reuse-gray">
          Déjà inscrit ?{' '}
          <Link to="/login" className="font-semibold text-reuse-black underline decoration-reuse-lime decoration-2">
            Se connecter
          </Link>
        </p>
      </Card>
    </div>
  );
}
