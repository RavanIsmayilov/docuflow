import { Outlet } from "@tanstack/react-router";
import { SignInPage } from "@/features/auth/SignInPage";
import { Toaster } from "@/ui/Toaster";
import { useSignedIn } from "./useSession";

export function Root() {
  const signedIn = useSignedIn();
  return (
    <>
      {signedIn ? <Outlet /> : <SignInPage />}
      <Toaster />
    </>
  );
}
