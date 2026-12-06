"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured, youtubeProvider } from "@/lib/firebase";
import { fetchUserProfile } from "@/lib/social";
import type { UserProfile } from "@/types";

const YT_TOKEN_STORAGE_KEY = "showly_yt_access_token";

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  profileLoaded: boolean;
  loading: boolean;
  authError: string | null;
  isConfigured: boolean;
  youtubeAccessToken: string | null;
  signInWithGoogle: () => Promise<void>;
  connectYouTube: () => Promise<string | null>;
  clearYouTubeToken: () => void;
  syncDesktopExtension: () => boolean;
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
  youtubeAccessToken: null,
  signInWithGoogle: async () => {},
  connectYouTube: async () => null,
  clearYouTubeToken: () => {},
  syncDesktopExtension: () => false,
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
  const [youtubeAccessToken, setYoutubeAccessToken] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.sessionStorage.getItem(YT_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });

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
        setYoutubeAccessToken(null);
        try {
          window.sessionStorage.removeItem(YT_TOKEN_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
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

  const connectYouTube = useCallback(async (): Promise<string | null> => {
    if (!auth || !youtubeProvider) {
      setAuthError("Firebase must be configured to connect YouTube.");
      return null;
    }
    setAuthError(null);
    try {
      const result = auth.currentUser
        ? await reauthenticateWithPopup(auth.currentUser, youtubeProvider)
        : await signInWithPopup(auth, youtubeProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const token = cred?.accessToken || null;
      if (token) {
        setYoutubeAccessToken(token);
        try {
          window.sessionStorage.setItem(YT_TOKEN_STORAGE_KEY, token);
        } catch {
          // Ignore storage errors
        }
      }
      return token;
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: string }).code)
          : "";
      if (code !== "auth/popup-closed-by-user") {
        setAuthError(
          err instanceof Error
            ? err.message
            : "Could not authorize YouTube read access."
        );
      }
      return null;
    }
  }, []);

  const clearYouTubeToken = useCallback(() => {
    setYoutubeAccessToken(null);
    try {
      window.sessionStorage.removeItem(YT_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }, []);

  const syncDesktopExtension = useCallback((): boolean => {
    if (typeof window === "undefined" || !user) return false;
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || "";
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "";
    if (!apiKey || !projectId || !user.refreshToken) return false;

    window.dispatchEvent(
      new CustomEvent("showly:extension-auth", {
        detail: {
          uid: user.uid,
          refreshToken: user.refreshToken,
          apiKey,
          projectId,
          username: profile?.username || "",
        },
      })
    );
    return true;
  }, [user, profile]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleReq = () => {
      syncDesktopExtension();
    };
    window.addEventListener("showly:request-extension-auth", handleReq);
    // Proactively notify extension bridge when signed in
    if (user) {
      syncDesktopExtension();
    }
    return () => {
      window.removeEventListener("showly:request-extension-auth", handleReq);
    };
  }, [user, syncDesktopExtension]);

  const signOutUser = async () => {
    if (!auth) return;
    setAuthError(null);
    clearYouTubeToken();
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
        youtubeAccessToken,
        signInWithGoogle,
        connectYouTube,
        clearYouTubeToken,
        syncDesktopExtension,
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
