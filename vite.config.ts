import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SW_TEMPLATE = path.join(ROOT, 'pwa', 'sw.js');

function walkFiles(dir: string, prefix = ''): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...walkFiles(path.join(dir, entry.name), relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files.sort();
}

function renderServiceWorker(buildId: string, manifest: string[]): string {
  const template = fs.readFileSync(SW_TEMPLATE, 'utf8');
  return template
    .replace('__BUILD_ID__', buildId)
    .replace('__PRECACHE_MANIFEST__', JSON.stringify(manifest, null, 2));
}

function devPrecacheManifest(root: string): string[] {
  const publicDir = path.join(root, 'public');
  const files = walkFiles(publicDir)
    .filter((file) => !file.startsWith('_'))
    .map((file) => `/${file}`);
  return Array.from(new Set(['/', '/index.html', ...files]));
}

function pwaServiceWorkerPlugin(): Plugin {
  let resolvedRoot = ROOT;
  let outDir = 'dist';
  let isBuild = false;

  return {
    name: 'ahadu-pwa-service-worker',
    configResolved(config) {
      resolvedRoot = config.root;
      outDir = config.build.outDir;
      isBuild = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname !== '/sw.js') {
          next();
          return;
        }
        const manifest = devPrecacheManifest(server.config.root);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Service-Worker-Allowed', '/');
        res.end(renderServiceWorker('dev', manifest));
      });
    },
    closeBundle() {
      if (!isBuild) return;
      const target = path.resolve(resolvedRoot, outDir);
      if (!fs.existsSync(target)) return;
      const files = walkFiles(target).filter((file) => {
        return (
          file !== 'sw.js' &&
          !file.startsWith('_') &&
          !file.endsWith('.map') &&
          !file.endsWith('.DS_Store')
        );
      });
      const manifest = Array.from(new Set(['/', ...files.map((file) => `/${file}`)]));
      const hash = crypto.createHash('sha256');
      hash.update(manifest.join('\n'));
      for (const file of files) {
        const stat = fs.statSync(path.join(target, file));
        hash.update(`${file}:${stat.size}`);
      }
      const buildId = hash.digest('hex').slice(0, 12);
      fs.writeFileSync(path.join(target, 'sw.js'), renderServiceWorker(buildId, manifest));
    },
  };
}

export default defineConfig({
  plugins: [react(), pwaServiceWorkerPlugin()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  worker: {
    format: 'es',
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
