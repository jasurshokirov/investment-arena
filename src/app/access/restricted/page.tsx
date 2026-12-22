import { PublicShell } from "@/components/access/public-shell";
import { SignOutButton } from "@/components/access/sign-out-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { accessHomePath } from "@/lib/access-states";
import { getGoogleAccessUser } from "@/lib/session";
import { redirect } from "next/navigation";

export const instant = false;

export default async function RestrictedPage() {
  const access = await getGoogleAccessUser();
  if (!access) redirect("/");
  if (access.status !== "SUSPENDED" && access.status !== "REVOKED") redirect(accessHomePath(access.status));

  return (
    <PublicShell>
      <main className="mx-auto flex min-h-[70vh] w-full max-w-lg items-center px-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Access to the simulator is restricted.</CardTitle>
            <CardDescription>
              This Google account cannot open the Arena until the owner restores access. An existing browser session does
              not bypass that restriction.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SignOutButton />
          </CardContent>
        </Card>
      </main>
    </PublicShell>
  );
}
