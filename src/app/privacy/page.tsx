import { PublicShell } from "@/components/access/public-shell";

export default function PrivacyPage() {
  return (
    <PublicShell>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-12 text-sm leading-7">
        <h1 className="text-3xl font-semibold">Privacy policy</h1>
        <p>
          AI Investment Arena stores the Google account details needed to identify you: display name, verified email
          address, profile image, and Google account identifier. It also stores your access status, access-review history,
          and any simulator games you create after approval.
        </p>
        <p>
          The app requests only basic Google identity scopes. It does not request Gmail, Drive, contacts, or other Google
          data. Owner notifications include the applicant name, verified email, request ID, request time, and current
          status.
        </p>
        <p>
          Access decisions are made by the Arena owner. You can ask the owner to review a rejected, suspended, or revoked
          account. This simulator does not connect to a broker and does not hold payment information.
        </p>
      </main>
    </PublicShell>
  );
}
