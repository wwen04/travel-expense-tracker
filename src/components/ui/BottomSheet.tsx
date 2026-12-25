import { X } from 'lucide-react';
import { AnimatePresence, m, useDragControls, type PanInfo } from 'motion/react';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { SPRING_SHEET } from './MotionPrimitives';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  headerExtra?: ReactNode;
  children: ReactNode;
  className?: string;
  panelStyle?: CSSProperties;
}

export function BottomSheet({
  open,
  onClose,
  title,
  headerExtra,
  children,
  className,
  panelStyle,
}: BottomSheetProps) {
  const dragControls = useDragControls();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.y > 90 || info.velocity.y > 480) {
      onClose();
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="bottom-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[4px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Dialog'}
        >
          <m.div
            key="bottom-sheet-panel"
            initial={{ y: 56, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 56, opacity: 0, scale: 0.985 }}
            transition={SPRING_SHEET}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={handleDragEnd}
            className={cn(
              'w-full sm:max-w-lg bg-background text-foreground border-t sm:border border-border rounded-t-[32px] sm:rounded-[32px] shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[86dvh]',
              className,
            )}
            style={panelStyle}
          >
            {/* Drag Handle + Header */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="touch-none shrink-0"
            >
              <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
                <div className="w-10 h-1 rounded-full bg-subtle" />
              </div>
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  {title && <h2 className="text-base font-extrabold tracking-tight truncate">{title}</h2>}
                  {headerExtra}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full bg-subtle text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color,background-color] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {children}
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
