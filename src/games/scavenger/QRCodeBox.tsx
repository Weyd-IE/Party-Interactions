import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QRCodeBoxProps {
  roomCode: string;
}

export function QRCodeBox({ roomCode }: QRCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/scavenger/join/${roomCode}`
      : `/scavenger/join/${roomCode}`;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(joinUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f0f0f', light: '#fcfcfc' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        // Ignore QR generation error
      });
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {dataUrl && (
        <div className="bg-[var(--pixel-white)] p-2 border-4 border-[var(--pixel-black)]">
          <img
            src={dataUrl}
            alt={`QR code to join room ${roomCode}`}
            className="w-44 h-44 photo-crisp"
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => void copyLink()}
        className="pixel-btn pixel-btn--ghost pixel-btn--sm"
      >
        {copied ? 'Link copied' : 'Copy join link'}
      </button>
    </div>
  );
}
