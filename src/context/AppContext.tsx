import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import type {
  CareerRoadmapDocument,
  JobMatchDocument,
  ReportRecord,
  ResumeAnalysisDocument,
  ResumeDocument,
  SupportedGeminiModel,
  SystemConfigStatus,
  UserProfile,
} from '../types/resume.ts';
import { fetchConfigStatus } from '../lib/apiClient.ts';
import { auth } from '../lib/firebase.ts';
import {
  ensureUserProfile,
  loadUserWorkspaceData,
  updateUserProfile,
} from '../lib/firestoreService.ts';

export type AppPage =
  | 'landing'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'upload'
  | 'analysis'
  | 'improve'
  | 'job-matching'
  | 'skill-gap'
  | 'roadmap'
  | 'reports'
  | 'settings';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface AppContextValue {
  page: AppPage;
  navigate: (nextPage: AppPage) => void;
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  configStatus: SystemConfigStatus | null;
  refreshConfigStatus: () => Promise<void>;
  workspaceLoading: boolean;
  workspaceError: string | null;
  resumes: ResumeDocument[];
  analyses: ResumeAnalysisDocument[];
  jobMatches: JobMatchDocument[];
  roadmaps: CareerRoadmapDocument[];
  reports: ReportRecord[];
  selectedResumeId: string;
  setSelectedResumeId: (id: string) => void;
  selectedAnalysisId: string;
  setSelectedAnalysisId: (id: string) => void;
  selectedJobMatchId: string;
  setSelectedJobMatchId: (id: string) => void;
  refreshWorkspace: () => Promise<void>;
  setPreferredModel: (model: SupportedGeminiModel) => Promise<void>;
  updateProfileLocal: (partial: Partial<UserProfile>) => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  toasts: ToastMessage[];
  logout: () => Promise<void>;
  reloadAuthUser: () => Promise<void>;
}

const PUBLIC_PAGES = new Set<AppPage>(['landing', 'login', 'register']);
const ALL_PAGES = new Set<AppPage>([
  'landing',
  'login',
  'register',
  'dashboard',
  'upload',
  'analysis',
  'improve',
  'job-matching',
  'skill-gap',
  'roadmap',
  'reports',
  'settings',
]);

