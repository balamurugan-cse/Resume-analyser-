import { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { MailCheck, RefreshCw, Send } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { auth } from '../lib/firebase.ts';

export function EmailVerificationGate() {
  const { user, reloadAuthUser, addToast, logout } = useApp();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleResend = async () => {
    if (!auth.currentUser) return;
    setSending(true);
    try {
      await sendEmailVerification(auth.currentUser);
      addToast({
        tone: 'success',
        title: 'Verification email sent',
        detail: `Check ${auth.currentUser.email} (including spam) for your Firebase verification link.`,
      });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Could not send verification email',
        detail: err instanceof Error ? err.message : 'Please wait a minute before trying again.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await reloadAuthUser();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-8 bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
      <div className="w-11 h-11 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-5">
        <MailCheck className="w-5 h-5" />
      </div>
      <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
        Verify your email to activate ResumeIQ
      </h2>
      <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
        To enforce strict per-user Firestore and Firebase Storage security rules and enable verified
        SMTP report delivery, please confirm your email address{' '}
        <span className="font-medium text-slate-900 dark:text-white">{user?.email}</span>.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={checking}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking Status...' : "I've Verified — Continue"}
        </button>

        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={sending}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Send className="w-4 h-4" />
          {sending ? 'Sending...' : 'Resend Verification Email'}
        </button>
      </div>

      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Signed in as {user?.email}</span>
        <button
          type="button"
          onClick={() => void logout()}
          className="text-slate-700 dark:text-slate-300 font-medium hover:underline"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
