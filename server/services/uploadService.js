import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const LOCAL_UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/reuse-uploads'
  : path.resolve(__dirname, '../uploads');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3 Mo

export function isCloudinaryConfigured() {
  return Boolean(
    env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
}

/**
 * Middleware Multer en mémoire avec validation stricte du type MIME et de la taille.
 */
export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new AppError('Format non autorisé. Utilise JPG, PNG ou WebP uniquement.', 400));
    }
    cb(null, true);
  },
});

/**
 * Enregistre un fichier image sur Cloudinary si configuré, sinon dans server/uploads/ (mode local).
 */
export async function saveUploadedImage(file, folder = 'avatars') {
  if (!file || !file.buffer) {
    throw new AppError('Aucun fichier image reçu.', 400);
  }

  if (isCloudinaryConfigured()) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `reuse/${folder}`,
          resource_type: 'image',
        },
        (error, uploaded) => {
          if (error) reject(error);
          else resolve(uploaded);
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      storage: 'cloudinary',
    };
  }

  // Fallback local sécurisé en développement lorsque Cloudinary n'est pas encore renseigné
  const targetDir = path.join(LOCAL_UPLOADS_DIR, folder);
  await fs.mkdir(targetDir, { recursive: true });

  const extMap = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  const ext = extMap[file.mimetype] || '.jpg';
  const filename = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(targetDir, filename);

  await fs.writeFile(fullPath, file.buffer);

  return {
    url: `/uploads/${folder}/${filename}`,
    publicId: null,
    storage: 'local',
  };
}

/**
 * Supprime une image précédemment stockée (Cloudinary ou disque local).
 */
export async function deleteUploadedImage(imageUrl, publicId = null) {
  try {
    if (publicId && isCloudinaryConfigured()) {
      await cloudinary.uploader.destroy(publicId);
      return;
    }

    if (imageUrl && imageUrl.startsWith('/uploads/')) {
      const relative = imageUrl.replace(/^\/uploads\//, '');
      const fullPath = path.resolve(LOCAL_UPLOADS_DIR, relative);
      // Sécurité anti path-traversal : on vérifie que le chemin reste dans LOCAL_UPLOADS_DIR
      if (fullPath.startsWith(LOCAL_UPLOADS_DIR)) {
        await fs.unlink(fullPath).catch(() => {});
      }
    }
  } catch {
    // Ne bloque pas la suppression en base si le fichier distant a déjà disparu
  }
}
