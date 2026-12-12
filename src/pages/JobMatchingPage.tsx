import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Loader2,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { runJobMatch } from '../lib/apiClient.ts';
import { formatFirestoreDate, saveJobMatchRecord } from '../lib/firestoreService.ts';

export function JobMatchingPage() {
  const {
    user,
    profile,
    resumes,
    jobMatches,
    selectedResumeId,
    setSelectedResumeId,
    selectedJobMatchId,
    setSelectedJobMatchId,
    refreshWorkspace,
    navigate,
    addToast,
  } = useApp();

  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId],
  );

  const activeMatch = useMemo(
    () => jobMatches.find((jm) => jm.id === selectedJobMatchId) || jobMatches[0] || null,
    [jobMatches, selectedJobMatchId],
  );

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeResume) return;
    setErrorMsg(null);

    if (jobTitle.trim().length < 2) {
      setErrorMsg('Please enter the target job title.');
      return;
    }
    if (jobDescription.trim().length < 40) {
      setErrorMsg('Please paste the real job description (at least 40 characters).');
      return;
    }

    setRunning(true);
    try {
      const response = await runJobMatch({
        extractedData: activeResume.extractedData,
        rawText: activeResume.rawText,
        jobTitle: jobTitle.trim(),
        companyName: companyName.trim(),
        jobDescription: jobDescription.trim(),
        model: profile?.preferredModel,
      });

      const saved = await saveJobMatchRecord(user.uid, {
        resumeId: activeResume.id,
        resumeFileName: activeResume.fileName,
        jobTitle: jobTitle.trim(),
        companyName: companyName.trim(),
        jobDescription: jobDescription.trim(),
        modelUsed: response.modelUsed,
        result: response.result,
      });

      await refreshWorkspace();
      setSelectedJobMatchId(saved.id);
      setJobTitle('');
      setCompanyName('');
      setJobDescription('');
      addToast({
        tone: 'success',
        title: 'Job comparison saved',
        detail: `${saved.result.compatibilityScore}% compatibility for ${saved.jobTitle}.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Job matching failed.');
    } finally {
      setRunning(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto">
        <Briefcase className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Upload a resume before comparing jobs
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Upload and verify your PDF or DOCX resume first, then paste any real job description to evaluate compatibility.
        </p>
        <button
          type="button"
          onClick={() => navigate('upload')}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white"
        >
          <UploadCloud className="w-4 h-4" />
          Upload Resume
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Input Form */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Compare Resume Against a Job Description
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Paste a real job posting to evaluate explicit matches, AI-inferred matches, missing skills, qualifications, and resume edits.
        </p>

        {errorMsg && (
          <div className="mt-4 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{errorMsg}</p>
          </div>
        )}

        <form onSubmit={(e) => void handleCompare(e)} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="jm-resume" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Resume to Evaluate
              </label>
              <select
                id="jm-resume"
                value={activeResume?.id || ''}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fileName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="jm-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Job Title *
              </label>
              <input
                id="jm-title"
                type="text"
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Senior Full-Stack Engineer"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="jm-company" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Company Name
              </label>
              <input
                id="jm-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Stripe"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="jm-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Job Description *
            </label>
            <textarea
              id="jm-desc"
              rows={6}
              required
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the complete responsibilities, requirements, and preferred qualifications from the job posting..."
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {running ? 'Comparing with Gemini...' : 'Analyze Job Compatibility'}
            </button>
          </div>
        </form>
      </section>

      {/* Saved Comparison Selector & Results */}
      {jobMatches.length > 0 && activeMatch && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Comparison Results ({jobMatches.length} saved)
            </h3>
            <select
              value={activeMatch.id}
              onChange={(e) => setSelectedJobMatchId(e.target.value)}
              className="px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-[#111B2E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              {jobMatches.map((jm) => (
                <option key={jm.id} value={jm.id}>
                  {jm.jobTitle}
                  {jm.companyName ? ` @ ${jm.companyName}` : ''} — {jm.result.compatibilityScore}% ({formatFirestoreDate(jm.createdAt)})
                </option>
              ))}
            </select>
          </div>

          {/* Score Banner */}
          <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeMatch.resumeFileName} · {formatFirestoreDate(activeMatch.createdAt)} · {activeMatch.modelUsed}
              </p>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white">
                {activeMatch.jobTitle}
                {activeMatch.companyName ? ` — ${activeMatch.companyName}` : ''}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeMatch.result.executiveSummary}
              </p>
            </div>

            <div className="shrink-0 text-left md:text-right">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Compatibility Score
              </p>
              <p className="text-4xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-1">
                {activeMatch.result.compatibilityScore}%
              </p>
              <div className="mt-2 w-40 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden md:ml-auto">
                <div
                  className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, activeMatch.result.compatibilityScore))}%` }}
                />
              </div>
            </div>
          </section>

          {/* Explicit vs Inferred Matching Skills */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h4 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Matching Skills — Explicitly Found in Resume ({activeMatch.result.matchingExplicitSkills.length})
              </h4>
              <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {activeMatch.result.matchingExplicitSkills.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No direct explicit skill matches found.</p>
                ) : (
                  activeMatch.result.matchingExplicitSkills.map((s, idx) => (
                    <div key={idx} className="py-2.5">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{s.skill}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{s.evidence}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h4 className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                Matching Skills — Inferred by AI ({activeMatch.result.matchingInferredSkills.length})
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Implied by project or job context, not named verbatim on your resume
              </p>
              <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {activeMatch.result.matchingInferredSkills.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No additional inferred skill matches.</p>
                ) : (
                  activeMatch.result.matchingInferredSkills.map((s, idx) => (
                    <div key={idx} className="py-2.5">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{s.skill}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{s.evidence}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Partially Matching & Missing Skills */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h4 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                Partially Matching Skills ({activeMatch.result.partiallyMatchingSkills.length})
              </h4>
              <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {activeMatch.result.partiallyMatchingSkills.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No partial skill matches identified.</p>
                ) : (
                  activeMatch.result.partiallyMatchingSkills.map((p, idx) => (
                    <div key={idx} className="py-3 space-y-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{p.skill}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Resume evidence: {p.resumeEvidence}
                      </p>
                      <p className="text-xs text-amber-700 dark:text-amber-300">{p.gapExplanation}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h4 className="text-sm font-semibold text-red-700 dark:text-red-400">
                Missing Skills ({activeMatch.result.missingSkills.length})
              </h4>
              <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {activeMatch.result.missingSkills.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No missing skills identified.</p>
                ) : (
                  activeMatch.result.missingSkills.map((m, idx) => (
                    <div key={idx} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{m.skill}</p>
                        <span className="text-[11px] font-medium uppercase text-red-600 dark:text-red-400">
                          {m.importance}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{m.explanation}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Relevant Experience & Missing Qualifications */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Relevant Experience Highlights
              </h4>
              {activeMatch.result.relevantExperience.map((item, idx) => (
                <div key={idx} className="pb-2.5 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{item.explanation}</p>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Missing Qualifications
              </h4>
              {activeMatch.result.missingQualifications.length === 0 ? (
                <p className="text-xs text-slate-500">No major missing qualifications flagged.</p>
              ) : (
                activeMatch.result.missingQualifications.map((item, idx) => (
                  <div key={idx} className="pb-2.5 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{item.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{item.explanation}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Recommended Projects, Learning & Resume Tailoring */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recommended Practical Projects (To Build)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Suggested portfolio additions to close this role&apos;s skill gaps
                </p>
              </div>
              {activeMatch.result.recommendedProjects.map((proj, idx) => (
                <div key={idx} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{proj.title}</p>
                    <span className="text-xs text-slate-500 font-mono">{proj.estimatedEffort}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{proj.description}</p>
                  {proj.skillsTargeted.length > 0 && (
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                      Targets: {proj.skillsTargeted.join(' · ')}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Learning &amp; Resume Tailoring Suggestions
              </h4>
              <div className="space-y-3">
                {activeMatch.result.learningRecommendations.map((lr, idx) => (
                  <div key={`lr-${idx}`} className="pb-3 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{lr.topic}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{lr.reason}</p>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">Next step: {lr.suggestedAction}</p>
                  </div>
                ))}
                {activeMatch.result.resumeImprovementSuggestions.map((s, idx) => (
                  <div key={`imp-${idx}`} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      {s.priority} · {s.category}
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">{s.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{s.actionStep}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
