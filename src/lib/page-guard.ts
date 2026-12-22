import { redirect } from "next/navigation";
import { getGoogleAccessUser, usesGoogleAccess } from "./session";
import { accessHomePath } from "./access-states";

export async function requireApprovedPage() {
  if (!usesGoogleAccess()) return null;
  const access = await getGoogleAccessUser();
  if (!access) redirect("/");
  if (access.status !== "APPROVED") redirect(accessHomePath(access.status));
  return access;
}

export async function requireOwnerPage() {
  const access = await requireApprovedPage();
  if (!usesGoogleAccess()) redirect("/");
  if (!access?.isOwner) redirect("/");
  return access;
}
