import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['pdfjs-dist'],
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-pdf-lib': ['pdf-lib'],
          'vendor-pdfjs': ['pdfjs-dist'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});
