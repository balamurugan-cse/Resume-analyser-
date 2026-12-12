import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CareerRoadmapResult,
  ExtractedResumeData,
  ImprovedResumeResult,
  JobMatchResult,
  ResumeAnalysisResult,
  SkillGapResult,
  SupportedGeminiModel,
} from '../src/types/resume.ts';
import { isGeminiConfigured, resolveGeminiModel } from './config.ts';

export class GeminiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable AI resume analysis.',
      503,
      'GEMINI_NOT_CONFIGURED',
    );
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callGeminiJson<T>(
  modelInput: string | undefined,
  systemInstruction: string,
  contents: string,
  responseSchema: Record<string, unknown>,
  preferFast = false,
): Promise<{ data: T; modelUsed: SupportedGeminiModel }> {
  const ai = getGeminiClient();
  const model = resolveGeminiModel(modelInput);
  let lastError: unknown;

  const isGemini4 = model === 'gemini-4-hydrogen' || model === 'gemini-4-neon';
  const thinkingConfig = isGemini4
    ? {
        thinkingLevel:
          preferFast || model === 'gemini-4-hydrogen'
            ? ThinkingLevel.LOW
            : ThinkingLevel.MEDIUM,
      }
    : undefined;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      });

      const text = (response.text || '').trim();
      if (!text) {
        throw new GeminiServiceError(
          'Gemini returned an empty response. Please try again.',
          502,
          'GEMINI_EMPTY_RESPONSE',
        );
      }

      const parsed = JSON.parse(text) as T;
      return { data: parsed, modelUsed: model };
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);

      if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
        throw new GeminiServiceError(
          'Gemini API key was rejected or lacks permission for this model. Check your GEMINI_API_KEY in Settings > Secrets (or switch to Gemini 4 Hydrogen if using a free-tier key).',
          403,
          'GEMINI_AUTH_ERROR',
        );
      }
      if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
          continue;
        }
        throw new GeminiServiceError(
          `Gemini rate limit or quota reached for ${model}. Wait a moment, switch to Gemini 4 Hydrogen, or attach a billing-enabled API key in Settings > Secrets.`,
          429,
          'GEMINI_QUOTA_EXCEEDED',
        );
      }
      if (errMsg.includes('NOT_FOUND') || errMsg.includes('404')) {
        throw new GeminiServiceError(
          `Requested Gemini model (${model}) is unavailable for your API key. Try switching to Gemini 4 Hydrogen in Settings.`,
          400,
          'GEMINI_MODEL_UNAVAILABLE',
        );
      }
      if (err instanceof GeminiServiceError) {
        throw err;
      }

      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
        continue;
      }
    }
  }

  throw new GeminiServiceError(
    lastError instanceof Error ? lastError.message : 'Failed to communicate with Gemini API.',
    502,
    'GEMINI_UPSTREAM_ERROR',
  );
}

const EXTRACTED_RESUME_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    fullName: { type: Type.STRING, description: 'Candidate full name explicitly written in resume, or empty string if absent.' },
    email: { type: Type.STRING, description: 'Email explicitly written in resume, or empty string.' },
    phone: { type: Type.STRING, description: 'Phone number explicitly written in resume, or empty string.' },
    location: { type: Type.STRING, description: 'City/state/country explicitly written in resume, or empty string.' },
    links: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Explicit portfolio, GitHub, or LinkedIn URLs.' },
    summary: { type: Type.STRING, description: 'Professional summary explicitly present in resume, or empty string.' },
    experienceDuration: { type: Type.STRING, description: 'Total experience duration supported strictly by explicit dates in the resume (e.g. "3 years 4 months"), or empty string if dates are missing.' },
    technicalSkills: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Technical skills explicitly written in the resume.' },
    softSkills: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Soft skills explicitly written in the resume.' },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          institution: { type: Type.STRING },
          degree: { type: Type.STRING },
          fieldOfStudy: { type: Type.STRING },
          duration: { type: Type.STRING },
          gpa: { type: Type.STRING },
        },
        required: ['institution', 'degree', 'fieldOfStudy', 'duration', 'gpa'],
      },
    },
    workExperience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          company: { type: Type.STRING },
          role: { type: Type.STRING },
          duration: { type: Type.STRING },
          location: { type: Type.STRING },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['company', 'role', 'duration', 'location', 'highlights'],
      },
    },
    internships: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          company: { type: Type.STRING },
          role: { type: Type.STRING },
          duration: { type: Type.STRING },
          location: { type: Type.STRING },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['company', 'role', 'duration', 'location', 'highlights'],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          role: { type: Type.STRING },
          technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
          description: { type: Type.STRING },
        },
        required: ['name', 'role', 'technologies', 'description'],
      },
    },
    certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'fullName',
    'email',
    'phone',
    'location',
    'links',
    'summary',
    'experienceDuration',
    'technicalSkills',
    'softSkills',
    'education',
    'workExperience',
    'internships',
    'projects',
    'certifications',
  ],
};

