import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wasmTarget = path.join(rootDir, 'public', 'mediapipe', 'wasm');
const wasmSource = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');

if (!existsSync(wasmTarget) && existsSync(wasmSource)) {
  cpSync(wasmSource, wasmTarget, { recursive: true });
}

export default defineConfig({
  root: rootDir,
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5179,
    host: '127.0.0.1',
    strictPort: true,
  },
  build: {
    outDir: path.join(rootDir, 'dist'),
    emptyOutDir: true,
  },
});
