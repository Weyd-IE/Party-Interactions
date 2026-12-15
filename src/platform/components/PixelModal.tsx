import { useEffect, type ReactNode } from 'react';

interface PixelModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}

export function PixelModal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: PixelModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`pixel-panel w-full ${maxWidthClass} max-h-[90vh] flex flex-col p-5`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b-4 border-[var(--pixel-gray-dark)]">
          <h2 className="font-display text-xs sm:text-sm text-[var(--accent-secondary)] leading-relaxed">
            &gt; {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn pixel-btn--danger pixel-btn--sm"
            aria-label="Close modal"
          >
            X
          </button>
        </div>
        <div className="overflow-y-auto pr-1">{children}</div>
      </div>
    </div>
  );
}