export async function extractStructuredResumeWithGemini(
  rawText: string,
  _requestedModel?: string,
): Promise<{ data: Partial<ExtractedResumeData>; modelUsed: SupportedGeminiModel }> {
  const systemInstruction = `You are a precision resume parser. Extract ONLY facts explicitly written in the resume text below.
CRITICAL RULES:
- NEVER fabricate, guess, or invent missing information (names, emails, dates, skills, companies, certifications, GPAs, or durations).
- If a field is missing from the resume text, return "" for strings or [] for arrays.
- Separate internships from full-time/part-time workExperience when clearly labeled as Intern/Internship.
- Compute experienceDuration ONLY when explicit start/end dates exist in the resume; otherwise return "".`;

  // Use the fast low-latency Gemini model for verbatim field extraction so file uploads return in ~1-2s
  return callGeminiJson<Partial<ExtractedResumeData>>(
    'gemini-3.5-flash-lite',
    systemInstruction,
    `Extract structured data verbatim from this resume text:\n\n"""\n${rawText}\n"""`,
    EXTRACTED_RESUME_SCHEMA,
    true,
  );
}

const SECTION_ASSESSMENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    score: { type: Type.INTEGER, description: '0 to 100 rubric score.' },
    summary: { type: Type.STRING, description: 'Clear 2-3 sentence assessment.' },
    findings: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Concrete observations grounded in the resume text.' },
    recommendations: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Actionable suggestions with explanation.' },
  },
  required: ['score', 'summary', 'findings', 'recommendations'],
};

const SKILL_EVIDENCE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    skill: { type: Type.STRING },
    evidence: { type: Type.STRING, description: 'Exact phrase or context from the resume supporting this skill.' },
  },
  required: ['skill', 'evidence'],
};

const DETAILED_POINT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    explanation: { type: Type.STRING },
  },
  required: ['title', 'explanation'],
};

const IMPROVEMENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
    category: { type: Type.STRING },
    title: { type: Type.STRING },
    explanation: { type: Type.STRING },
    actionStep: { type: Type.STRING },
  },
  required: ['priority', 'category', 'title', 'explanation', 'actionStep'],
};

