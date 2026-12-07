import { useEffect, useState } from 'react';
import { Camera, Save, Lock, UserCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { compressImageFile } from '../utils/compressImage';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function SettingsPage() {
  const { user, setUser } = useAuth();

  const [profileForm, setProfileForm] = useState({
    name: '',
    city: '',
    phone: '',
    bio: '',
  });
  const [profileFeedback, setProfileFeedback] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [avatarFeedback, setAvatarFeedback] = useState({ type: '', text: '' });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordFeedback, setPasswordFeedback] = useState({ type: '', text: '' });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        city: user.city || '',
        phone: user.phone || '',
        bio: user.bio || '',
      });
    }
  }, [user]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileFeedback({ type: '', text: '' });
    setSavingProfile(true);
    try {
      const data = await authService.updateProfile(profileForm);
      setUser(data.user);
      setProfileFeedback({ type: 'success', text: data.message });
    } catch (err) {
      setProfileFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de mettre à jour le profil.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAvatarChange(e) {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;

    setAvatarFeedback({ type: '', text: '' });
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(rawFile.type)) {
      return setAvatarFeedback({
        type: 'error',
        text: 'Format invalide : utilise JPG, PNG ou WebP.',
      });
    }

    setUploadingAvatar(true);
    try {
      const file = await compressImageFile(rawFile, { maxDimension: 900, quality: 0.85 });
      if (file.size > 4 * 1024 * 1024) {
        setUploadingAvatar(false);
        return setAvatarFeedback({
          type: 'error',
          text: 'Image trop lourde (maximum 4 Mo).',
        });
      }
      const data = await authService.updateAvatar(file);
      setUser(data.user);
      setAvatarFeedback({
        type: 'success',
        text: data.message,
      });
    } catch (err) {
      setAvatarFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Erreur lors de l’envoi de l’image.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleAvatarDelete() {
    if (uploadingAvatar || !user?.avatar_url) return;
    setUploadingAvatar(true);
    setAvatarFeedback({ type: '', text: '' });
    try {
      const data = await authService.deleteAvatar();
      setUser(data.user);
      setAvatarFeedback({ type: 'success', text: data.message });
    } catch (err) {
      setAvatarFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de supprimer la photo.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setPasswordFeedback({ type: '', text: '' });

    if (passwordForm.newPassword.length < 8) {
      return setPasswordFeedback({
        type: 'error',
        text: 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
      });
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      return setPasswordFeedback({
        type: 'error',
        text: 'Les deux nouveaux mots de passe ne correspondent pas.',
      });
    }

    setSavingPassword(true);
    try {
      const data = await authService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordFeedback({ type: 'success', text: data.message });
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de modifier le mot de passe.',
      });
    } finally {
      setSavingPassword(false);
    }
  }

  const avatarSrc = resolveMediaUrl(user?.avatar_url);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="space-y-1">
        <Badge variant="lime">Paramètres du compte</Badge>
        <h1 className="font-display text-3xl font-extrabold text-reuse-black">
          Gérer mon profil et ma sécurité
        </h1>
      </div>

      {/* Photo de profil */}
      <Card className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={user?.name}
              className="w-20 h-20 rounded-full object-cover border-2 border-reuse-lime shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-reuse-olive text-reuse-lime flex items-center justify-center font-display text-2xl font-extrabold shrink-0">
              {(user?.name || 'U')[0].toUpperCase()}
            </div>
          )}
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold">Photo de profil</h2>
            <p className="text-xs text-reuse-gray">JPG, PNG ou WebP • Maximum 3 Mo.</p>
            {avatarFeedback.text && (
              <p
                className={`text-xs font-medium ${
                  avatarFeedback.type === 'success' ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {avatarFeedback.text}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="cursor-pointer">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleAvatarChange}
              disabled={uploadingAvatar}
            />
            <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-reuse-lime text-reuse-black text-sm font-semibold hover:bg-reuse-lime-hover transition-colors">
              <Camera className="w-4 h-4" />
              {uploadingAvatar ? 'Envoi...' : avatarSrc ? 'Changer la photo' : 'Ajouter une photo'}
            </span>
          </label>
          {avatarSrc && (
            <button
              type="button"
              onClick={handleAvatarDelete}
              disabled={uploadingAvatar}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-red-200 bg-red-50/70 text-red-600 hover:bg-red-100 text-xs font-semibold transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Supprimer
            </button>
          )}
        </div>
      </Card>

      {/* Informations personnelles */}
      <Card className="p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-reuse-olive" />
          <h2 className="font-display text-lg font-bold">Informations personnelles</h2>
        </div>

        {profileFeedback.text && (
          <div
            className={`p-3 rounded-2xl text-xs font-medium border ${
              profileFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {profileFeedback.text}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nom complet"
              value={profileForm.name}
              onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
              required
            />
            <Input
              label="Adresse email"
              value={user?.email || ''}
              disabled
              className="bg-reuse-surface cursor-not-allowed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Ville / Commune"
              placeholder="Ex : Abidjan, Marcory"
              value={profileForm.city}
              onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
            />
            <Input
              label="Téléphone (optionnel)"
              placeholder="+225 07..."
              value={profileForm.phone}
              onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-reuse-black">Présentation / Bio</label>
            <textarea
              rows={3}
              maxLength={500}
              placeholder="Parle un peu de toi aux autres membres..."
              value={profileForm.bio}
              onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
              className="w-full rounded-xl border border-reuse-border bg-white px-4 py-2.5 text-sm text-reuse-black placeholder:text-reuse-gray/70 focus:outline-none focus:border-reuse-black"
            />
          </div>

          <Button type="submit" variant="primary" disabled={savingProfile}>
            <Save className="w-4 h-4" />
            {savingProfile ? 'Enregistrement...' : 'Enregistrer les modifications'}
          </Button>
        </form>
      </Card>

      {/* Mot de passe */}
      <Card className="p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-reuse-olive" />
          <h2 className="font-display text-lg font-bold">Sécurité du mot de passe</h2>
        </div>

        {passwordFeedback.text && (
          <div
            className={`p-3 rounded-2xl text-xs font-medium border ${
              passwordFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {passwordFeedback.text}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <Input
            label="Mot de passe actuel"
            type="password"
            value={passwordForm.currentPassword}
            onChange={(e) =>
              setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
            }
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nouveau mot de passe (8 car. min.)"
              type="password"
              value={passwordForm.newPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
              }
              required
            />
            <Input
              label="Confirmer le nouveau mot de passe"
              type="password"
              value={passwordForm.confirmPassword}
              onChange={(e) =>
                setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
              }
              required
            />
          </div>

          <Button type="submit" variant="outline" disabled={savingPassword}>
            {savingPassword ? 'Modification...' : 'Mettre à jour le mot de passe'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
