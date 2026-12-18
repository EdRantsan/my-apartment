import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');

  return {
    plugins: [react(), tailwindcss()],
    // GitHub Pages serves project sites under /<repo-name>/; overridden by CI via VITE_BASE_PATH.
    base: env.VITE_BASE_PATH || '/',
    build: {
      rollupOptions: {
        onwarn(warning, warn) {
          // three-gpu-pathtracer@0.0.30 intentionally feature-detects THREE.GPUTimer (Three r188+)
          // via optional member check `THREE.GPUTimer ? ... : null` in PathTracerBackend.js.
          if (
            warning.code === 'MISSING_EXPORT' &&
            warning.exporter?.includes('three.webgpu.js') &&
            warning.id?.includes('PathTracerBackend.js')
          ) {
            return;
          }
          warn(warning);
        },
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/') ||
              id.includes('node_modules/zustand/') ||
              id.includes('node_modules/lucide-react/')
            ) {
              return 'app-vendor';
            }
            if (
              id.includes('three-gpu-pathtracer') ||
              id.includes('three-mesh-bvh') ||
              id.includes('oidn-webgpu') ||
              id.includes('@petamoriken/float16') ||
              id.includes('three.webgpu') ||
              id.includes('three.tsl')
            ) {
              return 'three-pathtracer';
            }
            if (id.includes('node_modules/three/')) return 'three-core';
            if (
              id.includes('@react-three/postprocessing') ||
              id.includes('node_modules/postprocessing') ||
              id.includes('node_modules/n8ao')
            ) {
              return 'three-postprocessing';
            }
            return undefined;
          },
        },
      },
    },
  };
});
