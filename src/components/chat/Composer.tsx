import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  ChevronDown,
  FileText,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Square,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { REASONING_OPTIONS, getReasoningLabel } from '../../config/models';
import { usePointerSpotlight } from '../../hooks/usePointerSpotlight';
import type { ReasoningLevel } from '../../types/chat';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AttachedFile {
  name: string;
  content: string;
}

interface ComposerProps {
  reasoningLevel: ReasoningLevel;
  isGenerating: boolean;
  reducedMotion: boolean;
  lastDispatchStamp: number;
  focusSignal?: number;
  onSelectReasoning: (level: ReasoningLevel) => void;
  onNewChat: () => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onNotify: (message: string, tone?: 'default' | 'error') => void;
}

const MAX_INPUT_LENGTH = 16000;
const MAX_ATTACH_CHARS = 12000;

export const Composer: React.FC<ComposerProps> = ({
  reasoningLevel,
  isGenerating,
  reducedMotion,
  lastDispatchStamp,
  focusSignal = 0,
  onSelectReasoning,
  onNewChat,
  onSend,
  onStop,
  onNotify,
}) => {
  const [value, setValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [reasoningMenuOpen, setReasoningMenuOpen] = useState(false);
  const [isDraggingTrack, setIsDraggingTrack] = useState(false);
  const [attachment, setAttachment] = useState<AttachedFile | null>(null);
  const [isListening, setIsListening] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const reasoningMenuRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const spotlight = usePointerSpotlight();

  const activeIndex =
    REASONING_OPTIONS.find((item) => item.id === reasoningLevel)?.index ?? 2;
  const activeLabel = getReasoningLabel(reasoningLevel);
  const fillPercent = (activeIndex / (REASONING_OPTIONS.length - 1)) * 100;

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = Math.min(window.innerHeight * 0.26, 172);
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [value, resizeTextarea]);

  useEffect(() => {
    if (focusSignal > 0) {
      textareaRef.current?.focus();
    }
  }, [focusSignal]);

  useEffect(() => {
    if (lastDispatchStamp > 0 && !reducedMotion) {
      setRippleKey(lastDispatchStamp);
    }
  }, [lastDispatchStamp, reducedMotion]);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!plusMenuOpen && !reasoningMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (plusMenuOpen && plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
      }
      if (
        reasoningMenuOpen &&
        reasoningMenuRef.current &&
        !reasoningMenuRef.current.contains(target)
      ) {
        setReasoningMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlusMenuOpen(false);
        setReasoningMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [plusMenuOpen, reasoningMenuOpen]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors.
      }
    };
  }, []);

  const pickReasoningFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const nearestIndex = Math.round(ratio * (REASONING_OPTIONS.length - 1));
      const option = REASONING_OPTIONS[nearestIndex];
      if (option && option.id !== reasoningLevel) {
        onSelectReasoning(option.id);
      }
    },
    [onSelectReasoning, reasoningLevel]
  );

  const handleTrackPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDraggingTrack(true);
    pickReasoningFromClientX(event.clientX);
  };

  const handleTrackPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingTrack) return;
    pickReasoningFromClientX(event.clientX);
  };

  const handleTrackPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingTrack) return;
    setIsDraggingTrack(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
  };

  const handleTrackKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.min(REASONING_OPTIONS.length - 1, activeIndex + 1);
      onSelectReasoning(REASONING_OPTIONS[next].id);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      const prev = Math.max(0, activeIndex - 1);
      onSelectReasoning(REASONING_OPTIONS[prev].id);
    }
  };

  const canSend = (value.trim().length > 0 || attachment !== null) && !isGenerating;

  const submit = useCallback(() => {
    if (isGenerating) return;
    const trimmed = value.trim();
    if (!trimmed && !attachment) return;

    const finalPayload = attachment
      ? `${trimmed || 'Analise o arquivo anexado:'}\n\n\`\`\`\n// Arquivo: ${attachment.name}\n${attachment.content}\n\`\`\``
      : trimmed;

    setValue('');
    setAttachment(null);
    setPlusMenuOpen(false);
    setReasoningMenuOpen(false);
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors.
      }
      setIsListening(false);
    }

    onSend(finalPayload);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    });
  }, [attachment, isGenerating, isListening, onSend, value]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const handleAttachFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setPlusMenuOpen(false);
    if (!file) return;
    if (file.size > 200_000) {
      onNotify('Arquivo muito grande. Limite de 200 KB para texto/código.', 'error');
      return;
    }
    try {
      const content = (await file.text()).slice(0, MAX_ATTACH_CHARS);
      if (!content.trim()) {
        onNotify('O arquivo está vazio.', 'error');
        return;
      }
      setAttachment({ name: file.name, content });
      textareaRef.current?.focus();
    } catch {
      onNotify('Não foi possível ler o arquivo selecionado.', 'error');
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore errors.
      }
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      onNotify('Ditado por voz não está disponível neste navegador.', 'error');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'pt-BR';
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) transcript += item;
        }
        if (transcript.trim()) {
          setValue((prev) =>
            prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()
          );
          textareaRef.current?.focus();
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        onNotify('Não foi possível capturar áudio do microfone.', 'error');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      onNotify('Erro ao iniciar o microfone.', 'error');
    }
  };

  return (
    <div className="w-full shrink-0 px-3 pb-3.5 pt-2 sm:px-6 sm:pb-6">
      <div className="mx-auto w-full max-w-[740px]">
        <motion.div
          onPointerMove={spotlight.onPointerMove}
          animate={reducedMotion ? undefined : { y: isFocused ? -1 : 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={`dog-spotlight-card relative rounded-[26px] border bg-surface transition-colors duration-200 ${
            isFocused ? 'border-border-strong' : 'border-border-subtle'
          }`}
          style={{
            boxShadow: isFocused ? 'var(--dog-shadow-panel)' : 'none',
          }}
        >
          {/* Dispatch kinetic ripple */}
          {rippleKey > 0 && !reducedMotion && (
            <span
              key={rippleKey}
              className="dog-dispatch-ripple pointer-events-none absolute inset-0 rounded-[26px] border border-ink/30"
              aria-hidden="true"
            />
          )}

          {/* Active streaming hairline progress bar */}
          <AnimatePresence>
            {isGenerating && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="dog-processing-beam absolute inset-x-6 top-0 h-[1.5px] rounded-full bg-border-subtle"
                aria-hidden="true"
              />
            )}
          </AnimatePresence>

          <div className="relative z-10 flex flex-col px-4 pb-3 pt-3.5 sm:px-5 sm:pt-4">
            {/* Attached text/code file preview */}
            {attachment && (
              <div className="mb-2 flex items-center gap-2">
                <div className="inline-flex max-w-full items-center gap-2 rounded-lg border border-border-strong bg-surface-hover px-2.5 py-1 text-xs text-ink">
                  <FileText size={13} className="shrink-0 text-ink-secondary" />
                  <span className="truncate">{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="cursor-pointer rounded p-0.5 text-ink-muted hover:text-ink"
                    aria-label="Remover anexo"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {/* Top Row: Clean Prompt Input */}
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => setValue(e.target.value.slice(0, MAX_INPUT_LENGTH))}
              onKeyDown={handleKeyDown}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="Pergunte qualquer coisa..."
              rows={1}
              aria-label="Pergunte qualquer coisa para a DOG AI"
              className="dog-scroll min-h-[34px] w-full resize-none bg-transparent px-1 py-0.5 text-[0.98rem] leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
            />

            {/* Bottom Row: + Menu on Left · Reasoning Selector, Mic & Circular Send on Right */}
            <div className="mt-3 flex items-center justify-between gap-2">
              {/* Left: + Action Button */}
              <div ref={plusMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setReasoningMenuOpen(false);
                    setPlusMenuOpen((v) => !v);
                  }}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                  aria-label="Mais ações"
                  aria-expanded={plusMenuOpen}
                  title="Adicionar contexto ou nova conversa"
                >
                  <Plus
                    size={20}
                    strokeWidth={1.8}
                    className={`transition-transform duration-200 ${plusMenuOpen ? 'rotate-45' : ''}`}
                  />
                </button>

                <AnimatePresence>
                  {plusMenuOpen && (
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute bottom-11 left-0 z-30 w-52 overflow-hidden rounded-xl border border-border-strong bg-canvas-elevated p-1.5 text-ink"
                      style={{ boxShadow: 'var(--dog-shadow-panel)' }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover"
                      >
                        <Paperclip size={14} className="text-ink-secondary" />
                        <span>Anexar texto ou código</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          onNewChat();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover"
                      >
                        <Plus size={14} className="text-ink-secondary" />
                        <span>Nova conversa</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.json,.ts,.tsx,.js,.jsx,.py,.css,.html,.csv,.sql,.yml,.yaml"
                  onChange={handleAttachFile}
                  className="hidden"
                />
              </div>

              {/* Right Cluster: Reasoning Selector · Mic · Circular Send/Stop */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div ref={reasoningMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setReasoningMenuOpen((v) => !v);
                    }}
                    className="flex h-9 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                    aria-haspopup="dialog"
                    aria-expanded={reasoningMenuOpen}
                    aria-label={`Raciocínio: ${activeLabel}`}
                  >
                    <span>{activeLabel}</span>
                    <ChevronDown
                      size={14}
                      className={`text-ink-muted transition-transform duration-180 ${
                        reasoningMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {reasoningMenuOpen && (
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute bottom-12 right-0 z-30 w-[236px] rounded-2xl border border-border-strong bg-canvas-elevated px-4 py-3.5 text-ink"
                        style={{ boxShadow: 'var(--dog-shadow-panel)' }}
                      >
                        <div className="mb-4 flex items-center justify-between text-xs">
                          <span className="font-medium text-ink-secondary">Raciocínio</span>
                          <span className="font-semibold text-ink">{activeLabel}</span>
                        </div>

                        {/* Horizontal straight track with draggable handle and 3 dot stops */}
                        <div
                          ref={trackRef}
                          role="slider"
                          tabIndex={0}
                          aria-label="Nível de raciocínio"
                          aria-valuemin={0}
                          aria-valuemax={2}
                          aria-valuenow={activeIndex}
                          aria-valuetext={activeLabel}
                          onPointerDown={handleTrackPointerDown}
                          onPointerMove={handleTrackPointerMove}
                          onPointerUp={handleTrackPointerUp}
                          onPointerCancel={handleTrackPointerUp}
                          onKeyDown={handleTrackKeyDown}
                          className="relative flex h-7 cursor-pointer touch-none items-center select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink rounded-full"
                        >
                          {/* Full base straight line */}
                          <div className="h-[2px] w-full rounded-full bg-border-strong" />

                          {/* Active filled segment */}
                          <motion.div
                            initial={false}
                            animate={{ width: `${fillPercent}%` }}
                            transition={
                              isDraggingTrack || reducedMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 460, damping: 34 }
                            }
                            className="absolute left-0 h-[2px] rounded-full bg-accent"
                          />

                          {/* Stop dots along the straight line */}
                          {REASONING_OPTIONS.map((option) => {
                            const leftPercent = (option.index / (REASONING_OPTIONS.length - 1)) * 100;
                            const isReached = option.index <= activeIndex;
                            return (
                              <span
                                key={option.id}
                                style={{ left: `${leftPercent}%` }}
                                className={`pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors ${
                                  isReached
                                    ? 'bg-accent'
                                    : 'border border-border-strong bg-canvas-elevated'
                                }`}
                                aria-hidden="true"
                              />
                            );
                          })}

                          {/* Draggable thumb */}
                          <motion.span
                            initial={false}
                            animate={{
                              left: `${fillPercent}%`,
                              scale: isDraggingTrack ? 1.18 : 1,
                            }}
                            transition={
                              isDraggingTrack || reducedMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 460, damping: 32 }
                            }
                            className="pointer-events-none absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas-elevated bg-accent"
                            style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.45)' }}
                            aria-hidden="true"
                          />
                        </div>

                        {/* Clickable stop labels under the dots */}
                        <div className="mt-2.5 flex items-center justify-between text-[11px]">
                          {REASONING_OPTIONS.map((option) => {
                            const active = option.id === reasoningLevel;
                            return (
                              <button
                                key={option.id}
                                type="button"
                                onClick={() => onSelectReasoning(option.id)}
                                className={`cursor-pointer px-1 py-0.5 transition-colors ${
                                  active
                                    ? 'font-semibold text-ink'
                                    : 'font-normal text-ink-muted hover:text-ink'
                                }`}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink ${
                    isListening
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
                  }`}
                  aria-label={isListening ? 'Parar ditado por voz' : 'Falar mensagem'}
                  title={isListening ? 'Ouvindo… clique para parar' : 'Ditar por voz'}
                >
                  {isListening ? <MicOff size={17} /> : <Mic size={18} strokeWidth={1.8} />}
                </button>

                <AnimatePresence mode="wait" initial={false}>
                  {isGenerating ? (
                    <motion.button
                      key="stop"
                      type="button"
                      onClick={onStop}
                      initial={reducedMotion ? false : { scale: 0.82, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={reducedMotion ? undefined : { scale: 0.82, opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      aria-label="Interromper geração"
                      title="Interromper geração"
                    >
                      <Square size={12} fill="currentColor" />
                    </motion.button>
                  ) : (
                    <motion.button
                      key="send"
                      type="button"
                      onClick={submit}
                      disabled={!canSend}
                      initial={reducedMotion ? false : { scale: 0.86, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={reducedMotion ? undefined : { scale: 0.86, opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      whileTap={canSend && !reducedMotion ? { scale: 0.92 } : undefined}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        canSend
                          ? 'cursor-pointer bg-accent text-accent-ink hover:opacity-90'
                          : 'cursor-not-allowed bg-surface-strong text-ink-muted opacity-70'
                      }`}
                      aria-label="Enviar mensagem"
                      title="Enviar mensagem (Enter)"
                    >
                      <ArrowUp size={17} strokeWidth={2.1} />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
