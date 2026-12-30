import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MODEL_OPTIONS } from '../../config/models';
import type { Conversation, ModelAliasId } from '../../types/chat';
import { DogAiMark } from '../brand/DogAiMark';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  selectedModel: ModelAliasId;
  searchQuery: string;
  isOpenDesktop: boolean;
  isOpenMobile: boolean;
  reducedMotion: boolean;
  onSearchChange: (q: string) => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: () => void;
  onCloseDesktop: () => void;
  onCloseMobile: () => void;
}

interface GroupedConversations {
  label: string;
  items: Conversation[];
}

function groupByRecency(list: Conversation[]): GroupedConversations[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;

  const groups: GroupedConversations[] = [
    { label: 'Hoje', items: [] },
    { label: 'Ontem', items: [] },
    { label: 'Últimos 7 dias', items: [] },
    { label: 'Anteriores', items: [] },
  ];

  for (const conv of list) {
    if (conv.updatedAt >= startOfToday) groups[0].items.push(conv);
    else if (conv.updatedAt >= startOfYesterday) groups[1].items.push(conv);
    else if (conv.updatedAt >= startOfWeek) groups[2].items.push(conv);
    else groups[3].items.push(conv);
  }

  return groups.filter((g) => g.items.length > 0);
}

const SidebarInner: React.FC<
  Omit<SidebarProps, 'isOpenDesktop' | 'isOpenMobile' | 'onCloseDesktop' | 'onCloseMobile'> & {
    onClose: () => void;
  }
