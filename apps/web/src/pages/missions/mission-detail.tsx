import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router";
import { motion } from "framer-motion";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import LinkExtension from "@tiptap/extension-link";
import { Badge, Button, Avatar, AvatarFallback, Card, CardContent } from "@orchestrix/ui";
import { MISSION_STATUS_LABELS, MISSION_PRIORITY_LABELS, formatDate, type MissionStatus, type MissionPriority } from "@orchestrix/shared";
import { useMission, type MissionAttachment, type MissionDetail } from "./use-mission.js";
import { CommentsSection } from "./components/comments-section.js";
import { useCollab } from "./use-collab.js";
import { PresenceBar } from "./components/presence-bar.js";
import { CollabEditor } from "./components/collab-editor.js";
import { CollabChatPanel } from "./components/collab-chat-panel.js";
import { CollabHistoryPanel } from "./components/collab-history-panel.js";
import { apiFetch, ApiError } from "../../lib/api.js";
import { useToast } from "../../components/toast-provider.js";

function parseJwtPayload(token: string): { sub: string; name?: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const payload = JSON.parse(atob(parts[1]!.replace(/-/g, "+").replace(/_/g, "/")));
    return payload as { sub: string; name?: string };
  } catch {
    return null;
  }
}

const STATUS_TO_BADGE: Record<MissionStatus, "backlog" | "todo" | "inProgress" | "inReview" | "done" | "blocked" | "cancelled"> = {
  backlog: "backlog",
  todo: "todo",
  in_progress: "inProgress",
  in_review: "inReview",
  done: "done",
  blocked: "blocked",
  cancelled: "cancelled",
};

