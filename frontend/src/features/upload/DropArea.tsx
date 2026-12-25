import clsx from "clsx";
import { useRef, useState, type DragEvent } from "react";
import { Button } from "@/ui/Button";

interface DropAreaProps {
  multiple: boolean;
  onFiles: (files: File[]) => void;
}

const ACCEPT = ".pdf,.docx,.xlsx,.txt,.csv,.json";

export function DropArea({ multiple, onFiles }: DropAreaProps) {
  const input = useRef<HTMLInputElement>(null);
  const [hovering, setHovering] = useState(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    setHovering(false);
    onFiles([...event.dataTransfer.files]);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setHovering(true);
      }}
      onDragLeave={() => setHovering(false)}
      onDrop={drop}
      className={clsx(
        "rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
        hovering ? "border-action bg-action-wash" : "border-line bg-paper",
      )}
    >
      <Button onClick={() => input.current?.click()}>{multiple ? "Choose files" : "Choose a file"}</Button>
      <p className="mt-3 text-muted">or drop {multiple ? "them" : "it"} here. PDF, Word, Excel, text, CSV or JSON.</p>
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPT}
        multiple={multiple}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