const RESUME_ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    overallQualityScore: { type: Type.INTEGER },
    overallAssessment: { type: Type.STRING },
    atsReadabilityScore: { type: Type.INTEGER },
    atsReadabilityAssessment: { type: Type.STRING },
    atsDisclaimer: { type: Type.STRING },
    technicalSkillAnalysis: SECTION_ASSESSMENT_SCHEMA,
    softSkillAnalysis: SECTION_ASSESSMENT_SCHEMA,
    educationAnalysis: SECTION_ASSESSMENT_SCHEMA,
    workExperienceAnalysis: SECTION_ASSESSMENT_SCHEMA,
    projectAnalysis: SECTION_ASSESSMENT_SCHEMA,
    certificationAnalysis: SECTION_ASSESSMENT_SCHEMA,
    explicitSkills: { type: Type.ARRAY, items: SKILL_EVIDENCE_SCHEMA },
    inferredSkills: { type: Type.ARRAY, items: SKILL_EVIDENCE_SCHEMA },
    strengths: { type: Type.ARRAY, items: DETAILED_POINT_SCHEMA },
    weaknesses: { type: Type.ARRAY, items: DETAILED_POINT_SCHEMA },
    improvementSuggestions: { type: Type.ARRAY, items: IMPROVEMENT_SCHEMA },
  },
  required: [
    'overallQualityScore',
    'overallAssessment',
    'atsReadabilityScore',
    'atsReadabilityAssessment',
    'atsDisclaimer',
    'technicalSkillAnalysis',
    'softSkillAnalysis',
    'educationAnalysis',
    'workExperienceAnalysis',
    'projectAnalysis',
    'certificationAnalysis',
    'explicitSkills',
    'inferredSkills',
    'strengths',
    'weaknesses',
    'improvementSuggestions',
  ],
};

export async function analyzeResumeWithGemini(
  extractedData: ExtractedResumeData,
  rawText: string,
  model?: string,
): Promise<{ data: ResumeAnalysisResult; modelUsed: SupportedGeminiModel }> {
  const systemInstruction = `You are a senior technical recruiter and career coach performing a thorough, honest resume audit.
CRITICAL RULES:
- Base EVERY observation strictly on the uploaded resume text and verified structured data. Never fabricate experience, certifications, projects, or metrics.
- Distinguish clearly between explicitSkills (explicitly written in the resume, citing exact evidence) and inferredSkills (capabilities implied by projects/roles, explaining why inferred).
- For atsReadabilityScore and atsReadabilityAssessment, evaluate structure, clarity, section headings, keyword density, and parsability as an AI readability heuristic.
- In atsDisclaimer, explicitly state that this is an AI-generated readability estimate and NOT an actual employer Applicant Tracking System (ATS) score.
- Give clear explanations for every strength, weakness, and improvement suggestion. Keep scores strictly between 0 and 100.`;

  const prompt = `Analyze this candidate's verified resume thoroughly.\n\nVerified Structured Data:\n${JSON.stringify(
    extractedData,
    null,
    2,
  )}\n\nFull Extracted Resume Text:\n"""\n${rawText.slice(0, 30000)}\n"""`;

  const result = await callGeminiJson<ResumeAnalysisResult>(
    model,
    systemInstruction,
    prompt,
    RESUME_ANALYSIS_SCHEMA,
  );

  // Enforce explicit non-employer ATS disclaimer
  if (!result.data.atsDisclaimer || !result.data.atsDisclaimer.toLowerCase().includes('not')) {
    result.data.atsDisclaimer =
      'This ATS readability metric is an AI-generated structural assessment based on formatting clarity and keyword visibility. It is not an official employer ATS score.';
  }

  return result;
}

const JOB_MATCH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    compatibilityScore: { type: Type.INTEGER },
    executiveSummary: { type: Type.STRING },
    matchingExplicitSkills: { type: Type.ARRAY, items: SKILL_EVIDENCE_SCHEMA },
    matchingInferredSkills: { type: Type.ARRAY, items: SKILL_EVIDENCE_SCHEMA },
    partiallyMatchingSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          resumeEvidence: { type: Type.STRING },
          gapExplanation: { type: Type.STRING },
        },
        required: ['skill', 'resumeEvidence', 'gapExplanation'],
      },
    },
    missingSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          importance: { type: Type.STRING, enum: ['critical', 'recommended', 'nice-to-have'] },
          explanation: { type: Type.STRING },
        },
        required: ['skill', 'importance', 'explanation'],
      },
    },
    relevantExperience: { type: Type.ARRAY, items: DETAILED_POINT_SCHEMA },
    missingQualifications: { type: Type.ARRAY, items: DETAILED_POINT_SCHEMA },
    recommendedProjects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          skillsTargeted: { type: Type.ARRAY, items: { type: Type.STRING } },
          estimatedEffort: { type: Type.STRING },
        },
        required: ['title', 'description', 'skillsTargeted', 'estimatedEffort'],
      },
    },
    learningRecommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          reason: { type: Type.STRING },
          suggestedAction: { type: Type.STRING },
        },
        required: ['topic', 'reason', 'suggestedAction'],
      },
    },
    resumeImprovementSuggestions: { type: Type.ARRAY, items: IMPROVEMENT_SCHEMA },
  },
  required: [
    'compatibilityScore',
    'executiveSummary',
    'matchingExplicitSkills',
    'matchingInferredSkills',
    'partiallyMatchingSkills',
    'missingSkills',
    'relevantExperience',
    'missingQualifications',
    'recommendedProjects',
    'learningRecommendations',
    'resumeImprovementSuggestions',
  ],
};

