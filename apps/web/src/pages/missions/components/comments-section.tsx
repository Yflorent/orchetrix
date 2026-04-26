import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Avatar, AvatarFallback, Badge, Button } from "@orchestrix/ui";
import type {
  Mentionable,
  MissionComment,
} from "../use-mission.js";

const REACTION_PICKER_EMOJIS = ["👍", "❤️", "🎉", "🚀", "👀", "🙏", "🔥", "✅"];

interface MentionAutocompleteState {
  anchor: { top: number; left: number } | null;
  query: string;
  start: number;
  candidates: Mentionable[];
  activeIndex: number;
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "à l'instant";
  if (mins < 60) return `il y a ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `il y a ${days}j`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

const BOLD_RE = /\*\*([^*]+)\*\*/g;
const ITALIC_RE = /(^|[^*])\*([^*]+)\*/g;
const CODE_RE = /`([^`]+)`/g;
const MENTION_RE = /@([a-zA-Z0-9][a-zA-Z0-9._-]{0,63})/g;

function renderBody(body: string, mentionSet: Set<string>): React.ReactNode {
  const html = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(CODE_RE, '<code class="px-1 py-0.5 rounded bg-[var(--color-bg-tertiary)] text-[0.85em] font-mono">$1</code>')
    .replace(BOLD_RE, "<strong>$1</strong>")
    .replace(ITALIC_RE, "$1<em>$2</em>")
    .replace(MENTION_RE, (match, handle: string) => {
      const known = mentionSet.has(handle.toLowerCase());
      const cls = known
        ? "text-[var(--color-border-focus)] bg-[var(--color-border-focus)]/10 font-medium rounded px-1"
        : "text-[var(--color-text-secondary)]";
      return `<span class="${cls}">${match}</span>`;
    })
    .replace(/\n/g, "<br/>");
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

interface MentionInputProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onSearch: (q: string) => Promise<Mentionable[]>;
  placeholder: string;
  rows?: number;
  autoFocus?: boolean;
}

function MentionInput({ value, onChange, onSubmit, onSearch, placeholder, rows = 2, autoFocus }: MentionInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [state, setState] = useState<MentionAutocompleteState>({
    anchor: null,
    query: "",
    start: -1,
    candidates: [],
    activeIndex: 0,
  });

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  const closePopover = () => setState({ anchor: null, query: "", start: -1, candidates: [], activeIndex: 0 });

  const checkMentionTrigger = useCallback(
    async (text: string, cursor: number) => {
      let start = -1;
      for (let i = cursor - 1; i >= 0; i -= 1) {
        const ch = text[i];
        if (ch === "@") {
          const prev = i === 0 ? " " : text[i - 1];
          if (prev === " " || prev === "\n" || prev === "" || i === 0) {
            start = i;
            break;
          }
        }
        if (ch === " " || ch === "\n") break;
      }
      if (start === -1) {
        closePopover();
        return;
      }
      const query = text.slice(start + 1, cursor);
      if (query.length > 32 || /[^a-zA-Z0-9._-]/.test(query)) {
        closePopover();
        return;
      }
      const candidates = await onSearch(query);
      if (candidates.length === 0) {
        closePopover();
        return;
      }
      const ta = textareaRef.current;
      if (!ta) return;
      setState({
        anchor: { top: ta.offsetTop + ta.offsetHeight + 4, left: ta.offsetLeft },
        query,
        start,
        candidates,
        activeIndex: 0,
      });
    },
    [onSearch],
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    onChange(next);
    void checkMentionTrigger(next, e.target.selectionStart ?? next.length);
  };

  const insertMention = (candidate: Mentionable) => {
    if (state.start < 0) return;
    const before = value.slice(0, state.start);
    const after = value.slice(state.start + 1 + state.query.length);
    const next = `${before}@${candidate.handle} ${after}`;
    onChange(next);
    closePopover();
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        const pos = before.length + candidate.handle.length + 2;
        ta.setSelectionRange(pos, pos);
        ta.focus();
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (state.anchor) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setState((s) => ({ ...s, activeIndex: Math.min(s.activeIndex + 1, s.candidates.length - 1) }));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setState((s) => ({ ...s, activeIndex: Math.max(s.activeIndex - 1, 0) }));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        const c = state.candidates[state.activeIndex];
        if (c) {
          e.preventDefault();
          insertMention(c);
          return;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        closePopover();
        return;
      }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="relative flex-1">
      <textarea
        ref={textareaRef}
        className="w-full text-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-2 text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none focus:border-[var(--color-border-focus)] resize-none"
        rows={rows}
        placeholder={placeholder}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => setTimeout(closePopover, 120)}
      />
      <AnimatePresence>
        {state.anchor && state.candidates.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute z-50 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-lg py-1 min-w-[220px] max-h-60 overflow-auto"
            style={{ top: state.anchor.top, left: state.anchor.left }}
          >
            {state.candidates.map((c, idx) => (
              <li key={`${c.kind}-${c.id}`}>
                <button
                  type="button"
                  className={`w-full text-left px-3 py-1.5 text-sm flex items-center gap-2 transition-colors ${
                    idx === state.activeIndex
                      ? "bg-[var(--color-border-focus)]/10 text-[var(--color-border-focus)]"
                      : "hover:bg-[var(--color-surface-hover)]"
                  }`}
                  onMouseDown={(ev) => {
                    ev.preventDefault();
                    insertMention(c);
                  }}
                >
                  <Avatar className="w-5 h-5 shrink-0">
                    <AvatarFallback className="text-[9px] bg-[var(--color-bg-tertiary)]">
                      {initials(c.name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="flex-1 truncate">
                    <span className="font-medium">@{c.handle}</span>
                    <span className="text-[var(--color-text-tertiary)] ml-1">{c.name}</span>
                  </span>
                  <Badge variant="outline" className="text-[9px] px-1 py-0">
                    {c.kind === "agent" ? "Agent" : "User"}
                  </Badge>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ReactionBarProps {
  reactions: MissionComment["reactions"];
  onToggle: (emoji: string, reacted: boolean) => void;
}

function ReactionBar({ reactions, onToggle }: ReactionBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [pickerOpen]);

  const entries = Object.entries(reactions);

  return (
    <div className="flex items-center gap-1 flex-wrap mt-1">
      {entries.map(([emoji, summary]) => (
        <button
          key={emoji}
          type="button"
          className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors ${
            summary.reacted
              ? "border-[var(--color-border-focus)] bg-[var(--color-border-focus)]/10 text-[var(--color-border-focus)]"
              : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
          }`}
          onClick={() => onToggle(emoji, summary.reacted)}
          title={summary.users.map((u) => u.name).join(", ")}
        >
          <span>{emoji}</span>
          <span className="tabular-nums">{summary.count}</span>
        </button>
      ))}
      <div ref={pickerRef} className="relative">
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full border border-dashed border-[var(--color-border)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-colors opacity-0 group-hover:opacity-100"
          onClick={() => setPickerOpen((v) => !v)}
        >
          +
        </button>
        <AnimatePresence>
          {pickerOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="absolute top-full left-0 mt-1 z-50 flex gap-1 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-lg p-1"
            >
              {REACTION_PICKER_EMOJIS.map((emoji) => {
                const current = reactions[emoji];
                return (
                  <button
                    key={emoji}
                    type="button"
                    className="text-base hover:bg-[var(--color-surface-hover)] rounded p-1 transition-colors"
                    onClick={() => {
                      onToggle(emoji, !!current?.reacted);
                      setPickerOpen(false);
                    }}
                  >
                    {emoji}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

interface CommentBlockProps {
  comment: MissionComment;
  canEdit: boolean;
  isReply?: boolean;
  onReply: () => void;
  onEdit: (body: string) => void;
  onDelete: () => void;
  onToggleReaction: (emoji: string, reacted: boolean) => void;
  onSearchMentionables: (q: string) => Promise<Mentionable[]>;
}

function CommentBlock({
  comment,
  canEdit,
  isReply,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
  onSearchMentionables,
}: CommentBlockProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);

  const mentionSet = useMemo(() => {
    const s = new Set<string>();
    for (const m of comment.mentions) s.add(m.name.toLowerCase().replace(/[^a-z0-9]/g, ""));
    return s;
  }, [comment.mentions]);

  const saveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === comment.body) {
      setEditing(false);
      setDraft(comment.body);
      return;
    }
    onEdit(trimmed);
    setEditing(false);
  };

  const avatarSize = isReply ? "w-6 h-6" : "w-8 h-8";
  const avatarText = isReply ? "text-[10px]" : "text-xs";

  if (comment.deletedAt) {
    return (
      <div className="flex gap-3 group">
        <Avatar className={`${avatarSize} shrink-0`}>
          <AvatarFallback className={`${avatarText} bg-[var(--color-bg-tertiary)]`}>
            {initials(comment.authorName)}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0 text-sm text-[var(--color-text-tertiary)] italic py-1">
          Commentaire supprimé · {formatRelative(comment.createdAt)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 group">
      <Avatar className={`${avatarSize} shrink-0`}>
        <AvatarFallback className={`${avatarText} bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]`}>
          {initials(comment.authorName)}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-sm font-medium text-[var(--color-text-primary)]">{comment.authorName}</span>
          {comment.authorAgentId && <Badge variant="outline" className="text-[10px] px-1.5 py-0">Agent</Badge>}
          <span className="text-xs text-[var(--color-text-tertiary)]">{formatRelative(comment.createdAt)}</span>
          {comment.editedAt && (
            <span
              className="text-xs text-[var(--color-text-tertiary)] italic"
              title={`Modifié ${formatRelative(comment.editedAt)} · ${comment.editCount} révision(s)`}
            >
              (modifié)
            </span>
          )}
        </div>

        {editing ? (
          <div className="flex flex-col gap-2">
            <MentionInput
              value={draft}
              onChange={setDraft}
              onSubmit={saveEdit}
              onSearch={onSearchMentionables}
              placeholder="Modifier le commentaire..."
              rows={3}
              autoFocus
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={saveEdit} disabled={!draft.trim()}>
                Enregistrer
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(false);
                  setDraft(comment.body);
                }}
              >
                Annuler
              </Button>
              <span className="text-xs text-[var(--color-text-tertiary)]">Ctrl+Enter pour enregistrer</span>
            </div>
          </div>
        ) : (
          <div className="text-sm text-[var(--color-text-primary)] leading-relaxed whitespace-pre-wrap">
            {renderBody(comment.body, mentionSet)}
          </div>
        )}

        {!editing && <ReactionBar reactions={comment.reactions} onToggle={onToggleReaction} />}

        {!editing && (
          <div className="flex items-center gap-3 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {!isReply && (
              <button
                className="text-xs text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]"
                onClick={onReply}
              >
                Répondre
              </button>
            )}
            {canEdit && (
              <>
                <button
                  className="text-xs text-[var(--color-text-tertiary)] hover:text-[var(--color-text-secondary)]"
                  onClick={() => setEditing(true)}
                >
                  Modifier
                </button>
                <button
                  className="text-xs text-[var(--color-text-tertiary)] hover:text-red-500"
                  onClick={onDelete}
                >
                  Supprimer
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface CommentsSectionProps {
  comments: MissionComment[];
  currentUserId?: string | null;
  onAdd: (body: string, parentId?: string) => void;
  onEdit: (commentId: string, body: string) => void;
  onDelete: (commentId: string) => void;
  onToggleReaction: (commentId: string, emoji: string, reacted: boolean) => void;
  onSearchMentionables: (q: string) => Promise<Mentionable[]>;
}

export function CommentsSection({
  comments,
  currentUserId,
  onAdd,
  onEdit,
  onDelete,
  onToggleReaction,
  onSearchMentionables,
}: CommentsSectionProps) {
  const [newComment, setNewComment] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const rootComments = useMemo(() => comments.filter((c) => !c.parentId), [comments]);
  const repliesMap = useMemo(() => {
    const map = new Map<string, MissionComment[]>();
    for (const c of comments) {
      if (c.parentId) {
        const arr = map.get(c.parentId) ?? [];
        arr.push(c);
        map.set(c.parentId, arr);
      }
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    return map;
  }, [comments]);

  const submitRoot = () => {
    const v = newComment.trim();
    if (!v) return;
    onAdd(v);
    setNewComment("");
  };

  const submitReply = (parentId: string) => {
    const v = replyText.trim();
    if (!v) return;
    onAdd(v, parentId);
    setReplyText("");
    setReplyingTo(null);
  };

  const totalVisible = comments.filter((c) => !c.deletedAt).length;

  return (
    <div className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg">
      <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">
          Commentaires ({totalVisible})
        </span>
      </div>
      <div className="p-4 space-y-5">
        {rootComments.map((c) => {
          const replies = repliesMap.get(c.id) ?? [];
          return (
            <div key={c.id}>
              <CommentBlock
                comment={c}
                canEdit={!!currentUserId && c.authorUserId === currentUserId}
                onReply={() => setReplyingTo(replyingTo === c.id ? null : c.id)}
                onEdit={(body) => onEdit(c.id, body)}
                onDelete={() => onDelete(c.id)}
                onToggleReaction={(emoji, reacted) => onToggleReaction(c.id, emoji, reacted)}
                onSearchMentionables={onSearchMentionables}
              />

              {replies.length > 0 && (
                <div className="ml-11 mt-3 space-y-3 border-l-2 border-[var(--color-border)] pl-4">
                  {replies.map((r) => (
                    <CommentBlock
                      key={r.id}
                      comment={r}
                      canEdit={!!currentUserId && r.authorUserId === currentUserId}
                      isReply
                      onReply={() => setReplyingTo(replyingTo === c.id ? null : c.id)}
                      onEdit={(body) => onEdit(r.id, body)}
                      onDelete={() => onDelete(r.id)}
                      onToggleReaction={(emoji, reacted) => onToggleReaction(r.id, emoji, reacted)}
                      onSearchMentionables={onSearchMentionables}
                    />
                  ))}
                </div>
              )}

              <AnimatePresence>
                {replyingTo === c.id && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="ml-11 mt-2"
                  >
                    <div className="flex gap-2">
                      <MentionInput
                        value={replyText}
                        onChange={setReplyText}
                        onSubmit={() => submitReply(c.id)}
                        onSearch={onSearchMentionables}
                        placeholder="Répondre... (@ pour mentionner)"
                        rows={2}
                        autoFocus
                      />
                      <Button size="sm" onClick={() => submitReply(c.id)} disabled={!replyText.trim()}>
                        Envoyer
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
        {rootComments.length === 0 && (
          <p className="text-sm text-[var(--color-text-tertiary)] text-center py-4">Aucun commentaire</p>
        )}
      </div>

      <div className="px-4 py-3 border-t border-[var(--color-border)]">
        <div className="flex gap-2">
          <MentionInput
            value={newComment}
            onChange={setNewComment}
            onSubmit={submitRoot}
            onSearch={onSearchMentionables}
            placeholder="Ajouter un commentaire... (@ pour mentionner, **gras**, *italique*, `code`)"
            rows={2}
          />
          <Button size="sm" onClick={submitRoot} disabled={!newComment.trim()} className="self-end">
            Commenter
          </Button>
        </div>
      </div>
    </div>
  );
}
