import type {
  CareerRoadmapDocument,
  CareerRoadmapResult,
  ExtractedResumeData,
  ImprovedResumeResult,
  JobMatchDocument,
  JobMatchResult,
  ResumeAnalysisDocument,
  ResumeAnalysisResult,
  ResumeDocument,
  SkillGapResult,
  SupportedGeminiModel,
  SystemConfigStatus,
} from '../types/resume.ts';
import { auth } from './firebase.ts';

export class ApiClientError extends Error {
  status: number;
  code: string;
  missingVars?: string[];

  constructor(message: string, status: number, code = 'API_ERROR', missingVars?: string[]) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.missingVars = missingVars;
  }
}

async function getBearerHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiClientError('You must be signed in to perform this action.', 401, 'AUTH_REQUIRED');
  }
  const token = await user.getIdToken(forceRefresh);
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : { error: await res.text().catch(() => 'Unexpected server response') };

  if (!res.ok || data?.__streamError) {
    throw new ApiClientError(
      data?.error || `Request failed with status ${data?.status || res.status}`,
      typeof data?.status === 'number' ? data.status : res.status,
      data?.code || 'API_ERROR',
      Array.isArray(data?.missingVars) ? data.missingVars : undefined,
    );
  }
  return data as T;
}

async function safeFetch(
  url: string,
  initFactory: (forceRefreshToken: boolean) => Promise<RequestInit>,
  authenticated = true,
): Promise<Response> {
  let lastNetworkError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const init = await initFactory(attempt > 0);
      const res = await fetch(url, {
        credentials: 'same-origin',
        ...init,
      });

      // Retry once with a freshly minted Firebase ID token if token was stale
      if (authenticated && res.status === 401 && attempt === 0) {
        continue;
      }
      return res;
    } catch (err) {
      lastNetworkError = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
    }
  }

  const rawMsg = lastNetworkError instanceof Error ? lastNetworkError.message : '';
  throw new ApiClientError(
    rawMsg.toLowerCase().includes('fetch') || !rawMsg
      ? `Unable to reach the ResumeIQ backend (${url}). The request may have timed out or the server is restarting — please try again.`
      : rawMsg,
    0,
    'NETWORK_ERROR',
  );
}

export async function fetchConfigStatus(): Promise<SystemConfigStatus> {
  const res = await safeFetch('/api/config/status', async () => ({ method: 'GET' }), false);
  return parseJsonResponse<SystemConfigStatus>(res);
}

export async function verifyBackendAuth(): Promise<{
  authenticated: boolean;
  user: { uid: string; email: string; emailVerified: boolean; name: string };
  configStatus: SystemConfigStatus;
}> {
  const res = await safeFetch('/api/auth/verify', async (force) => ({
    method: 'POST',
    headers: await getBearerHeaders(force),
  }));
  return parseJsonResponse(res);
}

export interface ExtractResumeResponse {
  fileName: string;
  mimeType: string;
  fileSize: number;
  detectedType: 'pdf' | 'docx';
  pageCount?: number;
  rawText: string;
  extractedData: ExtractedResumeData;
  extractionMethod: 'gemini-structured' | 'deterministic-only';
  modelUsed?: string;
  extractionWarning?: string;
}

export async function extractResumeFile(
  file: File,
  model?: SupportedGeminiModel,
): Promise<ExtractResumeResponse> {
  const res = await safeFetch('/api/resumes/extract', async (force) => {
    const headers = await getBearerHeaders(force);
    const formData = new FormData();
    formData.append('resume', file);
    if (model) {
      formData.append('model', model);
    }
    return {
      method: 'POST',
      headers,
      body: formData,
    };
  });
  return parseJsonResponse<ExtractResumeResponse>(res);
}

export async function runResumeAnalysis(params: {
  extractedData: ExtractedResumeData;
  rawText: string;
  model?: SupportedGeminiModel;
}): Promise<{ modelUsed: string; result: ResumeAnalysisResult; analyzedAt: string }> {
  const res = await safeFetch('/api/analysis/resume', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });
  return parseJsonResponse(res);
}

export async function runJobMatch(params: {
  extractedData: ExtractedResumeData;
  rawText: string;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  model?: SupportedGeminiModel;
}): Promise<{ modelUsed: string; result: JobMatchResult; analyzedAt: string }> {
  const res = await safeFetch('/api/analysis/job-match', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });
  return parseJsonResponse(res);
}