export async function compareJobDescriptionWithGemini(
  extractedData: ExtractedResumeData,
  rawText: string,
  jobTitle: string,
  companyName: string,
  jobDescription: string,
  model?: string,
): Promise<{ data: JobMatchResult; modelUsed: SupportedGeminiModel }> {
  const systemInstruction = `You are a senior hiring manager and career strategist evaluating resume-to-job alignment.
CRITICAL RULES:
- Compare the candidate's ACTUAL resume against the provided Job Description.
- Strictly separate matchingExplicitSkills (skills explicitly mentioned in the resume with verbatim evidence) from matchingInferredSkills (skills inferred from roles/projects, explaining the reasoning).
- Never claim the candidate possesses a certification, degree, tool, or completed project that is not in the resume.
- Every recommended project must be clearly framed as a future portfolio project to build, never as something the candidate has already completed.
- Provide clear explanations for every gap, qualification mismatch, and resume edit suggestion. Keep compatibilityScore between 0 and 100.`;

  const prompt = `Target Role: ${jobTitle}\nCompany: ${companyName || 'Not specified'}\n\nJob Description:\n"""\n${jobDescription.slice(
    0,
    20000,
  )}\n"""\n\nCandidate Verified Resume Data:\n${JSON.stringify(
    extractedData,
    null,
    2,
  )}\n\nCandidate Raw Resume Text:\n"""\n${rawText.slice(0, 25000)}\n"""`;

  return callGeminiJson<JobMatchResult>(model, systemInstruction, prompt, JOB_MATCH_SCHEMA);
}

const SKILL_GAP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    explicitSkillsCount: { type: Type.INTEGER },
    inferredSkillsCount: { type: Type.INTEGER },
    missingSkillsCount: { type: Type.INTEGER },
    domainMetrics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          domain: { type: Type.STRING },
          explicitCount: { type: Type.INTEGER },
          inferredCount: { type: Type.INTEGER },
          missingCount: { type: Type.INTEGER },
          readinessScore: { type: Type.INTEGER },
        },
        required: ['domain', 'explicitCount', 'inferredCount', 'missingCount', 'readinessScore'],
      },
    },
    prioritizedGaps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
          category: { type: Type.STRING },
          provenanceStatus: { type: Type.STRING, enum: ['missing', 'inferred-only', 'partial'] },
          rationale: { type: Type.STRING },
          actionableStep: { type: Type.STRING },
        },
        required: ['skill', 'priority', 'category', 'provenanceStatus', 'rationale', 'actionableStep'],
      },
    },
  },
  required: [
    'summary',
    'explicitSkillsCount',
    'inferredSkillsCount',
    'missingSkillsCount',
    'domainMetrics',
    'prioritizedGaps',
  ],
};

