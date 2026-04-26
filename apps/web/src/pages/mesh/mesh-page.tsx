import { useState, useRef, useEffect, useCallback } from "react";
import {
  useConversations,
  useConversation,
  useMessages,
  useSendMessage,
} from "./use-mesh.js";
import { CreateConversationDialog } from "./create-conversation-dialog.js";
import type { MeshMessageType, MeshMessagePayload, MeshCitation } from "@orchestrix/shared";

const MESSAGE_TYPE_BADGES: Record<string, { label: string; color: string }> = {
  request: { label: "Request", color: "var(--color-accent-blue)" },
  offer: { label: "Offer", color: "var(--color-accent-green)" },
  question: { label: "Question", color: "var(--color-accent-yellow)" },
  approval_request: { label: "Approval", color: "var(--color-accent-orange)" },
  response: { label: "Response", color: "var(--color-text-secondary)" },
  status_update: { label: "Status", color: "var(--color-accent-purple)" },
  human_directive: { label: "Directive", color: "var(--color-accent-red)" },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function MeshPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const { data: conversationsData, isLoading: loadingConversations } = useConversations();
  const conversations = conversationsData?.items ?? [];

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden">
      {/* Sidebar — conversation list */}
      <div className="w-80 border-r border-[var(--color-border)] flex flex-col bg-[var(--color-bg-secondary)]">
        <div className="p-4 border-b border-[var(--color-border)] flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">Agent Mesh</h2>
          <button
            onClick={() => setShowCreate(true)}
            className="px-3 py-1.5 text-sm rounded-lg bg-[var(--color-accent-blue)] text-white hover:opacity-90 transition-opacity"
          >
            + New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loadingConversations ? (
            <div className="p-4 text-sm text-[var(--color-text-secondary)]">Loading...</div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-sm text-[var(--color-text-secondary)]">
              No conversations yet. Start one!
            </div>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left p-4 border-b border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] transition-colors ${
                  selectedId === c.id ? "bg-[var(--color-bg-hover)]" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm text-[var(--color-text-primary)] truncate">
                    {c.title}
                  </span>
                  <span
                    className="text-xs px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor:
                        c.status === "active"
                          ? "var(--color-accent-green)"
                          : c.status === "paused"
                            ? "var(--color-accent-yellow)"
                            : "var(--color-text-secondary)",
                      color: "white",
                    }}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="text-xs text-[var(--color-text-secondary)] mt-1">
                  {timeAgo(c.updatedAt)}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Main panel — active conversation */}
      <div className="flex-1 flex flex-col">
        {selectedId ? (
          <ConversationPanel conversationId={selectedId} />
        ) : (
          <div className="flex-1 flex items-center justify-center text-[var(--color-text-secondary)]">
            Select a conversation or create a new one
          </div>
        )}
      </div>

      {showCreate && (
        <CreateConversationDialog
          onClose={() => setShowCreate(false)}
          onCreated={(id) => {
            setSelectedId(id);
            setShowCreate(false);
          }}
        />
      )}
    </div>
  );
}

function ConversationPanel({ conversationId }: { conversationId: string }) {
  const { data: conversation } = useConversation(conversationId);
  const { data: messagesData, isLoading: loadingMessages } = useMessages(conversationId);
  const messages = [...(messagesData?.items ?? [])].reverse();
  const sendMessage = useSendMessage(conversationId);

  const [input, setInput] = useState("");
  const [messageType, setMessageType] = useState<MeshMessageType>("response");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = useCallback(() => {
    const body = input.trim();
    if (!body) return;
    sendMessage.mutate(
      { messageType, body },
      { onSuccess: () => setInput("") },
    );
  }, [input, messageType, sendMessage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  return (
    <>
      {/* Header */}
      <div className="p-4 border-b border-[var(--color-border)] flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-[var(--color-text-primary)]">
            {conversation?.title ?? "Loading..."}
          </h3>
          {conversation?.participants && (
            <span className="text-xs text-[var(--color-text-secondary)]">
              {conversation.participants.length} participants
            </span>
          )}
        </div>
        {conversation && (
          <span
            className="text-xs px-2 py-1 rounded-full"
            style={{
              backgroundColor:
                conversation.status === "active"
                  ? "var(--color-accent-green)"
                  : "var(--color-text-secondary)",
              color: "white",
            }}
          >
            {conversation.status}
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loadingMessages ? (
          <div className="text-sm text-[var(--color-text-secondary)]">Loading messages...</div>
        ) : messages.length === 0 ? (
          <div className="text-sm text-[var(--color-text-secondary)] text-center py-8">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <div className="flex items-center gap-2 mb-2">
          <label className="text-xs text-[var(--color-text-secondary)]">Type:</label>
          <select
            value={messageType}
            onChange={(e) => setMessageType(e.target.value as MeshMessageType)}
            className="text-xs rounded px-2 py-1 bg-[var(--color-bg-primary)] border border-[var(--color-border)] text-[var(--color-text-primary)]"
          >
            <option value="response">Response</option>
            <option value="request">Request</option>
            <option value="question">Question</option>
            <option value="offer">Offer</option>
            <option value="status_update">Status Update</option>
            <option value="human_directive">Directive</option>
          </select>
        </div>
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={2}
            className="flex-1 resize-none rounded-lg px-3 py-2 text-sm bg-[var(--color-bg-primary)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || sendMessage.isPending}
            className="self-end px-4 py-2 rounded-lg bg-[var(--color-accent-blue)] text-white text-sm font-medium disabled:opacity-50 hover:opacity-90 transition-opacity"
          >
            Send
          </button>
        </div>
      </div>
    </>
  );
}

function MessageBubble({ message }: { message: MeshMessagePayload }) {
  const isHuman = message.authorKind === "human";
  const badge = MESSAGE_TYPE_BADGES[message.messageType];
  const authorName = message.authorName ?? "Unknown";
  const initial = authorName.charAt(0).toUpperCase() || "?";

  return (
    <div className={`flex ${isHuman ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[70%] rounded-lg p-3 ${
          isHuman
            ? "bg-[var(--color-accent-blue)] text-white"
            : "bg-[var(--color-bg-secondary)] border border-[var(--color-border)]"
        }`}
      >
        <div className="flex items-center gap-2 mb-1">
          {!isHuman && (
            <div className="w-6 h-6 rounded-full bg-[var(--color-accent-purple)] flex items-center justify-center text-white text-xs font-bold">
              {initial}
            </div>
          )}
          <span className={`text-xs font-medium ${isHuman ? "text-white/80" : "text-[var(--color-text-secondary)]"}`}>
            {authorName}
          </span>
          {badge && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
              style={{
                backgroundColor: isHuman ? "rgba(255,255,255,0.2)" : badge.color,
                color: isHuman ? "white" : "white",
              }}
            >
              {badge.label}
            </span>
          )}
          <span className={`text-[10px] ml-auto ${isHuman ? "text-white/60" : "text-[var(--color-text-secondary)]"}`}>
            {timeAgo(message.createdAt)}
          </span>
        </div>
        <div className={`text-sm whitespace-pre-wrap ${isHuman ? "" : "text-[var(--color-text-primary)]"}`}>
          {message.body}
        </div>
        {message.citations && message.citations.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {message.citations.map((c: MeshCitation, i: number) => (
              <span
                key={i}
                className="text-[10px] px-1.5 py-0.5 rounded bg-black/10 text-[var(--color-text-secondary)]"
              >
                {c.type === "mission" ? c.missionIdentifier ?? "Mission" : c.documentTitle ?? c.type}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
