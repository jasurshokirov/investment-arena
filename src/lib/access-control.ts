import { randomUUID } from "node:crypto";
import { sql, withTransaction } from "./db";
import {
  googleUserId,
  isAccessStatus,
  nextAccessStatus,
  normalizeEmail,
  type AccessStatus,
  type OwnerAction,
} from "./access-states";
import { guestStage } from "./access";
import { sendOwnerAccessEmail } from "./notify";
import { isOwnerEmail } from "./owner";

export type AccessUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  image: string | null;
  status: AccessStatus;
  requestId: string;
  lastLoginAt: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  isOwner: boolean;
};

type UserRow = {
  id: string;
  email: string | null;
  email_verified: boolean;
  display_name: string;
  image: string | null;
  last_login_at: string | null;
};

type RequestRow = {
  id: string;
  user_id: string;
  status: string;
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  notification_status: string;
  notification_attempts: number;
};

export async function recordGoogleSignIn(input: {
  googleSub: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  image?: string | null;
}): Promise<AccessUser> {
  if (!input.emailVerified || !input.email.trim() || !input.googleSub.trim()) {
    throw new Error("Google did not provide a verified email address.");
  }

  const email = normalizeEmail(input.email);
  const userId = googleUserId(input.googleSub);
  const owner = isOwnerEmail(email);
  const stage = guestStage();
  let createdRequest = false;
  let requestId = "";

  await withTransaction(async (tx) => {
    const existingBySub = await tx.query<UserRow>(`select id, email, email_verified, display_name, image, last_login_at from users where google_sub = $1`, [
      input.googleSub,
    ]);
    const existingByEmail = await tx.query<UserRow>(`select id, email, email_verified, display_name, image, last_login_at from users where lower(email) = $1`, [
      email,
    ]);
    if (existingByEmail.rows[0] && existingByEmail.rows[0].id !== userId) {
      throw new Error("This Google email is already linked to another Arena account.");
    }

    if (existingBySub.rows[0]) {
      await tx.query(
        `update users
         set email = $2, email_verified = true, display_name = $3, image = $4, last_login_at = now(), updated_at = now(), stage = $5
         where id = $1`,
        [userId, email, input.displayName || email, input.image ?? null, stage],
      );
    } else {
      await tx.query(
        `insert into users (id, stage, display_name, email, email_verified, image, google_sub, last_login_at, updated_at)
         values ($1, $2, $3, $4, true, $5, $6, now(), now())`,
        [userId, stage, input.displayName || email, email, input.image ?? null, input.googleSub],
      );
    }

    const existingRequest = await tx.query<RequestRow>(`select * from access_requests where user_id = $1`, [userId]);
    if (!existingRequest.rows[0]) {
      requestId = randomUUID();
      const status: AccessStatus = owner ? "APPROVED" : "PENDING";
      await tx.query(
        `insert into access_requests (id, user_id, status, reviewed_at, reviewed_by, notification_status)
         values ($1, $2, $3, $4, $5, $6)`,
        [requestId, userId, status, owner ? new Date().toISOString() : null, owner ? userId : null, owner ? "skipped" : "pending"],
      );
      await tx.query(
        `insert into access_audit_log (id, actor_user_id, target_user_id, action, previous_status, new_status, metadata)
         values ($1, $2, $3, $4, null, $5, $6::jsonb)`,
        [
          randomUUID(),
          userId,
          userId,
          owner ? "owner-bootstrap" : "request-created",
          status,
          JSON.stringify({ email }),
        ],
      );
      createdRequest = !owner;
    } else {
      requestId = existingRequest.rows[0].id;
      if (owner && existingRequest.rows[0].status !== "APPROVED") {
        await tx.query(
          `update access_requests
           set status = 'APPROVED', reviewed_at = now(), reviewed_by = $2, rejection_reason = null, updated_at = now()
           where user_id = $1`,
          [userId, userId],
        );
        await tx.query(
          `insert into access_audit_log (id, actor_user_id, target_user_id, action, previous_status, new_status, metadata)
           values ($1, $2, $3, 'owner-restore', $4, 'APPROVED', $5::jsonb)`,
          [randomUUID(), userId, userId, existingRequest.rows[0].status, JSON.stringify({ email })],
        );
      }
    }
  });

  if (createdRequest) {
    await notifyOwnerOfRequest(requestId);
  }

  const access = await loadAccessUser(userId);
  if (!access) throw new Error("Could not create the Arena access record.");
  return access;
}

