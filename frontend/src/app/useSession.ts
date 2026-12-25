import { useSyncExternalStore } from "react";
import { session } from "@/api/session";

export function useSignedIn() {
  return useSyncExternalStore(session.subscribe, () => session.read() !== null);
}
