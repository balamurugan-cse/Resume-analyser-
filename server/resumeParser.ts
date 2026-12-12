import mammoth from 'mammoth';
import type { ExtractedResumeData } from '../src/types/resume.ts';

export const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
]);

export interface ParsedResumeFileResult {
  rawText: string;
  detectedType: 'pdf' | 'docx';
  baselineContact: {
    email: string;
    phone: string;
    links: string[];
  };
  pageCount?: number;
}

function getFileExtension(fileName: string): string {
  const lower = fileName.toLowerCase().trim();
  const lastDot = lower.lastIndexOf('.');
  return lastDot >= 0 ? lower.slice(lastDot) : '';
}

function hasPdfMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  // Some PDFs include a UTF-8 BOM or leading whitespace before %PDF-
  const headerWindow = buffer.subarray(0, Math.min(1024, buffer.length)).toString('ascii');
  return headerWindow.includes('%PDF-');
}

function hasZipMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  );
}

export function validateResumeFile(
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): 'pdf' | 'docx' {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_RESUME_FILE_BYTES) {
    throw new Error('File exceeds the 5 MB maximum size limit.');
  }

  const ext = getFileExtension(fileName);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported file type. Please upload a .pdf or .docx resume.');
  }

  const normalizedMime = (mimeType || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new Error(
      `Invalid file MIME type (${normalizedMime}). Only PDF and DOCX resumes are accepted.`,
    );
  }

  if (ext === '.pdf') {
    if (!hasPdfMagicBytes(buffer)) {
      throw new Error('File signature does not match a valid PDF document.');
    }
    return 'pdf';
  }

  if (!hasZipMagicBytes(buffer)) {
    throw new Error('File signature does not match a valid DOCX document.');
  }
  return 'docx';
}

function extractBaselineContact(rawText: string) {
  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}/,
  );
  const urlMatches = rawText.match(
    /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[a-zA-Z0-9_-]+|github\.com\/[a-zA-Z0-9_-]+|[a-zA-Z0-9-]+\.(?:dev|io|me|com|org)(?:\/[^\s,;)]*)?)/gi,
  );

  const uniqueLinks = Array.from(
    new Set(
      (urlMatches || [])
        .map((u) => u.trim())
        .filter((u) => !u.includes('@') && u.length <= 160),
    ),
  ).slice(0, 6);

  return {
    email: emailMatch ? emailMatch[0].trim() : '',
    phone: phoneMatch ? phoneMatch[0].trim() : '',
    links: uniqueLinks,
  };
}

export function normalizeExtractedData(
  partial: Partial<ExtractedResumeData>,
  baseline: { email: string; phone: string; links: string[] },
): ExtractedResumeData {
  const cleanStr = (v: unknown, max = 500): string =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';

  const cleanStrList = (v: unknown, maxItems = 40, maxLen = 120): string[] =>
    Array.isArray(v)
      ? Array.from(
          new Set(
            v
              .filter((item): item is string => typeof item === 'string')
              .map((s) => s.trim().slice(0, maxLen))
              .filter(Boolean),
          ),
        ).slice(0, maxItems)
      : [];

  return {
    fullName: cleanStr(partial.fullName, 160),
    email: cleanStr(partial.email, 160) || baseline.email,
    phone: cleanStr(partial.phone, 60) || baseline.phone,
    location: cleanStr(partial.location, 160),
    links:
      cleanStrList(partial.links, 8, 200).length > 0
        ? cleanStrList(partial.links, 8, 200)
        : baseline.links,
    summary: cleanStr(partial.summary, 1500),
    experienceDuration: cleanStr(partial.experienceDuration, 120),
    technicalSkills: cleanStrList(partial.technicalSkills, 60, 80),
    softSkills: cleanStrList(partial.softSkills, 30, 80),
    education: Array.isArray(partial.education)
      ? partial.education.slice(0, 12).map((edu) => ({
          institution: cleanStr(edu?.institution, 200),
          degree: cleanStr(edu?.degree, 160),
          fieldOfStudy: cleanStr(edu?.fieldOfStudy, 160),
          duration: cleanStr(edu?.duration, 80),
          gpa: cleanStr(edu?.gpa, 40),
        }))
      : [],
    workExperience: Array.isArray(partial.workExperience)
      ? partial.workExperience.slice(0, 20).map((exp) => ({
          company: cleanStr(exp?.company, 160),
          role: cleanStr(exp?.role, 160),
          duration: cleanStr(exp?.duration, 80),
          location: cleanStr(exp?.location, 120),
          highlights: cleanStrList(exp?.highlights, 12, 400),
        }))
      : [],
    internships: Array.isArray(partial.internships)
      ? partial.internships.slice(0, 12).map((exp) => ({
          company: cleanStr(exp?.company, 160),
          role: cleanStr(exp?.role, 160),
          duration: cleanStr(exp?.duration, 80),
          location: cleanStr(exp?.location, 120),
          highlights: cleanStrList(exp?.highlights, 10, 400),
        }))
      : [],
    projects: Array.isArray(partial.projects)
      ? partial.projects.slice(0, 20).map((proj) => ({
          name: cleanStr(proj?.name, 160),
          role: cleanStr(proj?.role, 120),
          technologies: cleanStrList(proj?.technologies, 20, 60),
          description: cleanStr(proj?.description, 600),
        }))
      : [],
    certifications: cleanStrList(partial.certifications, 25, 200),
  };
}

export async function extractTextFromResumeBuffer(
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): Promise<ParsedResumeFileResult> {
  const detectedType = validateResumeFile(fileName, mimeType, buffer);

  let rawText = '';
  let pageCount: number | undefined;

  if (detectedType === 'pdf') {
    const { extractText } = await import('unpdf');
    const parsed = await extractText(new Uint8Array(buffer), { mergePages: true });
    const textValue = Array.isArray(parsed.text) ? parsed.text.join('\n') : String(parsed.text || '');
    rawText = textValue.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    pageCount = typeof parsed.totalPages === 'number' ? parsed.totalPages : undefined;
  } else {
    const result = await mammoth.extractRawText({ buffer });
    rawText = (result.value || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  if (!rawText || rawText.length < 30) {
    throw new Error(
      'No readable text could be extracted from this document. If this is a scanned image PDF, please export a text-based PDF or DOCX file.',
    );
  }

  return {
    rawText: rawText.slice(0, 45000),
    detectedType,
    baselineContact: extractBaselineContact(rawText),
    pageCount,
  };
}
