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

  const baseScale = Math.min(1, MAX_DIMENSION / Math.max(naturalW, naturalH));
  const canvas = document.createElement('canvas');
  const scaleFactors = [1, 0.65, 0.4, 0.25];
  const qualities = [0.78, 0.62, 0.45, 0.3];

  for (const factor of scaleFactors) {
    canvas.width = Math.max(1, Math.round(naturalW * baseScale * factor));
    canvas.height = Math.max(1, Math.round(naturalH * baseScale * factor));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not supported in this browser.');
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    for (const quality of qualities) {
      const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
      if (blob.size <= TARGET_MAX_BYTES) {
        return blob;
      }
    }
  }

  throw new Error('Could not compress photo under 400 KB. Try a different image.');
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
