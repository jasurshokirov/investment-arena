# Access-control test report

Date: 22 December 2026

## Result

**NOT READY** for production cutover.

The branch implements Google sign-in, verified-email checks, pending approval, owner actions, and server-side API protection. Local tests passed. Live Google sign-in, owner email delivery, Preview, and Production were not completed because the required Google OAuth, owner email, and Resend credentials are not configured yet. The current production site still uses the invite gate.

## Automated checks

- `npm test`: 21 passed
- `npx tsc --noEmit`: passed after Next type generation
- `npm run lint`: passed
- `npm run build`: passed

Covered locally:

- New Google users start as PENDING
- Duplicate sign-in does not create a second request
- Unverified email is rejected
- A non-owner cannot approve a request
- Owner can approve, suspend, restore, and revoke
- Suspended and revoked users stay blocked after signing in again
- Rejected users stay rejected after signing in again
- Email delivery failure leaves the request pending

## Local HTTP checks on the development server

- `/`, `/privacy`, and `/terms` returned 200 without a session
- `/new`, `/games/demo`, and `/admin/access` redirected signed-out visitors to `/`
- `/api/games`, `/api/search`, and `/api/admin/access` returned 401 without a session
- Cross-site `POST /api/games` returned 403
- `GET /api/admin/access/[id]` returned 405
- `POST /api/access` returned 410

## Local browser checks

- The public landing page showed branding, the Google sign-in button, and the owner-approval notice.
- Privacy and Terms loaded without a session.
- Signed-out visits to `/new` and `/admin/access` returned to the landing page.
- The landing page fit a 390px mobile viewport.
- Clicking Sign in with Google started the Google OAuth redirect with scopes `openid email profile`. The local placeholder client ID was rejected by Google, as expected. A real client ID is still required.

## Not yet executed on the live app

- Real Google sign-in, cancelled sign-in, and callback on `https://investment-arena.vercel.app`
- Owner notification email through Resend
- Preview deployment with a separate Neon database
- Production deploy of this branch
- End-to-end owner approval with a second Google account

## Remaining owner actions

1. Create Google OAuth credentials and set the production callback.
2. Set `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `ARENA_OWNER_EMAIL` in Vercel.
3. Set `RESEND_API_KEY` and `ARENA_NOTIFICATION_FROM`.
4. Give Preview its own Neon database if Preview will be used.
5. Redeploy Preview, test the full approval flow, then deploy Production.
6. Choose a repository license before treating reuse rights as defined.
7. Make the GitHub repository public only after the owner confirms the secret scan and license decision.
