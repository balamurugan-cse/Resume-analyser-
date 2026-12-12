import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  Info,
  Loader2,
  Play,
  UploadCloud,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SectionAssessment } from '../types/resume.ts';
import { useApp } from '../context/AppContext.tsx';
import { runResumeAnalysis } from '../lib/apiClient.ts';
import { formatFirestoreDate, saveAnalysisRecord } from '../lib/firestoreService.ts';

function SectionCard({ title, section }: { title: string; section: SectionAssessment }) {
  return (
    <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
        <span className="font-mono text-sm font-bold tabular-nums text-blue-600 dark:text-blue-400">
          {section.score}/100
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
          style={{ width: `${Math.min(100, Math.max(0, section.score))}%` }}
        />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{section.summary}</p>

      {section.findings.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            Key Observations
          </p>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
            {section.findings.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {section.recommendations.length > 0 && (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            Recommendations
          </p>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
            {section.recommendations.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ResumeAnalysisPage() {
  const {
    user,
    profile,
    resumes,
    analyses,
    selectedResumeId,
    setSelectedResumeId,
    selectedAnalysisId,
    setSelectedAnalysisId,
    refreshWorkspace,
    navigate,
    addToast,
  } = useApp();

  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId],
  );

  const activeAnalysis = useMemo(() => {
    if (selectedAnalysisId) {
      const found = analyses.find((a) => a.id === selectedAnalysisId);
      if (found) return found;
    }
    if (activeResume) {
      const byResume = analyses.find((a) => a.resumeId === activeResume.id);
      if (byResume) return byResume;
    }
    return analyses[0] || null;
  }, [analyses, selectedAnalysisId, activeResume]);

  const handleRunAnalysis = async () => {
    if (!user || !activeResume) return;
    setErrorMsg(null);
    setRunning(true);

    try {
      const response = await runResumeAnalysis({
        extractedData: activeResume.extractedData,
        rawText: activeResume.rawText,
        model: profile?.preferredModel,
      });

      const saved = await saveAnalysisRecord(user.uid, {
        resumeId: activeResume.id,
        resumeFileName: activeResume.fileName,
        modelUsed: response.modelUsed,
        result: response.result,
      });

      await refreshWorkspace();
      setSelectedAnalysisId(saved.id);
      addToast({
        tone: 'success',
        title: 'AI Resume Analysis Complete',
        detail: `Evaluated ${activeResume.fileName} using ${response.modelUsed}.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run Gemini resume analysis.');
    } finally {
      setRunning(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto">
        <FileSearch className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Upload a resume to run AI analysis
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Once you upload and verify a PDF or DOCX resume, ResumeIQ will analyze every section with Google Gemini.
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

  const sectionChartData = activeAnalysis
    ? [
        { section: 'Technical', score: activeAnalysis.result.technicalSkillAnalysis.score },
        { section: 'Soft Skills', score: activeAnalysis.result.softSkillAnalysis.score },
        { section: 'Education', score: activeAnalysis.result.educationAnalysis.score },
        { section: 'Experience', score: activeAnalysis.result.workExperienceAnalysis.score },
        { section: 'Projects', score: activeAnalysis.result.projectAnalysis.score },
        { section: 'Certs', score: activeAnalysis.result.certificationAnalysis.score },
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* Control Bar */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          <div>
            <label htmlFor="select-resume-analysis" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Select Uploaded Resume
            </label>
            <select
              id="select-resume-analysis"
              value={activeResume?.id || ''}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedResumeId(nextId);
                const matchingAnalysis = analyses.find((a) => a.resumeId === nextId);
                setSelectedAnalysisId(matchingAnalysis?.id || '');
              }}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fileName} ({formatFirestoreDate(r.createdAt)})
                </option>
              ))}
            </select>
          </div>

          {analyses.length > 0 && (
            <div>
              <label htmlFor="select-analysis-history" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Saved Analysis History ({analyses.length})
              </label>
              <select
                id="select-analysis-history"
                value={activeAnalysis?.id || ''}
                onChange={(e) => setSelectedAnalysisId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {analyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.resumeFileName} — {a.result.overallQualityScore}/100 ({formatFirestoreDate(a.createdAt)})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!activeResume}
            onClick={() => navigate('improve')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            Improve Resume &amp; PDF
          </button>
          <button
            type="button"
            disabled={running || !activeResume}
            onClick={() => void handleRunAnalysis()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Running Gemini Analysis...' : 'Run AI Resume Analysis'}
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}

      {!activeAnalysis ? (
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Ready to analyze {activeResume?.fileName}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 max-w-lg mx-auto">
            Click <strong>Run AI Resume Analysis</strong> above to evaluate quality, section strength, explicit vs. inferred skills, and ATS readability with Google Gemini.
          </p>
        </div>
      ) : (
        <>
          {/* Summary Scores & ATS Disclaimer */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Overall Resume Quality
                  </p>
                  <p className="mt-1 text-4xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                    {activeAnalysis.result.overallQualityScore}
                    <span className="text-base font-normal text-slate-400">/100</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    ATS Readability Est.
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {activeAnalysis.result.atsReadabilityScore}
                    <span className="text-sm font-normal text-slate-400">/100</span>
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeAnalysis.result.overallAssessment}
              </p>

              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    ATS Readability Assessment
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {activeAnalysis.result.atsReadabilityAssessment}
                  </p>
                  <p className="mt-1.5 text-slate-500 dark:text-slate-400 italic">
                    {activeAnalysis.result.atsDisclaimer}
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Model: {activeAnalysis.modelUsed} · Analyzed {formatFirestoreDate(activeAnalysis.createdAt)}
              </p>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                Section-by-Section Quality Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                Rubric evaluation across all six resume pillars (0–100 scale)
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sectionChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} vertical={false} />
                    <XAxis dataKey="section" tick={{ fontSize: 12, fill: '#64748B' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1324',
                        border: '1px solid #1E293B',
                        borderRadius: '8px',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="score" name="Section Score" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Explicit vs Inferred Skills */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Explicitly Found Skills ({activeAnalysis.result.explicitSkills.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
                Directly stated in your resume with supporting text evidence
              </p>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto pr-1">
                {activeAnalysis.result.explicitSkills.map((item, idx) => (
                  <div key={idx} className="py-2.5">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{item.skill}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.evidence}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                AI-Inferred Skills ({activeAnalysis.result.inferredSkills.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
                Capabilities implied by your projects or roles — consider adding explicitly where accurate
              </p>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto pr-1">
                {activeAnalysis.result.inferredSkills.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                    No additional skills inferred beyond explicit resume statements.
                  </p>
                ) : (
                  activeAnalysis.result.inferredSkills.map((item, idx) => (
                    <div key={idx} className="py-2.5">
                      <p className="text-sm font-medium text-blue-700 dark:text-blue-400">{item.skill}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.evidence}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* 6 Section Assessments */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <SectionCard title="Technical Skill Analysis" section={activeAnalysis.result.technicalSkillAnalysis} />
            <SectionCard title="Soft Skill Analysis" section={activeAnalysis.result.softSkillAnalysis} />
            <SectionCard title="Work Experience Analysis" section={activeAnalysis.result.workExperienceAnalysis} />
            <SectionCard title="Project Analysis" section={activeAnalysis.result.projectAnalysis} />
            <SectionCard title="Education Analysis" section={activeAnalysis.result.educationAnalysis} />
            <SectionCard title="Certification Analysis" section={activeAnalysis.result.certificationAnalysis} />
          </section>

          {/* Strengths & Weaknesses */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Resume Strengths
              </h3>
              <div className="space-y-4">
                {activeAnalysis.result.strengths.map((s, i) => (
                  <div key={i} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{s.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {s.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-red-700 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Resume Weaknesses
              </h3>
              <div className="space-y-4">
                {activeAnalysis.result.weaknesses.map((w, i) => (
                  <div key={i} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{w.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {w.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Prioritized Improvement Suggestions */}
          <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Actionable Improvement Suggestions
              </h3>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {activeAnalysis.result.improvementSuggestions.map((item, idx) => (
                <div key={idx} className="p-6 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span
                      className={`font-semibold uppercase tracking-wide ${
                        item.priority === 'high'
                          ? 'text-red-600 dark:text-red-400'
                          : item.priority === 'medium'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.priority} priority
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{item.category}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.explanation}
                  </p>
                  <p className="text-xs font-medium text-blue-700 dark:text-blue-400 pt-1">
                    Recommended Action: {item.actionStep}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
