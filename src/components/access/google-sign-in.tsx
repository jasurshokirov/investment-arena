import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";

export function GoogleSignInButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signIn("google", { redirectTo: "/" });
      }}
    >
      <Button type="submit" size="lg">
        Sign in with Google
      </Button>
    </form>
  );
}