export async function loadAccessUser(userId: string): Promise<AccessUser | null> {
  const rows = await sql<
    UserRow & {
      request_id: string;
      status: string;
      requested_at: string;
      reviewed_at: string | null;
      rejection_reason: string | null;
    }
  >(
    `select u.id, u.email, u.email_verified, u.display_name, u.image, u.last_login_at,
            r.id as request_id, r.status, r.requested_at, r.reviewed_at, r.rejection_reason
     from users u
     join access_requests r on r.user_id = u.id
     where u.id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row?.email || !isAccessStatus(row.status)) return null;
  return {
    id: row.id,
    email: row.email,
    emailVerified: row.email_verified,
    displayName: row.display_name,
    image: row.image,
    status: row.status,
    requestId: row.request_id,
    lastLoginAt: row.last_login_at,
    requestedAt: row.requested_at,
    reviewedAt: row.reviewed_at,
    rejectionReason: row.rejection_reason,
    isOwner: isOwnerEmail(row.email) && row.email_verified,
  };
}

export async function notifyOwnerOfRequest(requestId: string): Promise<void> {
  const rows = await sql<{
    id: string;
    status: string;
    requested_at: string;
    notification_status: string;
    notification_sent_at: string | null;
    display_name: string;
    email: string;
  }>(
    `select r.id, r.status, r.requested_at, r.notification_status, r.notification_sent_at, u.display_name, u.email
     from access_requests r
     join users u on u.id = r.user_id
     where r.id = $1`,
    [requestId],
  );
  const row = rows[0];
  if (!row?.email) return;
  if (row.notification_status === "sent" && row.notification_sent_at) return;

  const claimed = await sql<{ id: string }>(
    `update access_requests
     set notification_attempts = notification_attempts + 1, updated_at = now()
     where id = $1 and notification_status <> 'sent'
     returning id`,
    [requestId],
  );
  if (!claimed[0]) return;

  const result = await sendOwnerAccessEmail({
    requestId: row.id,
    displayName: row.display_name,
    email: row.email,
    requestedAt: row.requested_at,
    status: row.status,
  });

  if (result.ok) {
    await sql(
      `update access_requests
       set notification_status = 'sent', notification_sent_at = now(), notification_last_error = null, updated_at = now()
       where id = $1`,
      [requestId],
    );
    return;
  }

  console.error(`Access notification failed for request ${requestId}: ${result.error}`);
  await sql(
    `update access_requests
     set notification_status = 'failed', notification_last_error = $2, updated_at = now()
     where id = $1`,
    [requestId, result.error],
  );
}

export async function applyOwnerAction(input: {
  actor: AccessUser;
  requestId: string;
  action: OwnerAction;
  reason?: string;
}): Promise<AccessUser> {
  if (!input.actor.isOwner) throw new Error("Only the Arena owner can change access.");

  let targetUserId = "";
  await withTransaction(async (tx) => {
    const rows = await tx.query<RequestRow>(`select * from access_requests where id = $1 for update`, [input.requestId]);
    const current = rows.rows[0];
    if (!current || !isAccessStatus(current.status)) throw new Error("Access request not found.");
    const next = nextAccessStatus(current.status, input.action);
    if (!next) throw new Error("That access change is not allowed from the current status.");
    if (current.user_id === input.actor.id && input.action !== "approve") {
      throw new Error("The owner account cannot change its own access this way.");
    }

    targetUserId = current.user_id;
    await tx.query(
      `update access_requests
       set status = $2, reviewed_at = now(), reviewed_by = $3, rejection_reason = $4, updated_at = now()
       where id = $1`,
      [input.requestId, next, input.actor.id, input.action === "reject" ? input.reason?.trim() || null : null],
    );
    await tx.query(
      `insert into access_audit_log (id, actor_user_id, target_user_id, action, previous_status, new_status, metadata)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        randomUUID(),
        input.actor.id,
        current.user_id,
        input.action,
        current.status,
        next,
        JSON.stringify({ reason: input.reason?.trim() || null }),
      ],
    );
  });

  const updated = await loadAccessUser(targetUserId);
  if (!updated) throw new Error("Access request not found.");
  return updated;
}

export async function listAccessOverview() {
  const counts = await sql<{ status: string; count: string }>(
    `select status, count(*)::text as count from access_requests group by status`,
  );
  const byStatus = Object.fromEntries(counts.map((row) => [row.status, Number(row.count)]));
  const total = counts.reduce((sum, row) => sum + Number(row.count), 0);
  return {
    total,
    pending: byStatus.PENDING ?? 0,
    approved: byStatus.APPROVED ?? 0,
    rejected: byStatus.REJECTED ?? 0,
    suspended: byStatus.SUSPENDED ?? 0,
    revoked: byStatus.REVOKED ?? 0,
  };
}

export async function listAccessUsers(input: { status?: AccessStatus; limit?: number; offset?: number }) {
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const offset = Math.max(input.offset ?? 0, 0);
  const params: unknown[] = [];
  let where = "";
  if (input.status) {
    params.push(input.status);
    where = `where r.status = $${params.length}`;
  }
  params.push(limit, offset);
  return sql<{
    request_id: string;
    user_id: string;
    display_name: string;
    email: string;
    status: AccessStatus;
    requested_at: string;
    reviewed_at: string | null;
    last_login_at: string | null;
    notification_status: string;
  }>(
    `select r.id as request_id, u.id as user_id, u.display_name, u.email, r.status, r.requested_at, r.reviewed_at,
            u.last_login_at, r.notification_status
     from access_requests r
     join users u on u.id = r.user_id
     ${where}
     order by r.requested_at desc
     limit $${params.length - 1} offset $${params.length}`,
    params,
  );
}

export async function listAuditLog(limit = 50) {
  return sql<{
    id: string;
    actor_user_id: string | null;
    target_user_id: string;
    action: string;
    previous_status: string | null;
    new_status: string | null;
    created_at: string;
  }>(
    `select id, actor_user_id, target_user_id, action, previous_status, new_status, created_at
     from access_audit_log
     order by created_at desc
     limit $1`,
    [Math.min(Math.max(limit, 1), 100)],
  );
}

export async function listFailedNotifications() {
  return sql<{ id: string }>(
    `select id from access_requests where notification_status in ('pending', 'failed') and status = 'PENDING' order by requested_at asc limit 20`,
  );
}
