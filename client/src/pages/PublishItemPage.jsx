import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, X, MapPin, Save, Sparkles } from 'lucide-react';
import { itemService } from '../services/itemService';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { compressImageFile } from '../utils/compressImage';
import LocationPickerMap from '../components/listings/LocationPickerMap';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

const TYPES = [
  { value: 'sale', label: 'Vente' },
  { value: 'gift', label: 'Don gratuit' },
  { value: 'exchange', label: 'Échange' },
];

const CONDITIONS = [
  { value: 'new', label: 'Neuf' },
  { value: 'like_new', label: 'Très bon état' },
  { value: 'good', label: 'Bon état' },
  { value: 'fair', label: 'État satisfaisant' },
];

export default function PublishItemPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category_id: '',
    transaction_type: 'sale',
    price: '',
    item_condition: 'good',
    city: '',
    latitude: null,
    longitude: null,
  });

  // Photos déjà enregistrées en mode édition
  const [existingImages, setExistingImages] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  // Nouvelles photos sélectionnées depuis l'appareil
  const [newFiles, setNewFiles] = useState([]);
  const [newPreviews, setNewPreviews] = useState([]);

  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    itemService
      .listCategories()
      .then((cats) => {
        setCategories(cats);
        if (!isEditing && cats.length > 0) {
          setForm((prev) => ({ ...prev, category_id: String(cats[0].id) }));
        }
      })
      .catch(() => {});
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) return;
    setLoading(true);
    itemService
      .getItemById(id)
      .then((item) => {
        setForm({
          title: item.title || '',
          description: item.description || '',
          category_id: String(item.category_id || ''),
          transaction_type: item.transaction_type || 'sale',
          price: item.transaction_type === 'sale' ? String(item.price || '') : '0',
          item_condition: item.item_condition || 'good',
          city: item.city || '',
          latitude: item.latitude ?? null,
          longitude: item.longitude ?? null,
        });
        setExistingImages(item.images || []);
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Impossible de charger cette annonce.');
      })
      .finally(() => setLoading(false));
  }, [id, isEditing]);

  // Libère les URL blob temporaires pour éviter les fuites mémoire
  useEffect(() => {
    return () => {
      newPreviews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [newPreviews]);

  async function handleSelectFiles(e) {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    const totalCount = existingImages.length + newFiles.length + selected.length;
    if (totalCount > 5) {
      setError('Tu peux ajouter au maximum 5 photos par annonce.');
      return;
    }

    const validFiles = [];
    const previews = [];
    for (const rawFile of selected) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(rawFile.type)) {
        setError('Formats acceptés : JPG, PNG ou WebP.');
        continue;
      }
      const file = await compressImageFile(rawFile);
      if (file.size > 4 * 1024 * 1024) {
        setError('Chaque photo doit faire moins de 4 Mo.');
        continue;
      }
      validFiles.push(file);
      previews.push(URL.createObjectURL(file));
    }

    setNewFiles((prev) => [...prev, ...validFiles]);
    setNewPreviews((prev) => [...prev, ...previews]);
  }

  function removeExistingImage(imageId) {
    setExistingImages((prev) => prev.filter((img) => img.id !== imageId));
    setRemovedImageIds((prev) => [...prev, imageId]);
  }

  function removeNewFile(index) {
    URL.revokeObjectURL(newPreviews[index]);
    setNewFiles((prev) => prev.filter((_, i) => i !== index));
    setNewPreviews((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (existingImages.length + newFiles.length === 0) {
      return setError('Ajoute au moins une photo de ton article.');
    }

    if (form.transaction_type === 'sale' && (!form.price || Number(form.price) <= 0)) {
      return setError('Indique un prix supérieur à 0 pour une vente.');
    }

    const payload = new FormData();
    payload.append('title', form.title);
    payload.append('description', form.description);
    payload.append('category_id', form.category_id);
    payload.append('transaction_type', form.transaction_type);
    payload.append('price', form.transaction_type === 'sale' ? form.price : '0');
    payload.append('item_condition', form.item_condition);
    payload.append('city', form.city);
    if (form.latitude !== null && form.longitude !== null) {
      payload.append('latitude', String(form.latitude));
      payload.append('longitude', String(form.longitude));
    }
    if (isEditing && removedImageIds.length > 0) {
      payload.append('removedImageIds', JSON.stringify(removedImageIds));
    }
    newFiles.forEach((file) => payload.append('images', file));

    setSubmitting(true);
    try {
      if (isEditing) {
        await itemService.updateItem(id, payload);
      } else {
        await itemService.createItem(payload);
      }
      navigate('/my-listings');
    } catch (err) {
      setError(err.response?.data?.message || 'Erreur lors de la publication.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-reuse-gray">
        Chargement de l’annonce...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-2">
        <Badge variant="lime">
          <Sparkles className="w-3.5 h-3.5" />
          {isEditing ? 'Modifier mon annonce' : 'Nouvelle annonce'}
        </Badge>
        <h1 className="font-display text-3xl font-extrabold text-reuse-black">
          {isEditing ? 'Mettre à jour ton article' : 'Donne une seconde vie à un objet'}
        </h1>
      </div>

      <Card className="p-6 sm:p-8">
        {error && (
          <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Photos */}
          <div className="space-y-2.5">
            <label className="text-sm font-semibold text-reuse-black">
              Photos de l’objet (1 à 5 photos, max 3 Mo/photo)
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {existingImages.map((img) => (
                <div
                  key={img.id}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-reuse-tile border border-reuse-border"
                >
                  <img
                    src={resolveMediaUrl(img.image_url)}
                    alt="Aperçu"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeExistingImage(img.id)}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-reuse-black/80 text-white flex items-center justify-center hover:bg-red-600"
                    aria-label="Supprimer cette photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {newPreviews.map((src, idx) => (
                <div
                  key={src}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-reuse-tile border border-reuse-lime"
                >
                  <img src={src} alt="Nouvelle photo" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeNewFile(idx)}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-reuse-black/80 text-white flex items-center justify-center hover:bg-red-600"
                    aria-label="Retirer cette photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {existingImages.length + newFiles.length < 5 && (
                <label className="aspect-square rounded-2xl border-2 border-dashed border-reuse-border hover:border-reuse-olive bg-reuse-surface flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <ImagePlus className="w-6 h-6 text-reuse-olive" />
                  <span className="text-[11px] font-medium text-reuse-gray">Ajouter</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={handleSelectFiles}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Type de transaction */}
          <div className="space-y-2">
            <label className="text-sm font-semibold text-reuse-black">Type d’annonce</label>
            <div className="grid grid-cols-3 gap-2.5">
              {TYPES.map((t) => {
                const active = form.transaction_type === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        transaction_type: t.value,
                        price: t.value === 'sale' ? prev.price : '0',
                      }))
                    }
                    className={`py-2.5 px-3 rounded-2xl text-sm font-semibold border transition-all ${
                      active
                        ? 'bg-reuse-olive text-white border-reuse-olive shadow-sm'
                        : 'bg-white text-reuse-black border-reuse-border hover:border-reuse-olive'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Titre de l’annonce"
            placeholder="Ex : Vélo de ville décathlon, Casque Bluetooth..."
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-reuse-black">Catégorie</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))}
                className="w-full rounded-xl border border-reuse-border bg-white px-4 py-2.5 text-sm text-reuse-black focus:outline-none focus:border-reuse-black"
                required
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-reuse-black">État de l’objet</label>
              <select
                value={form.item_condition}
                onChange={(e) => setForm((p) => ({ ...p, item_condition: e.target.value }))}
                className="w-full rounded-xl border border-reuse-border bg-white px-4 py-2.5 text-sm text-reuse-black focus:outline-none focus:border-reuse-black"
              >
                {CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {form.transaction_type === 'sale' && (
            <Input
              label="Prix (FCFA)"
              type="number"
              min="1"
              step="any"
              placeholder="Ex : 15000"
              value={form.price}
              onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
              required
            />
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-reuse-black">Description détaillée</label>
            <textarea
              rows={4}
              placeholder="Précise les dimensions, l'ancienneté, les défauts éventuels ou ce que tu recherches en échange..."
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full rounded-xl border border-reuse-border bg-white px-4 py-2.5 text-sm text-reuse-black placeholder:text-reuse-gray/70 focus:outline-none focus:border-reuse-black"
              required
            />
          </div>

          {/* Localisation + carte */}
          <div className="space-y-4 pt-2 border-t border-reuse-border">
            <Input
              label="Ville / Commune"
              placeholder="Ex : Abidjan, Cocody Angré"
              icon={MapPin}
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              required
            />

            <LocationPickerMap
              latitude={form.latitude}
              longitude={form.longitude}
              onChange={(lat, lng) =>
                setForm((p) => ({ ...p, latitude: lat, longitude: lng }))
              }
            />
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            <Save className="w-4 h-4" />
            {submitting
              ? 'Enregistrement en cours...'
              : isEditing
                ? 'Enregistrer les modifications'
                : 'Publier l’annonce'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
