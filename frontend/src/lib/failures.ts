const FAILURES: Record<string, string> = {
  extraction_failed: "The text could not be read. The file may be damaged.",
  lease_expired: "The worker stopped before it finished. The steps already done are kept.",
  processing_timeout: "Processing took too long.",
  storage_integrity: "The stored file does not match its checksum.",
};

export function describeFailure(code: string | null, message: string | null) {
  return (code && FAILURES[code]) ?? message;
}
