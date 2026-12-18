import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { buildIsolatedRenderScene, type PhotoRenderSunInfo } from './photoRenderScene';

export type { PhotoRenderSunInfo };

export interface PhotoRenderModalProps {
  sourceScene: THREE.Scene;
  sourceCamera: THREE.PerspectiveCamera;
  sunInfo: PhotoRenderSunInfo;
  isWalkMode: boolean;
  apartmentCode: string;
  onClose: () => void;
}

interface ResolutionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

const RESOLUTIONS: ResolutionPreset[] = [
  { id: 'hd', label: 'HD 1280×720', width: 1280, height: 720 },
  { id: 'fhd', label: 'Full HD 1920×1080', width: 1920, height: 1080 },
  { id: '2k', label: '2K 2560×1440', width: 2560, height: 1440 },
  { id: '4k', label: '4K 3840×2160', width: 3840, height: 2160 },
];

const SAMPLE_PRESETS = [
  { id: 'studio', label: 'Студия (256)', samples: 256, bounces: 6 },
  { id: 'ultra', label: 'Ультра (512)', samples: 512, bounces: 8 },
];

type RenderEngineMode = 'webgpu-pathtracer' | 'webgl-hq-fallback';
type RenderStage = 'init' | 'building' | 'compiling' | 'rendering' | 'denoising' | 'complete' | 'error';

interface BackgroundTicker {
  schedule: (delayMs: number, cb: () => void) => void;
  cancel: () => void;
  dispose: () => void;
}

/**
 * Lightweight inline Web Worker timer so hidden/occluded browser tabs keep driving
 * WebGPU path-tracing without hitting Chromium's 0 Hz rAF pause or 1 Hz main-thread timer throttle.
 */
function createBackgroundTicker(): BackgroundTicker {
  let pendingCb: (() => void) | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let worker: Worker | null = null;
  let workerUrl: string | null = null;

  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    try {
      const src = `
        let timerId = null;
        self.onmessage = (e) => {
          if (timerId !== null) {
            clearTimeout(timerId);
            timerId = null;
          }
          if (e.data && e.data.type === 'schedule') {
            const delay = Math.max(0, Number(e.data.delayMs) || 0);
            if (delay === 0) {
              self.postMessage('tick');
            } else {
              timerId = setTimeout(() => {
                timerId = null;
                self.postMessage('tick');
              }, delay);
            }
          }
        };
      `;
      const blob = new Blob([src], { type: 'application/javascript' });
      workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
      worker.onmessage = () => {
        const cb = pendingCb;
        pendingCb = null;
        cb?.();
      };
    } catch {
      worker = null;
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = null;
      }
    }
  }

  return {
    schedule(delayMs, cb) {
      pendingCb = cb;
      if (worker) {
        worker.postMessage({ type: 'schedule', delayMs });
      } else {
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(() => {
          fallbackTimer = null;
          const fn = pendingCb;
          pendingCb = null;
          fn?.();
        }, Math.max(0, delayMs));
      }
    },
    cancel() {
      pendingCb = null;
      if (worker) {
        worker.postMessage({ type: 'cancel' });
      }
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    },
    dispose() {
      this.cancel();
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = null;
      }
    },
  };
}

/**
 * Synchronously copies a live WebGPU/WebGL canvas onto a 2D offscreen buffer before the
 * swapchain texture is presented/cleared, then asynchronously encodes a lossless PNG Blob.
 */
function captureCanvasPngBlob(sourceCanvas: HTMLCanvasElement): Promise<Blob | null> {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  if (w <= 0 || h <= 0) return Promise.resolve(null);

  try {
    const copyCanvas = document.createElement('canvas');
    copyCanvas.width = w;
    copyCanvas.height = h;
    const ctx = copyCanvas.getContext('2d');
    if (!ctx) return Promise.resolve(null);
    ctx.drawImage(sourceCanvas, 0, 0, w, h);

    return new Promise<Blob | null>((resolve) => {
      copyCanvas.toBlob(
        (blob) => {
          copyCanvas.width = 1;
          copyCanvas.height = 1;
          resolve(blob);
        },
        'image/png',
      );
    });
  } catch {
    return Promise.resolve(null);
  }
}

