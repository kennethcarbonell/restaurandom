import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.ts';
import { Auth } from './auth.ts';
import { openDb } from './db.ts';
import { parseLatLon, providerFromEnv } from './search/index.ts';
import { Store } from './store.ts';

const env = process.env;
const dataDir = path.resolve(env.DATA_DIR ?? 'data');
const port = Number(env.PORT ?? 8080);

const db = openDb(path.join(dataDir, 'restaurandom.db'));
const store = new Store(db);
const auth = new Auth({ password: env.APP_PASSWORD, secret: env.SESSION_SECRET, dataDir });
const places = providerFromEnv(env);

const searchBias = parseLatLon(env.SEARCH_BIAS || '37.3382,-121.8863');
const searchRadiusMiles = Math.max(0, Number(env.SEARCH_RADIUS_MILES ?? 50) || 0);
const searchBiasLabel = env.SEARCH_BIAS_LABEL || (env.SEARCH_BIAS ? 'Server default' : 'San Jose, CA');
const app = createApp({ store, auth, places, searchBias, searchBiasLabel, searchRadiusMiles });

// In production the built web app is served from ./dist on the same port.
const webDir = path.resolve('dist');
if (existsSync(path.join(webDir, 'index.html'))) {
  const indexHtml = readFileSync(path.join(webDir, 'index.html'), 'utf8');
  app.use('/assets/*', async (c, next) => {
    await next();
    if (c.res.ok) c.res.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  });
  // The page itself must never be cached: the iPhone Home Screen app otherwise
  // keeps running an old version after an update.
  app.use('*', async (c, next) => {
    await next();
    if (c.res.headers.get('Content-Type')?.startsWith('text/html') || c.req.path.endsWith('.webmanifest'))
      c.res.headers.set('Cache-Control', 'no-cache');
  });
  app.use('*', serveStatic({ root: './dist' }));
  app.get('*', (c) => c.html(indexHtml)); // client-side routes
}

const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
  console.log(`Restaurandom listening on http://localhost:${info.port}`);
  console.log(`  data: ${dataDir}`);
  console.log(`  password: ${auth.enabled ? 'on' : 'off'}`);
  console.log(
    `  online search: ${places ? places.label : 'off'}` +
      (places && searchBias ? ` (${searchRadiusMiles ? `within ${searchRadiusMiles} mi of` : 'nearest first from'} ${searchBias.lat},${searchBias.lon})` : ''),
  );
});

const shutdown = () => {
  server.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
