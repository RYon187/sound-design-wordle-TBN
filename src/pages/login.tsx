
import React, { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authClient } from "../auth";
import { useAuth } from "../auth_context";

export const Login = () => {
  const { authUser, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");
    setIsSubmitting(true);

    try {

      const callbackURL = window.location.origin + "/";

      console.log("Magic link callback URL:", callbackURL);

      const result = await authClient.signIn.magicLink({
        email,
        callbackURL,
      });

      const { error } = await authClient.signIn.magicLink({
        email,
        callbackURL: window.location.origin + "/",
      });

      if (error) {
        throw new Error(error.message || "Failed to send magic link");
      }

      setMessage(
        "Check your email! We've sent you a sign-in link."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sign-in failed"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return <p>Checking authentication...</p>;
  }

  if (authUser) {
    return (
      <div>
        <p>You're signed in as {authUser.email}.</p>
        <button onClick={() => navigate("/")}>
          Continue
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "400px", margin: "2rem auto" }}>
      <h2>Sign In</h2>

      {error && <p style={{ color: "red" }}>{error}</p>}
      {message && <p>{message}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Sending..." : "Send Magic Link"}
        </button>
      </form>
    </div>
  );
};

export default Login;
