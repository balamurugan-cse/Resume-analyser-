export type SupportedGeminiModel =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-3.5-flash-lite';

export interface ExtractedEducation {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  duration: string;
  gpa: string;
}

export interface ExtractedExperience {
  company: string;
  role: string;
  duration: string;
  location: string;
  highlights: string[];
}

export interface ExtractedProject {
  name: string;
  role: string;
  technologies: string[];
  description: string;
}

export interface ExtractedResumeData {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
  summary: string;
  experienceDuration: string;
  technicalSkills: string[];
  softSkills: string[];
  education: ExtractedEducation[];
  workExperience: ExtractedExperience[];
  internships: ExtractedExperience[];
  projects: ExtractedProject[];
  certifications: string[];
}

export interface ResumeDocument {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  downloadUrl: string;
  rawText: string;
  extractedData: ExtractedResumeData;
  verifiedByUser: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SkillEvidence {
  skill: string;
  evidence: string;
}

export interface SectionAssessment {
  score: number;
  summary: string;
  findings: string[];
  recommendations: string[];
}

export interface DetailedPoint {
  title: string;
  explanation: string;
}

export interface ImprovementSuggestion {
  priority: 'high' | 'medium' | 'low';
  category: string;
  title: string;
  explanation: string;
  actionStep: string;
}

export interface ResumeAnalysisResult {
  overallQualityScore: number;
  overallAssessment: string;
  atsReadabilityScore: number;
  atsReadabilityAssessment: string;
  atsDisclaimer: string;
  technicalSkillAnalysis: SectionAssessment;
  softSkillAnalysis: SectionAssessment;
  educationAnalysis: SectionAssessment;
  workExperienceAnalysis: SectionAssessment;
  projectAnalysis: SectionAssessment;
  certificationAnalysis: SectionAssessment;
  explicitSkills: SkillEvidence[];
  inferredSkills: SkillEvidence[];
  strengths: DetailedPoint[];
  weaknesses: DetailedPoint[];
  improvementSuggestions: ImprovementSuggestion[];
}

export interface ResumeAnalysisDocument {
  id: string;
  userId: string;
  resumeId: string;
  resumeFileName: string;
  modelUsed: string;
  result: ResumeAnalysisResult;
  createdAt?: unknown;
}

export interface PartialSkillMatch {
  skill: string;
  resumeEvidence: string;
  gapExplanation: string;
}

export interface MissingSkillItem {
  skill: string;
  importance: 'critical' | 'recommended' | 'nice-to-have';
  explanation: string;
}

export interface RecommendedProject {
  title: string;
  description: string;
  skillsTargeted: string[];
  estimatedEffort: string;
}

export interface LearningRecommendation {
  topic: string;
  reason: string;
  suggestedAction: string;
}

export interface JobMatchResult {
  compatibilityScore: number;
  executiveSummary: string;
  matchingExplicitSkills: SkillEvidence[];
  matchingInferredSkills: SkillEvidence[];
  partiallyMatchingSkills: PartialSkillMatch[];
  missingSkills: MissingSkillItem[];
  relevantExperience: DetailedPoint[];
  missingQualifications: DetailedPoint[];
  recommendedProjects: RecommendedProject[];
  learningRecommendations: LearningRecommendation[];
  resumeImprovementSuggestions: ImprovementSuggestion[];
}

export interface JobMatchDocument {
  id: string;
  userId: string;
  resumeId: string;
  resumeFileName: string;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  modelUsed: string;
  result: JobMatchResult;
  createdAt?: unknown;
}

export interface SkillGapDomainMetric {
  domain: string;
  explicitCount: number;
  inferredCount: number;
  missingCount: number;
  readinessScore: number;
}

export interface SkillGapPriorityItem {
  skill: string;
  priority: 'high' | 'medium' | 'low';
  category: string;
  provenanceStatus: 'missing' | 'inferred-only' | 'partial';
  rationale: string;
  actionableStep: string;
}

export interface SkillGapResult {
  summary: string;
  explicitSkillsCount: number;
  inferredSkillsCount: number;
  missingSkillsCount: number;
  domainMetrics: SkillGapDomainMetric[];
  prioritizedGaps: SkillGapPriorityItem[];
}

export interface RecommendedCertification {
  name: string;
  provider: string;
  relevance: string;
  difficulty: 'foundational' | 'associate' | 'professional';
}

export interface InterviewTopic {
  topic: string;
  category: 'technical' | 'behavioral' | 'system-design' | 'domain';
  whyItMatters: string;
  practicePrompt: string;
}

export interface RoadmapMilestone {
  id: string;
  phase: string;
  title: string;
  description: string;
  timeframe: string;
  category: string;
  completed: boolean;
}

export interface CareerRoadmapResult {
  targetRoleSummary: string;
  skillsToLearn: LearningRecommendation[];
  recommendedProjects: RecommendedProject[];
  certificationRecommendations: RecommendedCertification[];
  interviewPreparationTopics: InterviewTopic[];
  milestones: RoadmapMilestone[];
}

export interface CareerRoadmapDocument {
  id: string;
  userId: string;
  resumeId: string;
  resumeFileName: string;
  jobMatchId?: string;
  targetRole: string;
  modelUsed: string;
  result: CareerRoadmapResult;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumeChangeEntry {
  section: string;
  originalText: string;
  improvedText: string;
  reason: string;
}

export interface ImprovedResumeResult {
  headline: string;
  professionalSummary: string;
  skillCategories: {
    category: string;
    skills: string[];
  }[];
  improvedResume: ExtractedResumeData;
  changeLog: ResumeChangeEntry[];
  preservedFactsNotice: string;
  optimizationHighlights: string[];
}

export interface ReportRecord {
  id: string;
  userId: string;
  resumeId: string;
  analysisId: string;
  jobMatchId?: string;
  roadmapId?: string;
  title: string;
  deliveryType: 'pdf-download' | 'email-report' | 'email-job-match' | 'email-confirmation';
  recipientEmail?: string;
  deliveryStatus: 'generated' | 'sent' | 'failed';
  messageId?: string;
  errorMessage?: string;
  createdAt?: unknown;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  preferredModel: SupportedGeminiModel;
  themePreference: 'light' | 'dark';
  targetRole: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SystemConfigStatus {
  geminiConfigured: boolean;
  defaultModel: SupportedGeminiModel;
  availableModels: {
    id: SupportedGeminiModel;
    label: string;
    description: string;
    requiresPaidKey: boolean;
  }[];
  smtpConfigured: boolean;
  smtpVerified: boolean;
  smtpStatusMessage: string;
  smtpMissingVars: string[];
  firebaseProjectId: string;
  storageBucket: string;
  storageConfigured: boolean;
}
