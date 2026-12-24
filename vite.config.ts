import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Dev server only: test pages POST map screenshots here (POST /__save/<thumbs|shots>/<name>). */
function saveShots(): Plugin {
  return {
    name: 'save-shots',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save', (req, res) => {
        const m = /^\/(thumbs|shots)\/([a-z0-9-]+\.(?:jpg|png|json))$/.exec(req.url ?? '');
        const origin = req.headers.origin;
        const sameOrigin = !origin || new URL(origin).host === req.headers.host;
        if (req.method !== 'POST' || !m || !sameOrigin) { res.statusCode = 400; return res.end(); }
        const dir = m[1] === 'thumbs' ? join(server.config.root, 'public', 'thumbs') : join(server.config.root, 'dev', 'shots');
        const chunks: Buffer[] = [];
        req.on('data', c => chunks.push(c));
        req.on('end', () => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, m[2]), Buffer.concat(chunks)); res.end('ok'); });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), saveShots()],
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/dev/shots/**', '**/public/thumbs/**'] } },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as any);
