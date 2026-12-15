import { useEffect, useRef, useState } from 'react';
import { downloadBlob } from '../../platform/downloadBlob';
import { compressImageFile, compressImageSource } from './imageUtils';

interface CameraCaptureProps {
  roundNumber: number;
  hasSubmitted: boolean;
  onSubmitPhoto: (blob: Blob) => Promise<void>;
}

export function CameraCapture({
  roundNumber,
  hasSubmitted,
  onSubmitPhoto,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setError(null);
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not available in this browser. Use Upload photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: false,
      });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (mountedRef.current && videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      if (mountedRef.current) {
        setError(
          'Camera permission was denied or unavailable. You can still use Upload photo.'
        );
      }
    }
  };

  const flipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const setNewPreview = (blob: Blob) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCapturedBlob(blob);
    setPreviewUrl(URL.createObjectURL(blob));
  };

  const handleSnap = async () => {
    if (!videoRef.current) return;
    setError(null);
    try {
      const blob = await compressImageSource(videoRef.current);
      stopCamera();
      setNewPreview(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not capture photo.');
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    stopCamera();
    try {
      const blob = await compressImageFile(file);
      setNewPreview(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleSaveToDevice = () => {
    if (!capturedBlob) return;
    downloadBlob(capturedBlob, `scavenger-hunt-round-${roundNumber}.jpg`);
  };

  const handleSubmit = async () => {
    if (!capturedBlob || uploading) return;
    setError(null);
    setUploading(true);
    try {
      await onSubmitPhoto(capturedBlob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit photo.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-[var(--pixel-red)] text-[var(--pixel-white)] border-4 border-[var(--pixel-black)] px-4 py-2 font-body text-xl">
          {error}
        </div>
      )}

      {cameraActive ? (
        <div className="space-y-3">
          <div className="bg-[var(--pixel-black)] border-4 border-[var(--pixel-gray-dark)] overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full max-h-80 object-contain photo-crisp"
            />
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleSnap()}
              className="pixel-btn pixel-btn--primary"
            >
              Take photo
            </button>
            <button
              type="button"
              onClick={flipCamera}
              className="pixel-btn pixel-btn--ghost pixel-btn--sm"
            >
              Switch camera
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="pixel-btn pixel-btn--danger pixel-btn--sm"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : previewUrl && capturedBlob ? (
        <div className="space-y-4">
          <div className="bg-[var(--pixel-black)] border-4 border-[var(--pixel-gray-dark)] p-2 flex justify-center">
            <img
              src={previewUrl}
              alt="Photo preview"
              className="max-h-80 object-contain photo-crisp"
            />
          </div>

          <p className="font-body text-lg text-[var(--text-secondary)]">
            Submitted photos are temporary and deleted when the round or room ends. Use{' '}
            <strong>Save photo</strong> if you want to keep a copy on your device.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={uploading}
              className="pixel-btn pixel-btn--primary flex-1 min-w-[160px]"
            >
              {uploading
                ? 'Submitting...'
                : hasSubmitted
                  ? 'Replace submitted photo'
                  : 'Submit photo'}
            </button>
            <button
              type="button"
              onClick={handleSaveToDevice}
              className="pixel-btn pixel-btn--warning pixel-btn--sm"
            >
              Save photo
            </button>
            <button
              type="button"
              onClick={() => {
                setCapturedBlob(null);
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
              }}
              className="pixel-btn pixel-btn--ghost pixel-btn--sm"
            >
              Retake
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 text-center py-4">
          <p className="font-body text-xl text-[var(--text-secondary)]">
            Use your camera to take a photo, or upload an existing image from your device.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void startCamera()}
              className="pixel-btn pixel-btn--primary"
            >
              Open camera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pixel-btn pixel-btn--ghost"
            >
              Upload photo
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleFileChange(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          <p className="font-body text-lg text-[var(--pixel-gray-light)]">
            Camera access is only used while you take a photo. Uploaded photos are temporary and
            not stored permanently.
          </p>
        </div>
      )}
    </div>
  );
}
