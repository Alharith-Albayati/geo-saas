import { signIn } from "../actions";

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <h1>Sign in</h1>
      <form action={signIn}>
        <input name="email" type="email" required placeholder="Email" />
        <input
          name="password"
          type="password"
          required
          placeholder="Password"
        />
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
