import Link from "next/link";
import { GuestGuard } from "../../../components/auth/GuestGuard";
import { RegisterForm } from "../../../components/auth/RegisterForm";

export default function RegisterPage() {
  return (
    <GuestGuard>
      <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 px-4">
        <h1 className="text-2xl font-semibold text-foreground">Create your account</h1>
        <RegisterForm />
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="text-primary hover:underline">
            Log in
          </Link>
        </p>
      </main>
    </GuestGuard>
  );
}
