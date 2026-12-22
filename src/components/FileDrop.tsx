import { useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, ReactNode } from 'react';
import { cx } from '../lib/format';

interface FileDropProps {
  accept?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title: string;
  hint?: string;
  icon?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function FileDrop({
  accept,
  multiple = false,
  onFiles,
  title,
  hint,
  icon,
  compact = false,
  className,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function openPicker() {
    inputRef.current?.click();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPicker();
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length) onFiles(files);
  }

  return (
    <div
      className={cx('dropzone', compact && 'dropzone--compact', dragging && 'is-dragging', className)}
      role="button"
      tabIndex={0}
      aria-label={`${title}. ${hint ?? 'Click or press Enter to choose a file, or drop it here.'}`}
      onClick={openPicker}
      onKeyDown={handleKeyDown}
      onDragEnter={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onFiles(files);
          event.target.value = '';
        }}
        onClick={(event) => event.stopPropagation()}
      />
      {icon && <span className="dropzone-icon">{icon}</span>}
      <span className="dropzone-title">{title}</span>
      <span className="dropzone-hint">
        or <span className="dropzone-btn">browse files</span>
        {hint ? ` · ${hint}` : ''}
      </span>
    </div>
  );
}
