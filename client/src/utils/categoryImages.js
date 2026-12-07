import { resolveMediaUrl } from './mediaUrl';

const CATEGORY_ASSET_MAP = {
  electronique: '/demo-assets/cat-electronique.jpg',
  'informatique-gaming': '/demo-assets/cat-informatique.jpg',
  'vetements-mode': '/demo-assets/cat-mode.jpg',
  'maison-mobilier': '/demo-assets/cat-maison.jpg',
  'livres-culture': '/demo-assets/cat-livres.jpg',
  'sports-loisirs': '/demo-assets/cat-sports.jpg',
  electromenager: '/demo-assets/cat-electromenager.jpg',
  accessoires: '/demo-assets/cat-accessoires.jpg',
  'beaute-soins': '/demo-assets/cat-beaute.jpg',
  'enfants-bebes': '/demo-assets/cat-enfants.jpg',
  'autres-objets': '/demo-assets/cat-autres.jpg',
};

export function getCategoryImageUrl(slug) {
  const path = CATEGORY_ASSET_MAP[slug];
  return path ? resolveMediaUrl(path) : null;
}
