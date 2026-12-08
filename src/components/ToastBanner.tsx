import { Check, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  text: string;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  const isSuccess = toast.type === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[60px] lg:top-auto lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50"
    >
      <div
        className={`flex items-start gap-3 px-4 py-3 rounded-xl border shadow-md bg-white ${
          isSuccess ? 'border-[#164E32]/30 text-[#171D19]' : 'border-[#B91C1C]/35 text-[#171D19]'
        }`}
      >
        <div
          className={`mt-0.5 shrink-0 ${
            isSuccess ? 'text-[#164E32]' : 'text-[#B91C1C]'
          }`}
        >
          {isSuccess ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
        </div>
        <p className="text-sm leading-snug flex-1">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="text-[#5C6660] hover:text-[#171D19] p-0.5 -mr-1 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
