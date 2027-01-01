import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { TextInput } from "./ui/text-input";

/**
 * Password sign-in for local development and automated tests. It is developer
 * tooling, so it is not translated, and it never ships in a production build.
 */
const DevSignIn = ({ next }: { next: string }) => {
  const [error, setError] = useState<string>();

  const submit = async (form: FormData) => {
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const name = email.split("@")[0] ?? email;
    const signedUp = await authClient.signUp.email({ email, password, name });
    const result = signedUp.error
      ? await authClient.signIn.email({ email, password })
      : signedUp;
    if (result.error) {
      setError(result.error.message ?? "Sign-in failed");
      return;
    }
    window.location.assign(next);
  };

  return (
    <form action={submit} className="card padded" data-testid="dev-sign-in">
      <h2>Local development only</h2>
      <TextInput label="Email" name="email" required type="email" />
      <TextInput
        error={error}
        label="Password"
        minLength={8}
        name="password"
        required
        type="password"
      />
      <Button type="submit" variant="quiet">
        Sign in or create test account
      </Button>
    </form>
  );
};

export default DevSignIn;
