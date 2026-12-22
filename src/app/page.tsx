import { Lobby } from "@/components/arena/lobby";
import { GoogleSignInButton } from "@/components/access/google-sign-in";
import { PublicShell } from "@/components/access/public-shell";
import { SignOutButton } from "@/components/access/sign-out-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { accessHomePath } from "@/lib/access-states";
import { googleAuthConfigured } from "@/lib/owner";
import { getGoogleAccessUser, usesGoogleAccess } from "@/lib/session";
import Link from "next/link";
import { redirect } from "next/navigation";

export const instant = false;

export default async function HomePage() {
  if (!usesGoogleAccess()) return <Lobby />;

  const access = await getGoogleAccessUser();
  if (access?.status === "APPROVED") {
    return (
      <div>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 md:px-8">
          <p className="text-sm text-muted-foreground">{access.email}</p>
          <div className="flex gap-2">
            {access.isOwner ? (
              <Link className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm" href="/admin/access">
                Access admin
              </Link>
            ) : null}
            <SignOutButton />
          </div>
        </div>
        <Lobby />
      </div>
    );
  }
  if (access) redirect(accessHomePath(access.status));

  return (
    <PublicShell>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-16">
        <div className="space-y-4">
          <p className="text-xs tracking-[0.24em] text-primary uppercase">AI Investment Arena</p>
          <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">Welcome to AI Investment Arena.</h1>
          <p className="max-w-2xl text-base leading-7 text-muted-foreground">
            Compete against SAM Ltd. and JAS CORP in a fictional market anchored to the latest available quotes. Sign in
            with Google to request access. Entry is subject to owner approval.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Sign in with Google to request access.</CardTitle>
            <CardDescription>
              The public pages stay open. The trading desk, portfolios, and game APIs stay closed until the owner approves
              your verified Google account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {googleAuthConfigured() ? (
              <GoogleSignInButton />
            ) : (
              <p className="text-sm text-rose-400">Google sign-in is not configured on this deployment yet.</p>
            )}
            <p className="text-sm text-muted-foreground">
              A new account starts as pending. Rejected, suspended, and revoked accounts cannot enter by signing in again.
            </p>
          </CardContent>
        </Card>
      </main>
    </PublicShell>
  );
}
