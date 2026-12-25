import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { showError } from "@/ui/toast";

const MAX_RETRIES = 2;

function shouldRetry(failures: number, error: Error) {
  const refused = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !refused && failures < MAX_RETRIES;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry, staleTime: 5_000 },
    mutations: { onError: showError },
  },
});
