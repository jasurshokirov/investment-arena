import { listAccessOverview, listAccessUsers, listAuditLog } from "@/lib/access-control";
import { isAccessStatus } from "@/lib/access-states";
import { json } from "@/lib/http";
import { requireOwnerAccess } from "@/lib/session";

export async function GET(request: Request) {
  const owner = await requireOwnerAccess();
  if (owner instanceof Response) return owner;

  const url = new URL(request.url);
  const statusParam = url.searchParams.get("status");
  const status = isAccessStatus(statusParam) ? statusParam : undefined;
  const limit = Number(url.searchParams.get("limit") ?? 50);
  const offset = Number(url.searchParams.get("offset") ?? 0);

  const [overview, users, audit] = await Promise.all([
    listAccessOverview(),
    listAccessUsers({ status, limit, offset }),
    listAuditLog(50),
  ]);

  return json({ overview, users, audit });
}
