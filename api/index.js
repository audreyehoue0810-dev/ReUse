import app, { ensureDatabaseReady } from '../server/server.js';

export default async function handler(req, res) {
  await ensureDatabaseReady();
  return app(req, res);
}
