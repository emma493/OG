/**
 * Client-side thumbnail baker — smart, aspect-ratio-preserving version.
 *
 * The canvas matches the original image size (no cropping). The play button
 * and duration pill are positioned and sized relative to the image dimensions
 * so they look good on landscape, portrait, and square photos alike.
 */
export const PREVIEW_MAX_DIM = 1200; // cap for very large uploads

export function randomDuration(): string {
  const r = Math.random();
  const mins = r < 0.45 ? 1 + Math.floor(Math.random() * 3) : r < 0.8 ? 4 + Math.floor(Math.random() * 3) : 7 + Math.floor(Math.random() * 3);
  const secs = Math.floor(Math.random() * 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('load-failed'));
    img.src = url;
  });
}

function viaWeservProxy(sourceUrl: string): string {
  const stripped = sourceUrl.trim().replace(/^https?:\/\//i, '');
  return `https://wsrv.nl/?url=${encodeURIComponent(stripped)}&w=${PREVIEW_MAX_DIM}&h=${PREVIEW_MAX_DIM}&fit=cover&output=jpg`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Returns overlay config based on aspect ratio so elements are placed where
 * they least interfere with the image content.
 */
function overlayConfig(w: number, h: number) {
  const ar = w / h;
  const shortSide = Math.min(w, h);

  // Play button radius as % of short side
  const playRadius = shortSide * 0.11;

  if (ar > 1.25) {
    // Landscape — pill bottom-left
    return {
      kind: 'landscape',
      playRadius,
      playX: w / 2,
      playY: h / 2,
      pillX: shortSide * 0.05,
      pillY: h - shortSide * 0.08 - shortSide * 0.12, // pillY + pillH + bottomInset
      pillH: shortSide * 0.12,
      pillPadX: shortSide * 0.04,
      pillRadius: shortSide * 0.03,
      fontSize: shortSide * 0.045,
      gradStart: h - shortSide * 0.45,
    };
  } else if (ar < 0.8) {
    // Portrait — pill bottom-right (rightInset stored in pillX field)
    return {
      kind: 'portrait',
      playRadius,
      playX: w / 2,
      playY: h / 2,
      rightInset: shortSide * 0.05,
      pillY: h - shortSide * 0.08 - shortSide * 0.12,
      pillH: shortSide * 0.12,
      pillPadX: shortSide * 0.04,
      pillRadius: shortSide * 0.03,
      fontSize: shortSide * 0.045,
      gradStart: h - shortSide * 0.45,
    };
  }
  // Square — pill bottom-right (rightInset stored in pillX field)
  return {
    kind: 'square',
    playRadius,
    playX: w / 2,
    playY: h / 2,
    rightInset: shortSide * 0.05,
    pillY: h - shortSide * 0.08 - shortSide * 0.12,
    pillH: shortSide * 0.12,
    pillPadX: shortSide * 0.04,
    pillRadius: shortSide * 0.03,
    fontSize: shortSide * 0.045,
    gradStart: h - shortSide * 0.45,
  };
}

export async function bakePreview(sourceUrl: string, duration: string): Promise<string> {
  const url = sourceUrl.trim();
  if (!url) throw new Error('Paste a photo URL first.');
  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } catch {
    img = await loadImage(viaWeservProxy(url));
  }

  // Preserve original size, cap at max dimension so huge uploads don't blow up.
  let canvasW = img.naturalWidth;
  let canvasH = img.naturalHeight;
  const scale = Math.min(1, PREVIEW_MAX_DIM / canvasW, PREVIEW_MAX_DIM / canvasH);
  if (scale < 1) {
    canvasW = Math.round(canvasW * scale);
    canvasH = Math.round(canvasH * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  // Draw image full-frame — no cropping.
  ctx.drawImage(img, 0, 0, canvasW, canvasH);

  // Dark gradient overlay at bottom (readable pill background).
  const cfg = overlayConfig(canvasW, canvasH);
  const grad = ctx.createLinearGradient(0, cfg.gradStart, 0, canvasH);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, cfg.gradStart, canvasW, canvasH - cfg.gradStart);

  // Subtle overall tint for depth.
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Play button — centered, sized relative to short side.
  const cx = cfg.playX;
  const cy = cfg.playY;
  const r = cfg.playRadius;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = Math.max(10, shortSideScale(canvasW, canvasH) * 30);
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(3, r * 0.09);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.stroke();

  // Play triangle inside button.
  const triH = r * 1.3;
  const triW = r * 1.1;
  ctx.beginPath();
  ctx.moveTo(cx - triW * 0.38, cy - triH / 2);
  ctx.lineTo(cx - triW * 0.38, cy + triH / 2);
  ctx.lineTo(cx + triW * 0.62, cy);
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.fill();

  // Duration pill — positioned per aspect ratio.
  const label = duration.trim() || '2:56';
  ctx.font = `700 ${cfg.fontSize}px Roboto, Arial, Helvetica, sans-serif`;
  const textW = ctx.measureText(label).width;
  const padX = cfg.pillPadX;
  let pillW = textW + padX * 2;
  const pillH = cfg.pillH;
  const pillY = cfg.pillY;
  let pillX: number;

  if (cfg.kind === 'landscape') {
    // Left-aligned
    pillX = cfg.pillX;
  } else {
    // Portrait or square — right-aligned: account for pill width
    pillX = Math.max(10, canvasW - cfg.rightInset - pillW);
  }

  // Keep pill inside canvas bounds.
  if (pillX + pillW > canvasW - 10) pillW = canvasW - 10 - pillX;
  if (pillX < 10) pillX = 10;

  ctx.fillStyle = 'rgba(0,0,0,0.82)';
  roundRect(ctx, pillX, pillY, pillW, pillH, cfg.pillRadius);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + padX, pillY + pillH / 2 + 2);

  // Quality scales with pixel count — keep files sane.
  const mp = (canvasW * canvasH) / 1e6;
  let quality = 0.85;
  if (mp > 2) quality = 0.75;
  if (mp > 4) quality = 0.65;

  let out = canvas.toDataURL('image/jpeg', quality);
  if (out.length > 1_200_000) out = canvas.toDataURL('image/jpeg', 0.6);
  if (out.length > 1_200_000) out = canvas.toDataURL('image/jpeg', 0.5);
  return out;
}

function shortSideScale(w: number, h: number): number {
  return Math.min(w, h) / 630; // normalize against old 630px height
}
