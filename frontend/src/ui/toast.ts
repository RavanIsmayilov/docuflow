export interface Toast {
  id: number;
  message: string;
  tone: "info" | "alarm";
  action?: { label: string; run: () => void };
}

type Listener = () => void;

const LIFETIME_MS = 6000;
const listeners = new Set<Listener>();
let toasts: Toast[] = [];
let sequence = 0;

function update(next: Toast[]) {
  toasts = next;
  for (const listener of listeners) listener();
}

export function dismissToast(id: number) {
  update(toasts.filter((toast) => toast.id !== id));
}

export function showToast(message: string, options: Partial<Pick<Toast, "tone" | "action">> = {}) {
  sequence += 1;
  const id = sequence;
  update([...toasts.slice(-2), { id, message, tone: "info", ...options }]);
  setTimeout(() => dismissToast(id), LIFETIME_MS);
}

export function showError(error: Error) {
  showToast(error.message, { tone: "alarm" });
}

export const toastStore = {
  read: () => toasts,
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
