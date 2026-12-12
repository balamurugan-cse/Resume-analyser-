import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Mail,
  Send,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  ApiClientError,
  downloadPdfReport,
  sendReportEmail,
  verifySmtpConnection,
} from '../lib/apiClient.ts';
import { formatFirestoreDate, saveReportRecord } from '../lib/firestoreService.ts';

export function ReportsPage() {
  const {
    user,
    configStatus,
    resumes,
    analyses,
    jobMatches,
    roadmaps,
    reports,
    selectedResumeId,
    setSelectedResumeId,
    refreshWorkspace,
    navigate,
    addToast,
  } = useApp();

  const [analysisId, setAnalysisId] = useState(analyses[0]?.id || '');
  const [jobMatchId, setJobMatchId] = useState(jobMatches[0]?.id || '');
  const [roadmapId, setRoadmapId] = useState(roadmaps[0]?.id || '');
  const [emailType, setEmailType] = useState<'analysis-report' | 'job-match' | 'confirmation'>(
    'analysis-report',
  );
  const [includePdfAttachment, setIncludePdfAttachment] = useState(true);
  const [confirmedByUser, setConfirmedByUser] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [deliveryFeedback, setDeliveryFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
    missingVars?: string[];
  } | null>(null);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId],
  );
  const activeAnalysis = useMemo(
    () => analyses.find((a) => a.id === analysisId) || analyses.find((a) => a.resumeId === activeResume?.id),
    [analyses, analysisId, activeResume],
  );
  const activeJobMatch = useMemo(
    () => jobMatches.find((j) => j.id === jobMatchId),
    [jobMatches, jobMatchId],
  );
  const activeRoadmap = useMemo(
    () => roadmaps.find((r) => r.id === roadmapId),
    [roadmaps, roadmapId],
  );

  const handleDownloadPdf = async () => {
    if (!user || !activeResume) return;
    setDownloading(true);
    setDeliveryFeedback(null);

    const reportTitle = `ResumeIQ Report — ${activeResume.fileName}`;
    try {
      const { blob, fileName } = await downloadPdfReport({
        reportTitle,
        resume: {
          fileName: activeResume.fileName,
          extractedData: activeResume.extractedData,
        },
        analysis: activeAnalysis
          ? { modelUsed: activeAnalysis.modelUsed, result: activeAnalysis.result }
          : undefined,
        jobMatch: activeJobMatch
          ? {
              jobTitle: activeJobMatch.jobTitle,
              companyName: activeJobMatch.companyName,
              result: activeJobMatch.result,
            }
          : undefined,
        roadmap: activeRoadmap
          ? { targetRole: activeRoadmap.targetRole, result: activeRoadmap.result }
          : undefined,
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
        roadmapId: activeRoadmap?.id,
        title: reportTitle,
        deliveryType: 'pdf-download',
        deliveryStatus: 'generated',
      });
      await refreshWorkspace();

      addToast({
        tone: 'success',
        title: 'PDF Report Downloaded',
        detail: `Saved ${fileName} to your device.`,
      });
    } catch (err) {
      setDeliveryFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'PDF generation failed.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setDeliveryFeedback(null);
    try {
      const res = await verifySmtpConnection();
      setDeliveryFeedback({
        tone: 'success',
        message: `SMTP connection verified: ${res.host}:${res.port} (${res.secure ? 'SSL/TLS' : 'STARTTLS'}). Ready to deliver emails.`,
      });
      addToast({ tone: 'success', title: 'SMTP connection verified' });
    } catch (err) {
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
    if (!user) return;
    setDeliveryFeedback(null);

    if (!confirmedByUser) {
      setDeliveryFeedback({
        tone: 'error',
        message: 'Please check the confirmation box before sending an email.',
      });
      return;
    }

    if (emailType !== 'confirmation' && !activeResume) {
      setDeliveryFeedback({
        tone: 'error',
        message: 'Please upload and select a resume before emailing a report.',
      });
      return;
    }

    if (emailType === 'job-match' && !activeJobMatch) {
      setDeliveryFeedback({
        tone: 'error',
        message: 'Please select a saved job comparison to email job matching results.',
      });
      return;
    }

    setSendingEmail(true);
    const reportTitle =
      emailType === 'confirmation'
        ? 'SMTP Email Confirmation'
        : emailType === 'job-match' && activeJobMatch
          ? `Job Match Report: ${activeJobMatch.jobTitle}`
          : `Resume Analysis Report: ${activeResume?.fileName || 'Resume'}`;

    try {
      const res = await sendReportEmail({
        confirmedByUser: true,
        emailType,
        includePdfAttachment: emailType !== 'confirmation' && includePdfAttachment,
        reportTitle,
        resume: activeResume
          ? {
              fileName: activeResume.fileName,
              extractedData: activeResume.extractedData,
            }
          : undefined,
        analysis: activeAnalysis
          ? { modelUsed: activeAnalysis.modelUsed, result: activeAnalysis.result }
          : undefined,
        jobMatch: activeJobMatch
          ? {
              jobTitle: activeJobMatch.jobTitle,
              companyName: activeJobMatch.companyName,
              result: activeJobMatch.result,
            }
          : undefined,
        roadmap: activeRoadmap
          ? { targetRole: activeRoadmap.targetRole, result: activeRoadmap.result }
          : undefined,
      });

      await saveReportRecord(user.uid, {
        resumeId: emailType === 'confirmation' ? 'confirmation' : activeResume!.id,
        analysisId: activeAnalysis?.id || '',
        jobMatchId: activeJobMatch?.id,
        roadmapId: activeRoadmap?.id,
        title: reportTitle,
        deliveryType:
          emailType === 'confirmation'
            ? 'email-confirmation'
            : emailType === 'job-match'
              ? 'email-job-match'
              : 'email-report',
        recipientEmail: res.recipientEmail,
        deliveryStatus: 'sent',
        messageId: res.messageId,
      });
      await refreshWorkspace();
      setConfirmedByUser(false);

      setDeliveryFeedback({
        tone: 'success',
        message: `Email delivered to ${res.recipientEmail}${res.attachedPdf ? ' with PDF report attached' : ''} (Message ID: ${res.messageId}).`,
      });
      addToast({ tone: 'success', title: 'Email sent via SMTP', detail: `Delivered to ${res.recipientEmail}` });
    } catch (err) {
      const missingVars = err instanceof ApiClientError ? err.missingVars : undefined;
      const errMsg = err instanceof Error ? err.message : 'SMTP email delivery failed.';

      // Log failed attempt only when a valid resume or confirmation target exists
      try {
        if (emailType === 'confirmation' || activeResume) {
          await saveReportRecord(user.uid, {
            resumeId: emailType === 'confirmation' ? 'confirmation' : activeResume!.id,
            analysisId: activeAnalysis?.id || '',
            title: reportTitle,
            deliveryType:
              emailType === 'confirmation'
                ? 'email-confirmation'
                : emailType === 'job-match'
                  ? 'email-job-match'
                  : 'email-report',
            recipientEmail: user.email || '',
            deliveryStatus: 'failed',
            errorMessage: errMsg.slice(0, 480),
          });
          await refreshWorkspace();
        }
      } catch {
        // Ignore secondary log write errors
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

  return (
    <div className="space-y-8">
      {/* PDF Report Builder */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Executive PDF Report Builder
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Assemble a structured PDF containing your verified resume summary, extracted skills, AI analysis, job matching, strengths, weaknesses, and career roadmap.
          </p>
        </div>

        {resumes.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-center">
            <FileSpreadsheet className="w-7 h-7 text-blue-600 dark:text-blue-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Upload a resume first to compile PDF reports
            </p>
            <button
              type="button"
              onClick={() => navigate('upload')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Go to Resume Upload
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="rep-resume" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Resume *
                </label>
                <select
                  id="rep-resume"
                  value={activeResume?.id || ''}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fileName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rep-analysis" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Include AI Analysis
                </label>
                <select
                  id="rep-analysis"
                  value={activeAnalysis?.id || ''}
                  onChange={(e) => setAnalysisId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
                  {analyses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.resumeFileName} ({a.result.overallQualityScore}/100)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rep-job" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Include Job Match
                </label>
                <select
                  id="rep-job"
                  value={jobMatchId}
                  onChange={(e) => setJobMatchId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
                  {jobMatches.map((jm) => (
                    <option key={jm.id} value={jm.id}>
                      {jm.jobTitle} ({jm.result.compatibilityScore}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rep-roadmap" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Include Career Roadmap
                </label>
                <select
                  id="rep-roadmap"
                  value={roadmapId}
                  onChange={(e) => setRoadmapId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
                  {roadmaps.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.targetRole}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Includes: Verified Resume Summary · Extracted Skills · Experience
                {activeAnalysis ? ' · AI Quality & ATS Readability' : ''}
                {activeJobMatch ? ' · Job Match' : ''}
                {activeRoadmap ? ' · Career Roadmap' : ''}
              </p>

              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white"
              >
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {downloading ? 'Generating PDF...' : 'Generate & Download PDF'}
              </button>
            </div>
          </>
        )}
      </section>

      {/* Nodemailer SMTP Email Delivery */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Mail className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              SMTP Email Delivery (Nodemailer)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Send your formatted HTML report and PDF attachment to your verified account email (
              <span className="font-medium text-slate-900 dark:text-white">{user?.email}</span>). Emails are never sent automatically without your confirmation.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`text-xs font-semibold whitespace-nowrap ${
                configStatus?.smtpVerified
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {configStatus?.smtpVerified
                ? 'SMTP Verified'
                : configStatus?.smtpConfigured
                  ? 'SMTP Check Failed'
                  : 'SMTP Secrets Required'}
            </span>
            <button
              type="button"
              disabled={testingSmtp}
              onClick={() => void handleTestSmtp()}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {testingSmtp ? 'Testing SMTP...' : 'Test SMTP Connection'}
            </button>
          </div>
        </div>

        {/* Missing or Unverified SMTP Configuration Notice */}
        {configStatus && !configStatus.smtpConfigured && (
          <div className="p-5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 space-y-2.5 text-xs text-amber-900 dark:text-amber-200">
            <p className="text-sm font-semibold">SMTP Credentials Not Configured on Server</p>
            <p className="leading-relaxed">
              ResumeIQ uses real Nodemailer SMTP transport and never simulates email delivery. To enable sending reports and PDF attachments, add the following server secrets in AI Studio{' '}
              <strong>Settings → Secrets</strong> (or your deployment environment):
            </p>
            <div className="font-mono bg-white/80 dark:bg-slate-950/70 border border-amber-200 dark:border-amber-900/50 rounded-lg p-3 space-y-1">
              {configStatus.smtpMissingVars.map((v) => (
                <div key={v}>{v}</div>
              ))}
              <div className="text-slate-500 dark:text-slate-400 pt-1">
                Optional: SMTP_SECURE (&quot;true&quot; for port 465, &quot;false&quot; for STARTTLS 587)
              </div>
            </div>
          </div>
        )}

        {configStatus && configStatus.smtpConfigured && !configStatus.smtpVerified && !deliveryFeedback && (
          <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">SMTP credentials are present, but server login check failed</p>
              <p>{configStatus.smtpStatusMessage}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="email-type" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Email Template
            </label>
            <select
              id="email-type"
              value={emailType}
              onChange={(e) =>
                setEmailType(e.target.value as 'analysis-report' | 'job-match' | 'confirmation')
              }
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              <option value="analysis-report">Full Resume Analysis Report (HTML + PDF)</option>
              <option value="job-match">Job Matching Results (HTML + PDF)</option>
              <option value="confirmation">Account Email Confirmation Message</option>
            </select>
          </div>

          <div className="flex items-end pb-2">
            {emailType !== 'confirmation' && (
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePdfAttachment}
                  onChange={(e) => setIncludePdfAttachment(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Attach generated PDF report
              </label>
            )}
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={confirmedByUser}
            onChange={(e) => setConfirmedByUser(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            I confirm sending this email via SMTP to my verified address{' '}
            <strong>{user?.email}</strong>.
          </span>
        </label>

        {deliveryFeedback && (
          <div
            className={`p-4 rounded-lg border text-sm flex items-start gap-2.5 ${
              deliveryFeedback.tone === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
            }`}
          >
            {deliveryFeedback.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <p>{deliveryFeedback.message}</p>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={sendingEmail || !confirmedByUser}
            onClick={() => void handleSendEmail()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#0B1324] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white transition-colors"
          >
            {sendingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {sendingEmail ? 'Sending via SMTP...' : 'Confirm & Send Email'}
          </button>
        </div>
      </section>

      {/* Export & Delivery History */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Report &amp; Email Delivery Log ({reports.length})
          </h3>
        </div>
        {reports.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Generated PDF exports and SMTP email delivery records will appear here.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{rep.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {rep.deliveryType}
                    {rep.recipientEmail ? ` · ${rep.recipientEmail}` : ''} ·{' '}
                    {formatFirestoreDate(rep.createdAt)}
                  </p>
                  {rep.errorMessage && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">{rep.errorMessage}</p>
                  )}
                </div>
                <span
                  className={`text-xs font-semibold uppercase ${
                    rep.deliveryStatus === 'sent' || rep.deliveryStatus === 'generated'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {rep.deliveryStatus}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
