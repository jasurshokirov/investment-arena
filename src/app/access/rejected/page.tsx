import { PublicShell } from "@/components/access/public-shell";
import { SignOutButton } from "@/components/access/sign-out-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { accessHomePath } from "@/lib/access-states";
import { getGoogleAccessUser } from "@/lib/session";
import { redirect } from "next/navigation";

export const instant = false;

export default async function RejectedPage() {
  const access = await getGoogleAccessUser();
  if (!access) redirect("/");
  if (access.status !== "REJECTED") redirect(accessHomePath(access.status));

  return (
    <PublicShell>
      <main className="mx-auto flex min-h-[70vh] w-full max-w-lg items-center px-4">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Your request for access has not been approved.</CardTitle>
            <CardDescription>
              Signing in again will not reopen the simulator. Contact the Arena owner if you want the decision reviewed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {access.rejectionReason ? <p className="text-sm">Reason: {access.rejectionReason}</p> : null}
            <SignOutButton />
          </CardContent>
        </Card>
      </main>
    </PublicShell>
  );
}