> = ({
  conversations,
  activeId,
  selectedModel,
  searchQuery,
  reducedMotion,
  onSearchChange,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenSettings,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingId]);

  const groups = useMemo(() => groupByRecency(conversations), [conversations]);

  const startRename = (conv: Conversation) => {
    setConfirmDeleteId(null);
    setEditingId(conv.id);
    setEditValue(conv.title);
  };

  const commitRename = () => {
    if (editingId && editValue.trim()) {
      onRenameConversation(editingId, editValue);
    }
    setEditingId(null);
  };

  return (
    <div className="flex h-full w-full flex-col bg-canvas-elevated text-ink">
      {/* Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-subtle px-4">
        <button
          type="button"
          onClick={onNewChat}
          className="flex cursor-pointer items-center gap-2.5 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <DogAiMark size={20} className="text-ink" />
          <span className="font-display text-[0.98rem] font-semibold tracking-[0.06em] whitespace-nowrap shrink-0">
            DOG AI
          </span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
          aria-label="Recolher barra lateral"
          title="Recolher barra lateral"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      {/* New Chat & Search */}
      <div className="flex shrink-0 flex-col gap-2.5 p-3">
        <motion.button
          type="button"
          onClick={onNewChat}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-strong bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Plus size={15} strokeWidth={2.2} />
          <span>Nova conversa</span>
        </motion.button>

        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar histórico…"
            aria-label="Buscar no histórico de conversas"
            className="h-9 w-full rounded-lg border border-border-subtle bg-surface pl-8.5 pr-3 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-border-strong focus:outline-none"
          />
        </div>
      </div>

      {/* Conversation History List */}
      <nav
        className="dog-scroll flex-1 overflow-y-auto px-2.5 pb-4 pt-1"
        aria-label="Histórico de conversas"
      >
        {groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <MessageSquare size={20} className="mb-2.5 text-ink-muted opacity-55" />
            <p className="text-xs font-medium text-ink-secondary">
              {searchQuery.trim()
                ? 'Nenhuma conversa encontrada'
                : 'Nenhuma conversa ainda'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              {searchQuery.trim()
                ? 'Tente outro termo de busca.'
                : 'As suas conversas ficam salvas localmente neste navegador.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {groups.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <div className="px-2.5 pb-1 text-[11px] font-medium text-ink-muted">
                  {group.label}
                </div>
                <AnimatePresence initial={false}>
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = editingId === conv.id;
                    const isConfirmingDelete = confirmDeleteId === conv.id;

                    return (
                      <motion.div
                        key={conv.id}
                        layout="position"
                        initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={reducedMotion ? undefined : { opacity: 0, x: -12, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className={`group relative flex min-h-[38px] items-center rounded-lg px-2.5 py-1.5 transition-colors ${
                          isActive
                            ? 'bg-surface-strong text-ink'
                            : 'text-ink-secondary hover:bg-surface hover:text-ink'
                        }`}
                      >
                        {isEditing ? (
                          <form
                            className="flex w-full items-center gap-1.5"
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename();
                            }}
                          >
                            <input
                              ref={editInputRef}
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingId(null);
                                }
                              }}
                              onBlur={commitRename}
                              maxLength={80}
                              aria-label="Novo nome da conversa"
                              className="h-7 flex-1 rounded border border-border-strong bg-canvas px-2 text-xs text-ink focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink hover:bg-surface-hover"
                              aria-label="Confirmar novo nome"
                            >
                              <Check size={13} />
                            </button>
                          </form>
                        ) : isConfirmingDelete ? (
                          <div className="flex w-full items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-danger">
                              Excluir conversa?
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteConversation(conv.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="cursor-pointer rounded bg-danger/15 px-2 py-1 font-medium text-danger transition-colors hover:bg-danger/25 whitespace-nowrap"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-muted hover:bg-surface-hover hover:text-ink"
                                aria-label="Cancelar exclusão"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onSelectConversation(conv.id)}
                              className="min-w-0 flex-1 cursor-pointer truncate pr-2 text-left text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                            >
                              {conv.title}
                            </button>
                            <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 shrink-0">
                              <button
                                type="button"
                                onClick={() => startRename(conv)}
                                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                aria-label={`Renomear ${conv.title}`}
                                title="Renomear"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setConfirmDeleteId(conv.id);
                                }}
                                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                                aria-label={`Excluir ${conv.title}`}
                                title="Excluir"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            ))}
          </div>
        )}
      </nav>

      {/* Model Identifier & Settings Footer */}
      <div className="shrink-0 border-t border-border-subtle p-3">
        <div className="mb-2.5 flex items-center justify-between px-2 text-[11px] text-ink-muted">
          <span className="font-mono text-ink-secondary">
            {MODEL_OPTIONS.find((opt) => opt.id === selectedModel)?.label || 'dog-flash-sc'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-hover whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Settings size={14} className="text-ink-secondary" />
          <span>Configurações</span>
        </button>
      </div>
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = (props) => {
  const { isOpenDesktop, isOpenMobile, reducedMotion, onCloseDesktop, onCloseMobile } = props;

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <motion.aside
        initial={false}
        animate={{
          width: isOpenDesktop ? 276 : 0,
          opacity: isOpenDesktop ? 1 : 0,
        }}
        transition={{
          duration: reducedMotion ? 0.01 : 0.34,
          ease: [0.16, 1, 0.3, 1],
        }}
        className={`hidden h-full shrink-0 overflow-hidden border-r border-border-subtle md:block ${
          isOpenDesktop ? 'pointer-events-auto' : 'pointer-events-none border-r-0'
        }`}
        aria-hidden={!isOpenDesktop}
      >
        <div className="h-full w-[276px]">
          <SidebarInner
            conversations={props.conversations}
            activeId={props.activeId}
            selectedModel={props.selectedModel}
            searchQuery={props.searchQuery}
            reducedMotion={reducedMotion}
            onSearchChange={props.onSearchChange}
            onNewChat={props.onNewChat}
            onSelectConversation={props.onSelectConversation}
            onRenameConversation={props.onRenameConversation}
            onDeleteConversation={props.onDeleteConversation}
            onOpenSettings={props.onOpenSettings}
            onClose={onCloseDesktop}
          />
        </div>
      </motion.aside>

      {/* Mobile / Tablet slide-over drawer */}
      <AnimatePresence>
        {isOpenMobile && (
          <div className="fixed inset-0 z-40 md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.22 }}
              onClick={onCloseMobile}
              className="absolute inset-0 bg-black/60"
              aria-hidden="true"
            />
            <motion.aside
              initial={reducedMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={reducedMotion ? undefined : { x: '-100%' }}
              transition={{ duration: reducedMotion ? 0.01 : 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-[min(86vw,300px)] border-r border-border-subtle"
              style={{ boxShadow: 'var(--dog-shadow-panel)' }}
            >
              <SidebarInner
                conversations={props.conversations}
                activeId={props.activeId}
                selectedModel={props.selectedModel}
                searchQuery={props.searchQuery}
                reducedMotion={reducedMotion}
                onSearchChange={props.onSearchChange}
                onNewChat={() => {
                  props.onNewChat();
                  onCloseMobile();
                }}
                onSelectConversation={(id) => {
                  props.onSelectConversation(id);
                  onCloseMobile();
                }}
                onRenameConversation={props.onRenameConversation}
                onDeleteConversation={props.onDeleteConversation}
                onOpenSettings={() => {
                  onCloseMobile();
                  props.onOpenSettings();
                }}
                onClose={onCloseMobile}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
