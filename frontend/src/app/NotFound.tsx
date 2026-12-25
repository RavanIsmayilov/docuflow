import { Link } from "@tanstack/react-router";
import { buttonClass } from "@/ui/Button";
import { Notice } from "@/ui/Notice";

export function NotFound() {
  return (
    <main className="px-5 sm:px-12">
      <Notice
        title="There is no page here"
        action={
          <Link to="/" className={buttonClass("primary")}>
            Go to documents
          </Link>
        }
      >
        The link may be old, or you may not have access to this workspace.
      </Notice>
    </main>
  );
}
