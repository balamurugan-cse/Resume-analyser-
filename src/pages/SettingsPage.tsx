import React, { useState } from 'react';
import { deleteUser, updateProfile as updateAuthProfile } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import type { SupportedGeminiModel } from '../types/resume.ts';
import { useApp } from '../context/AppContext.tsx';
import { verifyBackendAuth, verifySmtpConnection } from '../lib/apiClient.ts';
import { auth, FIREBASE_CONFIG_META } from '../lib/firebase.ts';
import { deleteAllUserAccountData, updateUserProfile } from '../lib/firestoreService.ts';

export function SettingsPage() {
  const {
    user,
    profile,
    theme,
    toggleTheme,
    configStatus,
    refreshConfigStatus,
    resumes,
    setPreferredModel,
    updateProfileLocal,
    addToast,
    navigate,
  } = useApp();

  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || '',
  );
  const [targetRole, setTargetRole] = useState(profile?.targetRole || '');
  const [selectedModel, setSelectedModel] = useState<SupportedGeminiModel>(
    profile?.preferredModel || configStatus?.defaultModel || 'gemini-4-hydrogen',
  );

  const [savingProfile, setSavingProfile] = useState(false);
  const [verifyingAuth, setVerifyingAuth] = useState(false);
  const [authCheckResult, setAuthCheckResult] = useState<string | null>(null);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpCheckResult, setSmtpCheckResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !auth.currentUser) return;
    setSavingProfile(true);
    try {
      const cleanName = displayName.trim() || user.email?.split('@')[0] || 'Member';
      await updateAuthProfile(auth.currentUser, { displayName: cleanName });
      await updateUserProfile(user.uid, {
        displayName: cleanName,
        targetRole: targetRole.trim(),
        preferredModel: selectedModel,
      });
      await setPreferredModel(selectedModel);
      updateProfileLocal({
        displayName: cleanName,
        targetRole: targetRole.trim(),
        preferredModel: selectedModel,
      });
      addToast({ tone: 'success', title: 'Profile and preferences saved' });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Failed to update profile',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVerifyBackendSession = async () => {
    setVerifyingAuth(true);
    setAuthCheckResult(null);
    try {
      const res = await verifyBackendAuth();
      await refreshConfigStatus();
      setAuthCheckResult(
        `Verified Firebase ID token on server for ${res.user.email} (UID: ${res.user.uid.slice(0, 8)}…).`,
      );
    } catch (err) {
      setAuthCheckResult(
        `Verification failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    } finally {
      setVerifyingAuth(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setSmtpCheckResult(null);
    try {
      const res = await verifySmtpConnection();
      setSmtpCheckResult({
        ok: true,
        message: `Connected to ${res.host}:${res.port} (${res.secure ? 'TLS' : 'STARTTLS'}).`,
      });
    } catch (err) {
      setSmtpCheckResult({
        ok: false,
        message: err instanceof Error ? err.message : 'SMTP connection failed.',
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user || !auth.currentUser) return;
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm permanent account and data removal.');
      return;
    }

    setDeleteError(null);
    setDeletingAccount(true);
    try {
      // 1. Delete all user Storage objects & Firestore collections/profile
      await deleteAllUserAccountData(user.uid, resumes);
      // 2. Delete Firebase Auth account
      await deleteUser(auth.currentUser);
      addToast({
        tone: 'info',
        title: 'Account & data deleted',
        detail: 'All uploaded resumes, analyses, roadmaps, and reports were removed.',
      });
      navigate('landing');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        setDeleteError(
          'Your Firestore records and Storage files were cleared, but Firebase requires a fresh sign-in before deleting the login credential itself. Sign out, sign back in, and click Delete Account again.',
        );
      } else {
        setDeleteError(err instanceof Error ? err.message : 'Account deletion failed.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Profile & AI Model Preferences */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Account Profile &amp; Preferences
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Manage your identity, default Gemini model, and workspace appearance.
        </p>

        <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Verified Email Address
              </label>
              <input
                type="email"
                readOnly
                value={user?.email || ''}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="set-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default Target Career Role
              </label>
              <input
                id="set-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Principal Product Manager"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="set-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Gemini Analysis Model
              </label>
              <select
                id="set-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value as SupportedGeminiModel)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              >
                {(configStatus?.availableModels || []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                    {m.requiresPaidKey ? ' (Paid API Key)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-600" />}
              Theme: {theme === 'dark' ? 'Dark Navy' : 'Light Workspace'}
            </button>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white"
            >
              {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {savingProfile ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </section>

      {/* Integration & Configuration Readiness */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Backend &amp; Integration Configuration
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Live server readiness status. Credentials remain strictly server-side and are never exposed to your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshConfigStatus()}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="Refresh configuration status"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-medium text-slate-900 dark:text-white">Google Gemini API</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server env secret GEMINI_API_KEY · Default model: {configStatus?.defaultModel || 'gemini-4-hydrogen'}
              </p>
            </div>
            <span
              className={`text-xs font-semibold ${
                configStatus?.geminiConfigured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {configStatus?.geminiConfigured ? 'Configured' : 'Missing GEMINI_API_KEY'}
            </span>
          </div>

          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-medium text-slate-900 dark:text-white">
                Firebase Auth, Firestore &amp; Storage
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Project: {FIREBASE_CONFIG_META.projectId} · Bucket: {FIREBASE_CONFIG_META.storageBucket}
              </p>
            </div>
            <button
              type="button"
              disabled={verifyingAuth}
              onClick={() => void handleVerifyBackendSession()}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {verifyingAuth ? 'Verifying...' : 'Verify Server Token'}
            </button>
          </div>

          {authCheckResult && (
            <div className="py-2.5 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{authCheckResult}</span>
            </div>
          )}

          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-medium text-slate-900 dark:text-white">Nodemailer SMTP Relay</p>
              <p
                className={`text-xs ${
                  configStatus?.smtpVerified
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {configStatus?.smtpStatusMessage ||
                  (configStatus?.smtpConfigured
                    ? 'SMTP environment variables detected.'
                    : `Missing server secrets: ${(configStatus?.smtpMissingVars || []).join(', ')}`)}
              </p>
            </div>
            <button
              type="button"
              disabled={testingSmtp}
              onClick={() => void handleTestSmtp()}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {testingSmtp ? 'Testing SMTP...' : 'Test SMTP Connection'}
            </button>
          </div>

          {smtpCheckResult && (
            <div
              className={`py-2.5 text-xs ${
                smtpCheckResult.ok
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {smtpCheckResult.message}
            </div>
          )}
        </div>
      </section>

      {/* Account Data Deletion */}
      <section className="bg-white dark:bg-[#111B2E] border border-red-200 dark:border-red-900/60 rounded-xl p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-semibold text-red-700 dark:text-red-400">
              Delete Account &amp; All Career Data
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Permanently deletes your uploaded resume files from Firebase Storage, all Firestore analyses, job comparisons, roadmaps, report logs, and your authentication account. This action cannot be undone.
            </p>
          </div>
        </div>

        {deleteError && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 p-3 rounded-lg border border-red-200 dark:border-red-900/50">
            {deleteError}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder='Type "DELETE" to confirm'
            className="sm:w-64 px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-red-300 dark:border-red-900/70 text-slate-900 dark:text-white"
          />
          <button
            type="button"
            disabled={deletingAccount || deleteConfirmText.trim() !== 'DELETE'}
            onClick={() => void handleDeleteAccount()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white"
          >
            {deletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            {deletingAccount ? 'Deleting All Data...' : 'Permanently Delete Account'}
          </button>
        </div>
      </section>
    </div>
  );
}