export async function analyzeSkillGapWithGemini(
  extractedData: ExtractedResumeData,
  rawText: string,
  targetRole: string,
  jobMatchSummaries: { jobTitle: string; companyName: string; missingSkills: string[]; partialSkills: string[] }[],
  model?: string,
): Promise<{ data: SkillGapResult; modelUsed: SupportedGeminiModel }> {
  const systemInstruction = `You are a technical competency analyst. Build an honest, structured skill gap matrix based strictly on the candidate's actual resume and saved job comparisons.
- Distinguish explicitly stated resume skills vs. AI-inferred skills vs. missing skills.
- Group competency readiness into 4-6 realistic domains relevant to the candidate's field.
- Never invent credentials or skills not supported by the resume.`;

  const prompt = `Target Focus Role: ${targetRole || 'Derived from resume & saved job matches'}\n\nSaved Job Comparisons Context:\n${JSON.stringify(
    jobMatchSummaries,
    null,
    2,
  )}\n\nCandidate Verified Resume Data:\n${JSON.stringify(
    extractedData,
    null,
    2,
  )}\n\nResume Text Excerpt:\n"""\n${rawText.slice(0, 20000)}\n"""`;

  return callGeminiJson<SkillGapResult>(model, systemInstruction, prompt, SKILL_GAP_SCHEMA);
}

const CAREER_ROADMAP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    targetRoleSummary: { type: Type.STRING },
    skillsToLearn: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          reason: { type: Type.STRING },
          suggestedAction: { type: Type.STRING },
        },
        required: ['topic', 'reason', 'suggestedAction'],
      },
    },
    recommendedProjects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          skillsTargeted: { type: Type.ARRAY, items: { type: Type.STRING } },
          estimatedEffort: { type: Type.STRING },
        },
        required: ['title', 'description', 'skillsTargeted', 'estimatedEffort'],
      },
    },
    certificationRecommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          provider: { type: Type.STRING },
          relevance: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['foundational', 'associate', 'professional'] },
        },
        required: ['name', 'provider', 'relevance', 'difficulty'],
      },
    },
    interviewPreparationTopics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          category: { type: Type.STRING, enum: ['technical', 'behavioral', 'system-design', 'domain'] },
          whyItMatters: { type: Type.STRING },
          practicePrompt: { type: Type.STRING },
        },
        required: ['topic', 'category', 'whyItMatters', 'practicePrompt'],
      },
    },
    milestones: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          phase: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          timeframe: { type: Type.STRING },
          category: { type: Type.STRING },
        },
        required: ['id', 'phase', 'title', 'description', 'timeframe', 'category'],
      },
    },
  },
  required: [
    'targetRoleSummary',
    'skillsToLearn',
    'recommendedProjects',
    'certificationRecommendations',
    'interviewPreparationTopics',
    'milestones',
  ],
};

