import { useCallback, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { fadeIn } from "@orchestrix/ui";

interface UploadZoneProps {
  onUpload: (files: File[]) => void;
}

export function UploadZone({ onUpload }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string; size: number }[]>([]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) {
        setUploadedFiles((prev) => [...prev, ...files.map((f) => ({ name: f.name, size: f.size }))]);
        onUpload(files);
      }
    },
    [onUpload],
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      if (files.length > 0) {
        setUploadedFiles((prev) => [...prev, ...files.map((f) => ({ name: f.name, size: f.size }))]);
        onUpload(files);
      }
    },
    [onUpload],
  );

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }

  return (
    <div>
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all ${
          isDragging
            ? "border-[var(--color-border-focus)] bg-[var(--color-info-bg)]"
            : "border-[var(--color-border)] hover:border-[var(--color-border-hover)]"
        }`}
      >
        <svg
          width="40"
          height="40"
          viewBox="0 0 40 40"
          fill="none"
          className={`mx-auto mb-3 ${isDragging ? "text-primary-500" : "text-[var(--color-text-tertiary)]"}`}
        >
          <path
            d="M20 26V10M14 14l6-6 6 6M8 28v4a2 2 0 002 2h20a2 2 0 002-2v-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p className="text-sm text-[var(--color-text-secondary)] mb-1">
          Glissez vos fichiers ici ou{" "}
          <label className="text-[var(--color-border-focus)] hover:text-[var(--color-border-focus)] cursor-pointer underline">
            parcourez
            <input
              type="file"
              multiple
              onChange={handleFileInput}
              className="sr-only"
              accept=".md,.txt,.pdf,.html,.json,.csv"
            />
          </label>
        </p>
        <p className="text-xs text-[var(--color-text-tertiary)]">
          Markdown, TXT, PDF, HTML, JSON, CSV — max 10 Mo
        </p>
      </div>

      <AnimatePresence>
        {uploadedFiles.length > 0 && (
          <motion.div {...fadeIn} className="mt-3 space-y-1">
            {uploadedFiles.map((file, i) => (
              <div
                key={`${file.name}-${i}`}
                className="flex items-center justify-between px-3 py-2 bg-[var(--color-bg-secondary)] rounded-md text-sm"
              >
                <span className="text-[var(--color-text-primary)] truncate">{file.name}</span>
                <span className="text-xs text-[var(--color-text-tertiary)] ml-2 flex-shrink-0">
                  {formatSize(file.size)}
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
