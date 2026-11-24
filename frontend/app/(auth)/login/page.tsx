import Link from "next/link";
import { GuestGuard } from "../../../components/auth/GuestGuard";
import { LoginForm } from "../../../components/auth/LoginForm";

export default function LoginPage() {
  return (
    <GuestGuard>
      <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 px-4">
        <h1 className="text-2xl font-semibold text-foreground">Log in</h1>
        <LoginForm />
        <p className="text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="text-primary hover:underline">
            Create one
          </Link>
        </p>
      </main>
    </GuestGuard>
  );
}
