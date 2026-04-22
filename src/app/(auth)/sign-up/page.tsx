import { signUp } from "../actions";

export default function SignUpPage() {
  return (
    <main>
      <h1>Sign up</h1>
      <form action={signUp}>
        <input name="email" type="email" required placeholder="Email" />
        <input
          name="password"
          type="password"
          required
          placeholder="Password"
        />
        <input name="workspaceName" required placeholder="Workspace name" />
        <button type="submit">Create account</button>
      </form>
    </main>
  );
}
