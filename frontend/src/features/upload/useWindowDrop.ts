import { useEffect, useEffectEvent } from "react";

export function useWindowDrop(enabled: boolean, onDrop: (files: File[]) => void) {
  const receive = useEffectEvent(onDrop);

  useEffect(() => {
    if (!enabled) return;

    function allow(event: DragEvent) {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    }

    function drop(event: DragEvent) {
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length === 0) return;
      event.preventDefault();
      receive(files);
    }

    window.addEventListener("dragover", allow);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", allow);
      window.removeEventListener("drop", drop);
    };
  }, [enabled]);
}
