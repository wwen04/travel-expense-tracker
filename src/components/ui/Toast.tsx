import { AnimatePresence, m } from 'motion/react';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { SPRING_PILL } from './MotionPrimitives';

type ToastTone = 'default' | 'success' | 'error';

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = 'default') => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    const id = Date.now();
    setToast({ id, message, tone });
    timerRef.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 2600);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <AnimatePresence>
        {toast && (
          <m.div
            key={toast.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={SPRING_PILL}
            className={cn(
              'fixed bottom-24 sm:bottom-8 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-full text-xs font-bold shadow-xl max-w-[90vw] text-center',
              toast.tone === 'error'
                ? 'bg-owe text-white'
                : toast.tone === 'success'
                  ? 'bg-owed text-white'
                  : 'meridian-spotlight',
            )}
          >
            {toast.message}
          </m.div>
        )}
      </AnimatePresence>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
