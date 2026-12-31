import path from 'path';
import { defineConfig } from 'vite';

/** The scanner test page. Built apart from the app so none of its files reach the app or its offline cache. */
export default defineConfig({
  root: __dirname,
  base: '/scan-test/',
  resolve: {
    // The plain engine: a third the download, and not the Asyncify build, which is reported to crash on iOS 26 (WebKit bug 304810)
    alias: [{ find: /^onnxruntime-web$/, replacement: 'onnxruntime-web/wasm' }],
  },
  worker: { format: 'es' },
  build: { target: 'es2022', outDir: path.resolve(__dirname, '../dist/scan-test'), emptyOutDir: true },
});
