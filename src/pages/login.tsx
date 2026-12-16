import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { authClient } from '../auth';
import { useAuth } from '../auth_context';

type LoginMode = 'sign-in' | 'sign-up';

interface ApiResponse {
  email?: string;
  error?: string;
  code?: string;
}

const API_URL = import.meta.env.VITE_API_URL;
const PENDING_SIGNUP_USERNAME_KEY = 'pendingSignupUsername';

export const Login = () => {
  const { authUser, user, loading, profileError, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<LoginMode>('sign-in');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState(
    () => sessionStorage.getItem(PENDING_SIGNUP_USERNAME_KEY) ?? ''
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [suggestedMode, setSuggestedMode] = useState<LoginMode | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function changeMode(nextMode: LoginMode) {
    setMode(nextMode);
    setError('');
    setMessage('');
    setSuggestedMode(null);
  }

  async function handleSignIn() {
    const lookupResponse = await fetch(`${API_URL}/auth/sign-in-lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier }),
    });
    const lookup: ApiResponse = await lookupResponse.json();

    if (!lookupResponse.ok) {
      if (lookupResponse.status === 404) {
        if (identifier.includes('@')) {
          setEmail(identifier.trim());
        } else {
          setUsername(identifier.trim());
        }
        setSuggestedMode('sign-up');
        setError(lookup.error ?? 'Email or username not recognized. Sign up instead.');
        return;
      }

      throw new Error(lookup.error ?? 'Unable to check this account');
    }

    if (!lookup.email) {
      throw new Error('The account lookup did not return an email address');
    }

    const callbackURL = `${window.location.origin}/`;
    const { error: authError } = await authClient.signIn.magicLink({
      email: lookup.email,
      callbackURL,
    });

    if (authError) {
      throw new Error(authError.message || 'Failed to send magic link');
    }

    setMessage("Check your email! We've sent you a sign-in link.");
  }

  async function handleSignUp() {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim();
    const checkResponse = await fetch(`${API_URL}/auth/sign-up-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: normalizedEmail,
        username: normalizedUsername,
      }),
    });
    const check: ApiResponse = await checkResponse.json();

    if (!checkResponse.ok) {
      setError(check.error ?? 'Unable to check sign-up details');
      if (check.code === 'EMAIL_EXISTS') {
        setEmail(normalizedEmail);
        setIdentifier(normalizedEmail);
        setSuggestedMode('sign-in');
      } else {
        setSuggestedMode(null);
      }
      return;
    }

    sessionStorage.setItem(PENDING_SIGNUP_USERNAME_KEY, normalizedUsername);

    const callbackURL = `${window.location.origin}/login?complete-signup=1`;
    const { error: authError } = await authClient.signIn.magicLink({
      email: normalizedEmail,
      name: normalizedUsername,
      callbackURL,
      newUserCallbackURL: callbackURL,
    });

    if (authError) {
      throw new Error(authError.message || 'Failed to send sign-up link');
    }

    setMessage("Check your email! We've sent you a link to finish signing up.");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    setSuggestedMode(null);
    setIsSubmitting(true);

    try {
      if (mode === 'sign-in') {
        await handleSignIn();
      } else {
        await handleSignUp();
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Request failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const sessionResult = await authClient.getSession();
      const token = sessionResult.data?.session?.token;

      if (!token) {
        throw new Error('Your session has expired. Please sign in again.');
      }

      const chosenUsername = username.trim() || authUser?.name?.trim() || '';
      const response = await fetch(`${API_URL}/users/me`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: chosenUsername }),
      });
      const data: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? 'Failed to create your profile');
      }

      await refreshUser();
      sessionStorage.removeItem(PENDING_SIGNUP_USERNAME_KEY);
      navigate('/');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Sign-up failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return <p>Checking authentication...</p>;
  }

  if (authUser && user) {
    return (
      <div>
        <p>You're signed in as {authUser.email}.</p>
        <button type="button" onClick={() => navigate('/')}>
          Continue
        </button>
      </div>
    );
  }

  if (authUser) {
    return (
      <div className="auth-page">
        <h2>Finish Setting Up Your Account</h2>
        <p>You're signed in as {authUser.email}. Choose a username to finish signing up.</p>
        {profileError && <p role="alert">{profileError}</p>}
        {error && <p role="alert">{error}</p>}
        <form onSubmit={handleCreateProfile}>
          <label htmlFor="signup-username">Username</label>
          <input
            id="signup-username"
            type="text"
            value={username || authUser.name || ''}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={15}
            required
          />
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <h2>{mode === 'sign-in' ? 'Sign In' : 'Sign Up'}</h2>

      <div className="auth-mode-toggle" role="group" aria-label="Account action">
        <button
          type="button"
          aria-pressed={mode === 'sign-in'}
          onClick={() => changeMode('sign-in')}
        >
          Sign In
        </button>
        <button
          type="button"
          aria-pressed={mode === 'sign-up'}
          onClick={() => changeMode('sign-up')}
        >
          Sign Up
        </button>
      </div>

      {error && <p role="alert">{error}</p>}
      {suggestedMode && (
        <button type="button" onClick={() => changeMode(suggestedMode)}>
          {suggestedMode === 'sign-up' ? 'Sign up instead' : 'Sign in instead'}
        </button>
      )}
      {message && <p role="status">{message}</p>}

      <form onSubmit={handleSubmit}>
        {mode === 'sign-in' ? (
          <div>
            <label htmlFor="signin-identifier">Email or username</label>
            <input
              id="signin-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              required
            />
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="signup-email">Email</label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="signup-username">Username</label>
              <input
                id="signup-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                maxLength={15}
                required
              />
            </div>
          </>
        )}

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? 'Sending...'
            : mode === 'sign-in'
              ? 'Send Magic Link'
              : 'Send Sign-up Link'}
        </button>
      </form>
    </div>
  );
};

export default Login;
