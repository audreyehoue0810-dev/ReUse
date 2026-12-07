import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

function parseDatabaseUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const sslMode = (parsed.searchParams.get('ssl-mode') || parsed.searchParams.get('ssl') || '').toLowerCase();
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username || ''),
      password: decodeURIComponent(parsed.password || ''),
      name: parsed.pathname.replace(/^\//, '') || 'reuse_db',
      ssl: sslMode !== 'disable' && sslMode !== 'false',
    };
  } catch {
    return null;
  }
}

const urlDb = parseDatabaseUrl(
  process.env.DATABASE_URL || process.env.MYSQL_URL || process.env.MYSQL_PUBLIC_URL
);

const dbHost = urlDb?.host || process.env.DB_HOST || 'localhost';
const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(dbHost.toLowerCase());
const useSsl =
  process.env.DB_SSL === 'true'
    ? true
    : process.env.DB_SSL === 'false'
    ? false
    : urlDb
    ? urlDb.ssl
    : !isLocalHost;

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5173'),
  db: {
    host: dbHost,
    port: urlDb?.port || Number(process.env.DB_PORT) || 3306,
    user: urlDb?.user || process.env.DB_USER || 'root',
    password: urlDb?.password ?? (process.env.DB_PASSWORD || ''),
    name: urlDb?.name || process.env.DB_NAME || 'reuse_db',
    ssl: useSsl,
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'reuse_dev_secret_key_change_me_in_prod',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
};
