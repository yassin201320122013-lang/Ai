import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';

export interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profileReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const inFlightProfileEnsures = new Map<string, Promise<void>>();

async function ensureUserProfileOnce(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  const safeDisplayName = (user.displayName || user.email?.split('@')[0] || 'Creator')
    .trim()
    .slice(0, 80) || 'Creator';
  const rawEmail = (user.email || '').trim().slice(0, 160);
  const safeEmail = rawEmail.length >= 3 ? rawEmail : 'user@forma.app';
  const rawPhoto = (user.photoURL || '').trim();
  const safePhoto = rawPhoto.length > 0 && rawPhoto.length <= 400 ? rawPhoto : '';
  const currentTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';

  let lastOp: OperationType = OperationType.GET;

  try {
    // Ensure fresh Firebase ID token is attached before Firestore transaction
    await user.getIdToken();

    await runTransaction(db, async (tx) => {
      lastOp = OperationType.GET;
      const existing = await tx.get(userRef);

      if (!existing.exists()) {
        lastOp = OperationType.CREATE;
        tx.set(userRef, {
          uid: user.uid,
          email: safeEmail,
          displayName: safeDisplayName,
          ...(safePhoto ? { photoUrl: safePhoto } : {}),
          theme: currentTheme,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const data = existing.data();
      const updates: Record<string, unknown> = {};
      if (data.displayName !== safeDisplayName) {
        updates.displayName = safeDisplayName;
      }
      if (safePhoto && data.photoUrl !== safePhoto) {
        updates.photoUrl = safePhoto;
      }

      if (Object.keys(updates).length > 0) {
        lastOp = OperationType.UPDATE;
        updates.updatedAt = serverTimestamp();
        tx.update(userRef, updates);
      }
    });
  } catch (err) {
    handleFirestoreError(err, lastOp, userPath);
  }
}

function ensureUserProfile(user: User): Promise<void> {
  const existingPromise = inFlightProfileEnsures.get(user.uid);
  if (existingPromise) return existingPromise;

  const promise = ensureUserProfileOnce(user).finally(() => {
    inFlightProfileEnsures.delete(user.uid);
  });
  inFlightProfileEnsures.set(user.uid, promise);
  return promise;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfileReady(false);
        return;
      }
      setProfileReady(false);
      void ensureUserProfile(nextUser)
        .then(() => {
          if (active) setProfileReady(true);
        })
        .catch(() => {
          // Non-fatal profile refresh error
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(cred.user);
      setProfileReady(true);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('المتصفح حجب نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة وحاول مرة أخرى.');
      } else {
        setAuthError('تعذّر تسجيل الدخول حالياً. حاول مرة أخرى.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signOut(auth);
      setProfileReady(false);
    } catch {
      setAuthError('تعذّر تسجيل الخروج حالياً.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profileReady,
        authBusy,
        authError,
        signInWithGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
