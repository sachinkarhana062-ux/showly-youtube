"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { fetchUserProfile } from "@/lib/social";
import type { UserProfile } from "@/types";

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  profileLoaded: boolean;
  loading: boolean;
  authError: string | null;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfileState: (next: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  profileLoaded: false,
  loading: true,
  authError: null,
  isConfigured: false,
  signInWithGoogle: async () => {},
  signOutUser: async () => {},
  refreshProfile: async () => {},
  setProfileState: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoadedUid, setProfileLoadedUid] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      if (!nextUser) {
        setProfile(null);
        setProfileLoadedUid(null);
      } else {
        fetchUserProfile(nextUser.uid)
          .then((loaded) => {
            setProfile(loaded);
          })
          .catch(() => {})
          .finally(() => {
            setProfileLoadedUid(nextUser.uid);
          });
      }
    });

    return () => unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const loaded = await fetchUserProfile(user.uid);
    setProfile(loaded);
    setProfileLoadedUid(user.uid);
  }, [user]);

  const signInWithGoogle = async () => {
    if (!auth || !googleProvider) {
      setAuthError("Add your Firebase keys to .env.local first to enable Google Sign-In.");
      return;
    }
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: string }).code)
          : "";
      if (code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code !== "auth/popup-closed-by-user") {
        setAuthError(err instanceof Error ? err.message : "Failed to sign in with Google.");
      }
    }
  };

  const signOutUser = async () => {
    if (!auth) return;
    setAuthError(null);
    await signOut(auth);
  };

  const activeProfile = user ? profile : null;
  const profileLoaded = Boolean(user && profileLoadedUid === user.uid);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile: activeProfile,
        profileLoaded,
        loading,
        authError,
        isConfigured: isFirebaseConfigured,
        signInWithGoogle,
        signOutUser,
        refreshProfile,
        setProfileState: setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
