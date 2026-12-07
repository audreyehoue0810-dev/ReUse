import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Star, Package, Settings, Calendar, Shield, Flag, MessageSquare, Camera, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { compressImageFile } from '../utils/compressImage';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import ReportModal from '../components/ui/ReportModal';

export default function ProfilePage() {
  const { id } = useParams();
  const { user: currentUser, setUser, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const targetUserId = id ? Number(id) : currentUser?.id;
  const isOwnProfile = Boolean(currentUser && targetUserId === currentUser.id);

  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (!targetUserId) return;
    let active = true;
    setLoading(true);
    setError('');

    authService
      .getPublicProfile(targetUserId)
      .then((data) => {
        if (!active) return;
        setProfile(data.user);
        setReviews(data.reviews || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || 'Impossible de charger ce profil.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetUserId]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-reuse-gray">
        Chargement du profil...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <Card className="p-8 text-center space-y-4">
          <p className="text-sm text-red-600">{error || 'Profil introuvable.'}</p>
          <Link to="/marketplace">
            <Button variant="outline">Retour au Marketplace</Button>
          </Link>
        </Card>
      </div>
    );
  }

  async function handleAvatarUpload(e) {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    setAvatarFeedback({ type: '', text: '' });

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(rawFile.type)) {
      return setAvatarFeedback({ type: 'error', text: 'Format invalide : JPG, PNG ou WebP uniquement.' });
    }

    setUploadingAvatar(true);
    try {
      const file = await compressImageFile(rawFile, { maxDimension: 900, quality: 0.85 });
      if (file.size > 4 * 1024 * 1024) {
        setUploadingAvatar(false);
        return setAvatarFeedback({ type: 'error', text: 'Image trop lourde (4 Mo maximum).' });
      }
      const data = await authService.updateAvatar(file);
      setUser(data.user);
      setProfile((prev) => (prev ? { ...prev, avatar_url: data.user.avatar_url } : prev));
      setAvatarFeedback({ type: 'success', text: 'Photo de profil mise à jour !' });
    } catch (err) {
      setAvatarFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de mettre à jour la photo.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (uploadingAvatar || !profile?.avatar_url) return;
    setUploadingAvatar(true);
    setAvatarFeedback({ type: '', text: '' });
    try {
      const data = await authService.deleteAvatar();
      setUser(data.user);
      setProfile((prev) => (prev ? { ...prev, avatar_url: null } : prev));
      setAvatarFeedback({ type: 'success', text: 'Photo de profil supprimée.' });
    } catch (err) {
      setAvatarFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Impossible de supprimer la photo.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  const avatarSrc = resolveMediaUrl(profile.avatar_url);
  const initials = (profile.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* En-tête profil */}
      <Card className="p-6 sm:p-8 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative shrink-0">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={profile.name}
                  className="w-24 h-24 rounded-full object-cover border-2 border-reuse-lime shadow-sm"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-reuse-olive text-reuse-lime flex items-center justify-center font-display text-2xl font-extrabold">
                  {initials}
                </div>
              )}

              {isOwnProfile && (
                <label
                  title="Mettre à jour la photo de profil"
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-reuse-lime text-reuse-black border-2 border-white shadow cursor-pointer flex items-center justify-center hover:bg-reuse-lime-hover transition-colors"
                >
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleAvatarUpload}
                    disabled={uploadingAvatar}
                  />
                  <Camera className="w-4 h-4" />
                </label>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-reuse-black">
                  {profile.name}
                </h1>
                {profile.role === 'ADMIN' && (
                  <Badge variant="olive">
                    <Shield className="w-3 h-3" />
                    Admin
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-reuse-gray">
                {profile.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-reuse-olive" />
                    {profile.city}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-reuse-olive" />
                  Membre depuis {new Date(profile.created_at).toLocaleDateString('fr-FR')}
                </span>
              </div>

              {profile.bio && (
                <p className="text-sm text-reuse-gray max-w-xl pt-1">{profile.bio}</p>
              )}

              {isOwnProfile && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="text-xs font-semibold text-reuse-olive hover:underline cursor-pointer inline-flex items-center gap-1">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleAvatarUpload}
                      disabled={uploadingAvatar}
                    />
                    <Camera className="w-3.5 h-3.5" />
                    {uploadingAvatar
                      ? 'Envoi de la photo...'
                      : avatarSrc
                      ? 'Changer ma photo de profil'
                      : 'Ajouter une photo de profil'}
                  </label>
                  {avatarSrc && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={uploadingAvatar}
                      className="text-xs font-semibold text-red-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Retirer
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {isOwnProfile ? (
            <div className="flex flex-wrap gap-2">
              <Link to="/settings">
                <Button variant="outline" size="sm">
                  <Settings className="w-4 h-4" />
                  Modifier le profil
                </Button>
              </Link>
              <Link to="/publish">
                <Button variant="lime" size="sm">
                  Publier une annonce
                </Button>
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="lime"
                size="sm"
                onClick={() => {
                  if (!isAuthenticated) return navigate('/login');
                  navigate(`/messages?recipientId=${profile.id}`);
                }}
              >
                <MessageSquare className="w-4 h-4" />
                Envoyer un message
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!isAuthenticated) return navigate('/login');
                  setReportOpen(true);
                }}
              >
                <Flag className="w-4 h-4" />
                Signaler
              </Button>
            </div>
          )}
        </div>

        {avatarFeedback.text && (
          <div
            className={`p-3 rounded-2xl text-xs font-medium border ${
              avatarFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {avatarFeedback.text}
          </div>
        )}

        {/* Statistiques réelles issues de MySQL */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-8 pt-6 border-t border-reuse-border">
          <div className="p-4 rounded-2xl bg-reuse-surface">
            <div className="flex items-center gap-2 text-xs text-reuse-gray mb-1">
              <Package className="w-4 h-4 text-reuse-olive" />
              Annonces actives
            </div>
            <p className="font-display text-2xl font-extrabold">{profile.active_listings}</p>
          </div>

          <div className="p-4 rounded-2xl bg-reuse-surface">
            <div className="flex items-center gap-2 text-xs text-reuse-gray mb-1">
              <Star className="w-4 h-4 text-amber-500" />
              Note moyenne
            </div>
            <p className="font-display text-2xl font-extrabold">
              {profile.total_reviews > 0 ? `${profile.average_rating} / 5` : 'Aucun avis'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-reuse-surface col-span-2 sm:col-span-1">
            <div className="text-xs text-reuse-gray mb-1">Évaluations reçues</div>
            <p className="font-display text-2xl font-extrabold">{profile.total_reviews}</p>
          </div>
        </div>
      </Card>

      {/* Avis récents */}
      <Card className="p-6 sm:p-8 space-y-4">
        <h2 className="font-display text-lg font-bold text-reuse-black">
          Avis de la communauté
        </h2>

        {reviews.length === 0 ? (
          <p className="text-sm text-reuse-gray">
            Aucune évaluation pour le moment. Les avis apparaissent après les transactions terminées.
          </p>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-2xl bg-reuse-surface border border-reuse-border space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{rev.reviewer_name}</span>
                  <Badge variant="lime">{rev.rating} / 5 ★</Badge>
                </div>
                {rev.comment && <p className="text-sm text-reuse-gray">{rev.comment}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="user"
        targetId={profile.id}
        targetLabel={profile.name}
      />
    </div>
  );
}
