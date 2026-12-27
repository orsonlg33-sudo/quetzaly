import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {createHash} from 'crypto';
import fs from 'fs';
import {defineConfig, type Plugin} from 'vite';

/** Stamps the service worker with this build's ID and files, so each deploy is a new version. */
function stampServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    writeBundle(_options, bundle) {
      const swPath = path.join(outDir, 'sw.js');
      // .woff files are only a fallback for browsers without woff2
      const files = Object.keys(bundle).filter((f) => /\.(js|css|woff2)$/.test(f)).sort();
      const hash = createHash('sha256');
      const source = fs.readFileSync(swPath, 'utf8');
      hash.update(source);
      hash.update(fs.readFileSync(path.join(outDir, 'index.html')));
      for (const f of files) hash.update(f);
      fs.writeFileSync(
        swPath,
        source
          .replace('__BUILD_ID__', hash.digest('hex').slice(0, 12))
          .replace('/* __BUILD_FILES__ */', files.map((f) => JSON.stringify(`/${f}`)).join(', '))
      );
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), stampServiceWorker()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
