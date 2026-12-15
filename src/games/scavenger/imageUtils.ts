const MAX_DIMENSION = 1280;
const TARGET_MAX_BYTES = 380 * 1024;

/**
 * Draws an image or video frame onto an offscreen canvas, which both
 * resizes/compresses it under 380 KB and strips EXIF metadata (GPS, device info).
 */
export async function compressImageSource(
  source: HTMLImageElement | HTMLVideoElement
): Promise<Blob> {
  const naturalW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const naturalH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

  if (!naturalW || !naturalH) {
    throw new Error('Could not read image dimensions.');
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser.');
  ctx.drawImage(source, 0, 0, width, height);

  const qualities = [0.78, 0.62, 0.45, 0.3];
  for (const quality of qualities) {
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (blob.size <= TARGET_MAX_BYTES) {
      return blob;
    }
  }

  // Final fallback: half dimensions
  canvas.width = Math.max(1, Math.round(width * 0.6));
  canvas.height = Math.max(1, Math.round(height * 0.6));
  const ctx2 = canvas.getContext('2d');
  if (!ctx2) throw new Error('Canvas is not supported in this browser.');
  ctx2.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvasToBlob(canvas, 'image/jpeg', 0.5);
}

export async function compressImageFile(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load that image file.'));
      el.src = url;
    });
    return await compressImageSource(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not process image.'));
      },
      type,
      quality
    );
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
