import { useMemo } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  FileText,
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
import { useApp } from '../context/AppContext.tsx';
import { formatFirestoreDate } from '../lib/firestoreService.ts';

export function DashboardPage() {
  const {
    navigate,
    workspaceLoading,
    workspaceError,
    resumes,
    analyses,
    jobMatches,
    roadmaps,
    setSelectedResumeId,
    setSelectedAnalysisId,
    setSelectedJobMatchId,
    refreshWorkspace,
  } = useApp();

  // Compute real career improvement progress across saved roadmaps
  const roadmapProgress = useMemo(() => {
    const allMilestones = roadmaps.flatMap((r) => r.result?.milestones || []);
    const completed = allMilestones.filter((m) => m.completed).length;
    const total = allMilestones.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { completed, total, pct };
  }, [roadmaps]);

  // Aggregate real extracted technical skills frequency across user's resumes
  const topSkills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of resumes) {
      for (const s of r.extractedData?.technicalSkills || []) {
        const key = s.trim();
        if (!key) continue;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([skill, count]) => ({ skill, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [resumes]);

  // Aggregate real missing skills across saved job comparisons
  const missingSkillsChart = useMemo(() => {
    const counts = new Map<string, number>();
    for (const jm of jobMatches) {
      for (const item of jm.result?.missingSkills || []) {
        const key = item.skill?.trim();
        if (!key) continue;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([skill, count]) => ({ skill: skill.slice(0, 22), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [jobMatches]);

  if (workspaceLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 animate-pulse" />
          <div className="h-72 rounded-xl bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (workspaceError) {
    return (
      <div className="bg-white dark:bg-[#111B2E] border border-red-200 dark:border-red-900/60 rounded-xl p-8 max-w-2xl">
        <h2 className="text-lg font-semibold text-red-700 dark:text-red-400">
          Unable to load workspace records
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 break-words">
          {workspaceError}
        </p>
        <button
          type="button"
          onClick={() => void refreshWorkspace()}
          className="mt-5 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const latestAnalysisScore = analyses[0]?.result?.overallQualityScore;

  return (
    <div className="space-y-8">
      {/* KPI Metric Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Resume Analyses
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {analyses.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {typeof latestAnalysisScore === 'number'
              ? `Latest quality score: ${latestAnalysisScore}/100`
              : 'No AI analyses run yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saved Job Comparisons
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {jobMatches.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {jobMatches[0]
              ? `Latest match: ${jobMatches[0].result.compatibilityScore}% (${jobMatches[0].jobTitle})`
              : 'Compare a resume to a target JD'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Uploaded Resumes
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {resumes.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {resumes.filter((r) => r.verifiedByUser).length} verified documents archived
          </p>
        </div>

        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Career Improvement Progress
          </p>
          <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
            {roadmapProgress.pct}%
          </p>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all"
              style={{ width: `${roadmapProgress.pct}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {roadmapProgress.completed} / {roadmapProgress.total} roadmap milestones
          </p>
        </div>
      </section>

      {/* Empty State Onboarding Banner if zero resumes uploaded */}
      {resumes.length === 0 && (
        <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Upload your first resume to populate your workspace
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              ResumeIQ never uses mock resumes or simulated data. Upload a real PDF or DOCX resume to verify extracted details, run Google Gemini analysis, and compare against real job descriptions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('upload')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <UploadCloud className="w-4 h-4" />
            Upload PDF or DOCX
          </button>
        </section>
      )}

      {/* Charts Row: Skills Overview & Missing Skills Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Verified Skills Overview */}
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Verified Skills Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Technical skills extracted across your uploaded resumes
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('skill-gap')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Skill Gap View
            </button>
          </div>

          {topSkills.length > 0 ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topSkills} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="skill"
                    width={110}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1324',
                      border: '1px solid #1E293B',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Resume Mentions" fill="#2563EB" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center text-center px-6">
              <FileText className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No verified skills extracted yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Upload and verify a resume to view your skill footprint.
              </p>
            </div>
          )}
        </div>

        {/* Missing Skills Overview */}
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Missing Skills Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Recurring gaps detected across your saved job comparisons
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('job-matching')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Compare a Role
            </button>
          </div>

          {missingSkillsChart.length > 0 ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={missingSkillsChart} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="skill"
                    width={120}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1324',
                      border: '1px solid #1E293B',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Missing in Jobs" fill="#DC2626" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center text-center px-6">
              <Briefcase className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No job comparisons saved yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Paste a real job description in Job Matching to see recurring skill gaps here.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Recent Analyses & Saved Job Comparisons */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Analysis History */}
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Analysis History
            </h2>
            <button
              type="button"
              onClick={() => navigate('analysis')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open Analysis
            </button>
          </div>
          {analyses.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {analyses.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedAnalysisId(item.id);
                    setSelectedResumeId(item.resumeId);
                    navigate('analysis');
                  }}
                  className="w-full px-6 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {item.resumeFileName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatFirestoreDate(item.createdAt)} · {item.modelUsed}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                      {item.result.overallQualityScore}/100
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      ATS Est. {item.result.atsReadabilityScore}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No resume analyses completed yet.
            </div>
          )}
        </div>

        {/* Saved Job Comparisons */}
        <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Saved Job Comparisons
            </h2>
            <button
              type="button"
              onClick={() => navigate('job-matching')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              New Comparison
            </button>
          </div>
          {jobMatches.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {jobMatches.slice(0, 5).map((match) => (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => {
                    setSelectedJobMatchId(match.id);
                    setSelectedResumeId(match.resumeId);
                    navigate('job-matching');
                  }}
                  className="w-full px-6 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {match.jobTitle}
                      {match.companyName ? ` · ${match.companyName}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {match.resumeFileName} · {formatFirestoreDate(match.createdAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {match.result.compatibilityScore}%
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {match.result.missingSkills.length} gaps
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No job description comparisons saved yet.
            </div>
          )}
        </div>
      </section>

      {/* Resume Upload History Table */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Resume Upload History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Private documents stored in Firebase Storage and indexed in Firestore
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('roadmap')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            Career Roadmap
          </button>
        </div>

        {resumes.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-3 px-6">Document</th>
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Skills Extracted</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {resumes.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3.5 px-6 font-medium text-slate-900 dark:text-white">
                      {r.fileName}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      {r.extractedData.fullName || 'Not specified'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {r.extractedData.technicalSkills.length} tech · {r.extractedData.softSkills.length} soft
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {r.verifiedByUser ? 'Verified' : 'Extracted'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatFirestoreDate(r.createdAt)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedResumeId(r.id);
                          navigate('analysis');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Analyze
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No uploaded resumes found in your account.
          </div>
        )}
      </section>
    </div>
  );
}
