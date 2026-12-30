import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check } from 'lucide-react';
import React from 'react';
import type { ToastItem } from '../../types/chat';

interface ToastStackProps {
  toasts: ToastItem[];
  reducedMotion: boolean;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, reducedMotion }) => {
  return (
    <div
      className="pointer-events-none fixed bottom-24 right-4 z-50 flex flex-col items-end gap-2 sm:right-6"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`flex max-w-xs items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
              toast.tone === 'error'
                ? 'border-danger/35 bg-canvas-elevated text-danger'
                : 'border-border-strong bg-canvas-elevated text-ink'
            }`}
            style={{ boxShadow: 'var(--dog-shadow-panel)' }}
          >
            {toast.tone === 'error' ? (
              <AlertCircle size={13} className="shrink-0" />
            ) : (
              <Check size={13} className="shrink-0 text-ink-secondary" />
            )}
            <span className="leading-snug">{toast.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