function readInitialPage(): AppPage {
  const hash = window.location.hash.replace(/^#\/?/, '') as AppPage;
  if (ALL_PAGES.has(hash)) return hash;
  return 'landing';
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [page, setPage] = useState<AppPage>(readInitialPage);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('resumeiq-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [configStatus, setConfigStatus] = useState<SystemConfigStatus | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [analyses, setAnalyses] = useState<ResumeAnalysisDocument[]>([]);
  const [jobMatches, setJobMatches] = useState<JobMatchDocument[]>([]);
  const [roadmaps, setRoadmaps] = useState<CareerRoadmapDocument[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);

  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [selectedAnalysisId, setSelectedAnalysisId] = useState('');
  const [selectedJobMatchId, setSelectedJobMatchId] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync HTML .dark class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('resumeiq-theme', theme);
  }, [theme]);

  // Sync URL hash changes
  useEffect(() => {
    const onHashChange = () => {
      const next = readInitialPage();
      setPage(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextPage: AppPage) => {
    setPage(nextPage);
    if (window.location.hash !== `#/${nextPage}`) {
      window.location.hash = `#/${nextPage}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshConfigStatus = useCallback(async () => {
    try {
      const status = await fetchConfigStatus();
      setConfigStatus(status);
    } catch {
      // Non-fatal on initial load
    }
  }, []);

  useEffect(() => {
    void refreshConfigStatus();
  }, [refreshConfigStatus]);

  const refreshWorkspace = useCallback(async () => {
    const activeUser = auth.currentUser;
    if (!activeUser || !activeUser.emailVerified) {
      setResumes([]);
      setAnalyses([]);
      setJobMatches([]);
      setRoadmaps([]);
      setReports([]);
      return;
    }

    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const userProfile = await ensureUserProfile(activeUser);
      setProfile(userProfile);
      if (userProfile.themePreference === 'dark' || userProfile.themePreference === 'light') {
        setTheme(userProfile.themePreference);
      }

      const data = await loadUserWorkspaceData(activeUser.uid);
      setResumes(data.resumes);
      setAnalyses(data.analyses);
      setJobMatches(data.jobMatches);
      setRoadmaps(data.roadmaps);
      setReports(data.reports);

      setSelectedResumeId((prev) =>
        prev && data.resumes.some((r) => r.id === prev) ? prev : data.resumes[0]?.id || '',
      );
      setSelectedAnalysisId((prev) =>
        prev && data.analyses.some((a) => a.id === prev) ? prev : data.analyses[0]?.id || '',
      );
      setSelectedJobMatchId((prev) =>
        prev && data.jobMatches.some((j) => j.id === prev) ? prev : data.jobMatches[0]?.id || '',
      );
    } catch (err) {
      let message = 'Unable to load your workspace records from Firestore.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string; operationType?: string; path?: string };
          if (parsed?.error) {
            message = `Firestore ${parsed.operationType || 'read'} failed (${parsed.path || 'workspace'}): ${parsed.error}`;
          } else {
            message = err.message;
          }
        } catch {
          message = err.message;
        }
      }
      setWorkspaceError(message);
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        if (firebaseUser.emailVerified) {
          void refreshWorkspace();
        } else {
          setProfile({
            userId: firebaseUser.uid,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
            email: firebaseUser.email || '',
            emailVerified: false,
            preferredModel: 'gemini-4-hydrogen',
            themePreference: theme,
            targetRole: '',
          });
        }
        setPage((current) => {
          if (current === 'login' || current === 'register') {
            window.location.hash = '#/dashboard';
            return 'dashboard';
          }
          return current;
        });
      } else {
        setProfile(null);
        setResumes([]);
        setAnalyses([]);
        setJobMatches([]);
        setRoadmaps([]);
        setReports([]);
        setSelectedResumeId('');
        setSelectedAnalysisId('');
        setSelectedJobMatchId('');
        setPage((current) => {
          if (!PUBLIC_PAGES.has(current)) {
            window.location.hash = '#/login';
            return 'login';
          }
          return current;
        });
      }
    });

    return unsubscribe;
  }, [refreshWorkspace]);

  // Enforce auth guard on direct page changes
  useEffect(() => {
    if (!authReady) return;
    if (!user && !PUBLIC_PAGES.has(page)) {
      navigate('login');
    }
  }, [authReady, user, page, navigate]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void updateUserProfile(auth.currentUser.uid, { themePreference: next }).catch(() => {});
      }
      setProfile((p) => (p ? { ...p, themePreference: next } : p));
      return next;
    });
  }, []);

  const setPreferredModel = useCallback(
    async (model: SupportedGeminiModel) => {
      setProfile((p) => (p ? { ...p, preferredModel: model } : p));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        await updateUserProfile(auth.currentUser.uid, { preferredModel: model });
      }
    },
    [],
  );

  const updateProfileLocal = useCallback((partial: Partial<UserProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    navigate('landing');
    addToast({ tone: 'info', title: 'Signed out of ResumeIQ' });
  }, [navigate, addToast]);

  const reloadAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    if (refreshed.emailVerified) {
      // Force-refresh ID token so request.auth.token.email_verified is updated for Firestore and backend APIs
      await refreshed.getIdToken(true);
      setUser(refreshed);
      await refreshWorkspace();
      addToast({ tone: 'success', title: 'Email verified', detail: 'Your cloud workspace is now active.' });
    } else {
      setUser(refreshed);
      addToast({
        tone: 'info',
        title: 'Still waiting on verification',
        detail: 'Open the verification link sent to your inbox, then click Refresh Status again.',
      });
    }
  }, [refreshWorkspace, addToast]);

  return (
    <AppContext.Provider
      value={{
        page,
        navigate,
        authReady,
        user,
        profile,
        theme,
        toggleTheme,
        configStatus,
        refreshConfigStatus,
        workspaceLoading,
        workspaceError,
        resumes,
        analyses,
        jobMatches,
        roadmaps,
        reports,
        selectedResumeId,
        setSelectedResumeId,
        selectedAnalysisId,
        setSelectedAnalysisId,
        selectedJobMatchId,
        setSelectedJobMatchId,
        refreshWorkspace,
        setPreferredModel,
        updateProfileLocal,
        addToast,
        dismissToast,
        toasts,
        logout,
        reloadAuthUser,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
