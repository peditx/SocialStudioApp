import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/generative-language.retriever'];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface GoogleAccountProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

function toProfile(user: User): GoogleAccountProfile {
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  };
}

export function initGoogleAuth(
  onAuthSuccess?: (user: GoogleAccountProfile, accessToken: string) => void,
  onAuthCleared?: (user: GoogleAccountProfile | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(toProfile(user), cachedAccessToken);
    } else if (user && !isSigningIn) {
      cachedAccessToken = null;
      onAuthCleared?.(toProfile(user));
    } else if (!user) {
      cachedAccessToken = null;
      onAuthCleared?.(null);
    }
  });
}

export async function signInWithGoogleAI(): Promise<{
  user: GoogleAccountProfile;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Sign-In completed, but no Google AI OAuth token was returned.');
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: toProfile(result.user),
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleAI(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}
