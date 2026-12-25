import { useState } from "react";
import { Button } from "@/ui/Button";

const STEP = 300;

export function useVisibleRows<T>(rows: T[]) {
  const [limit, setLimit] = useState(STEP);
  const hidden = rows.length - limit;
  return {
    visible: rows.slice(0, limit),
    more: hidden > 0 && (
      <Button variant="link" className="mt-6" onClick={() => setLimit(limit + STEP)}>
        Show {Math.min(hidden, STEP)} more lines
      </Button>
    ),
  };
}
