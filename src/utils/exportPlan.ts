import type { FloorplanData } from '../types/floorplan';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Clones the live SVG scene once, inlines external raster images,
 * strips transient UI cursors/delete buttons, normalizes ruler badge scales to 1:1,
 * and frames the apartment cleanly.
 */
async function buildStandaloneSvgString(svgEl: SVGSVGElement, data: FloorplanData): Promise<string> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const pad = 65;
  const vbX = data.meta.boundsCm.x - pad;
  const vbY = data.meta.boundsCm.y - pad;
  const vbW = data.meta.boundsCm.width + pad * 2;
  const vbH = data.meta.boundsCm.height + pad * 2;

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
  clone.setAttribute('width', `${Math.round(vbW * 2)}`);
  clone.setAttribute('height', `${Math.round(vbH * 2)}`);
  clone.removeAttribute('class');
  clone.style.backgroundColor = '#F6F4EE';

  // Remove interactive transient nodes (live snap cursor, live ruler preview, delete buttons)
  clone.querySelectorAll('[data-export-ignore="true"]').forEach((node) => node.remove());

  // Reset camera viewport transform to identity so the whole apartment is cleanly framed
  const vpGroup = clone.querySelector('[data-viewport-group="true"]');
  if (vpGroup) {
    vpGroup.setAttribute('transform', 'translate(0, 0) scale(1)');
  }

  // Normalize ruler badges and lines to 1:1 export scale regardless of current viewport zoom
  clone.querySelectorAll('[data-ruler-badge-pos]').forEach((node) => {
    const pos = node.getAttribute('data-ruler-badge-pos');
    if (pos) {
      node.setAttribute('transform', `translate(${pos}) scale(1.15)`);
    }
  });
  clone.querySelectorAll('[data-ruler-stroke]').forEach((node) => {
    const baseWidth = node.getAttribute('data-ruler-stroke');
    if (baseWidth) node.setAttribute('stroke-width', baseWidth);
    const dash = node.getAttribute('data-ruler-dash');
    if (dash) node.setAttribute('stroke-dasharray', dash);
  });
  clone.querySelectorAll('[data-ruler-radius]').forEach((node) => {
    const r = node.getAttribute('data-ruler-radius');
    if (r) node.setAttribute('r', r);
  });

  // Inline any external <image> hrefs as data URLs so exported SVG/PNG is 100% self-contained
  const images = Array.from(clone.querySelectorAll('image'));
  await Promise.all(
    images.map(async (imgEl) => {
      const href = imgEl.getAttribute('href') || imgEl.getAttribute('xlink:href');
      if (!href || href.startsWith('data:')) return;
      try {
        const res = await fetch(href);
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        imgEl.setAttribute('href', dataUrl);
      } catch {
        // Ignore if image fetch fails
      }
    }),
  );

  // Insert paper background rect right after <defs>
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', String(vbX));
  bgRect.setAttribute('y', String(vbY));
  bgRect.setAttribute('width', String(vbW));
  bgRect.setAttribute('height', String(vbH));
  bgRect.setAttribute('fill', '#F6F4EE');
  const defs = clone.querySelector('defs');
  if (defs && defs.nextSibling) {
    clone.insertBefore(bgRect, defs.nextSibling);
  } else {
    clone.prepend(bgRect);
  }

  // Inline font style so exported SVG looks clean outside browser CSS
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text { font-family: Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
    .font-mono-num { font-family: 'JetBrains Mono', ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
  `;
  if (defs) {
    defs.appendChild(styleEl);
  }

  const serializer = new XMLSerializer();
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
}

export async function exportFloorplanAsSvg(svgEl: SVGSVGElement, data: FloorplanData) {
  const svgStr = await buildStandaloneSvgString(svgEl, data);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `apartment-${data.meta.apartmentCode}-plan.svg`);
}

export async function exportFloorplanAsPng(svgEl: SVGSVGElement, data: FloorplanData) {
  const svgStr = await buildStandaloneSvgString(svgEl, data);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = svgUrl;
    });

    const scale = 1.5; // crisp ~3000px high-res PNG
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F6F4EE';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png', 1.0),
    );
    if (pngBlob) {
      triggerDownload(pngBlob, `apartment-${data.meta.apartmentCode}-plan.png`);
    }
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
