import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Search,
  Sparkles,
  Target,
  UploadCloud,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SkillGapResult } from '../types/resume.ts';
import { useApp } from '../context/AppContext.tsx';
import { runSkillGapAnalysis } from '../lib/apiClient.ts';

export function SkillGapPage() {
  const {
    profile,
    resumes,
    analyses,
    jobMatches,
    selectedResumeId,
    setSelectedResumeId,
    navigate,
    addToast,
  } = useApp();

  const [targetRole, setTargetRole] = useState(profile?.targetRole || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<SkillGapResult | null>(null);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId],
  );

  const resumeAnalysis = useMemo(
    () => (activeResume ? analyses.find((a) => a.resumeId === activeResume.id) || null : null),
    [analyses, activeResume],
  );

  const relatedMatches = useMemo(
    () => (activeResume ? jobMatches.filter((jm) => jm.resumeId === activeResume.id) : []),
    [jobMatches, activeResume],
  );

  // Local aggregation from verified Firestore records
  const aggregatedGaps = useMemo(() => {
    const map = new Map<
      string,
      { skill: string; count: number; importance: string; explanation: string; jobs: string[] }
    >();
    const source = relatedMatches.length > 0 ? relatedMatches : jobMatches;
    for (const jm of source) {
      for (const m of jm.result.missingSkills || []) {
        const key = m.skill.toLowerCase().trim();
        if (!key) continue;
        const prev = map.get(key);
        if (prev) {
          prev.count += 1;
          prev.jobs.push(jm.jobTitle);
        } else {
          map.set(key, {
            skill: m.skill,
            count: 1,
            importance: m.importance,
            explanation: m.explanation,
            jobs: [jm.jobTitle],
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [relatedMatches, jobMatches]);

  const handleRunDiagnostic = async () => {
    if (!activeResume) return;
    setErrorMsg(null);
    setRunning(true);
    try {
      const sourceMatches = relatedMatches.length > 0 ? relatedMatches : jobMatches;
      const res = await runSkillGapAnalysis({
        extractedData: activeResume.extractedData,
        rawText: activeResume.rawText,
        targetRole: targetRole.trim(),
        jobMatchSummaries: sourceMatches.slice(0, 8).map((jm) => ({
          jobTitle: jm.jobTitle,
          companyName: jm.companyName,
          missingSkills: jm.result.missingSkills.map((s) => s.skill),
          partialSkills: jm.result.partiallyMatchingSkills.map((s) => s.skill),
        })),
        model: profile?.preferredModel,
      });
      setDiagnostic(res.result);
      addToast({
        tone: 'success',
        title: 'Skill gap diagnostic updated',
        detail: `Generated domain readiness matrix using ${res.modelUsed}.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run skill gap diagnostic.');
    } finally {
      setRunning(false);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto">
        <Target className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Upload a resume to inspect skill gaps
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Skill gap analysis compares your verified resume skills against target roles and saved job descriptions.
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

  const filteredGaps = (diagnostic?.prioritizedGaps || []).filter((item) => {
    const matchesPriority = priorityFilter === 'all' || item.priority === priorityFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.skill.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.rationale.toLowerCase().includes(q);
    return matchesPriority && matchesQuery;
  });

  const explicitCount =
    diagnostic?.explicitSkillsCount ??
    resumeAnalysis?.result.explicitSkills.length ??
    activeResume?.extractedData.technicalSkills.length ??
    0;
  const inferredCount =
    diagnostic?.inferredSkillsCount ?? resumeAnalysis?.result.inferredSkills.length ?? 0;
  const missingCount = diagnostic?.missingSkillsCount ?? aggregatedGaps.length;

  return (
    <div className="space-y-8">
      {/* Control Header */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          <div>
            <label htmlFor="sg-resume" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Resume Source
            </label>
            <select
              id="sg-resume"
              value={activeResume?.id || ''}
              onChange={(e) => {
                setSelectedResumeId(e.target.value);
                setDiagnostic(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fileName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sg-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Target Role Focus (optional)
            </label>
            <input
              id="sg-role"
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Staff Backend Engineer"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={() => void handleRunDiagnostic()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white whitespace-nowrap shrink-0"
        >
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {running ? 'Running Skill Diagnostic...' : 'Run AI Skill Gap Diagnostic'}
        </button>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{errorMsg}</p>
        </div>
      )}

      {/* Skill Provenance Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Explicitly Documented Skills
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {explicitCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Verified verbatim from your resume
          </p>
        </div>

        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            AI-Inferred Skills
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
            {inferredCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Implied by context; add explicitly if accurate
          </p>
        </div>

        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Identified Skill Gaps
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400">
            {missingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across {relatedMatches.length || jobMatches.length} saved job comparisons
          </p>
        </div>
      </section>

      {/* Deep Diagnostic Chart & Matrix */}
      {diagnostic && (
        <>
          <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Competency Coverage by Domain
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{diagnostic.summary}</p>
            </div>

            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={diagnostic.domainMetrics} margin={{ top: 10, right: 20, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} vertical={false} />
                  <XAxis dataKey="domain" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1324',
                      border: '1px solid #1E293B',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="explicitCount" name="Explicit" fill="#16A34A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="inferredCount" name="AI-Inferred" fill="#2563EB" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="missingCount" name="Missing" fill="#DC2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Filterable Gap Matrix */}
          <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Prioritized Skill Gap Matrix ({filteredGaps.length})
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter skills..."
                    className="pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
                  {(['all', 'high', 'medium', 'low'] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setPriorityFilter(level)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                        priorityFilter === level
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredGaps.map((gap, idx) => (
                <div key={idx} className="p-6 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{gap.skill}</p>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{gap.category}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {gap.provenanceStatus}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                      <span
                        className={`font-semibold uppercase ${
                          gap.priority === 'high'
                            ? 'text-red-600 dark:text-red-400'
                            : gap.priority === 'medium'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {gap.priority}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {gap.rationale}
                  </p>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400 pt-0.5">
                    Actionable step: {gap.actionableStep}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Recurring Missing Skills from Saved Job Comparisons */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Recurring Gaps Across Saved Job Comparisons
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated directly from your Firestore job comparison history
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('job-matching')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Compare Another Job
          </button>
        </div>

        {aggregatedGaps.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No missing skills recorded from job comparisons yet. Run a Job Match or click{' '}
            <strong>Run AI Skill Gap Diagnostic</strong> above.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {aggregatedGaps.map((item) => (
              <div key={item.skill} className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.skill}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{item.explanation}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Flagged in: {item.jobs.join(', ')}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0 text-xs font-mono tabular-nums">
                  <span className="font-semibold text-red-600 dark:text-red-400">
                    {item.count} {item.count === 1 ? 'role' : 'roles'}
                  </span>
                  <p className="text-slate-500 dark:text-slate-400 uppercase mt-0.5">{item.importance}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
