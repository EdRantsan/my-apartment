# WebApartment

Interactive 2D/3D apartment floorplan and interior visualization app with CAD-accurate dimensions (`1 unit = 1 cm`), realistic materials and furniture, **First-Person Walk Mode** with a 1:1 courtyard neighborhood exterior, and a lazy-loaded `2K/4K` WebGPU Path-Tracer with Intel Open Image Denoise (OIDN).

**Live Demo:** https://edrantsan.github.io/my-apartment/

## Features

- **2D Floorplan & Finishes Mode:** High-FPS SVG canvas (`requestAnimationFrame` Pan/Zoom, multi-touch pinch, infinite metric grid, LOD dimensions, precision Ruler with corner/midpoint/edge snapping and smart alignment guides, SVG/PNG export).
- **Interactive 3D Viewport:** On-demand rendering (`frameloop="demand"`), real-time solar trajectory simulator aligned to compass azimuth, cutaway walls (`120 cm` / `260 cm`), interactive 3D doors & appliances, GLB furniture models, lazy-loaded exterior courtyard neighborhood, and a toggleable `Shift+P` WebGL performance HUD.
- **First-Person Walk Mode:** Eye-level navigation (`162 cm`) with wall/shaft/closed-door/balcony-railing collision physics, built-in and persistent custom camera bookmarks, and mobile virtual thumbstick controls.
- **GPU Path-Tracing Photo Render:** Lazy-loaded `WebGPUPathTracer` + OIDN denoiser (`0 KB` initial bundle impact) with automatic high-resolution WebGL fallback, `HD / Full HD / 2K / 4K` presets, live sample progress tracking, and PNG export.

## Tech Stack

- **Core:** Vite 6, React 19, TypeScript 7 (`strict: true`), Tailwind CSS v4, Zustand
- **3D Engine:** Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` (`N8AO`, `SMAA`, Khronos PBR Neutral)
- **Path Tracing (lazy):** `three-gpu-pathtracer` (`WebGPUPathTracer`), `three-mesh-bvh`, `oidn-webgpu`
- **Quality & Testing:** Oxlint, Vitest

## Local Development

```bash
npm install --legacy-peer-deps
npm run dev
```

Lint, tests, type-checking, and production build:

```bash
npm run lint
npm test
npm run typecheck
npm run build
npm run preview
```

## GitHub Pages Deployment

The included workflow ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) automatically runs lint, unit tests, builds `dist/` with the repository's `VITE_BASE_PATH`, and deploys to **GitHub Pages** on pushes to `main`.

1. Open repository **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. Push to `main` (or run the workflow manually via **Actions → Deploy to GitHub Pages**).

Search engine indexing is disabled by default (`<meta name="robots" content="noindex, nofollow">` in `index.html` and `Disallow: /` in `public/robots.txt`).

## License

The source code in this repository is licensed under the [MIT License](LICENSE). Open-source binary components and public-domain assets (Google Draco, Intel OIDN weights, Poly Haven CC0 textures) are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Third-party 3D models, textures, and album artwork included for personal visualization remain the property of their respective copyright holders and are not covered by the MIT license.
