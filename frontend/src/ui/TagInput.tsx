import { X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";

interface TagInputProps {
  label: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  autoFocus?: boolean;
}

const MAX_LENGTH = 64;

export function TagInput({ label, tags, onChange, autoFocus = false }: TagInputProps) {
  const id = useId();
  const [draft, setDraft] = useState("");

  function commit() {
    const tag = draft.trim().toLowerCase();
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
    setDraft("");
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit();
    } else if (event.key === "Backspace" && draft === "") {
      onChange(tags.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg bg-sheet px-2 py-1.5 shadow-[inset_0_0_0_1px_var(--color-line)] focus-within:shadow-[inset_0_0_0_2px_var(--color-action)]">
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-paper py-1 pr-1 pl-2.5">
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              className="grid size-5 place-items-center rounded text-muted hover:text-ink"
              onClick={() => onChange(tags.filter((other) => other !== tag))}
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          maxLength={MAX_LENGTH}
          autoFocus={autoFocus}
          placeholder={tags.length === 0 ? "Type and press Enter" : ""}
          className="h-8 min-w-12 flex-1 bg-transparent px-1.5 outline-none placeholder:text-muted"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKey}
          onBlur={commit}
        />
      </div>
    </div>
  );
}
