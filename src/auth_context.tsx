
import React, {
  createContext,
  useContext,
  type ReactNode,
} from "react";

import { authClient } from "./auth";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

export interface User {
  id: number;
  email: string;
  username: string;
  role?: string;
}

interface AuthContextType {
  authUser: AuthUser | null;
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const {
    data: session,
    isPending,
  } = authClient.useSession();

  const authUser: AuthUser | null = session?.user
    ? {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
      }
    : null;

  const user: User | null = null;

  const logout = async () => {
    await authClient.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        authUser,
        user,
        loading: isPending,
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
