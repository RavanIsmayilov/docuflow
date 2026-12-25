import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { authApi } from "@/api/endpoints";
import { session } from "@/api/session";
import type { Credentials } from "@/api/types";
import { Button } from "@/ui/Button";
import { CenteredSheet } from "@/ui/CenteredSheet";
import { Field } from "@/ui/Field";
import { InlineError } from "@/ui/Notice";

const MIN_PASSWORD = 12;

async function register(credentials: Credentials) {
  await authApi.register(credentials);
  return authApi.login(credentials);
}

export function SignInPage() {
  const [isNew, setIsNew] = useState(false);
  const authenticate = useMutation({
    mutationFn: isNew ? register : authApi.login,
    onSuccess: session.write,
    onError: () => undefined,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    authenticate.mutate({ email: String(form.get("email")), password: String(form.get("password")) });
  }

  function switchMode() {
    setIsNew(!isNew);
    authenticate.reset();
  }

  return (
    <CenteredSheet
      title="DocuFlow"
      description="Keep every version of a document, see what changed and search inside all of them."
    >
      <form onSubmit={submit} className="space-y-5">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={isNew ? "new-password" : "current-password"}
          minLength={MIN_PASSWORD}
          required
          {...(isNew ? { hint: `At least ${MIN_PASSWORD} characters.` } : {})}
        />
        <InlineError error={authenticate.error} />
        <div className="flex flex-wrap items-center gap-6">
          <Button type="submit" variant="primary" busy={authenticate.isPending}>
            {isNew ? "Create account" : "Sign in"}
          </Button>
          <Button variant="link" onClick={switchMode}>
            {isNew ? "I have an account" : "Create an account"}
          </Button>
        </div>
      </form>
    </CenteredSheet>
  );
}
