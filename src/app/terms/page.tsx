import { PublicShell } from "@/components/access/public-shell";

export default function TermsPage() {
  return (
    <PublicShell>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-12 text-sm leading-7">
        <h1 className="text-3xl font-semibold">Terms of use</h1>
        <p>
          AI Investment Arena is a personal market simulator. Prices after the opening session are fictional. Nothing in
          the app is investment advice, a brokerage service, or a prediction of real future prices.
        </p>
        <p>
          Access to the simulator requires Google sign-in, a verified email address, and explicit owner approval. The owner
          may reject, suspend, or revoke access. Attempting to bypass those controls is not permitted.
        </p>
        <p>
          You are responsible for the Google account you use. Do not share an approved session. The public repository and
          website may be viewed without signing in. Reuse rights for the source code are not granted until the repository
          owner chooses a license.
        </p>
      </main>
    </PublicShell>
  );
}
