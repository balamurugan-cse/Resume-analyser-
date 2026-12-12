import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Compass,
  FileText,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export function LandingPage() {
  const { navigate, user, theme, toggleTheme } = useApp();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [detailImgFailed, setDetailImgFailed] = useState(false);

  const primaryCtaAction = () => {
    navigate(user ? 'dashboard' : 'register');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080E1A] text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B1324]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            ResumeIQ
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#security" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <button
              type="button"
              onClick={() => navigate(user ? 'dashboard' : 'login')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Workspace' : 'Sign In'}
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={primaryCtaAction}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Dashboard' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section: Balanced 2-column split */}
      <section className="max-w-[1280px] mx-auto px-6 pt-14 pb-20 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400 tracking-wide mb-4">
                AI Resume Analyzer · Job Matching · Career Assistant
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
                Verify every skill, close real job gaps, and ship stronger applications.
              </h1>
              <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Upload your actual PDF or DOCX resume for verbatim text extraction, review every
                parsed detail before evaluation, run structured Google Gemini analysis, compare
                against real job descriptions, and export or email executive PDF reports.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={primaryCtaAction}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
                >
                  {user ? 'Go to Dashboard' : 'Analyze Your Resume'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(user ? 'upload' : 'login')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 transition-colors whitespace-nowrap"
                >
                  {user ? 'Upload New File' : 'Sign In to Account'}
                </button>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>PDF &amp; DOCX text parsing</span>
              <span aria-hidden="true">·</span>
              <span>Explicit vs. inferred skill audit</span>
              <span aria-hidden="true">·</span>
              <span>Private Firebase persistence</span>
              <span aria-hidden="true">·</span>
              <span>PDF &amp; SMTP email export</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[430px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B1324] relative">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_resume_workspace_1797008920205.jpg"
                  alt="ResumeIQ modern executive career workspace with laptop and strategy dossier"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-[#0B1324] to-[#172554] text-white">
                  <BarChart3 className="w-10 h-10 text-blue-400 mb-3" />
                  <p className="text-base font-semibold">ResumeIQ Executive Workspace</p>
                  <p className="text-xs text-slate-300 mt-1">Document Parsing · Gemini Evaluation · Career Roadmaps</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1324]/90 via-[#0B1324]/45 to-transparent p-6">
                <p className="text-xs font-medium text-blue-300">Grounded Document Intelligence</p>
                <p className="text-sm text-white mt-1 max-w-md">
                  Every score, skill gap, and recommendation traces directly back to text extracted from your uploaded document.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Section */}
      <section id="capabilities" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1324]">
        <div className="max-w-[1280px] mx-auto px-6 py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-2">Core Capabilities</p>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built for honest diagnostics instead of black-box scores
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
              Every module in ResumeIQ operates on verified user uploads, real Google Gemini API calls, and private Firestore records.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Wide Marquee Feature */}
            <div className="lg:col-span-7 bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-5">
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  01. Verbatim Extraction &amp; Human Verification
                </h3>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Upload PDF or DOCX resumes with strict MIME and file-signature validation. ResumeIQ extracts raw text, structures contact info, technical and soft skills, education, work experience, internships, projects, certifications, and date-backed experience duration—letting you verify every field before analysis so nothing is ever fabricated.
                </p>
              </div>
              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Zero fabricated credentials
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Private Firebase Storage archiving
                </span>
              </div>
            </div>

            {/* Visual Editorial Detail Card */}
            <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B1324] min-h-[260px]">
              {!detailImgFailed ? (
                <img
                  src="/src/assets/images/feature_document_precision_1797008918080.jpg"
                  alt="Precision structured resume document layout on dark navy surface"
                  referrerPolicy="no-referrer"
                  onError={() => setDetailImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-slate-300 text-sm">
                  Precision Document Evaluation
                </div>
              )}
            </div>

            {/* Secondary Capabilities Row */}
            <div className="lg:col-span-4 bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-7">
              <Briefcase className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                02. Job Description Matching
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Paste any role description with title and company. See compatibility scoring, matching skills split cleanly between explicitly stated and AI-inferred, partial overlaps, missing qualifications, and tailored resume edits.
              </p>
            </div>

            <div className="lg:col-span-4 bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-7">
              <Compass className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                03. Skill Gaps &amp; Career Roadmap
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Track recurring missing skills across saved job comparisons and follow a phased roadmap of skills to learn, practical projects to build, certifications to pursue, and targeted interview topics.
              </p>
            </div>

            <div className="lg:col-span-4 bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-7">
              <Mail className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                04. PDF Export &amp; SMTP Delivery
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Compile executive PDF reports combining resume quality, job match gaps, and roadmap milestones—then download directly or confirm SMTP email delivery with the PDF attached.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="max-w-[1280px] mx-auto px-6 py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-2">End-to-End Flow</p>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            From raw resume file to a structured action plan
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              step: '01',
              title: 'Upload & Verify',
              desc: 'Drop a PDF or DOCX resume. Inspect extracted text, contact details, skills, roles, and dates before persisting.',
            },
            {
              step: '02',
              title: 'Run Gemini Critique',
              desc: 'Receive section-by-section scoring, clear explanations, and an honest AI ATS readability heuristic.',
            },
            {
              step: '03',
              title: 'Match Target Roles',
              desc: 'Paste job descriptions to identify exact missing skills, partial matches, and tailored resume improvements.',
            },
            {
              step: '04',
              title: 'Track & Export',
              desc: 'Check off career roadmap milestones on your dashboard and export or email formatted PDF reports.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
            >
              <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                {item.step}
              </span>
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Security & Architecture Band */}
      <section id="security" className="bg-[#0B1324] text-slate-100 border-t border-slate-800">
        <div className="max-w-[1280px] mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium text-blue-400 mb-2">Security &amp; Isolation</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Your career history stays isolated under your account
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              API keys and SMTP credentials never leave the server. Every backend route verifies your Firebase ID token, every Firestore record and Storage file is restricted to your UID by security rules, and full account data deletion is available in Settings at any time.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl bg-slate-900/80 border border-slate-800">
              <ShieldCheck className="w-5 h-5 text-blue-400 mb-3" />
              <p className="text-sm font-semibold text-white">Verified Access Rules</p>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Owner-scoped Firestore &amp; Storage rules with strict schema validation.
              </p>
            </div>
            <div className="p-5 rounded-xl bg-slate-900/80 border border-slate-800">
              <Lock className="w-5 h-5 text-blue-400 mb-3" />
              <p className="text-sm font-semibold text-white">Server-Only Secrets</p>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Gemini API keys and SMTP credentials remain strictly server-side.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white dark:bg-[#080E1A] border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-[1280px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-900 dark:text-white">ResumeIQ</span>
            <span aria-hidden="true">·</span>
            <span>AI Resume Analyzer &amp; Career Assistant</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Light Theme' : 'Dark Theme'}
            </button>
            <button
              type="button"
              onClick={() => navigate(user ? 'dashboard' : 'login')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {user ? 'Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => navigate('register')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Register
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
