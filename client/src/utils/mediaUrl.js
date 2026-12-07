const API_ORIGIN = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '')
).replace(/\/api\/?$/, '');

/**
 * Transforme une URL relative (/uploads/..., /demo-assets/...) en URL complète
 * (ou même domaine en production Vercel), tout en conservant les URLs externes.
 */
export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}
