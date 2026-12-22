import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 2500,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: 'vendor-firebase', test: /node_modules[\\/]@?firebase[\\/]/ },
              { name: 'vendor-lucide', test: /node_modules[\\/]lucide-react[\\/]/ },
              { name: 'vendor-misc', test: /node_modules[\\/]/ },
              { name: 'data-vocab', test: /src[\\/]data[\\/]vocab[\\/]/ },
              { name: 'data-listening', test: /src[\\/]data[\\/]listening[\\/]/ },
              { name: 'data-dialogues', test: /src[\\/]data[\\/]dialogues[\\/]/ },
              { name: 'data-curriculum', test: /src[\\/]data[\\/]/ },
            ],
          },
        },
      },
    },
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
