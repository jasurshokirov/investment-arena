import { AdminDashboard } from "@/components/access/admin-dashboard";
import { listAccessOverview, listAccessUsers, listAuditLog } from "@/lib/access-control";
import { requireOwnerPage } from "@/lib/page-guard";

export const instant = false;

export default async function AdminAccessPage() {
  await requireOwnerPage();
  const [overview, users, audit] = await Promise.all([listAccessOverview(), listAccessUsers({}), listAuditLog(50)]);
  return <AdminDashboard initialOverview={overview} initialUsers={users} initialAudit={audit} />;
}
