import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  GitCompare,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  ApiClientError,
  downloadImprovedResumePdf,
  optimizeResume,
  sendReportEmail,
  verifySmtpConnection,
} from '../lib/apiClient.ts';
import { formatFirestoreDate, saveReportRecord } from '../lib/firestoreService.ts';
import type { ImprovedResumeResult } from '../types/resume.ts';

type PreviewTab = 'changes' | 'preview';

export function ImproveResumePage() {
  const {
    user,
    profile,
    configStatus,
    refreshConfigStatus,
    resumes,
    analyses,
    jobMatches,
    selectedResumeId,
    setSelectedResumeId,
    selectedAnalysisId,
    selectedJobMatchId,
    refreshWorkspace,
    navigate,
    addToast,
  } = useApp();

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId],
  );

  const [analysisId, setAnalysisId] = useState<string>(selectedAnalysisId || '');
  const [jobMatchId, setJobMatchId] = useState<string>(selectedJobMatchId || '');

  useEffect(() => {
    if (!activeResume) return;
    const matchingAnalysis = analyses.find((a) => a.resumeId === activeResume.id);
    setAnalysisId((prev) => {
      if (prev && analyses.some((a) => a.id === prev && a.resumeId === activeResume.id)) {
        return prev;
      }
      return matchingAnalysis?.id || '';
    });
    const matchingJob = jobMatches.find((j) => j.resumeId === activeResume.id);
    setJobMatchId((prev) => {
      if (prev && jobMatches.some((j) => j.id === prev && j.resumeId === activeResume.id)) {
        return prev;
      }
      return matchingJob?.id || '';
    });
  }, [activeResume, analyses, jobMatches]);

  const activeAnalysis = useMemo(
    () => analyses.find((a) => a.id === analysisId) || null,
    [analyses, analysisId],
  );

  const activeJobMatch = useMemo(
    () => jobMatches.find((j) => j.id === jobMatchId) || null,
    [jobMatches, jobMatchId],
  );

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [improvedResult, setImprovedResult] = useState<ImprovedResumeResult | null>(null);
  const [modelUsed, setModelUsed] = useState<string>('');
  const [generatedForResumeId, setGeneratedForResumeId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<PreviewTab>('changes');

  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [includePdfAttachment, setIncludePdfAttachment] = useState(true);
  const [confirmedByUser, setConfirmedByUser] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [deliveryFeedback, setDeliveryFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
    missingVars?: string[];
  } | null>(null);

  // Reset generated output when switching to a different resume
  useEffect(() => {
    if (activeResume && generatedForResumeId && activeResume.id !== generatedForResumeId) {
      setImprovedResult(null);
      setModelUsed('');
      setDeliveryFeedback(null);
      setConfirmedByUser(false);
    }
  }, [activeResume, generatedForResumeId]);

  const handleGenerateImprovedResume = async () => {
    if (!activeResume) return;
    setGenerating(true);
    setGenerateError(null);
    setDeliveryFeedback(null);

    try {
      const response = await optimizeResume({
        extractedData: activeResume.extractedData,
        rawText: activeResume.rawText,
        analysisResult: activeAnalysis?.result,
        jobMatchContext: activeJobMatch
          ? {
              jobTitle: activeJobMatch.jobTitle,
              companyName: activeJobMatch.companyName,
              missingSkills: activeJobMatch.result.missingSkills.map((m) => m.skill),
              resumeSuggestions: activeJobMatch.result.resumeImprovementSuggestions.map(
                (s) => `${s.title}: ${s.actionStep || s.explanation}`,
              ),
            }
          : undefined,
        model: profile?.preferredModel,
      });

      setImprovedResult(response.result);
      setModelUsed(response.modelUsed);
      setGeneratedForResumeId(activeResume.id);
      setActiveTab('changes');
      setConfirmedByUser(false);

      addToast({
        tone: 'success',
        title: 'Improved Resume Ready',
        detail: `${response.result.changeLog.length} section improvements generated with all factual details locked.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to generate improved resume. Please try again.';
      setGenerateError(msg);
      addToast({ tone: 'error', title: 'Optimization Failed', detail: msg });
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!user || !activeResume || !improvedResult) return;
    setDownloadingPdf(true);
    setDeliveryFeedback(null);

    try {
      const { blob, fileName } = await downloadImprovedResumePdf({
        improvedResult,
        originalFileName: activeResume.fileName,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      await saveReportRecord(user.uid, {
        resumeId: activeResume.id,
        analysisId: activeAnalysis?.id || '',
        jobMatchId: activeJobMatch?.id,
        title: `Improved Resume PDF — ${improvedResult.improvedResume.fullName || activeResume.fileName}`,
        deliveryType: 'pdf-download',
        deliveryStatus: 'generated',
      });
      await refreshWorkspace();

      addToast({
        tone: 'success',
        title: 'Improved Resume PDF Downloaded',
        detail: `Saved ${fileName} to your device.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Improved resume PDF generation failed.';
      setDeliveryFeedback({ tone: 'error', message: msg });
      addToast({ tone: 'error', title: 'PDF Export Failed', detail: msg });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setDeliveryFeedback(null);
    try {
      const res = await verifySmtpConnection();
      await refreshConfigStatus();
      setDeliveryFeedback({
        tone: 'success',
        message: `SMTP connection verified: ${res.host}:${res.port} (${res.secure ? 'SSL/TLS' : 'STARTTLS'}). Ready to send your improved resume.`,
      });
      addToast({ tone: 'success', title: 'SMTP connection verified' });
    } catch (err) {
      await refreshConfigStatus();
      const missingVars = err instanceof ApiClientError ? err.missingVars : undefined;
      setDeliveryFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'SMTP connection test failed.',
        missingVars,
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleSendEmail = async () => {
    if (!user || !activeResume || !improvedResult) return;
    setDeliveryFeedback(null);

    if (!confirmedByUser) {
      setDeliveryFeedback({
        tone: 'error',
        message: 'Please check the confirmation box before sending the email.',
      });
      return;
    }

    setSendingEmail(true);
    const reportTitle = `Improved Resume & Detailed Change Summary — ${improvedResult.improvedResume.fullName || activeResume.fileName}`;

    try {
      const res = await sendReportEmail({
        confirmedByUser: true,
        emailType: 'improved-resume',
        includePdfAttachment,
        reportTitle,
        resume: {
          fileName: activeResume.fileName,
          extractedData: activeResume.extractedData,
        },
        improvedResumeResult: improvedResult,
      });

      await saveReportRecord(user.uid, {
        resumeId: activeResume.id,
        analysisId: activeAnalysis?.id || '',
        jobMatchId: activeJobMatch?.id,
        title: reportTitle,
        deliveryType: 'email-report',
        recipientEmail: res.recipientEmail,
        deliveryStatus: 'sent',
      });
      await refreshWorkspace();
      setConfirmedByUser(false);

      setDeliveryFeedback({
        tone: 'success',
        message: `Email delivered to ${res.recipientEmail}${res.attachedPdf ? ' with the Improved Resume PDF attached and full change log included' : ' with the full change log included'}. Message ID: ${res.messageId}`,
      });
      addToast({
        tone: 'success',
        title: 'Improved Resume Emailed',
        detail: `Delivered to ${res.recipientEmail}`,
      });
    } catch (err) {
      const missingVars = err instanceof ApiClientError ? err.missingVars : undefined;
      const errMsg = err instanceof Error ? err.message : 'Email delivery failed.';

      try {
        await saveReportRecord(user.uid, {
          resumeId: activeResume.id,
          analysisId: activeAnalysis?.id || '',
          jobMatchId: activeJobMatch?.id,
          title: reportTitle,
          deliveryType: 'email-report',
          recipientEmail: user.email || '',
          deliveryStatus: 'failed',
          errorMessage: errMsg,
        });
        await refreshWorkspace();
      } catch {
        // Ignore logging failure if Firestore write fails
      }

      setDeliveryFeedback({
        tone: 'error',
        message: errMsg,
        missingVars,
      });
    } finally {
      setSendingEmail(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto">
        <FileCheck2 className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Upload a resume to generate an improved PDF
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Upload and verify your real PDF or DOCX resume first. ResumeIQ will refine wording and ATS formatting while keeping every factual detail intact.
        </p>
        <button
          type="button"
          onClick={() => navigate('upload')}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white"
        >
          <UploadCloud className="w-4 h-4" />
          Go to Resume Upload
        </button>
      </div>
    );
  }

  const resumeData = improvedResult?.improvedResume;
  const contactParts = resumeData
    ? [resumeData.email, resumeData.phone, resumeData.location, ...(resumeData.links || [])].filter(
        Boolean,
      )
    : [];

  return (
    <div className="space-y-8">
      {/* Control Panel */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Fact-Preserving Resume Optimizer &amp; PDF Builder
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Refines phrasing, action verbs, summary clarity, and ATS structure using Google Gemini while programmatically locking your exact name, contact info, employers, roles, dates, degrees, certifications, and real skills.
            </p>
          </div>
          <button
            type="button"
            disabled={generating || !activeResume}
            onClick={() => void handleGenerateImprovedResume()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileCheck2 className="w-4 h-4" />
            )}
            {generating
              ? 'Optimizing & Locking Facts...'
              : improvedResult
                ? 'Regenerate Improved Resume'
                : 'Generate Improved Resume'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="improve-select-resume"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Source Resume (Required)
            </label>
            <select
              id="improve-select-resume"
              value={activeResume?.id || ''}
              onChange={(e) => setSelectedResumeId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fileName} ({formatFirestoreDate(r.createdAt)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="improve-select-analysis"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Apply AI Analysis Recommendations (Optional)
            </label>
            <select
              id="improve-select-analysis"
              value={analysisId}
              onChange={(e) => setAnalysisId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">None — optimize directly from resume</option>
              {analyses
                .filter((a) => !activeResume || a.resumeId === activeResume.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.resumeFileName} — {a.result.overallQualityScore}/100 ({formatFirestoreDate(a.createdAt)})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="improve-select-job"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Align Emphasis With Saved Job (Optional)
            </label>
            <select
              id="improve-select-job"
              value={jobMatchId}
              onChange={(e) => setJobMatchId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">General executive optimization</option>
              {jobMatches
                .filter((j) => !activeResume || j.resumeId === activeResume.id)
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.jobTitle} at {j.companyName} ({j.result.compatibilityScore}%)
                  </option>
                ))}
            </select>
          </div>
        </div>
      </section>

      {generateError && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>{generateError}</p>
        </div>
      )}

      {generating && !improvedResult && (
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Refining your resume while locking every real detail...
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
            Google Gemini is strengthening bullet wording, clarity, and ATS readability. Your original identity, contact details, dates, employers, degrees, projects, and verified skills remain strictly unchanged.
          </p>
        </div>
      )}

      {!improvedResult && !generating && (
        <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
          <div className="max-w-2xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              What happens when you generate your improved resume
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mb-2" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  100% Real Details Locked
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Name, contact details, companies, titles, dates, schools, certifications, and skills are locked server-side.
                </p>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <GitCompare className="w-4 h-4 text-blue-600 dark:text-blue-400 mb-2" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Detailed Before &amp; After Log
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Inspect every wording improvement side-by-side with clear explanations before exporting.
                </p>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <Download className="w-4 h-4 text-slate-700 dark:text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Submission-Ready PDF &amp; Email
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Download a clean, ATS-friendly A4 resume PDF and email both the PDF and change log to your verified inbox.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {improvedResult && resumeData && (
        <>
          {/* Factual Integrity Banner */}
          <section className="bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/60 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
                    Factual Integrity Verified — Original Details Preserved Verbatim
                  </h3>
                  <p className="mt-1 text-sm text-emerald-900/85 dark:text-emerald-300/90">
                    {improvedResult.preservedFactsNotice}
                  </p>
                </div>
              </div>
              {modelUsed && (
                <span className="text-xs font-mono text-emerald-800 dark:text-emerald-300 shrink-0">
                  Model: {modelUsed}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-emerald-200/80 dark:border-emerald-900/60 text-xs">
              <div>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">Candidate</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">
                  {resumeData.fullName || 'Not specified'}
                </p>
              </div>
              <div>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">Email</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">
                  {resumeData.email || 'Not specified'}
                </p>
              </div>
              <div>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">Experience</p>
                <p className="mt-0.5 font-semibold font-mono text-slate-900 dark:text-white">
                  {resumeData.workExperience.length} roles locked
                </p>
              </div>
              <div>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">Projects</p>
                <p className="mt-0.5 font-semibold font-mono text-slate-900 dark:text-white">
                  {resumeData.projects.length} locked
                </p>
              </div>
              <div>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">Education</p>
                <p className="mt-0.5 font-semibold font-mono text-slate-900 dark:text-white">
                  {resumeData.education.length} locked
                </p>
              </div>
              <div>
                <p className="text-emerald-700 dark:text-emerald-400 font-medium">Edits Made</p>
                <p className="mt-0.5 font-semibold font-mono text-slate-900 dark:text-white">
                  {improvedResult.changeLog.length} documented
                </p>
              </div>
            </div>

            {improvedResult.optimizationHighlights.length > 0 && (
              <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-900/60">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-2">
                  Key Improvements Applied
                </p>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-800 dark:text-slate-200">
                  {improvedResult.optimizationHighlights.map((highlight, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* View Switcher & Primary PDF Export Bar */}
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div
              className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B2E] p-1"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'changes'}
                onClick={() => setActiveTab('changes')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'changes'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <GitCompare className="w-4 h-4" />
                Detailed Changes ({improvedResult.changeLog.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'preview'}
                onClick={() => setActiveTab('preview')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'preview'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Eye className="w-4 h-4" />
                Improved Resume Preview
              </button>
            </div>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap"
            >
              {downloadingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {downloadingPdf ? 'Generating PDF...' : 'Download Improved Resume PDF'}
            </button>
          </section>

          {/* Tab 1: Detailed Section-by-Section Changes */}
          {activeTab === 'changes' && (
            <section className="space-y-4">
              {improvedResult.changeLog.length === 0 ? (
                <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-600 dark:text-slate-300">
                  No textual rewrites were required — your resume was formatted into a clean executive PDF layout.
                </div>
              ) : (
                improvedResult.changeLog.map((entry, idx) => (
                  <article
                    key={`${entry.section}-${idx}`}
                    className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {idx + 1}. {entry.section}
                      </h4>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        Wording &amp; ATS Refinement
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                          Before (Original Resume)
                        </p>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {entry.originalText}
                        </p>
                      </div>

                      <div className="rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300 mb-1.5 flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5" />
                          After (Improved Resume)
                        </p>
                        <p className="text-sm text-slate-900 dark:text-white leading-relaxed whitespace-pre-line font-medium">
                          {entry.improvedText}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-900/40 rounded-lg px-3.5 py-2.5 border border-slate-100 dark:border-slate-800">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Why changed:{' '}
                      </span>
                      {entry.reason}
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          {/* Tab 2: Executive Resume Paper Preview */}
          {activeTab === 'preview' && (
            <section className="bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-8">
              <div className="max-w-3xl mx-auto bg-white text-slate-900 rounded-lg shadow-sm border border-slate-200 p-8 sm:p-12 space-y-6">
                {/* Header */}
                <header className="border-b-2 border-blue-600 pb-4">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-950">
                    {resumeData.fullName || 'Candidate Resume'}
                  </h2>
                  {improvedResult.headline && (
                    <p className="mt-1 text-sm font-semibold text-blue-700">
                      {improvedResult.headline}
                    </p>
                  )}
                  {contactParts.length > 0 && (
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      {contactParts.join('  •  ')}
                    </p>
                  )}
                </header>

                {/* Professional Summary */}
                {improvedResult.professionalSummary && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-2.5">
                      Professional Summary
                    </h3>
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {improvedResult.professionalSummary}
                    </p>
                  </div>
                )}

                {/* Core Skills */}
                {(improvedResult.skillCategories.length > 0 ||
                  resumeData.technicalSkills.length > 0 ||
                  resumeData.softSkills.length > 0) && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-2.5">
                      Core Skills
                    </h3>
                    <div className="space-y-1.5 text-sm text-slate-800">
                      {improvedResult.skillCategories.length > 0 ? (
                        improvedResult.skillCategories.map((cat, idx) => (
                          <p key={idx}>
                            <span className="font-semibold text-slate-950">{cat.category}: </span>
                            <span>{cat.skills.join(', ')}</span>
                          </p>
                        ))
                      ) : (
                        <>
                          {resumeData.technicalSkills.length > 0 && (
                            <p>
                              <span className="font-semibold text-slate-950">Technical: </span>
                              {resumeData.technicalSkills.join(', ')}
                            </p>
                          )}
                          {resumeData.softSkills.length > 0 && (
                            <p>
                              <span className="font-semibold text-slate-950">Core &amp; Soft Skills: </span>
                              {resumeData.softSkills.join(', ')}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Work Experience */}
                {resumeData.workExperience.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-3">
                      Professional Experience
                    </h3>
                    <div className="space-y-4">
                      {resumeData.workExperience.map((item, idx) => (
                        <div key={idx}>
                          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                            <p className="text-sm font-bold text-slate-950">
                              {[item.role, item.company].filter(Boolean).join(' — ')}
                            </p>
                            <p className="text-xs text-slate-600 font-medium">
                              {[item.duration, item.location].filter(Boolean).join(' | ')}
                            </p>
                          </div>
                          {item.highlights.length > 0 && (
                            <ul className="mt-1.5 space-y-1 list-disc list-outside ml-4 text-sm text-slate-800 leading-relaxed">
                              {item.highlights.map((bullet, bIdx) => (
                                <li key={bIdx}>{bullet}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Internships */}
                {resumeData.internships.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-3">
                      Internships
                    </h3>
                    <div className="space-y-4">
                      {resumeData.internships.map((item, idx) => (
                        <div key={idx}>
                          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                            <p className="text-sm font-bold text-slate-950">
                              {[item.role, item.company].filter(Boolean).join(' — ')}
                            </p>
                            <p className="text-xs text-slate-600 font-medium">
                              {[item.duration, item.location].filter(Boolean).join(' | ')}
                            </p>
                          </div>
                          {item.highlights.length > 0 && (
                            <ul className="mt-1.5 space-y-1 list-disc list-outside ml-4 text-sm text-slate-800 leading-relaxed">
                              {item.highlights.map((bullet, bIdx) => (
                                <li key={bIdx}>{bullet}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Projects */}
                {resumeData.projects.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-3">
                      Key Projects
                    </h3>
                    <div className="space-y-4">
                      {resumeData.projects.map((proj, idx) => (
                        <div key={idx}>
                          <p className="text-sm font-bold text-slate-950">
                            {proj.name}
                            {proj.role ? ` — ${proj.role}` : ''}
                          </p>
                          {proj.technologies.length > 0 && (
                            <p className="text-xs text-slate-600 mt-0.5">
                              Technologies: {proj.technologies.join(', ')}
                            </p>
                          )}
                          {proj.description && (
                            <p className="text-sm text-slate-800 mt-1 leading-relaxed">
                              {proj.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Education */}
                {resumeData.education.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-2.5">
                      Education
                    </h3>
                    <div className="space-y-2">
                      {resumeData.education.map((edu, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-sm"
                        >
                          <div>
                            <p className="font-bold text-slate-950">
                              {[edu.degree, edu.fieldOfStudy].filter(Boolean).join(' in ') ||
                                edu.institution}
                            </p>
                            {edu.institution && (
                              <p className="text-xs text-slate-700">{edu.institution}</p>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 font-medium">
                            {[edu.duration, edu.gpa].filter(Boolean).join(' | ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Certifications */}
                {resumeData.certifications.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 border-b border-slate-200 pb-1 mb-2">
                      Certifications
                    </h3>
                    <ul className="list-disc list-outside ml-4 space-y-1 text-sm text-slate-800">
                      {resumeData.certifications.map((cert, idx) => (
                        <li key={idx}>{cert}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Email Improved Resume PDF + Detailed Change Log */}
          <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Email Improved Resume PDF &amp; Detailed Change Log
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    Send your polished standalone resume PDF as an attachment along with the full Before/After section change breakdown to your verified email address.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={testingSmtp}
                onClick={() => void handleTestSmtp()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {testingSmtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {testingSmtp ? 'Testing SMTP...' : 'Test SMTP Connection'}
              </button>
            </div>

            {/* Live SMTP status banner */}
            <div
              className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                configStatus?.smtpVerified
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              {configStatus?.smtpVerified ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold">
                  {configStatus?.smtpVerified
                    ? 'SMTP Mail Server Verified & Ready'
                    : 'SMTP Delivery Requires Valid Server Credentials'}
                </p>
                {configStatus?.smtpStatusMessage && (
                  <p className="mt-0.5 opacity-90">{configStatus.smtpStatusMessage}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Verified Recipient Email
                </label>
                <input
                  type="email"
                  readOnly
                  value={user?.email || ''}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                />
              </div>

              <div className="flex flex-col justify-end space-y-2.5 pb-1">
                <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePdfAttachment}
                    onChange={(e) => setIncludePdfAttachment(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>
                    Attach standalone Improved Resume PDF ({resumeData.fullName || 'Candidate'}-Improved-Resume.pdf)
                  </span>
                </label>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <label className="flex items-start gap-3 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmedByUser}
                  onChange={(e) => setConfirmedByUser(e.target.checked)}
                  className="mt-1 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>
                  I explicitly confirm sending my improved resume PDF and the complete section-by-section change summary ({improvedResult.changeLog.length} changes) to{' '}
                  <strong>{user?.email}</strong>. ResumeIQ never sends emails automatically.
                </span>
              </label>
            </div>

            {deliveryFeedback && (
              <div
                className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
                  deliveryFeedback.tone === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                }`}
              >
                {deliveryFeedback.tone === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p>{deliveryFeedback.message}</p>
                  {deliveryFeedback.missingVars && deliveryFeedback.missingVars.length > 0 && (
                    <p className="text-xs font-mono">
                      Missing secrets: {deliveryFeedback.missingVars.join(', ')}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={sendingEmail || !confirmedByUser}
                onClick={() => void handleSendEmail()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition-colors"
              >
                {sendingEmail ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {sendingEmail
                  ? 'Sending Improved Resume Email...'
                  : 'Confirm & Send Improved Resume Email'}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
