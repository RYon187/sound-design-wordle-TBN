
import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { authClient } from "./auth";
import { applyTheme, resetTheme } from "./theme";
import type { ThemeColors } from "./theme";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

export interface User {
  id: number;
  email: string;
  username: string;
  isAdmin: boolean;
}

interface AuthContextType {
  authUser: AuthUser | null;
  user: User | null;
  loading: boolean;
  profileError: string | null;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

const API_URL = import.meta.env.VITE_API_URL;

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const {
    data: session,
    isPending,
  } = authClient.useSession();

  const [user, setUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const authUser: AuthUser | null = session?.user
    ? {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
      }
    : null;

  // Fetch the game profile belonging to the authenticated Neon user.
  const refreshUser = useCallback(async () => {
    const token = session?.session?.token;

    if (!token) {
      setUser(null);
      setProfileError(null);
      return;
    }

    setProfileLoading(true);
    setProfileError(null);

    try {
      const response = await fetch(`${API_URL}/users/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 404) {
        // Signed in, but no game profile has been created yet.
        setUser(null);
        return;
      }

      if (!response.ok) {
        throw new Error("Failed to fetch game profile");
      }

      const profile: User = await response.json();
      setUser(profile);
    } catch (error) {
      console.error("Error loading game profile:", error);
      setUser(null);
      setProfileError(
        error instanceof Error
          ? error.message
          : "Failed to load game profile"
      );
    } finally {
      setProfileLoading(false);
    }
  }, [session?.session?.token]);

  // Fetch the profile whenever the authenticated session changes.
  useEffect(() => {
    if (isPending) return;

    if (!session?.user) {
      setUser(null);
      setProfileError(null);
      return;
    }

    void refreshUser();
  }, [isPending, session?.user?.id, refreshUser]);

  useEffect(() => {
    const token = session?.session?.token;

    if (!token) {
      resetTheme();
      return;
    }

    const controller = new AbortController();

    async function loadUserTheme() {
      try {
        const response = await fetch(`${API_URL}/users/me/settings`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (response.status === 404) {
          resetTheme();
          return;
        }

        if (!response.ok) {
          throw new Error('Failed to load user theme');
        }

        const settings: ThemeColors = await response.json();
        applyTheme(settings);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error('Error loading user theme:', error);
          resetTheme();
        }
      }
    }

    void loadUserTheme();
    return () => controller.abort();
  }, [session?.session?.token]);

  const logout = async () => {
    await authClient.signOut();
    setUser(null);
    setProfileError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        authUser,
        user,
        loading: isPending || profileLoading,
        profileError,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
};