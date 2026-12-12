import { Loader2 } from 'lucide-react';
import { AppShell } from './components/AppShell.tsx';
import { EmailVerificationGate } from './components/EmailVerificationGate.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { CareerRoadmapPage } from './pages/CareerRoadmapPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ImproveResumePage } from './pages/ImproveResumePage.tsx';
import { JobMatchingPage } from './pages/JobMatchingPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { ResumeAnalysisPage } from './pages/ResumeAnalysisPage.tsx';
import { ResumeUploadPage } from './pages/ResumeUploadPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { SkillGapPage } from './pages/SkillGapPage.tsx';

function ResumeIQRouter() {
  const { page, authReady, user } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#080E1A]">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Initializing ResumeIQ...</span>
        </div>
      </div>
    );
  }

  if (page === 'landing') return <LandingPage />;
  if (page === 'login') return <LoginPage />;
  if (page === 'register') return <RegisterPage />;

  if (!user) {
    return <LoginPage />;
  }

  const renderWorkspacePage = () => {
    if (!user.emailVerified) {
      return <EmailVerificationGate />;
    }

    switch (page) {
      case 'dashboard':
        return <DashboardPage />;
      case 'upload':
        return <ResumeUploadPage />;
      case 'analysis':
        return <ResumeAnalysisPage />;
      case 'improve':
        return <ImproveResumePage />;
      case 'job-matching':
        return <JobMatchingPage />;
      case 'skill-gap':
        return <SkillGapPage />;
      case 'roadmap':
        return <CareerRoadmapPage />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return <AppShell>{renderWorkspacePage()}</AppShell>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ResumeIQRouter />
        <ToastContainer />
      </AppProvider>
    </ErrorBoundary>
  );
}
