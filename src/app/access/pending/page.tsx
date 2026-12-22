import { PublicShell } from "@/components/access/public-shell";
import { SignOutButton } from "@/components/access/sign-out-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getGoogleAccessUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { accessHomePath } from "@/lib/access-states";

export const instant = false;

export default async function PendingPage() {
  const access = await getGoogleAccessUser();
  if (!access) redirect("/");
  if (access.status !== "PENDING") redirect(accessHomePath(access.status));

  return (
    <PublicShell>
      <main className="mx-auto flex min-h-[70vh] w-full max-w-lg items-center px-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Your access request has been received.</CardTitle>
            <CardDescription>
              Your Google account is authenticated, but your Arena access is awaiting owner approval. Check back here after
              the owner reviews the request. This page does not send email updates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{access.email}</p>
            <SignOutButton />
          </CardContent>
        </Card>
      </main>
    </PublicShell>
  );
}
