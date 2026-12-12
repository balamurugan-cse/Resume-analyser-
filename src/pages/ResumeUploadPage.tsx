import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Save,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { ExtractedResumeData, ResumeDocument } from '../types/resume.ts';
import { useApp } from '../context/AppContext.tsx';
import { extractResumeFile, type ExtractResumeResponse } from '../lib/apiClient.ts';
import {
  deleteResumeRecord,
  formatFirestoreDate,
  generateSafeDocId,
  saveResumeRecord,
  updateResumeExtractedData,
  uploadResumeToStorage,
} from '../lib/firestoreService.ts';

const MAX_BYTES = 5 * 1024 * 1024;

function parseCommaList(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

export function ResumeUploadPage() {
  const {
    user,
    profile,
    configStatus,
    resumes,
    refreshWorkspace,
    setSelectedResumeId,
    navigate,
    addToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<'idle' | 'extracting' | 'verifying' | 'saving'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [extraction, setExtraction] = useState<ExtractResumeResponse | null>(null);
  const [draft, setDraft] = useState<ExtractedResumeData | null>(null);
  const [techSkillsText, setTechSkillsText] = useState('');
  const [softSkillsText, setSoftSkillsText] = useState('');
  const [certsText, setCertsText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [editingResumeId, setEditingResumeId] = useState<string | null>(null);

  const validateAndExtract = async (file: File) => {
    setErrorMsg(null);
    setEditingResumeId(null);

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.docx')) {
      setErrorMsg('Only .pdf and .docx resume files are supported.');
      return;
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      setErrorMsg('File must be between 1 byte and 5 MB.');
      return;
    }

    setSelectedFile(file);
    setPhase('extracting');

    try {
      const res = await extractResumeFile(file, profile?.preferredModel);
      setExtraction(res);
      setDraft(res.extractedData);
      setTechSkillsText(res.extractedData.technicalSkills.join(', '));
      setSoftSkillsText(res.extractedData.softSkills.join(', '));
      setCertsText(res.extractedData.certifications.join(', '));
      setPhase('verifying');
      addToast({
        tone: 'info',
        title: 'Resume text extracted',
        detail: 'Verify the detected details below before saving to your cloud workspace.',
      });
    } catch (err) {
      setPhase('idle');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extract resume text.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void validateAndExtract(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void validateAndExtract(file);
    }
  };

  const handleSaveVerifiedResume = async (proceedToAnalysis: boolean) => {
    if (!user || !draft) return;
    setErrorMsg(null);
    setPhase('saving');

    const verifiedData: ExtractedResumeData = {
      ...draft,
      technicalSkills: parseCommaList(techSkillsText),
      softSkills: parseCommaList(softSkillsText),
      certifications: parseCommaList(certsText),
    };

    try {
      if (editingResumeId) {
        await updateResumeExtractedData(user.uid, editingResumeId, verifiedData, true);
        await refreshWorkspace();
        setSelectedResumeId(editingResumeId);
        addToast({ tone: 'success', title: 'Verified resume details updated' });
        setPhase('idle');
        setDraft(null);
        setExtraction(null);
        setEditingResumeId(null);
        if (proceedToAnalysis) navigate('analysis');
        return;
      }

      if (!selectedFile || !extraction) {
        throw new Error('Original resume file is missing. Please re-select the file.');
      }

      const resumeId = generateSafeDocId('res');
      let storagePath = 'firestore-only/verified-record';
      let downloadUrl = '';
      let archivedRawFile = false;

      // Archive raw file in Firebase Storage when the bucket is provisioned; otherwise save verified record directly to Firestore
      if (configStatus?.storageConfigured) {
        try {
          const uploaded = await uploadResumeToStorage(user.uid, resumeId, selectedFile);
          storagePath = uploaded.storagePath;
          downloadUrl = uploaded.downloadUrl;
          archivedRawFile = true;
        } catch (storageErr) {
          const sMsg = storageErr instanceof Error ? storageErr.message : '';
          if (!sMsg.includes('FIREBASE_STORAGE_UNAVAILABLE')) {
            throw storageErr;
          }
        }
      }

      // Save verified structured data and extracted text in Firestore
      await saveResumeRecord(user.uid, resumeId, {
        fileName: extraction.fileName,
        mimeType: extraction.mimeType,
        fileSize: extraction.fileSize,
        storagePath,
        downloadUrl,
        rawText: extraction.rawText,
        extractedData: verifiedData,
        verifiedByUser: true,
      });

      await refreshWorkspace();
      setSelectedResumeId(resumeId);
      addToast({
        tone: 'success',
        title: archivedRawFile ? 'Resume archived & verified' : 'Verified resume saved',
        detail: archivedRawFile
          ? 'Raw document archived in Firebase Storage and verified details saved to Firestore.'
          : 'Extracted resume text and verified details saved privately to Cloud Firestore.',
      });

      setPhase('idle');
      setSelectedFile(null);
      setExtraction(null);
      setDraft(null);

      if (proceedToAnalysis) {
        navigate('analysis');
      }
    } catch (err) {
      setPhase('verifying');
      const msg = err instanceof Error ? err.message : 'Failed to save verified resume.';
      setErrorMsg(msg);
    }
  };

  const handleLoadExistingForEdit = (resume: ResumeDocument) => {
    setErrorMsg(null);
    setEditingResumeId(resume.id);
    setSelectedFile(null);
    setExtraction({
      fileName: resume.fileName,
      mimeType: resume.mimeType,
      fileSize: resume.fileSize,
      detectedType: resume.fileName.toLowerCase().endsWith('.pdf') ? 'pdf' : 'docx',
      rawText: resume.rawText,
      extractedData: resume.extractedData,
      extractionMethod: 'gemini-structured',
    });
    setDraft(resume.extractedData);
    setTechSkillsText(resume.extractedData.technicalSkills.join(', '));
    setSoftSkillsText(resume.extractedData.softSkills.join(', '));
    setCertsText(resume.extractedData.certifications.join(', '));
    setPhase('verifying');
  };

  const handleDeleteResume = async (resume: ResumeDocument) => {
    if (!user) return;
    try {
      await deleteResumeRecord(user.uid, resume);
      await refreshWorkspace();
      addToast({ tone: 'info', title: `Deleted ${resume.fileName}` });
    } catch (err) {
      addToast({
        tone: 'error',
        title: 'Failed to delete resume',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Upload Dropzone */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Upload PDF or DOCX Resume
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Files are validated by signature and size (max 5 MB), parsed verbatim on the server, saved privately to your cloud workspace, and presented below for your verification before AI analysis.
          </p>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`mt-6 border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
              : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-600 bg-slate-50/60 dark:bg-slate-900/30'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileChange}
            className="hidden"
          />

          {phase === 'extracting' ? (
            <div className="flex flex-col items-center py-4">
              <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin mb-3" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Extracting text and detecting fields from {selectedFile?.name}...
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Parsing document verbatim without fabricating missing fields.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
                <UploadCloud className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Drag and drop your resume here, or browse files
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Supported formats: PDF (.pdf) · Microsoft Word (.docx) · Maximum 5 MB
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 px-5 py-2.5 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                Select Resume File
              </button>
            </div>
          )}
        </div>

        {errorMsg && !(draft && extraction) && (
          <div className="mt-5 p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-medium">{errorMsg}</p>
          </div>
        )}
      </section>

      {/* Extraction Verification Workspace */}
      {draft && extraction && (
        <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                Step 2 · Human Verification
              </p>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                Verify Extracted Information — {extraction.fileName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Blank fields indicate information was not found in your document. Review or correct any field before saving.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
              <span>{extraction.detectedType.toUpperCase()}</span>
              <span>·</span>
              <span>{(extraction.fileSize / 1024).toFixed(1)} KB</span>
              {extraction.pageCount ? (
                <>
                  <span>·</span>
                  <span>{extraction.pageCount} pg</span>
                </>
              ) : null}
            </div>
          </div>

          {extraction.extractionWarning && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-200">
              {extraction.extractionWarning}
            </div>
          )}

          {/* Contact & Metadata Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                value={draft.fullName}
                onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                placeholder="Not detected in document"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="text"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="Not detected in document"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="Not detected in document"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Location
              </label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                placeholder="Not detected in document"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Experience Duration (only when supported by dates in resume)
              </label>
              <input
                type="text"
                value={draft.experienceDuration}
                onChange={(e) => setDraft({ ...draft, experienceDuration: e.target.value })}
                placeholder="Not explicitly supported by dates in document"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Skills & Certifications Inputs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Technical Skills (comma-separated)
              </label>
              <textarea
                rows={3}
                value={techSkillsText}
                onChange={(e) => setTechSkillsText(e.target.value)}
                placeholder="No technical skills detected"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Soft Skills (comma-separated)
              </label>
              <textarea
                rows={3}
                value={softSkillsText}
                onChange={(e) => setSoftSkillsText(e.target.value)}
                placeholder="No soft skills explicitly listed"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Certifications (comma-separated)
            </label>
            <input
              type="text"
              value={certsText}
              onChange={(e) => setCertsText(e.target.value)}
              placeholder="No certifications found in document"
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Detected Structured Sections Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Work Experience ({draft.workExperience.length}) &amp; Internships ({draft.internships.length})
              </h4>
              {draft.workExperience.length === 0 && draft.internships.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No work experience or internships detected in this file.
                </p>
              ) : (
                <div className="space-y-3">
                  {[...draft.workExperience, ...draft.internships].map((exp, idx) => (
                    <div
                      key={`${exp.company}-${idx}`}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {exp.role || 'Role'} · {exp.company || 'Organization'}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {[exp.duration, exp.location].filter(Boolean).join(' · ') || 'No dates listed'}
                      </p>
                      {exp.highlights.length > 0 && (
                        <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300 list-disc list-inside">
                          {exp.highlights.slice(0, 3).map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                  Education ({draft.education.length})
                </h4>
                {draft.education.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No education entries detected in this file.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {draft.education.map((ed, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {[ed.degree, ed.fieldOfStudy].filter(Boolean).join(' in ') || 'Education'}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {[ed.institution, ed.duration, ed.gpa ? `GPA: ${ed.gpa}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                  Projects ({draft.projects.length})
                </h4>
                {draft.projects.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No projects detected in this file.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {draft.projects.map((p, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <p className="font-semibold text-slate-900 dark:text-white">{p.name}</p>
                        {p.technologies.length > 0 && (
                          <p className="text-blue-600 dark:text-blue-400 mt-0.5">
                            {p.technologies.join(' · ')}
                          </p>
                        )}
                        {p.description && (
                          <p className="text-slate-600 dark:text-slate-300 mt-1">{p.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Verbatim Raw Text Toggle */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setShowRawText((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              {showRawText ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showRawText ? 'Hide Verbatim Extracted Text' : 'Inspect Verbatim Extracted Text'}
            </button>
            {showRawText && (
              <pre className="mt-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-64 overflow-y-auto">
                {extraction.rawText}
              </pre>
            )}
          </div>

          {errorMsg && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="font-medium">{errorMsg}</p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setExtraction(null);
                setSelectedFile(null);
                setEditingResumeId(null);
                setPhase('idle');
              }}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={phase === 'saving'}
                onClick={() => void handleSaveVerifiedResume(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {phase === 'saving' ? 'Saving...' : 'Confirm & Save'}
              </button>
              <button
                type="button"
                disabled={phase === 'saving'}
                onClick={() => void handleSaveVerifiedResume(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
              >
                {phase === 'saving' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {phase === 'saving' ? 'Uploading & Saving...' : 'Confirm, Save & Analyze'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Existing Uploaded Resumes */}
      <section className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Your Saved Resumes ({resumes.length})
          </h3>
        </div>

        {resumes.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Uploaded resumes will appear here after verification and Firebase Storage archiving.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {resumes.map((r) => (
              <div
                key={r.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {r.fileName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {r.extractedData.fullName || 'Unnamed candidate'} ·{' '}
                      {r.extractedData.technicalSkills.length} technical skills ·{' '}
                      {(r.fileSize / 1024).toFixed(1)} KB · Uploaded {formatFirestoreDate(r.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLoadExistingForEdit(r)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Edit Fields
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedResumeId(r.id);
                      navigate('analysis');
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    Analyze
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteResume(r)}
                    aria-label={`Delete ${r.fileName}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
