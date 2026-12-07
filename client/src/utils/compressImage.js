/**
 * Compresse et redimensionne légèrement une image côté navigateur (max 1400px, JPEG 82%)
 * pour garantir un envoi rapide sur mobile et passer largement sous la limite Vercel (4,5 Mo).
 */
export async function compressImageFile(file, { maxDimension = 1400, quality = 0.82 } = {}) {
  if (!file || !file.type.startsWith('image/')) return file;
  if (file.size <= 350 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          return resolve(file);
        }

        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' ? 'image/jpeg' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              return resolve(file);
            }
            const cleanName = (file.name || 'photo').replace(/\.[^.]+$/, '') + (outMime === 'image/webp' ? '.webp' : '.jpg');
            resolve(new File([blob], cleanName, { type: outMime, lastModified: Date.now() }));
          },
          outMime,
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
