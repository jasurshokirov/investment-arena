import { Suspense } from "react";
import { LoginForm } from "@/components/arena/login-form";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