const STATUSES: MissionStatus[] = ["backlog", "todo", "in_progress", "in_review", "done", "blocked", "cancelled"];
const PRIORITIES: MissionPriority[] = ["critical", "high", "medium", "low"];

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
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
  return formatDate(iso);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1048576).toFixed(1)} Mo`;
}

function fileIcon(mimeType: string): string {
  if (mimeType.startsWith("image/")) return "🖼";
  if (mimeType === "application/pdf") return "📄";
  if (mimeType.includes("json")) return "{ }";
  return "📎";
}

// --- Loading Skeleton ---
function LoadingSkeleton() {
  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 animate-pulse">
      <div className="flex gap-6">
        <div className="flex-1 space-y-4">
          <div className="h-5 w-24 bg-[var(--color-bg-tertiary)] rounded" />
          <div className="h-8 w-96 bg-[var(--color-bg-tertiary)] rounded" />
          <div className="flex gap-2">
            <div className="h-6 w-20 bg-[var(--color-bg-tertiary)] rounded-full" />
            <div className="h-6 w-16 bg-[var(--color-bg-tertiary)] rounded-full" />
          </div>
          <div className="h-64 bg-[var(--color-bg-tertiary)] rounded-lg mt-6" />
          <div className="h-48 bg-[var(--color-bg-tertiary)] rounded-lg" />
        </div>
        <div className="w-72 shrink-0 space-y-4 hidden lg:block">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 bg-[var(--color-bg-tertiary)] rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
          <span className="text-red-600 text-xl font-bold">!</span>
        </div>
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)] mb-2">
          Impossible de charger la mission
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)] max-w-md">{message}</p>
      </div>
    </div>
  );
}

// --- Editable Title ---
function EditableTitle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const save = () => {
    setEditing(false);
    if (draft.trim() && draft !== value) onChange(draft.trim());
    else setDraft(value);
  };

  if (!editing) {
    return (
      <h1
        className="text-xl font-bold text-[var(--color-text-primary)] cursor-pointer hover:bg-[var(--color-bg-tertiary)] rounded px-1 -mx-1 transition-colors"
        onClick={() => setEditing(true)}
        title="Cliquer pour modifier"
      >
        {value}
      </h1>
    );
  }

  return (
    <input
      ref={inputRef}
      className="text-xl font-bold text-[var(--color-text-primary)] bg-[var(--color-bg-primary)] border border-[var(--color-border-focus)] rounded px-1 -mx-1 w-full outline-none"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") { setDraft(value); setEditing(false); }
      }}
    />
  );
}

// --- Run button ---
function RunButton({
  missionId,
  assigneeAgentId,
}: {
  missionId: string;
  assigneeAgentId: string | null;
}) {
  const [running, setRunning] = useState(false);
  const { toast } = useToast();

  const handleClick = useCallback(async () => {
    if (running) return;
    if (!assigneeAgentId) {
      toast({
        variant: "warning",
        title: "Aucun agent assigné",
        description: "Assigne un agent à cette mission avant de la lancer.",
      });
      return;
    }
    setRunning(true);
    try {
      await apiFetch(`/api/v1/missions/${missionId}/run`, { method: "POST" });
      toast({
        variant: "success",
        title: "Pulse déclenché",
        description: "L'agent a commencé à traiter la mission.",
      });
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Impossible de lancer la mission.";
      toast({ variant: "error", title: "Échec du lancement", description: msg });
    } finally {
      setRunning(false);
    }
  }, [missionId, assigneeAgentId, running, toast]);

  return (
    <Button
      type="button"
      variant="primary"
      size="sm"
      onClick={handleClick}
      disabled={running}
      title={assigneeAgentId ? "Déclencher un pulse sur l'agent assigné" : "Aucun agent assigné"}
    >
      {running ? "Lancement..." : "▶ Lancer"}
    </Button>
  );
}

// --- Status Dropdown ---
function StatusDropdown({ value, onChange }: { value: MissionStatus; onChange: (s: MissionStatus) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1"
      >
        <Badge status={STATUS_TO_BADGE[value]} className="cursor-pointer hover:opacity-80">
          {MISSION_STATUS_LABELS[value]}
        </Badge>
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-lg py-1 min-w-[160px]">
          {STATUSES.map((s) => (
            <button
              key={s}
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-[var(--color-surface-hover)] flex items-center gap-2 transition-colors"
              onClick={() => { onChange(s); setOpen(false); }}
            >
              <Badge status={STATUS_TO_BADGE[s]} className="text-[10px] px-1.5 py-0">
                {MISSION_STATUS_LABELS[s]}
              </Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Priority Dropdown ---
function PriorityDropdown({ value, onChange }: { value: MissionPriority; onChange: (p: MissionPriority) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1">
        <Badge priority={value} className="cursor-pointer hover:opacity-80">
          {MISSION_PRIORITY_LABELS[value]}
        </Badge>
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg shadow-lg py-1 min-w-[140px]">
          {PRIORITIES.map((p) => (
            <button
              key={p}
              className="w-full text-left px-3 py-1.5 text-sm hover:bg-[var(--color-surface-hover)] flex items-center gap-2 transition-colors"
              onClick={() => { onChange(p); setOpen(false); }}
            >
              <Badge priority={p} className="text-[10px] px-1.5 py-0">
                {MISSION_PRIORITY_LABELS[p]}
              </Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// --- TipTap Toolbar ---
function EditorToolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return null;

  const btn = (active: boolean) =>
    `px-2 py-1 rounded text-xs font-medium transition-colors ${
      active
        ? "bg-[var(--color-border-focus)] text-white"
        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
    }`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Tiptap extension commands resolved at runtime via StarterKit
  const cmd = () => editor.chain().focus() as any;

  return (
    <div className="flex items-center gap-0.5 px-3 py-2 border-b border-[var(--color-border)] flex-wrap">
      <button className={btn(editor.isActive("heading", { level: 1 }))} onClick={() => cmd().toggleHeading({ level: 1 }).run()}>H1</button>
      <button className={btn(editor.isActive("heading", { level: 2 }))} onClick={() => cmd().toggleHeading({ level: 2 }).run()}>H2</button>
      <button className={btn(editor.isActive("heading", { level: 3 }))} onClick={() => cmd().toggleHeading({ level: 3 }).run()}>H3</button>
      <div className="w-px h-5 bg-[var(--color-border)] mx-1" />
      <button className={btn(editor.isActive("bold"))} onClick={() => cmd().toggleBold().run()}>B</button>
      <button className={btn(editor.isActive("italic"))} onClick={() => cmd().toggleItalic().run()}><em>I</em></button>
      <button className={btn(editor.isActive("strike"))} onClick={() => cmd().toggleStrike().run()}><s>S</s></button>
      <button className={btn(editor.isActive("code"))} onClick={() => cmd().toggleCode().run()}>{"</>"}</button>
      <div className="w-px h-5 bg-[var(--color-border)] mx-1" />
      <button className={btn(editor.isActive("bulletList"))} onClick={() => cmd().toggleBulletList().run()}>Liste</button>
      <button className={btn(editor.isActive("orderedList"))} onClick={() => cmd().toggleOrderedList().run()}>1.</button>
      <button className={btn(editor.isActive("taskList"))} onClick={() => cmd().toggleTaskList().run()}>Taches</button>
      <div className="w-px h-5 bg-[var(--color-border)] mx-1" />
      <button className={btn(editor.isActive("codeBlock"))} onClick={() => cmd().toggleCodeBlock().run()}>Code</button>
      <button className={btn(editor.isActive("blockquote"))} onClick={() => cmd().toggleBlockquote().run()}>Citation</button>
      <button className={btn(false)} onClick={() => cmd().setHorizontalRule().run()}>---</button>
    </div>
  );
}

// --- Description Editor ---
function DescriptionEditor({ content, onSave }: { content: string | null; onSave: (html: string) => void }) {
  const [editing, setEditing] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } } as any),
      Placeholder.configure({ placeholder: "Ajouter une description..." }),
      TaskList,
      TaskItem.configure({ nested: true }),
      LinkExtension.configure({ openOnClick: false }),
    ],
    content: content || "",
    editable: editing,
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none focus:outline-none min-h-[120px] px-4 py-3 text-[var(--color-text-primary)]",
      },
    },
  });

  useEffect(() => {
    if (editor) editor.setEditable(editing);
  }, [editing, editor]);

  const handleSave = () => {
    if (editor) {
      onSave(editor.getHTML());
      setEditing(false);
    }
  };

  const handleCancel = () => {
    if (editor) editor.commands.setContent(content || "");
    setEditing(false);
  };

  return (
    <div className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Description</span>
        <div className="flex items-center gap-2">
          {editing ? (
            <>
              <Button variant="ghost" size="sm" onClick={handleCancel}>Annuler</Button>
              <Button size="sm" onClick={handleSave}>Sauvegarder</Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Modifier</Button>
          )}
        </div>
      </div>
      {editing && <EditorToolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

// --- Attachments Section ---
function AttachmentsSection({ attachments }: { attachments: MissionAttachment[] }) {
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    // TODO: upload files from e.dataTransfer.files
  };

  return (
    <div className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg">
      <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] flex items-center justify-between">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">
          Pieces jointes ({attachments.length})
        </span>
        <Button variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
          Ajouter
        </Button>
        <input ref={fileInputRef} type="file" className="hidden" multiple />
      </div>
      <div
        className={`p-4 transition-colors ${dragOver ? "bg-[var(--color-border-focus)]/5" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {attachments.length > 0 ? (
          <div className="space-y-2">
            {attachments.map((att) => (
              <div key={att.id} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[var(--color-surface-hover)] transition-colors group">
                <span className="text-lg shrink-0">{fileIcon(att.mimeType)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">{att.filename}</p>
                  <p className="text-xs text-[var(--color-text-tertiary)]">
                    {formatFileSize(att.size)} · {formatDate(att.createdAt)}
                  </p>
                </div>
                <button className="text-xs text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] opacity-0 group-hover:opacity-100 transition-opacity">
                  Telecharger
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-6 text-sm text-[var(--color-text-tertiary)]">
            <p>Glisser-deposer des fichiers ici</p>
            <p className="text-xs mt-1">ou cliquer sur Ajouter</p>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Activity Timeline ---
interface ActivityEvent {
  id: string;
  type: "status_change" | "assignee_change" | "comment" | "label_added" | "created";
  from?: string | null;
  to?: string | null;
  label?: string;
  actor: string;
  timestamp: string;
}

function ActivityTimeline({ events }: { events: ActivityEvent[] }) {
  return (
    <div className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg">
      <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Historique</span>
      </div>
      <div className="p-4">
        <div className="relative space-y-4">
          <div className="absolute left-[7px] top-2 bottom-2 w-px bg-[var(--color-border)]" />
          {events.map((ev) => (
            <div key={ev.id} className="flex gap-3 relative">
              <div className={`w-[15px] h-[15px] rounded-full border-2 shrink-0 mt-0.5 z-10 ${
                ev.type === "created"
                  ? "bg-[#6366f1] border-[#6366f1]"
                  : ev.type === "status_change"
                    ? "bg-[#ffd43b] border-[#ffd43b]"
                    : "bg-[var(--color-bg-primary)] border-[var(--color-border)]"
              }`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[var(--color-text-primary)]">
                  <span className="font-medium">{ev.actor}</span>
                  {ev.type === "created" && " a cree cette mission"}
                  {ev.type === "status_change" && (
                    <> a change le statut de <Badge status={STATUS_TO_BADGE[ev.from as MissionStatus]} className="text-[10px] px-1.5 py-0 mx-0.5">{ev.from}</Badge> vers <Badge status={STATUS_TO_BADGE[ev.to as MissionStatus]} className="text-[10px] px-1.5 py-0 mx-0.5">{ev.to}</Badge></>
                  )}
                  {ev.type === "assignee_change" && <> a assigne {ev.to}</>}
                  {ev.type === "comment" && " a commente"}
                  {ev.type === "label_added" && <> a ajoute le label <Badge variant="outline" className="text-[10px] px-1.5 py-0 mx-0.5">{ev.label}</Badge></>}
                </p>
                <p className="text-xs text-[var(--color-text-tertiary)] mt-0.5">{formatRelative(ev.timestamp)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// --- Metadata Sidebar ---
function MetadataSidebar({ mission }: { mission: MissionDetail }) {
  return (
    <div className="space-y-4">
      <Card variant="flat">
        <CardContent className="p-4 space-y-3">
          <div>
            <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Assignee</p>
            {mission.assigneeAgent ? (
              <div className="flex items-center gap-2">
                <Avatar className="w-6 h-6">
                  <AvatarFallback className="text-[10px] bg-[var(--color-bg-tertiary)]">
                    {initials(mission.assigneeAgent.name)}
                  </AvatarFallback>
                </Avatar>
                <Link
                  to={`/agents/${mission.assigneeAgent.id}`}
                  className="text-sm text-[var(--color-text-primary)] hover:text-[var(--color-border-focus)] transition-colors"
                >
                  {mission.assigneeAgent.name}
                </Link>
              </div>
            ) : (
              <p className="text-sm text-[var(--color-text-tertiary)]">Non assigne</p>
            )}
          </div>

          <div className="h-px bg-[var(--color-border)]" />

          <div>
            <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Echeance</p>
            <p className="text-sm text-[var(--color-text-primary)]">
              {mission.dueDate ? formatDate(mission.dueDate) : "Non definie"}
            </p>
          </div>

          <div className="h-px bg-[var(--color-border)]" />

          <div>
            <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Cree le</p>
            <p className="text-sm text-[var(--color-text-primary)]">{formatDate(mission.createdAt)}</p>
          </div>

          <div>
            <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Modifie le</p>
            <p className="text-sm text-[var(--color-text-primary)]">{formatRelative(mission.updatedAt)}</p>
          </div>

          {mission.startedAt && (
            <div>
              <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Demarre le</p>
              <p className="text-sm text-[var(--color-text-primary)]">{formatDate(mission.startedAt)}</p>
            </div>
          )}

          {mission.completedAt && (
            <div>
              <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Termine le</p>
              <p className="text-sm text-[var(--color-text-primary)]">{formatDate(mission.completedAt)}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card variant="flat">
        <CardContent className="p-4 space-y-3">
          <div>
            <p className="text-xs text-[var(--color-text-tertiary)] mb-1.5">Labels</p>
            {mission.labels.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {mission.labels.map((l) => (
                  <span
                    key={l.id}
                    className="inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full border border-[var(--color-border)]"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: l.color }} />
                    {l.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--color-text-tertiary)]">Aucun label</p>
            )}
          </div>

          <div className="h-px bg-[var(--color-border)]" />

          <div>
            <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Dependances</p>
            <p className="text-sm text-[var(--color-text-primary)]">{mission.dependenciesCount} lien(s)</p>
          </div>

          {mission.parentId && (
            <>
              <div className="h-px bg-[var(--color-border)]" />
              <div>
                <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Mission parente</p>
                <Link
                  to={`/missions/${mission.parentId}`}
                  className="text-sm text-[var(--color-border-focus)] hover:underline"
                >
                  Voir la mission parente
                </Link>
              </div>
            </>
          )}

          {mission.isLocked && mission.lockedByAgent && (
            <>
              <div className="h-px bg-[var(--color-border)]" />
              <div>
                <p className="text-xs text-[var(--color-text-tertiary)] mb-1">Verrouillee par</p>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="text-sm text-amber-600">{mission.lockedByAgent.name}</span>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// --- Main Page ---
export function MissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const {
    mission: apiMission,
    comments: apiComments,
    loading,
    error,
    updateMission,
    addComment,
    editComment,
    deleteComment,
    toggleReaction,
    searchMentionables,
  } = useMission(id);

  const mission = apiMission;
  const comments = apiComments;
  const attachments: MissionAttachment[] = [];
  const activity: ActivityEvent[] = [];

  const [collabMode, setCollabMode] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const token = typeof window !== "undefined" ? localStorage.getItem("orchestrix_token") : null;
  const jwtPayload = token ? parseJwtPayload(token) : null;
  const currentUserId = jwtPayload?.sub ?? null;
  const userName = jwtPayload?.name ?? "Utilisateur";

  const { doc, connected, presences, chatMessages, changeHistory, clientId: collabClientId, sendChatMessage, updateCursor, updateActivity } = useCollab({
    missionId: collabMode ? id : undefined,
    token,
    userName,
    userId: currentUserId ?? "anonymous",
  });

  const handleTitleChange = useCallback((title: string) => {
    updateMission({ title } as Partial<MissionDetail>);
  }, [updateMission]);

  const handleStatusChange = useCallback((status: MissionStatus) => {
    updateMission({ status } as Partial<MissionDetail>);
  }, [updateMission]);

  const handlePriorityChange = useCallback((priority: MissionPriority) => {
    updateMission({ priority } as Partial<MissionDetail>);
  }, [updateMission]);

  const handleDescriptionSave = useCallback((description: string) => {
    updateMission({ description } as Partial<MissionDetail>);
  }, [updateMission]);

  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
      }
      if (e.key === "Escape") {
        const active = document.activeElement;
        if (active instanceof HTMLElement) active.blur();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">
      <header className="h-14 border-b border-[var(--color-border)] bg-[var(--color-bg-primary)] sticky top-0 z-20 flex items-center px-6 gap-3">
        <Link
          to="/missions/list"
          className="text-sm text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          &larr; Missions
        </Link>
        <span className="text-[var(--color-text-tertiary)]">/</span>
        {mission && (
          <span className="text-sm font-mono text-[var(--color-text-tertiary)]">{mission.identifier}</span>
        )}
        <div className="ml-auto flex items-center gap-3">
          {collabMode && <PresenceBar presences={presences} connected={connected} />}
          <Button
            variant={collabMode ? "primary" : "ghost"}
            size="sm"
            onClick={() => setCollabMode(!collabMode)}
          >
            {collabMode ? "Quitter co-creation" : "Co-creation"}
          </Button>
        </div>
      </header>

      {loading && <LoadingSkeleton />}
      {!loading && error && !apiMission && <ErrorState message={error} />}

      {mission && (
        <motion.div
          className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Main Content */}
            <div className="flex-1 min-w-0 space-y-6">
              {/* Header */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-mono text-[var(--color-text-tertiary)]">{mission.identifier}</span>
                  <StatusDropdown value={mission.status} onChange={handleStatusChange} />
                  <PriorityDropdown value={mission.priority} onChange={handlePriorityChange} />
                  <RunButton
                    missionId={mission.id}
                    assigneeAgentId={mission.assigneeAgent?.id ?? null}
                  />
                </div>
                <EditableTitle value={mission.title} onChange={handleTitleChange} />
                {mission.labels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {mission.labels.map((l) => (
                      <span
                        key={l.id}
                        className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: l.color + "20", color: l.color }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: l.color }} />
                        {l.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Description Editor */}
              {collabMode && doc ? (
                <CollabEditor
                  doc={doc}
                  editable
                  presences={presences}
                  selfClientId={collabClientId}
                  onCursorUpdate={updateCursor}
                  onActivity={() => updateActivity("active")}
                />
              ) : (
                <DescriptionEditor content={mission.description} onSave={handleDescriptionSave} />
              )}

              {/* Comments */}
              <CommentsSection
                comments={comments}
                currentUserId={null}
                onAdd={(body, parentId) => void addComment(body, parentId)}
                onEdit={(commentId, body) => void editComment(commentId, body)}
                onDelete={(commentId) => void deleteComment(commentId)}
                onToggleReaction={(commentId, emoji, reacted) => void toggleReaction(commentId, emoji, reacted)}
                onSearchMentionables={searchMentionables}
              />

              {/* Attachments */}
              <AttachmentsSection attachments={attachments} />
            </div>

            {/* Sidebar */}
            <div className="w-full lg:w-72 shrink-0">
              <div className="lg:sticky lg:top-20 space-y-4">
                <MetadataSidebar mission={mission} />
                <ActivityTimeline events={activity} />
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {collabMode && (
        <>
          <CollabChatPanel
            messages={chatMessages}
            currentUserId={currentUserId}
            onSend={sendChatMessage}
            open={chatOpen}
            onToggle={() => setChatOpen(!chatOpen)}
          />
          <CollabHistoryPanel
            entries={changeHistory}
            open={historyOpen}
            onToggle={() => setHistoryOpen(!historyOpen)}
          />
        </>
      )}
    </div>
  );
}
