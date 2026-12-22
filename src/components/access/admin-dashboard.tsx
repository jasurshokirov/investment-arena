"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AccessUserRow = {
  request_id: string;
  display_name: string;
  email: string;
  status: string;
  requested_at: string;
  reviewed_at: string | null;
  last_login_at: string | null;
  notification_status: string;
};

type Overview = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  suspended: number;
  revoked: number;
};

type AuditRow = {
  id: string;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  created_at: string;
  target_user_id: string;
};

export function AdminDashboard({
  initialOverview,
  initialUsers,
  initialAudit,
}: {
  initialOverview: Overview;
  initialUsers: AccessUserRow[];
  initialAudit: AuditRow[];
}) {
  const [overview, setOverview] = useState<Overview | null>(initialOverview);
  const [users, setUsers] = useState<AccessUserRow[]>(initialUsers);
  const [audit, setAudit] = useState<AuditRow[]>(initialAudit);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: "suspend" | "revoke"; email: string } | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  async function load() {
    const response = await fetch("/api/admin/access");
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not load access requests.");
    setOverview(payload.overview);
    setUsers(payload.users);
    setAudit(payload.audit);
  }

  const groups = useMemo(
    () => ({
      pending: users.filter((user) => user.status === "PENDING"),
      approved: users.filter((user) => user.status === "APPROVED"),
      other: users.filter((user) => user.status === "REJECTED" || user.status === "SUSPENDED" || user.status === "REVOKED"),
    }),
    [users],
  );

  async function act(id: string, action: string, confirmed = false, reason?: string) {
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/access/${id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, confirm: confirmed, reason }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not update access.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update access.");
    } finally {
      setBusyId(null);
      setConfirm(null);
    }
  }

  async function retryMail() {
    setError(null);
    const response = await fetch("/api/admin/notifications/retry", { method: "POST" });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Could not retry notifications.");
      return;
    }
    await load();
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs tracking-[0.24em] text-primary uppercase">Owner access</p>
          <h1 className="text-3xl font-semibold">Access requests</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
            Back to Arena
          </Button>
          <Button variant="outline" onClick={retryMail}>
            Retry failed emails
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-rose-400">{error}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Registered" value={overview?.total ?? 0} />
        <Stat label="Pending" value={overview?.pending ?? 0} />
        <Stat label="Approved" value={overview?.approved ?? 0} />
        <Stat label="Rejected" value={overview?.rejected ?? 0} />
        <Stat label="Suspended" value={overview?.suspended ?? 0} />
      </div>

      <Section title="Pending requests" description="Approve or reject after reviewing the verified Google account.">
        {groups.pending.length === 0 ? <p className="text-sm text-muted-foreground">No pending requests.</p> : null}
        {groups.pending.map((user) => (
          <UserRow key={user.request_id} user={user}>
            <input
              aria-label={`Rejection reason for ${user.email}`}
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
              placeholder="Optional reason"
              value={rejectReason[user.request_id] ?? ""}
              onChange={(event) => setRejectReason((current) => ({ ...current, [user.request_id]: event.target.value }))}
            />
            <Button disabled={busyId === user.request_id} onClick={() => act(user.request_id, "approve")}>
              Approve
            </Button>
            <Button variant="outline" disabled={busyId === user.request_id} onClick={() => act(user.request_id, "reject", false, rejectReason[user.request_id])}>
              Reject
            </Button>
          </UserRow>
        ))}
      </Section>

      <Section title="Approved users" description="Suspend or revoke access. Both actions ask for confirmation.">
        {groups.approved.length === 0 ? <p className="text-sm text-muted-foreground">No approved users.</p> : null}
        {groups.approved.map((user) => (
          <UserRow key={user.request_id} user={user}>
            <Button
              variant="outline"
              disabled={busyId === user.request_id}
              onClick={() => setConfirm({ id: user.request_id, action: "suspend", email: user.email })}
            >
              Suspend
            </Button>
            <Button
              variant="destructive"
              disabled={busyId === user.request_id}
              onClick={() => setConfirm({ id: user.request_id, action: "revoke", email: user.email })}
            >
              Revoke
            </Button>
          </UserRow>
        ))}
      </Section>

      <Section title="Rejected, suspended, and revoked" description="Restore access only with an explicit owner action.">
        {groups.other.length === 0 ? <p className="text-sm text-muted-foreground">No rejected, suspended, or revoked users.</p> : null}
        {groups.other.map((user) => (
          <UserRow key={user.request_id} user={user}>
            <Button disabled={busyId === user.request_id} onClick={() => act(user.request_id, "restore")}>
              Restore
            </Button>
          </UserRow>
        ))}
      </Section>

      <Card>
        <CardHeader>
          <CardTitle>Audit history</CardTitle>
          <CardDescription>Every access change is recorded on the server.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {audit.length === 0 ? <p className="text-sm text-muted-foreground">No access changes recorded yet.</p> : null}
          {audit.map((row) => (
            <p key={row.id}>
              {new Date(row.created_at).toLocaleString()} · {row.action} · {row.previous_status ?? "none"} → {row.new_status}
            </p>
          ))}
        </CardContent>
      </Card>

      <Dialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm?.action === "revoke" ? "Revoke access?" : "Suspend access?"}</DialogTitle>
            <DialogDescription>
              {confirm?.email} will lose simulator access immediately, including any existing browser session.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => confirm && act(confirm.id, confirm.action, true)}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle>{value}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function UserRow({ user, children }: { user: AccessUserRow; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border px-3 py-3 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="font-medium">{user.display_name || "Unnamed applicant"}</p>
        <p className="text-sm text-muted-foreground">{user.email}</p>
        <p className="text-xs text-muted-foreground">
          {user.status} · requested {new Date(user.requested_at).toLocaleString()}
          {user.reviewed_at ? ` · reviewed ${new Date(user.reviewed_at).toLocaleString()}` : ""}
          {user.last_login_at ? ` · last login ${new Date(user.last_login_at).toLocaleString()}` : ""}
          {` · email ${user.notification_status}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
