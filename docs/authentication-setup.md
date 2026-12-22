# Authentication setup

## Required environment variables

Production and Preview:

- `GOOGLE_CLIENT_ID` or `AUTH_GOOGLE_ID`
- `GOOGLE_CLIENT_SECRET` or `AUTH_GOOGLE_SECRET`
- `AUTH_SECRET`
- `ARENA_OWNER_EMAIL`
- `DATABASE_URL` and, if pooled, `DATABASE_URL_UNPOOLED`
- `RESEND_API_KEY`
- `ARENA_NOTIFICATION_FROM`

Optional:

- `AUTH_URL` if the public URL cannot be inferred
- `OPENROUTER_API_KEY` for live rival decisions
- Existing Neon variables already used by the market engine

Do not prefix secrets with `NEXT_PUBLIC_`. Do not commit `.env` files.

Preview must use a separate Neon branch or database. Do not copy the production `DATABASE_URL` into Preview. Preview currently has no environment variables, so Preview deploys fail until that database is connected.

## Google Cloud Console

1. Create or open a Google Cloud project.
2. Configure the OAuth consent screen as External.
3. Request only `openid`, `email`, and `profile`.
4. Create a Web application OAuth client.
5. Add authorized JavaScript origins:
   - `http://localhost:3000`
   - `https://investment-arena.vercel.app`
6. Add authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://investment-arena.vercel.app/api/auth/callback/google`
7. Use a separate OAuth client for local development if possible.

## Email

Create a Resend API key and a verified from-address. Set:

- `RESEND_API_KEY`
- `ARENA_NOTIFICATION_FROM`
- `ARENA_OWNER_EMAIL`

If delivery fails, the request stays PENDING, the failure is logged without secrets, and the owner can retry from `/admin/access`.

## Local setup

```bash
npm install
```

Add the variables above to `.env.local`, then:

```bash
npm run dev
```

Without Google variables, local development still uses the existing simulated local identity. Vercel production always requires Google access.

## Vercel

Set the variables for Production. Set a separate Preview database and Preview Google callback if Preview will be used. Redeploy after changing environment variables. Existing deployments keep their old values.

## Production callback

`https://investment-arena.vercel.app/api/auth/callback/google`

## Recovery if owner access is lost

1. Confirm `ARENA_OWNER_EMAIL` is the owner's verified Google email.
2. Redeploy after any env change.
3. Sign in with that Google account. The owner record is approved on verified sign-in.
4. If the owner Google account itself is lost, change `ARENA_OWNER_EMAIL` to a new verified Google email, redeploy, and sign in with the new account.
5. Do not put the owner email in frontend code.

## Repository license

No open-source license has been selected. The repository owner must choose a license before reuse rights are defined.
