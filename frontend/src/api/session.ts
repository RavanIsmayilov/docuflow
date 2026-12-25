import type { Tokens } from "./types";

const STORAGE_KEY = "docuflow.session";

type Listener = () => void;

const listeners = new Set<Listener>();

function notify() {
  for (const listener of listeners) listener();
}

export const session = {
  read(): Tokens | null {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Tokens) : null;
  },
  write({ access_token, refresh_token }: Tokens) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ access_token, refresh_token }));
    notify();
  },
  clear() {
    localStorage.removeItem(STORAGE_KEY);
    notify();
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
