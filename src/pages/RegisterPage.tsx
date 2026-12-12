import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, ArrowLeft, BarChart3, Check } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { auth, googleProvider } from '../lib/firebase.ts';

export function RegisterPage() {
  const { navigate, addToast } = useApp();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showProviderGuide, setShowProviderGuide] = useState(false);

  const hasMinLen = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const hasLetter = /[a-zA-Z]/.test(password);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setShowProviderGuide(false);

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!hasMinLen || !hasNumber || !hasLetter) {
      setErrorMsg('Password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      await sendEmailVerification(cred.user);
      addToast({
        tone: 'success',
        title: 'Account created',
        detail: 'Check your email inbox to verify your address and activate Firestore sync.',
      });
      navigate('dashboard');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password registration is not enabled yet on this Firebase project. Enable it in Firebase Console or register instantly with Google.',
        );
        setShowProviderGuide(true);
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Please choose a stronger password (at least 8 characters).');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setErrorMsg(null);
    setShowProviderGuide(false);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      addToast({ tone: 'success', title: 'Welcome to ResumeIQ' });
      navigate('dashboard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#080E1A]">
      <div className="hidden lg:flex lg:w-[44%] bg-[#0B1324] text-slate-100 p-12 flex-col justify-between border-r border-slate-800">
        <div>
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="inline-flex items-center gap-2.5 text-white font-bold text-lg tracking-tight"
          >
            <span className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-white" />
            </span>
            ResumeIQ
          </button>
          <h1 className="mt-16 text-3xl font-bold tracking-tight text-white leading-snug max-w-md">
            Start analyzing your real resumes with transparent AI feedback.
          </h1>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            <li className="flex items-center gap-2.5">
              <Check className="w-4 h-4 text-blue-400 shrink-0" />
              Real PDF &amp; DOCX text extraction with user verification
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="w-4 h-4 text-blue-400 shrink-0" />
              Google Gemini analysis &amp; job description matching
            </li>
            <li className="flex items-center gap-2.5">
              <Check className="w-4 h-4 text-blue-400 shrink-0" />
              Private Firestore persistence &amp; PDF report export
            </li>
          </ul>
        </div>
        <p className="text-xs text-slate-400">
          You can permanently delete your account, resumes, and reports from Settings at any time.
        </p>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-md mx-auto">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-8"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>

          <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Create your account
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Sign up with Google for immediate verified access, or register with email.
            </p>

            {errorMsg && (
              <div className="mt-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p>{errorMsg}</p>
                  {showProviderGuide && (
                    <p className="mt-2 font-medium text-red-800 dark:text-red-200">
                      Firebase Console → Authentication → Sign-in method → Enable Email/Password.
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGoogleSignUp()}
              disabled={googleLoading}
              className="mt-6 w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.29 14.28A7.18 7.18 0 0 1 4.91 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.1z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.1c.94-2.84 3.59-4.95 6.71-4.95z"
                />
              </svg>
              {googleLoading ? 'Connecting to Google...' : 'Sign up with Google'}
            </button>

            <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              <span>or register with email</span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            </div>

            <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className={hasMinLen ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                    8+ characters
                  </span>
                  <span className={hasLetter ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                    Includes letter
                  </span>
                  <span className={hasNumber ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                    Includes number
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
              >
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => navigate('login')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Sign in
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