export const PhotoRenderModal: React.FC<PhotoRenderModalProps> = ({
  sourceScene,
  sourceCamera,
  sunInfo,
  isWalkMode,
  apartmentCode,
  onClose,
}) => {
  const [resId, setResId] = useState<string>('fhd');
  const [samplePresetId, setSamplePresetId] = useState<string>('studio');
  const [runCounter, setRunCounter] = useState(0);
  const [paused, setPaused] = useState(false);

  const [engineMode, setEngineMode] = useState<RenderEngineMode>('webgpu-pathtracer');
  const [stage, setStage] = useState<RenderStage>('init');
  const [currentSamples, setCurrentSamples] = useState(0);
  const [denoiseProgress, setDenoiseProgress] = useState(0);
  const [denoisedByOidn, setDenoisedByOidn] = useState(false);
  const [samplesPerSec, setSamplesPerSec] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [completedPngUrl, setCompletedPngUrl] = useState<string | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  const capturePngRef = useRef<(() => void) | null>(null);
  const completedPngUrlRef = useRef<string | null>(null);

  // Snapshot live scene/camera/sun references so unrelated parent re-renders never reset an active render
  const snapshotRef = useRef({ sourceScene, sourceCamera, sunInfo, isWalkMode });
  useLayoutEffect(() => {
    snapshotRef.current = { sourceScene, sourceCamera, sunInfo, isWalkMode };
  }, [sourceScene, sourceCamera, sunInfo, isWalkMode]);

  const resolution = RESOLUTIONS.find((r) => r.id === resId) ?? RESOLUTIONS[1];
  const samplePreset = SAMPLE_PRESETS.find((s) => s.id === samplePresetId) ?? SAMPLE_PRESETS[0];

  // Block global app hotkeys (1/2/3/M/C/G/F/[) while modal is open; allow Esc to close cleanly
  useEffect(() => {
    const onKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => window.removeEventListener('keydown', onKeyDownCapture, true);
  }, [onClose]);

  const triggerPngDownloadFromUrl = useCallback(
    (url: string) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `apartment-${apartmentCode}-render-${resolution.width}x${resolution.height}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [apartmentCode, resolution.height, resolution.width],
  );

  const triggerPngDownloadFromCanvas = useCallback(
    (canvas: HTMLCanvasElement) => {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        triggerPngDownloadFromUrl(dataUrl);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Не удалось сохранить PNG с холста рендера.',
        );
      }
    },
    [triggerPngDownloadFromUrl],
  );

  const handleTogglePause = () => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      if (!next) {
        resumeLoopRef.current?.();
      }
      return next;
    });
  };

  const handleDownloadClick = () => {
    if (completedPngUrlRef.current) {
      triggerPngDownloadFromUrl(completedPngUrlRef.current);
      return;
    }
    capturePngRef.current?.();
  };

  // Prevent laptop/screen sleep via Screen Wake Lock API while render is actively running
  useEffect(() => {
    const isActivelyRendering =
      !paused &&
      (stage === 'init' ||
        stage === 'building' ||
        stage === 'compiling' ||
        stage === 'rendering' ||
        stage === 'denoising');
    if (!isActivelyRendering) return;

    type WakeLockSentinelLike = { release: () => Promise<void> };
    const navWakeLock = (
      navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      }
    ).wakeLock;
    if (!navWakeLock) return;

    let active = true;
    let sentinel: WakeLockSentinelLike | null = null;

    const acquire = async () => {
      if (!active || document.hidden || sentinel) return;
      try {
        const lock = await navWakeLock.request('screen');
        if (!active) {
          void lock.release().catch(() => {});
          return;
        }
        sentinel = lock;
      } catch {
        // Ignore if browser/OS denies wake lock
      }
    };

    const onVisibility = () => {
      if (!document.hidden) {
        sentinel = null;
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [paused, stage]);

  // Show live render progress right on the browser tab title so user can monitor from other tabs
  useEffect(() => {
    const prevTitle = document.title;
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    const pct =
      stage === 'denoising'
        ? denoiseProgress
        : Math.min(100, Math.round((currentSamples / Math.max(1, samplePreset.samples)) * 100));

    if (stage === 'complete') {
      document.title = '✓ Готово · Фоторендер — Apartment';
    } else if (stage === 'error') {
      document.title = 'Ошибка · Фоторендер — Apartment';
    } else if (stage === 'denoising') {
      document.title = `OIDN ${denoiseProgress}% · Фоторендер`;
    } else if (stage === 'rendering') {
      document.title = paused
        ? `Пауза ${pct}% · Фоторендер`
        : `${pct}% · Фоторендер — Apartment`;
    } else {
      document.title = 'Подготовка · Фоторендер — Apartment';
    }
  }, [currentSamples, denoiseProgress, paused, samplePreset.samples, stage]);

  useEffect(() => {
    let cancelled = false;
    let rafId: number | null = null;
    const host = canvasHostRef.current;
    if (!host) return;

    const {
      sourceScene: snapScene,
      sourceCamera: snapCamera,
      sunInfo: snapSun,
      isWalkMode: snapWalkMode,
    } = snapshotRef.current;

    // Create a fresh canvas per run so switching between WebGPU and WebGL contexts is always clean
    host.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.width = resolution.width;
    canvas.height = resolution.height;
    canvas.className = 'max-h-full max-w-full object-contain rounded-lg shadow-inner bg-[#1C1917]';
    host.appendChild(canvas);
    capturePngRef.current = null;
    resumeLoopRef.current = null;

    setStage('init');
    setCurrentSamples(0);
    setDenoiseProgress(0);
    setDenoisedByOidn(false);
    setSamplesPerSec(0);
    setElapsedSec(0);
    setErrorMsg(null);
    setFallbackNote(null);
    setPaused(false);
    pausedRef.current = false;
    if (completedPngUrlRef.current) {
      URL.revokeObjectURL(completedPngUrlRef.current);
      completedPngUrlRef.current = null;
    }
    setCompletedPngUrl(null);

    // Hold a lightweight Web Lock while rendering/awaiting visible snapshot so Chromium
    // does not freeze or discard this background tab during long 2K/4K renders
    let releaseWebLock: (() => void) | null = null;
    const navLocks = (
      navigator as Navigator & {
        locks?: { request: (name: string, cb: () => Promise<void>) => Promise<void> };
      }
    ).locks;
    if (navLocks) {
      void navLocks
        .request('webapartment-photorender-active', () => {
          return new Promise<void>((resolve) => {
            if (cancelled) {
              resolve();
              return;
            }
            releaseWebLock = resolve;
          });
        })
        .catch(() => {});
    }

    const releaseRenderLock = () => {
      if (releaseWebLock) {
        const fn = releaseWebLock;
        releaseWebLock = null;
        fn();
      }
    };

    let cleanupFn: (() => void) | null = null;

    const runRender = async () => {
      const startTime = performance.now();

      // Clone active camera at exact target aspect ratio
      const renderCam = new THREE.PerspectiveCamera(
        snapCamera.fov,
        resolution.width / resolution.height,
        snapCamera.near,
        snapCamera.far,
      );
      renderCam.position.copy(snapCamera.position);
      renderCam.quaternion.copy(snapCamera.quaternion);
      renderCam.updateProjectionMatrix();
      renderCam.updateMatrixWorld(true);

      // Check WebGPU availability
      let hasWebGpu = false;
      try {
        const navGpu = (
          navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }
        ).gpu;
        if (navGpu) {
          const adapter = await navGpu.requestAdapter();
          hasWebGpu = Boolean(adapter);
        }
      } catch {
        hasWebGpu = false;
      }

      if (cancelled) return;

      if (hasWebGpu) {
        try {
          setEngineMode('webgpu-pathtracer');
          setStage('building');

          const [
            { WebGPURenderer },
            { WebGPUPathTracer, OIDNDenoiser },
            { ProceduralEquirectTexture },
            { initUNetFromURL },
          ] = await Promise.all([
            import('three/webgpu'),
            import('three-gpu-pathtracer/webgpu'),
            import('three-gpu-pathtracer'),
            import('oidn-webgpu'),
          ]);

          if (cancelled) return;

          // Physical HDR equirectangular sky with real solar disc & Mie halo aligned to sunPos
          const envTex = new ProceduralEquirectTexture(512, 256);
          const sunDir = new THREE.Vector3(
            snapSun.sunPos[0] - 4.7,
            snapSun.sunPos[1],
            snapSun.sunPos[2] - 5.2,
          ).normalize();
          const zenithColor = new THREE.Color(snapSun.hemiSky);
          const horizonColor = new THREE.Color(snapSun.horizonHex);
          const groundColor = new THREE.Color(snapSun.hemiGround);
          const sunTint = new THREE.Color(snapSun.sunColor);
          const rayDir = new THREE.Vector3();

          envTex.generationCallback = (polar, _uv, _coord, outColor) => {
            // Exact equirectangular direction convention matching three-gpu-pathtracer/src/webgpu/nodes/sampling.wgsl.js:215
            const sinPhi = Math.sin(polar.phi);
            rayDir.set(
              sinPhi * Math.cos(polar.theta),
              Math.cos(polar.phi),
              sinPhi * Math.sin(polar.theta),
            );
            if (rayDir.y >= 0) {
              const skyT = Math.pow(rayDir.y, 0.52);
              outColor.lerpColors(horizonColor, zenithColor, skyT);
              const cosTheta = Math.max(0, rayDir.dot(sunDir));
              // Atmospheric Mie scattering halo + balanced HDR solar disc (avoids competing with DirectionalLight sun)
              const mieHalo = Math.pow(cosTheta, 16) * 0.45 + Math.pow(cosTheta, 128) * 1.4;
              outColor.r += sunTint.r * mieHalo;
              outColor.g += sunTint.g * mieHalo;
              outColor.b += sunTint.b * mieHalo;
              if (cosTheta > 0.9991) {
                const disc = (cosTheta - 0.9991) / 0.0009;
                const sunGain = 3.0 * disc;
                outColor.r += sunTint.r * sunGain;
                outColor.g += sunTint.g * sunGain;
                outColor.b += sunTint.b * sunGain;
              }
            } else {
              const groundT = Math.pow(Math.min(1, -rayDir.y * 2.4), 0.75);
              outColor.lerpColors(horizonColor, groundColor, groundT);
            }
          };
          envTex.update();

          const { scene: ptScene, disposableMaterials, disposableGeometries } =
            buildIsolatedRenderScene(snapScene, snapSun, envTex, snapWalkMode);

          const renderer = new WebGPURenderer({
            canvas,
            antialias: false,
          });
          // Filmic AgX tone mapping (Blender 4.x Cycles standard) for natural highlight roll-off & rich wood depth
          renderer.toneMapping = THREE.AgXToneMapping;
          renderer.toneMappingExposure = 1.08;
          await renderer.init();

          const destroyWebGpuDevice = (gpuRenderer: unknown) => {
            try {
              const r = gpuRenderer as {
                backend?: { device?: { destroy?: () => void }; context?: { unconfigure?: () => void } };
              };
              r.backend?.context?.unconfigure?.();
              r.backend?.device?.destroy?.();
            } catch {
              // Ignore if device was already destroyed
            }
          };

          const detachCanvas = (el: HTMLCanvasElement) => {
            try {
              el.width = 1;
              el.height = 1;
              if (el.parentNode) el.parentNode.removeChild(el);
            } catch {
              // Ignore DOM race
            }
          };

          if (cancelled) {
            try {
              renderer.dispose();
            } catch {
              // Ignore
            }
            destroyWebGpuDevice(renderer);
            detachCanvas(canvas);
            envTex.dispose();
            disposableMaterials.forEach((m) => m.dispose());
            disposableGeometries.forEach((g) => g.dispose());
            return;
          }

          renderer.setPixelRatio(1);
          renderer.setSize(resolution.width, resolution.height, false);

          const pathTracer = new WebGPUPathTracer(renderer);
          pathTracer.maxBounces = samplePreset.bounces;
          pathTracer.maxSamples = samplePreset.samples;
          pathTracer.dynamicLowRes = false;
          // Suppress glossy clearcoat/chrome fireflies while preserving crisp natural reflections
          pathTracer.filterGlossyFactor = 0.75;
          pathTracer.clampDirect = 6.0;
          pathTracer.clampIndirect = 3.0;
          pathTracer.setMultipleImportanceSampling(true);

          // Studio-grade Intel Open Image Denoise (OIDN Large U-Net) guided by Albedo + Normal aux buffers
          const auxWeightsUrl = `${import.meta.env.BASE_URL}oidn/rt_hdr_calb_cnrm_large.tza`;
          const denoiser = new OIDNDenoiser({
            initUNetFromURL,
            auxWeightsUrl,
            useAuxiliaryBuffers: true,
            maxTileSize: 512,
          });

          let denoiserFailed = false;
          let samplesFinished = false;
          let localStage: RenderStage = 'compiling';
          let needsPresentOnVisible = false;
          let scheduleToken = 0;

          const bgTicker = createBackgroundTicker();
          const gpuQueue = (
            renderer as unknown as {
              backend?: { device?: { queue?: { onSubmittedWorkDone?: () => Promise<void> } } };
            }
          ).backend?.device?.queue;

          const cancelScheduledTick = () => {
            scheduleToken++;
            if (rafId !== null) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            bgTicker.cancel();
          };

          const presentAndSnapshotCompleted = () => {
            if (cancelled || disposed) return;
            pathTracer.renderToCanvas = true;
            pathTracer.renderTo(null);
            needsPresentOnVisible = false;

            void captureCanvasPngBlob(canvas).then((blob) => {
              if (cancelled || disposed) return;
              if (blob && blob.size > 0) {
                const url = URL.createObjectURL(blob);
                if (completedPngUrlRef.current) {
                  URL.revokeObjectURL(completedPngUrlRef.current);
                }
                completedPngUrlRef.current = url;
                setCompletedPngUrl(url);
              }
              releaseRenderLock();
            });
          };

          const onDenoiserProgress = (e: { progress?: number }) => {
            if (cancelled) return;
            const pct = Math.min(100, Math.round((e.progress ?? 0) * 100));
            setDenoiseProgress(pct);
            if (localStage !== 'denoising' && localStage !== 'complete') {
              localStage = 'denoising';
              setStage('denoising');
            }
          };

          const onDenoiserError = (e: { error?: unknown }) => {
            if (cancelled) return;
            denoiserFailed = true;
            console.warn('[PhotoRenderModal] OIDN WebGPU denoiser failed, keeping raw render:', e.error);
            setFallbackNote(
              'AI-шумоподавление (OIDN) не запустилось на этом GPU — сохранён чистый Path-Tracing.',
            );
          };

          denoiser.addEventListener('progress', onDenoiserProgress as never);
          denoiser.addEventListener('error', onDenoiserError as never);
          // Attach BEFORE setScene so WebGPUPathTracer accumulates clean Albedo + Normal aux buffers from sample 1
          pathTracer.setDenoiser(denoiser);

          let disposed = false;
          let onVisibilityChangeRef: (() => void) | null = null;

          const disposeAllWebGpu = () => {
            if (disposed) return;
            disposed = true;
            cancelScheduledTick();
            bgTicker.dispose();
            if (onVisibilityChangeRef) {
              document.removeEventListener('visibilitychange', onVisibilityChangeRef);
              onVisibilityChangeRef = null;
            }
            releaseRenderLock();
            capturePngRef.current = null;
            resumeLoopRef.current = null;
            denoiser.removeEventListener('progress', onDenoiserProgress as never);
            denoiser.removeEventListener('error', onDenoiserError as never);
            try {
              pathTracer.dispose();
            } catch {
              // Ignore dispose race
            }
            try {
              denoiser.dispose();
            } catch {
              // Ignore dispose race
            }
            try {
              renderer.dispose();
            } catch {
              // Ignore dispose race
            }
            // Immediately abort any in-flight WebGPU path-tracing/OIDN compute queues so
            // Chromium's shared D3D12/ANGLE GPU process releases VRAM & stops stalling WebGL2
            destroyWebGpuDevice(renderer);
            detachCanvas(canvas);
            envTex.dispose();
            disposableMaterials.forEach((m) => m.dispose());
            disposableGeometries.forEach((g) => g.dispose());
          };

          cleanupFn = disposeAllWebGpu;

          await pathTracer.setScene(ptScene, renderCam);
          if (cancelled) {
            // Re-run safe cleanup in case setScene finished right after unmount and allocated BVH buffers
            try {
              pathTracer.dispose();
            } catch {
              // Ignore
            }
            disposeAllWebGpu();
            return;
          }

          setStage('compiling');

          // Synchronously present & read back WebGPU swapchain inside an animation frame so PNG is never blank
          capturePngRef.current = () => {
            if (completedPngUrlRef.current) {
              triggerPngDownloadFromUrl(completedPngUrlRef.current);
              return;
            }
            requestAnimationFrame(() => {
              if (cancelled || disposed) return;
              pathTracer.renderTo(null);
              triggerPngDownloadFromCanvas(canvas);
            });
          };

          let frameTick = 0;
          let pollingStats = false;

          const scheduleNextTick = (idleDelayMs = 0) => {
            cancelScheduledTick();
            if (cancelled || disposed || pausedRef.current || localStage === 'complete') return;

            const token = scheduleToken;
            if (!document.hidden) {
              rafId = requestAnimationFrame(tick);
              return;
            }

            // Hidden/occluded tab: drive WebGPU offscreen without swapchain presentation.
            // During active raytracing, wait for the GPU fence (onSubmittedWorkDone) for full
            // throughput with natural backpressure; during compile/OIDN, pace via Web Worker.
            if (idleDelayMs > 0 || !gpuQueue?.onSubmittedWorkDone) {
              bgTicker.schedule(idleDelayMs > 0 ? idleDelayMs : 16, () => {
                if (cancelled || disposed || token !== scheduleToken) return;
                tick();
              });
              return;
            }

            void gpuQueue
              .onSubmittedWorkDone()
              .then(() => {
                if (cancelled || disposed || token !== scheduleToken) return;
                bgTicker.schedule(0, () => {
                  if (cancelled || disposed || token !== scheduleToken) return;
                  tick();
                });
              })
              .catch(() => {
                if (cancelled || disposed || token !== scheduleToken) return;
                bgTicker.schedule(16, () => {
                  if (cancelled || disposed || token !== scheduleToken) return;
                  tick();
                });
              });
          };

          const tick = () => {
            rafId = null;
            if (cancelled || disposed) return;
            if (pausedRef.current) return; // Zero CPU/GPU spin while paused

            // Skip canvas swapchain blitting while tab/window is hidden so WebGPU runs pure compute
            pathTracer.renderToCanvas = !document.hidden;

            if (pathTracer.complete || (samplesFinished && denoiserFailed)) {
              localStage = 'complete';
              setCurrentSamples(samplePreset.samples);
              if (denoiser.complete) {
                setDenoiseProgress(100);
                setDenoisedByOidn(true);
              }
              setElapsedSec((performance.now() - startTime) / 1000);
              setStage('complete');

              if (!document.hidden) {
                presentAndSnapshotCompleted();
              } else {
                // Present & snapshot to RAM the instant the user returns to this tab
                needsPresentOnVisible = true;
              }
              return;
            }

            pathTracer.renderSample();
            frameTick++;

            if (denoiser.running && localStage !== 'denoising') {
              samplesFinished = true;
              localStage = 'denoising';
              setCurrentSamples(samplePreset.samples);
              setStage('denoising');
            } else if (!pathTracer.compiling && localStage === 'compiling') {
              localStage = 'rendering';
              setStage('rendering');
            }

            if (frameTick % 10 === 0 && !pollingStats && !samplesFinished) {
              pollingStats = true;
              void pathTracer
                .getSampleCountsAsync()
                .then((counts) => {
                  pollingStats = false;
                  if (cancelled || disposed) return;
                  setCurrentSamples(Math.round(counts.avg));
                  setSamplesPerSec(Math.round(counts.samplesPerSecond * 10) / 10);
                  setElapsedSec((performance.now() - startTime) / 1000);
                  if (counts.finished >= 1) {
                    samplesFinished = true;
                    setCurrentSamples(samplePreset.samples);
                    if (!denoiserFailed && !denoiser.complete) {
                      localStage = 'denoising';
                      setStage('denoising');
                    }
                  }
                })
                .catch(() => {
                  pollingStats = false;
                });
            } else if (samplesFinished && frameTick % 10 === 0) {
              setElapsedSec((performance.now() - startTime) / 1000);
            }

            if (localStage !== 'complete') {
              const isWaitingAsyncStage = pathTracer.compiling || denoiser.running || samplesFinished;
              scheduleNextTick(isWaitingAsyncStage ? 50 : 0);
            }
          };

          const handleVisibilityChange = () => {
            if (cancelled || disposed) return;
            pathTracer.renderToCanvas = !document.hidden;

            if (!document.hidden) {
              if (localStage === 'complete') {
                if (needsPresentOnVisible) {
                  requestAnimationFrame(() => {
                    presentAndSnapshotCompleted();
                  });
                }
                return;
              }
              if (!pausedRef.current) {
                // Immediately repaint accumulated progress & switch back to smooth 60 Hz rAF
                requestAnimationFrame(() => {
                  if (cancelled || disposed || document.hidden) return;
                  if (localStage === 'rendering' || localStage === 'denoising') {
                    pathTracer.renderTo(null);
                  }
                  scheduleNextTick(0);
                });
              }
            } else if (localStage !== 'complete' && !pausedRef.current) {
              // Tab hidden or window occluded: switch immediately from paused rAF to GPU-fence/Worker loop
              const isWaitingAsyncStage = pathTracer.compiling || denoiser.running || samplesFinished;
              scheduleNextTick(isWaitingAsyncStage ? 50 : 0);
            }
          };

          onVisibilityChangeRef = handleVisibilityChange;
          document.addEventListener('visibilitychange', handleVisibilityChange);

          resumeLoopRef.current = () => {
            if (!cancelled && !disposed && localStage !== 'complete' && !pathTracer.complete) {
              scheduleNextTick(0);
            }
          };

          scheduleNextTick(0);
          return;
        } catch (gpuErr) {
          if (cancelled) return;
          console.warn(
            '[PhotoRenderModal] WebGPU path tracer unavailable, falling back to HQ WebGL:',
            gpuErr,
          );
          setFallbackNote(
            'WebGPU Path-Tracer не запустился на этом GPU — выполнен высокоточный 2K/4K WebGL-рендер.',
          );
        }
      } else {
        setFallbackNote(
          'Браузер не поддерживает WebGPU — выполнен высокоточный 2K/4K WebGL-рендер.',
        );
      }

      // Fallback Path B: High-Res Offline WebGLRenderer (4096px shadows + Neutral tone mapping)
      try {
        setEngineMode('webgl-hq-fallback');
        setStage('rendering');

        // Re-create clean canvas in case WebGPU already bound a context to the previous one
        host.innerHTML = '';
        const glCanvas = document.createElement('canvas');
        glCanvas.width = resolution.width;
        glCanvas.height = resolution.height;
        glCanvas.className =
          'max-h-full max-w-full object-contain rounded-lg shadow-inner bg-[#1C1917]';
        host.appendChild(glCanvas);

        const { scene: glScene, disposableMaterials, disposableGeometries } =
          buildIsolatedRenderScene(snapScene, snapSun, null, snapWalkMode);
        glScene.add(new THREE.AmbientLight(snapSun.ambientColor, snapSun.ambientIntensity + 0.2));
        glScene.add(new THREE.HemisphereLight(snapSun.hemiSky, snapSun.hemiGround, 0.85));

        const glRenderer = new THREE.WebGLRenderer({
          canvas: glCanvas,
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
        glRenderer.shadowMap.enabled = true;
        glRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
        glRenderer.toneMapping = THREE.NeutralToneMapping;
        glRenderer.toneMappingExposure = 1.02;
        glRenderer.setPixelRatio(1);
        glRenderer.setSize(resolution.width, resolution.height, false);
        glRenderer.render(glScene, renderCam);

        cleanupFn = () => {
          capturePngRef.current = null;
          try {
            glRenderer.forceContextLoss();
          } catch {
            // Ignore
          }
          glRenderer.dispose();
          glCanvas.width = 1;
          glCanvas.height = 1;
          if (glCanvas.parentNode) glCanvas.parentNode.removeChild(glCanvas);
          disposableMaterials.forEach((m) => m.dispose());
          disposableGeometries.forEach((g) => g.dispose());
        };

        capturePngRef.current = () => {
          triggerPngDownloadFromCanvas(glCanvas);
        };

        void captureCanvasPngBlob(glCanvas).then((blob) => {
          if (cancelled || !blob || blob.size <= 0) return;
          const url = URL.createObjectURL(blob);
          if (completedPngUrlRef.current) {
            URL.revokeObjectURL(completedPngUrlRef.current);
          }
          completedPngUrlRef.current = url;
          setCompletedPngUrl(url);
        });
        releaseRenderLock();

        setCurrentSamples(samplePreset.samples);
        setElapsedSec((performance.now() - startTime) / 1000);
        setStage('complete');
      } catch (err) {
        releaseRenderLock();
        if (!cancelled) {
          setStage('error');
          setErrorMsg(err instanceof Error ? err.message : 'Не удалось выполнить фоторендер.');
        }
      }
    };

    void runRender();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      releaseRenderLock();
      cleanupFn?.();
      if (completedPngUrlRef.current) {
        URL.revokeObjectURL(completedPngUrlRef.current);
        completedPngUrlRef.current = null;
      }
    };
  }, [
    resolution.height,
    resolution.width,
    runCounter,
    samplePreset.bounces,
    samplePreset.samples,
    triggerPngDownloadFromCanvas,
    triggerPngDownloadFromUrl,
  ]);

  const progressPct =
    stage === 'denoising'
      ? denoiseProgress
      : Math.min(100, Math.round((currentSamples / Math.max(1, samplePreset.samples)) * 100));

  const stageLabel: Record<RenderStage, string> = {
    init: 'Инициализация GPU…',
    building: 'Построение BVH-геометрии…',
    compiling: 'Компиляция трассировщика…',
    rendering: paused ? 'На паузе' : 'Трассировка лучей…',
    denoising: 'AI-шумоподавление (Intel OIDN)…',
    complete: denoisedByOidn ? 'Рендер готов · OIDN AI' : 'Рендер готов',
    error: 'Ошибка рендера',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/75 p-4 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#DFDBD0] bg-[#FCFBF8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E1D7] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917]">
                Фоторендер (GPU Path-Tracing)
              </h2>
              <p className="text-[11px] text-[#78716C]">
                {engineMode === 'webgpu-pathtracer'
                  ? 'Физически корректный свет + оконные порталы + AI-шумодав Intel OIDN (Albedo + Normal)'
                  : 'Высокодетализированный рендер в высоком разрешении'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#EAE6DC] hover:text-[#1C1917] transition-colors cursor-pointer"
            title="Закрыть (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Settings Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E1D7] bg-[#F6F4EE] px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[#EAE6DC] p-0.5">
              {RESOLUTIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setResId(r.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    resId === r.id
                      ? 'bg-[#27272A] text-[#FAF8F3] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#EAE6DC] p-0.5">
              {SAMPLE_PRESETS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSamplePresetId(s.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    samplePresetId === s.id
                      ? 'bg-[#27272A] text-[#FAF8F3] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {engineMode === 'webgpu-pathtracer' && stage === 'rendering' && (
              <button
                type="button"
                onClick={handleTogglePause}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-1 text-xs font-medium text-[#292524] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {paused ? 'Продолжить' : 'Пауза'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setRunCounter((c) => c + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D6D3CB] bg-white px-2.5 py-1 text-xs font-medium text-[#292524] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
              title="Перезапустить рендер"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Заново
            </button>

            <button
              type="button"
              onClick={handleDownloadClick}
              disabled={stage === 'init' || stage === 'building' || stage === 'error'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3 py-1 text-xs font-semibold text-white hover:bg-[#B45309] disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Скачать PNG
            </button>
          </div>
        </div>

        {/* Progressive Render Viewport */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#18181B] p-4">
          <div
            ref={canvasHostRef}
            className={`flex h-full w-full items-center justify-center ${completedPngUrl ? 'hidden' : ''}`}
          />
          {completedPngUrl && (
            <img
              src={completedPngUrl}
              alt="Готовый фоторендер квартиры"
              className="max-h-full max-w-full rounded-lg object-contain shadow-inner"
            />
          )}

          {(stage === 'init' || stage === 'building' || stage === 'compiling') && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#18181B]/65 text-[#FAF8F3] backdrop-blur-xs">
              <Loader2 className="h-6 w-6 animate-spin text-[#F59E0B]" />
              <span className="text-xs font-medium">{stageLabel[stage]}</span>
            </div>
          )}

          {stage === 'error' && errorMsg && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#18181B]/85 p-6 text-center">
              <div className="max-w-md rounded-xl border border-red-500/40 bg-[#27272A] p-4 text-xs text-[#FAF8F3]">
                <p className="font-semibold text-red-300">Не удалось выполнить рендер</p>
                <p className="mt-1 text-[#D6D3D1]">{errorMsg}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Progress & Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E1D7] bg-[#FCFBF8] px-5 py-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <Camera className="h-3.5 w-3.5 text-[#78716C]" />
            <span className="font-medium text-[#1C1917]">{stageLabel[stage]}</span>
            <span className="font-mono-num text-[#57534E]">
              {stage === 'denoising'
                ? `${denoiseProgress}%`
                : `${currentSamples} / ${samplePreset.samples} spp`}
            </span>
            {samplesPerSec > 0 && stage === 'rendering' && !paused && (
              <span className="font-mono-num text-[#78716C]">({samplesPerSec} spp/с)</span>
            )}
            {elapsedSec > 0 && (
              <span className="font-mono-num text-[#78716C]">· {elapsedSec.toFixed(1)} с</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {fallbackNote && <span className="text-[11px] text-[#92400E]">{fallbackNote}</span>}
            <div className="h-2 w-40 overflow-hidden rounded-full bg-[#EAE6DC]">
              <div
                className="h-full rounded-full bg-[#D97706] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="w-9 text-right font-mono-num text-[11px] font-semibold text-[#1C1917]">
              {progressPct}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PhotoRenderModal;
