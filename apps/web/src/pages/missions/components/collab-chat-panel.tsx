import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Avatar, AvatarFallback } from "@orchestrix/ui";
import type { CollabChatMessage } from "@orchestrix/shared";

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

interface CollabChatPanelProps {
  messages: CollabChatMessage[];
  currentUserId: string | null;
  onSend: (body: string) => void;
  open: boolean;
  onToggle: () => void;
}

export function CollabChatPanel({ messages, currentUserId, onSend, open, onToggle }: CollabChatPanelProps) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, open]);

  const handleSubmit = useCallback(() => {
    const body = draft.trim();
    if (!body) return;
    onSend(body);
    setDraft("");
  }, [draft, onSend]);

  if (!open) {
    return (
      <button
        onClick={onToggle}
        className="fixed bottom-4 right-4 z-40 w-10 h-10 rounded-full bg-[var(--color-border-focus)] text-white flex items-center justify-center shadow-lg hover:opacity-90 transition-opacity"
        title="Chat collaboratif"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        {messages.length > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-[9px] flex items-center justify-center">
            {messages.length}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 w-80 h-96 bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg shadow-xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <span className="text-sm font-medium text-[var(--color-text-primary)]">Chat collaboratif</span>
        <button
          onClick={onToggle}
          className="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors text-lg leading-none"
        >
          &times;
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && (
          <p className="text-xs text-[var(--color-text-tertiary)] text-center py-8">
            Aucun message. Demarrez la conversation!
          </p>
        )}
        {messages.map((msg) => {
          const isMe = msg.authorUserId === currentUserId;
          return (
            <div key={msg.id} className={`flex gap-2 ${isMe ? "flex-row-reverse" : ""}`}>
              <Avatar className="w-6 h-6 shrink-0">
                <AvatarFallback className="text-[9px] bg-[var(--color-bg-tertiary)]">
                  {msg.authorAgentId ? "AI" : initials(msg.authorUserId ?? "?")}
                </AvatarFallback>
              </Avatar>
              <div className={`max-w-[75%] ${isMe ? "text-right" : ""}`}>
                <div
                  className={`inline-block px-2.5 py-1.5 rounded-lg text-sm ${
                    isMe
                      ? "bg-[var(--color-border-focus)] text-white"
                      : msg.authorAgentId
                        ? "bg-purple-100 text-purple-900"
                        : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
                  }`}
                >
                  {msg.body}
                </div>
                <p className="text-[10px] text-[var(--color-text-tertiary)] mt-0.5">
                  {formatTime(msg.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-[var(--color-border)] p-2 flex gap-2">
        <input
          className="flex-1 text-sm px-2.5 py-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] outline-none focus:border-[var(--color-border-focus)] transition-colors"
          placeholder="Message..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />
        <Button size="sm" onClick={handleSubmit} disabled={!draft.trim()}>
          Envoyer
        </Button>
      </div>
    </div>
  );
}
