import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirebaseAppletConfig } from './config.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

function getFirebaseAdminAuth() {
  const fbConfig = getFirebaseAppletConfig();
  if (!fbConfig.projectId || fbConfig.projectId === 'remixed-project-id') {
    throw new Error('Firebase project is not provisioned yet.');
  }
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: fbConfig.projectId });
  return getAuth(app);
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to access ResumeIQ APIs.',
        code: 'AUTH_MISSING_TOKEN',
      });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.length > 8192) {
      res.status(401).json({
        error: 'Invalid authentication token.',
        code: 'AUTH_INVALID_TOKEN',
      });
      return;
    }

    const adminAuth = getFirebaseAdminAuth();
    // verifyIdToken(token) without checkRevoked requires no IAM permissions and works on all Firebase projects.
    const decoded = await adminAuth.verifyIdToken(idToken);

    req.authUser = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === 'string' ? decoded.name : '',
    };
    next();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to verify Firebase authentication token.';
    res.status(401).json({
      error: 'Your session is invalid or expired. Please sign in again.',
      code: 'AUTH_VERIFICATION_FAILED',
      details: process.env.NODE_ENV === 'development' ? message : undefined,
    });
  }
}
