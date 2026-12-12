import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckSquare,
  Compass,
  FolderGit2,
  Loader2,
  MessageSquareText,
  Sparkles,
  Square,
  UploadCloud,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { generateCareerRoadmap } from '../lib/apiClient.ts';
import {
  formatFirestoreDate,
  saveRoadmapRecord,
  updateRoadmapMilestones,
} from '../lib/firestoreService.ts';

export function CareerRoadmapPage() {
  const {
    user,
    profile,
    resumes,
    jobMatches,
    roadmaps,
    selectedResumeId,
    setSelectedResumeId,
    refreshWorkspace,
    navigate,
    addToast,
  } = useApp();

  const [selectedMatchId, setSelectedMatchId] = useState('');
  const [targetRole, setTargetRole] = useState(profile?.targetRole || '');
  const [activeRoadmapId, setActiveRoadmapId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savingMilestoneId, setSavingMilestoneId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || resumes[0] || null,
    [resumes, selectedResumeId],
  );

  const activeRoadmap = useMemo(() => {
    if (activeRoadmapId) {
      const found = roadmaps.find((r) => r.id === activeRoadmapId);
      if (found) return found;
    }
    return roadmaps[0] || null;
  }, [roadmaps, activeRoadmapId]);

  const handleGenerate = async () => {
    if (!user || !activeResume) return;
    setErrorMsg(null);
    setGenerating(true);

    const linkedMatch = jobMatches.find((jm) => jm.id === selectedMatchId);
    const resolvedTargetRole =
      targetRole.trim() || linkedMatch?.jobTitle || 'Career Advancement Roadmap';

    try {
      const response = await generateCareerRoadmap({
        extractedData: activeResume.extractedData,
        rawText: activeResume.rawText,
        targetRole: resolvedTargetRole,
        jobMatchContext: linkedMatch
          ? {
              jobTitle: linkedMatch.jobTitle,
              companyName: linkedMatch.companyName,
              jobDescription: linkedMatch.jobDescription,
              missingSkills: linkedMatch.result.missingSkills.map((m) => m.skill),
            }
          : undefined,
        model: profile?.preferredModel,
      });

      const saved = await saveRoadmapRecord(user.uid, {
        resumeId: activeResume.id,
        resumeFileName: activeResume.fileName,
        jobMatchId: linkedMatch?.id,
        targetRole: resolvedTargetRole,
        modelUsed: response.modelUsed,
        result: response.result,
      });

      await refreshWorkspace();
      setActiveRoadmapId(saved.id);
      addToast({
        tone: 'success',
        title: 'Career roadmap generated',
        detail: `Saved ${saved.result.milestones.length} actionable milestones to Firestore.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate career roadmap.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleMilestone = async (milestoneId: string) => {
    if (!user || !activeRoadmap) return;
    setSavingMilestoneId(milestoneId);
    try {
      const updatedMilestones = activeRoadmap.result.milestones.map((m) =>
        m.id === milestoneId ? { ...m, completed: !m.completed } : m,
      );
      const updatedResult = {
        ...activeRoadmap.result,
        milestones: updatedMilestones,
      };
      await updateRoadmapMilestones(user.uid, activeRoadmap.id, updatedResult);
      await refreshWorkspace();
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Failed to update milestone progress',
        detail: err instanceof Error ? err.message : 'Please retry.',
      });
    } finally {
      setSavingMilestoneId(null);
    }
  };

  if (resumes.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-xl mx-auto">
        <Compass className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Upload a resume to build your career roadmap
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Career recommendations are grounded strictly in your actual uploaded resume and optional target job descriptions.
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

  const completedCount = activeRoadmap
    ? activeRoadmap.result.milestones.filter((m) => m.completed).length
    : 0;
  const totalCount = activeRoadmap ? activeRoadmap.result.milestones.length : 0;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Generator Controls */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Generate Personalized Career Roadmap
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Built strictly from your verified resume and optional saved job comparison. Never fabricates completed projects or certifications.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{errorMsg}</p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="rm-resume" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Resume
            </label>
            <select
              id="rm-resume"
              value={activeResume?.id || ''}
              onChange={(e) => setSelectedResumeId(e.target.value)}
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
            <label htmlFor="rm-job" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Optional Saved Job Comparison
            </label>
            <select
              id="rm-job"
              value={selectedMatchId}
              onChange={(e) => setSelectedMatchId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              <option value="">General progression from resume</option>
              {jobMatches.map((jm) => (
                <option key={jm.id} value={jm.id}>
                  {jm.jobTitle}
                  {jm.companyName ? ` @ ${jm.companyName}` : ''} ({jm.result.compatibilityScore}%)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rm-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Target Role Title
            </label>
            <input
              id="rm-role"
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Senior Cloud Architect"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          {roadmaps.length > 0 ? (
            <select
              value={activeRoadmap?.id || ''}
              onChange={(e) => setActiveRoadmapId(e.target.value)}
              className="px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              {roadmaps.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  Saved: {rm.targetRole} ({formatFirestoreDate(rm.createdAt)})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              No saved roadmaps yet
            </span>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {generating ? 'Building Roadmap...' : 'Generate Career Roadmap'}
          </button>
        </div>
      </section>

      {activeRoadmap && (
        <>
          {/* Progress Header & Checkable Milestones */}
          <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="max-w-2xl">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeRoadmap.resumeFileName} · {activeRoadmap.modelUsed} · Updated{' '}
                  {formatFirestoreDate(activeRoadmap.updatedAt)}
                </p>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {activeRoadmap.targetRole}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {activeRoadmap.result.targetRoleSummary}
                </p>
              </div>
              <div className="shrink-0 md:text-right">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Roadmap Completion
                </p>
                <p className="text-3xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-0.5">
                  {progressPct}%
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {completedCount} of {totalCount} milestones
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {activeRoadmap.result.milestones.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={savingMilestoneId === m.id}
                  onClick={() => void handleToggleMilestone(m.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                    m.completed
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                      : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600'
                  }`}
                >
                  <span className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400">
                    {m.completed ? (
                      <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-blue-700 dark:text-blue-400">{m.phase}</span>
                      <span className="font-mono tabular-nums">
                        {m.timeframe} · {m.category}
                      </span>
                    </div>
                    <p
                      className={`text-sm font-semibold mt-1 ${
                        m.completed
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {m.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {m.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Skills to Learn & Recommended Practical Projects */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Skills to Learn
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeRoadmap.result.skillsToLearn.map((item, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.topic}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{item.reason}</p>
                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-1">
                      Action: {item.suggestedAction}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderGit2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Recommended Practical Projects (To Build)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Proposed hands-on builds to demonstrate missing capabilities
                </p>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeRoadmap.result.recommendedProjects.map((proj, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{proj.title}</p>
                      <span className="text-xs font-mono text-slate-500">{proj.estimatedEffort}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{proj.description}</p>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                      Skills: {proj.skillsTargeted.join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Certifications & Interview Prep */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Certification Recommendations (To Pursue)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Industry-recognized credentials relevant to your target role
                </p>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeRoadmap.result.certificationRecommendations.map((c, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                      <span className="text-xs uppercase font-medium text-slate-500">{c.difficulty}</span>
                    </div>
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">{c.provider}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{c.relevance}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Interview Preparation Topics
              </h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeRoadmap.result.interviewPreparationTopics.map((t, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.topic}</p>
                      <span className="text-xs uppercase text-slate-500">{t.category}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{t.whyItMatters}</p>
                    <p className="text-xs text-blue-700 dark:text-blue-400 italic">
                      Practice prompt: &ldquo;{t.practicePrompt}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