export async function runSkillGapAnalysis(params: {
  extractedData: ExtractedResumeData;
  rawText: string;
  targetRole: string;
  jobMatchSummaries: {
    jobTitle: string;
    companyName: string;
    missingSkills: string[];
    partialSkills: string[];
  }[];
  model?: SupportedGeminiModel;
}): Promise<{ modelUsed: string; result: SkillGapResult; analyzedAt: string }> {
  const res = await safeFetch('/api/analysis/skill-gap', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });
  return parseJsonResponse(res);
}

export async function generateCareerRoadmap(params: {
  extractedData: ExtractedResumeData;
  rawText: string;
  targetRole: string;
  jobMatchContext?: {
    jobTitle: string;
    companyName: string;
    jobDescription: string;
    missingSkills: string[];
  };
  model?: SupportedGeminiModel;
}): Promise<{ modelUsed: string; result: CareerRoadmapResult; generatedAt: string }> {
  const res = await safeFetch('/api/analysis/career-roadmap', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });
  return parseJsonResponse(res);
}

export async function downloadPdfReport(params: {
  reportTitle: string;
  resume: Pick<ResumeDocument, 'fileName' | 'extractedData'>;
  analysis?: Pick<ResumeAnalysisDocument, 'modelUsed' | 'result'>;
  jobMatch?: Pick<JobMatchDocument, 'jobTitle' | 'companyName' | 'result'>;
  roadmap?: Pick<CareerRoadmapDocument, 'targetRole' | 'result'>;
}): Promise<{ blob: Blob; fileName: string }> {
  const res = await safeFetch('/api/reports/pdf', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });

  if (!res.ok) {
    await parseJsonResponse(res);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  return {
    blob,
    fileName: match?.[1] || 'ResumeIQ-Report.pdf',
  };
}

export async function optimizeResume(params: {
  extractedData: ExtractedResumeData;
  rawText: string;
  analysisResult?: ResumeAnalysisResult;
  jobMatchContext?: {
    jobTitle: string;
    companyName: string;
    missingSkills: string[];
    resumeSuggestions: string[];
  };
  model?: SupportedGeminiModel;
}): Promise<{ modelUsed: string; result: ImprovedResumeResult; generatedAt: string }> {
  const res = await safeFetch('/api/resumes/optimize', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });
  return parseJsonResponse(res);
}

export async function downloadImprovedResumePdf(params: {
  improvedResult: ImprovedResumeResult;
  originalFileName?: string;
}): Promise<{ blob: Blob; fileName: string }> {
  const res = await safeFetch('/api/reports/improved-resume-pdf', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });

  if (!res.ok) {
    await parseJsonResponse(res);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  return {
    blob,
    fileName: match?.[1] || 'Improved-Resume.pdf',
  };
}

export async function verifySmtpConnection(): Promise<{
  connected: boolean;
  host: string;
  port: number;
  secure: boolean;
}> {
  const res = await safeFetch('/api/email/verify-smtp', async (force) => ({
    method: 'POST',
    headers: await getBearerHeaders(force),
  }));
  return parseJsonResponse(res);
}

export async function sendReportEmail(params: {
  confirmedByUser: boolean;
  emailType: 'analysis-report' | 'job-match' | 'confirmation' | 'improved-resume';
  includePdfAttachment?: boolean;
  reportTitle?: string;
  resume?: Pick<ResumeDocument, 'fileName' | 'extractedData'>;
  analysis?: Pick<ResumeAnalysisDocument, 'modelUsed' | 'result'>;
  jobMatch?: Pick<JobMatchDocument, 'jobTitle' | 'companyName' | 'result'>;
  roadmap?: Pick<CareerRoadmapDocument, 'targetRole' | 'result'>;
  improvedResumeResult?: ImprovedResumeResult;
}): Promise<{
  success: boolean;
  recipientEmail: string;
  attachedPdf: boolean;
  messageId: string;
  accepted: string[];
  rejected: string[];
  sentAt: string;
}> {
  const res = await safeFetch('/api/email/send-report', async (force) => {
    const headers = await getBearerHeaders(force);
    return {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    };
  });
  return parseJsonResponse(res);
}
