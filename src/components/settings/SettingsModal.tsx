import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import React, { useEffect } from 'react';
import { MODEL_OPTIONS } from '../../config/models';
import type { ModelAliasId } from '../../types/chat';

interface SettingsModalProps {
  isOpen: boolean;
  selectedModel: ModelAliasId;
  reducedMotion: boolean;
  onClose: () => void;
  onSelectModel: (model: ModelAliasId) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  selectedModel,
  reducedMotion,
  onClose,
  onSelectModel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Configurações"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/65"
            aria-hidden="true"
          />

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[380px] overflow-hidden rounded-2xl border border-border-strong bg-canvas-elevated text-ink"
            style={{ boxShadow: 'var(--dog-shadow-panel)' }}
          >
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
              <h2 className="font-display text-base font-semibold text-ink">
                Configurações
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                aria-label="Fechar"
              >
                <X size={17} />
              </button>
            </div>

            <div className="p-4">
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Modelo">
                {MODEL_OPTIONS.map((opt) => {
                  const active = selectedModel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        onSelectModel(opt.id);
                        onClose();
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        active
                          ? 'border-border-strong bg-surface-strong text-ink'
                          : 'border-border-subtle bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-medium text-ink">
                          {opt.label}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-muted">
                          {opt.description}
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          active
                            ? 'border-accent bg-accent text-accent-ink'
                            : 'border-border-strong bg-transparent'
                        }`}
                      >
                        {active && <Check size={12} strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