export async function generateCareerRoadmapWithGemini(
  extractedData: ExtractedResumeData,
  rawText: string,
  targetRole: string,
  jobMatchContext?: {
    jobTitle: string;
    companyName: string;
    jobDescription: string;
    missingSkills: string[];
  },
  model?: string,
): Promise<{ data: CareerRoadmapResult; modelUsed: SupportedGeminiModel }> {
  const systemInstruction = `You are a principal career mentor crafting an actionable, personalized career improvement roadmap.
CRITICAL RULES:
- Ground all recommendations strictly in the candidate's ACTUAL uploaded resume and optional target job description.
- NEVER invent completed projects, credentials, or certifications the user has not earned.
- Clearly recommend future certifications to pursue (real, industry-recognized credentials relevant to their gaps), practical portfolio projects to build, concrete skills to learn, and realistic interview prep prompts.
- Generate 6 to 10 ordered milestones across clear phases (e.g., "Weeks 1–2: Resume & Core Gaps", "Weeks 3–6: Portfolio & Applied Skills", "Weeks 7–10: Interview & Role Readiness") with unique short alphanumeric IDs like "m1", "m2".`;

  const prompt = `Target Career Direction: ${targetRole || jobMatchContext?.jobTitle || 'Next career progression based on resume'}\n\n${
    jobMatchContext
      ? `Selected Job Description Context:\nTitle: ${jobMatchContext.jobTitle}\nCompany: ${jobMatchContext.companyName}\nMissing Skills: ${jobMatchContext.missingSkills.join(', ')}\nJob Description Excerpt:\n${jobMatchContext.jobDescription.slice(0, 12000)}\n\n`
      : ''
  }Candidate Verified Resume Data:\n${JSON.stringify(
    extractedData,
    null,
    2,
  )}\n\nResume Text Excerpt:\n"""\n${rawText.slice(0, 20000)}\n"""`;

  const { data, modelUsed } = await callGeminiJson<CareerRoadmapResult>(
    model,
    systemInstruction,
    prompt,
    CAREER_ROADMAP_SCHEMA,
  );

  // Ensure every milestone starts as uncompleted with clean ID
  data.milestones = (data.milestones || []).map((m, idx) => ({
    ...m,
    id: (m.id || `m${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || `m${idx + 1}`,
    completed: false,
  }));

  return { data, modelUsed };
}

const IMPROVED_RESUME_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: {
      type: Type.STRING,
      description: 'Concise professional title/headline grounded strictly in the candidate actual roles and domain.',
    },
    professionalSummary: {
      type: Type.STRING,
      description: 'Polished 2-4 sentence executive professional summary grounded strictly in facts present in the resume.',
    },
    skillCategories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          skills: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['category', 'skills'],
      },
      description: 'Clean logical grouping of ONLY the skills already explicitly present in the resume.',
    },
    improvedWorkHighlights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER, description: '0-based index matching the original workExperience item.' },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['index', 'highlights'],
      },
    },
    improvedInternshipHighlights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER, description: '0-based index matching the original internships item.' },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['index', 'highlights'],
      },
    },
    improvedProjectDescriptions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER, description: '0-based index matching the original projects item.' },
          description: { type: Type.STRING },
        },
        required: ['index', 'description'],
      },
    },
    changeLog: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          section: { type: Type.STRING, description: 'Section name, e.g., Professional Summary, Work Experience — Acme Corp, Projects — Portfolio App, Skills Organization.' },
          originalText: { type: Type.STRING, description: 'Original wording from the resume (or "Not previously structured / missing summary" if summarizing existing experience).' },
          improvedText: { type: Type.STRING, description: 'Rewritten, polished ATS-ready wording.' },
          reason: { type: Type.STRING, description: 'Clear explanation of why this refinement improves impact, clarity, or ATS readability while preserving all original facts.' },
        },
        required: ['section', 'originalText', 'improvedText', 'reason'],
      },
      description: 'Detailed list of every meaningful wording/structure change made.',
    },
    optimizationHighlights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 6 concise high-level bullets summarizing the improvements applied.',
    },
    preservedFactsNotice: {
      type: Type.STRING,
      description: 'Short confirmation statement verifying that all personal info, companies, roles, dates, degrees, certifications, and metrics remain strictly authentic.',
    },
  },
  required: [
    'headline',
    'professionalSummary',
    'skillCategories',
    'improvedWorkHighlights',
    'improvedInternshipHighlights',
    'improvedProjectDescriptions',
    'changeLog',
    'optimizationHighlights',
    'preservedFactsNotice',
  ],
};

interface RawGeminiOptimizationPayload {
  headline: string;
  professionalSummary: string;
  skillCategories: { category: string; skills: string[] }[];
  improvedWorkHighlights: { index: number; highlights: string[] }[];
  improvedInternshipHighlights: { index: number; highlights: string[] }[];
  improvedProjectDescriptions: { index: number; description: string }[];
  changeLog: {
    section: string;
    originalText: string;
    improvedText: string;
    reason: string;
  }[];
  optimizationHighlights: string[];
  preservedFactsNotice: string;
}

export async function optimizeResumeWithGemini(
  extractedData: ExtractedResumeData,
  rawText: string,
  options?: {
    analysisResult?: ResumeAnalysisResult;
    jobMatchContext?: {
      jobTitle: string;
      companyName: string;
      missingSkills: string[];
      resumeSuggestions: string[];
    };
    model?: string;
  },
): Promise<{ data: ImprovedResumeResult; modelUsed: SupportedGeminiModel }> {
  const systemInstruction = `You are an elite executive resume editor and ATS optimization specialist.
Your task is to polish and upgrade the wording, action verbs, clarity, structure, and ATS readability of the candidate's ACTUAL resume WITHOUT altering, fabricating, or embellishing ANY factual detail.

ABSOLUTE NON-NEGOTIABLE FACT-PRESERVATION RULES:
1. NEVER change, invent, or alter:
   - Candidate name, email, phone, location, or links
   - Company names, job titles, employment dates/durations, or locations
   - Schools, degrees, fields of study, graduation dates, or GPAs
   - Project names, roles, or technologies actually used
   - Certifications or credentials
   - Numbers, percentages, or metrics (NEVER invent fake percentages like "improved by 35%" if not in the original resume!)
2. NEVER add skills the candidate does not already have in their resume. In skillCategories, group ONLY the exact skills already present in technicalSkills / softSkills / rawText.
3. DO upgrade:
   - Write a crisp, compelling professional headline and 2-4 sentence executive summary grounded strictly in their real background.
   - Rewrite weak, passive, or wordy workExperience / internship highlights into punchy, action-verb-led, ATS-friendly bullet points preserving every real fact.
   - Refine project descriptions for clarity, technical specificity (using only real technologies/facts from the resume), and impact.
   - Group existing skills into clean scannable categories (e.g., "Languages & Frameworks", "Cloud & Databases", "Tools & Methodologies", "Core Strengths").
4. In changeLog, document EVERY meaningful edit clearly (section, originalText, improvedText, reason) so the candidate can inspect every single change and confirm no real details were changed.`;

  const analysisContext = options?.analysisResult
    ? `\nExisting AI Analysis Weaknesses & Improvement Suggestions to Address (without fabricating facts):\nWeaknesses:\n${(options.analysisResult.weaknesses || [])
        .map((w) => `- ${w.title}: ${w.explanation}`)
        .join('\n')}\nSuggestions:\n${(options.analysisResult.improvementSuggestions || [])
        .map((s) => `- [${s.priority}] ${s.title}: ${s.actionStep}`)
        .join('\n')}\n`
    : '';

  const jobContext = options?.jobMatchContext
    ? `\nTarget Role Alignment Context (optimize phrasing/keywords ONLY where genuinely supported by the candidate's real resume — NEVER add missing skills they don't have):\nTarget Role: ${options.jobMatchContext.jobTitle}${options.jobMatchContext.companyName ? ` at ${options.jobMatchContext.companyName}` : ''}\nSuggestions:\n${options.jobMatchContext.resumeSuggestions
        .slice(0, 8)
        .map((s) => `- ${s}`)
        .join('\n')}\n`
    : '';

  const prompt = `Verified Candidate Resume Data (FACTUAL SOURCE OF TRUTH — DO NOT ALTER FACTS):\n${JSON.stringify(
    extractedData,
    null,
    2,
  )}\n${analysisContext}${jobContext}\nOriginal Verbatim Resume Text:\n"""\n${rawText.slice(0, 28000)}\n"""`;

  const { data: rawOut, modelUsed } = await callGeminiJson<RawGeminiOptimizationPayload>(
    options?.model,
    systemInstruction,
    prompt,
    IMPROVED_RESUME_SCHEMA,
  );

  // Programmatic Factual Lock: copy ALL factual fields verbatim from extractedData so no personal/employment/education detail can ever be altered
  const workHighlightsMap = new Map<number, string[]>();
  for (const item of rawOut.improvedWorkHighlights || []) {
    if (typeof item.index === 'number' && Array.isArray(item.highlights)) {
      const cleaned = item.highlights.map((h) => String(h || '').trim()).filter(Boolean);
      if (cleaned.length > 0) {
        workHighlightsMap.set(item.index, cleaned);
      }
    }
  }

  const internHighlightsMap = new Map<number, string[]>();
  for (const item of rawOut.improvedInternshipHighlights || []) {
    if (typeof item.index === 'number' && Array.isArray(item.highlights)) {
      const cleaned = item.highlights.map((h) => String(h || '').trim()).filter(Boolean);
      if (cleaned.length > 0) {
        internHighlightsMap.set(item.index, cleaned);
      }
    }
  }

  const projDescMap = new Map<number, string>();
  for (const item of rawOut.improvedProjectDescriptions || []) {
    if (typeof item.index === 'number' && typeof item.description === 'string' && item.description.trim()) {
      projDescMap.set(item.index, item.description.trim());
    }
  }

  // Only allow skills that exist in the candidate's verified resume (case-insensitive check)
  const allowedSkillsLower = new Set(
    [...extractedData.technicalSkills, ...extractedData.softSkills].map((s) => s.trim().toLowerCase()),
  );
  const rawLower = rawText.toLowerCase();

  const filteredCategories = (rawOut.skillCategories || [])
    .map((cat) => ({
      category: String(cat.category || '').trim(),
      skills: Array.from(
        new Set(
          (cat.skills || [])
            .map((s) => String(s || '').trim())
            .filter(
              (s) =>
                Boolean(s) &&
                (allowedSkillsLower.has(s.toLowerCase()) || rawLower.includes(s.toLowerCase())),
            ),
        ),
      ),
    }))
    .filter((cat) => cat.category && cat.skills.length > 0);

  const improvedSummary = (rawOut.professionalSummary || extractedData.summary || '').trim();

  const lockedImprovedResume: ExtractedResumeData = {
    fullName: extractedData.fullName,
    email: extractedData.email,
    phone: extractedData.phone,
    location: extractedData.location,
    links: [...extractedData.links],
    summary: improvedSummary,
    experienceDuration: extractedData.experienceDuration,
    technicalSkills: [...extractedData.technicalSkills],
    softSkills: [...extractedData.softSkills],
    education: extractedData.education.map((ed) => ({ ...ed })),
    workExperience: extractedData.workExperience.map((role, idx) => ({
      company: role.company,
      role: role.role,
      duration: role.duration,
      location: role.location,
      highlights: workHighlightsMap.get(idx) || [...role.highlights],
    })),
    internships: extractedData.internships.map((intern, idx) => ({
      company: intern.company,
      role: intern.role,
      duration: intern.duration,
      location: intern.location,
      highlights: internHighlightsMap.get(idx) || [...intern.highlights],
    })),
    projects: extractedData.projects.map((proj, idx) => ({
      name: proj.name,
      role: proj.role,
      technologies: [...proj.technologies],
      description: projDescMap.get(idx) || proj.description,
    })),
    certifications: [...extractedData.certifications],
  };

  const result: ImprovedResumeResult = {
    headline: (rawOut.headline || '').trim(),
    professionalSummary: improvedSummary,
    skillCategories:
      filteredCategories.length > 0
        ? filteredCategories
        : [
            ...(extractedData.technicalSkills.length > 0
              ? [{ category: 'Technical Skills', skills: [...extractedData.technicalSkills] }]
              : []),
            ...(extractedData.softSkills.length > 0
              ? [{ category: 'Core & Soft Skills', skills: [...extractedData.softSkills] }]
              : []),
          ],
    improvedResume: lockedImprovedResume,
    changeLog: (rawOut.changeLog || [])
      .filter((c) => c && (c.originalText || c.improvedText))
      .map((c) => ({
        section: String(c.section || 'General').trim(),
        originalText: String(c.originalText || '').trim(),
        improvedText: String(c.improvedText || '').trim(),
        reason: String(c.reason || '').trim(),
      })),
    preservedFactsNotice:
      (rawOut.preservedFactsNotice || '').trim() ||
      'All personal contact details, employers, job titles, dates, education records, project names, and certifications were programmatically locked and preserved unchanged.',
    optimizationHighlights: (rawOut.optimizationHighlights || [])
      .map((h) => String(h || '').trim())
      .filter(Boolean),
  };

  return { data: result, modelUsed };
}
