import clsx from "clsx";
import { useSyncExternalStore } from "react";
import { dismissToast, toastStore } from "./toast";

export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.read);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex flex-col items-center gap-2">
      {toasts.map(({ id, message, tone, action }) => (
        <div
          key={id}
          className={clsx(
            "pointer-events-auto flex max-w-lg animate-rise items-center gap-5 rounded-xl px-5 py-3 text-white shadow-float",
            tone === "alarm" ? "bg-alarm" : "bg-ink",
          )}
        >
          <span>{message}</span>
          {action && (
            <button
              type="button"
              className="font-semibold underline underline-offset-4"
              onClick={() => {
                action.run();
                dismissToast(id);
              }}
            >
              {action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
