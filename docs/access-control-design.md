# AI Investment Arena access-control design

Date: 22 December 2026

## Baseline before this change

The Vercel app used an invite token, not Google sign-in.

- Next.js 16.5.3 App Router, with `src/proxy.ts` redirecting `/`, `/new`, and `/games/*` to `/play` unless a guest cookie was present.
- `POST /api/access` accepted `ARENA_INVITE_TOKEN` and created a `guest_sessions` row.
- Private APIs called `requireViewer()`, which accepted that guest cookie on Vercel.
- Neon Postgres held `users`, `games`, and guest sessions. Game ownership used `owner_sub` / `owner_stage`.
- There was no Google OAuth, no approval workflow, and no owner admin page.
- OpenRouter remained optional and separate from access control.

## Current architecture

Public pages stay open. The simulator requires:

1. Google sign-in through Auth.js.
2. A verified Google email.
3. Database status `APPROVED`.
4. Game ownership checks that already existed.

```mermaid
flowchart TD
  Visitor[Visitor] --> Public[Public landing / privacy / terms]
  Visitor --> Google[Google sign-in]
  Google --> Verified{Verified email?}
  Verified -->|No| Deny[Sign-in rejected]
  Verified -->|Yes| Record[Create or load Arena user]
  Record --> Status{Access status}
  Status -->|PENDING| Pending[Pending screen]
  Status -->|REJECTED| Rejected[Rejected screen]
  Status -->|SUSPENDED or REVOKED| Restricted[Restricted screen]
  Status -->|APPROVED| Desk[Existing Arena desk]
  Owner[Owner Google account] --> Admin[/admin/access]
  Admin --> Action[Authenticated POST]
  Action --> DB[(Neon access tables)]
  Desk --> API[Game and trading APIs]
  API --> Check[Session + live DB status + ownership]
```

Auth.js uses JWT sessions. Approval is not stored as a long-lived client role. Every private API and private page reloads the current database status.

## Database changes

Migration: `migrations/006_access_control.sql`

The existing `users` table is extended. No second user database was added.

- `users`: email, email_verified, image, google_sub, updated_at, last_login_at
- `access_requests`: one row per user, unique `user_id`
- `access_audit_log`: actor, target, action, previous status, new status, metadata
- `access_rate_limits`: sign-in and owner-action limits

Google users are stored as `google:<google-sub>`. Existing guest game rows remain in the database and are not reassigned automatically.

## Access states

| Status | Meaning |
| --- | --- |
| PENDING | Signed in, waiting for the owner |
| APPROVED | May use the simulator |
| REJECTED | Request denied |
| SUSPENDED | Previously approved, temporarily blocked |
| REVOKED | Access removed |

Allowed owner transitions:

- PENDING → APPROVED (`approve`)
- PENDING → REJECTED (`reject`)
- APPROVED → SUSPENDED (`suspend`)
- APPROVED or SUSPENDED → REVOKED (`revoke`)
- REJECTED, SUSPENDED, or REVOKED → APPROVED (`restore`)

Signing in again does not change REJECTED, SUSPENDED, or REVOKED. The configured owner is approved on verified Google sign-in so the owner is not locked out.

## Owner permissions

`ARENA_OWNER_EMAIL` is server-side only. Owner rights require a verified Google email that matches that value. Browser-supplied roles are ignored.

Only the owner can list requests, approve, reject, suspend, revoke, restore, retry notification email, and read the audit log.

Email links open `/admin/access`. They do not approve anyone. GET requests to admin mutation routes return 405.

## API protection

These routes require an approved session and, where a game ID is present, ownership:

- `GET/POST /api/games`
- `GET /api/games/[id]`
- `POST /api/games/[id]/advance`
- `POST /api/games/[id]/orders`
- `POST /api/games/[id]/close`
- `GET /api/games/[id]/decisions/[decisionId]`
- `GET /api/search`

Unauthenticated callers receive 401. Signed-in but unapproved callers receive 403. Error bodies do not include portfolio data.

## Invite gate

The invite-token gate is removed in this branch. `/play` and `/api/access` no longer grant access. Production should keep the previous deployment until Google, Auth.js, and owner email are configured and the new flow is tested live.
