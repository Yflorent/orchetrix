import { useCallback, useEffect, useRef } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import LinkExtension from "@tiptap/extension-link";
import Collaboration from "@tiptap/extension-collaboration";
import type * as Y from "yjs";
import type { CollabPresence, CursorPosition } from "@orchestrix/shared";

interface CollabEditorProps {
  doc: Y.Doc;
  editable?: boolean;
  presences?: CollabPresence[];
  selfClientId?: string;
  onCursorUpdate?: (cursor: CursorPosition | null) => void;
  onActivity?: () => void;
}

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
    </div>
  );
}

function RemoteCursors({ presences, selfClientId }: { presences: CollabPresence[]; selfClientId?: string }) {
  const remote = presences.filter((p) => p.clientId !== selfClientId && p.cursor);
  if (remote.length === 0) return null;

  return (
    <div className="absolute top-0 right-0 flex items-center gap-1 px-2 py-1 pointer-events-none">
      {remote.map((p) => (
        <div key={p.clientId} className="flex items-center gap-1">
          <span
            className="w-2 h-2 rounded-full animate-pulse"
            style={{ backgroundColor: p.color }}
          />
          <span className="text-[10px] font-medium" style={{ color: p.color }}>
            {p.name}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CollabEditor({ doc, editable = true, presences = [], selfClientId, onCursorUpdate, onActivity }: CollabEditorProps) {
  const cursorDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSelectionUpdate = useCallback(({ editor: ed }: { editor: Editor }) => {
    if (!onCursorUpdate) return;
    if (cursorDebounceRef.current) clearTimeout(cursorDebounceRef.current);
    cursorDebounceRef.current = setTimeout(() => {
      const { from, to } = ed.state.selection;
      onCursorUpdate({ anchor: from, head: to });
    }, 50);
  }, [onCursorUpdate]);

  const handleContentUpdate = useCallback(() => {
    onActivity?.();
  }, [onActivity]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      } as any),
      Placeholder.configure({ placeholder: "Commencez a ecrire ensemble..." }),
      TaskList,
      TaskItem.configure({ nested: true }),
      LinkExtension.configure({ openOnClick: false }),
      Collaboration.configure({ document: doc }),
    ],
    editable,
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none focus:outline-none min-h-[200px] px-4 py-3 text-[var(--color-text-primary)]",
      },
    },
    onSelectionUpdate: handleSelectionUpdate,
    onUpdate: handleContentUpdate,
  }, [doc]);

  useEffect(() => {
    if (editor) editor.setEditable(editable);
  }, [editable, editor]);

  useEffect(() => {
    return () => {
      if (cursorDebounceRef.current) clearTimeout(cursorDebounceRef.current);
    };
  }, []);

  return (
    <div className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-lg overflow-hidden relative">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">
          Co-creation en temps reel
        </span>
        <RemoteCursors presences={presences} selfClientId={selfClientId} />
      </div>
      {editable && <EditorToolbar editor={editor} />}
      <div className="relative">
        <EditorContent editor={editor} />
        {presences.filter((p) => p.clientId !== selfClientId && p.activity === "active").length > 0 && (
          <div className="absolute bottom-2 left-4 flex items-center gap-1">
            {presences
              .filter((p) => p.clientId !== selfClientId && p.activity === "active")
              .map((p) => (
                <span
                  key={p.clientId}
                  className="text-[10px] px-1.5 py-0.5 rounded-full text-white font-medium animate-pulse"
                  style={{ backgroundColor: p.color }}
                >
                  {p.name} ecrit...
                </span>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
