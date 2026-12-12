import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import type { ExtractedResumeData } from './src/types/resume.ts';
import { requireFirebaseAuth, type AuthenticatedRequest } from './server/authMiddleware.ts';
import { clearSmtpHealthCache, getPublicConfigStatusAsync } from './server/config.ts';
import { sendReportEmail, SmtpServiceError, verifySmtpConnection } from './server/emailService.ts';
import {
  analyzeResumeWithGemini,
  analyzeSkillGapWithGemini,
  compareJobDescriptionWithGemini,
  extractStructuredResumeWithGemini,
  GeminiServiceError,
  generateCareerRoadmapWithGemini,
  optimizeResumeWithGemini,
} from './server/geminiService.ts';
import {
  generateImprovedResumePdfBuffer,
  generatePdfReportBuffer,
  type PdfReportPayload,
} from './server/pdfReportService.ts';
import {
  extractTextFromResumeBuffer,
  MAX_RESUME_FILE_BYTES,
  normalizeExtractedData,
} from './server/resumeParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    }),
  );

  app.use(express.json({ limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes and try again.', code: 'RATE_LIMITED' },
  });

  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI analysis rate limit reached. Please wait briefly before retrying.', code: 'AI_RATE_LIMITED' },
  });

  app.use('/api', apiLimiter);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_RESUME_FILE_BYTES,
      files: 1,
    },
  });

  // Public non-sensitive health & integration readiness check (never exposes secrets)
  app.get('/api/config/status', async (_req, res) => {
    res.json(await getPublicConfigStatusAsync());
  });

  // 1. Auth verification endpoint
  app.post('/api/auth/verify', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    res.json({
      authenticated: true,
      user: req.authUser,
      configStatus: await getPublicConfigStatusAsync(),
    });
  });

  // 2. User profile session identity endpoint (paired with Firestore profile doc)
  app.get('/api/profile', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    res.json({
      user: req.authUser,
      configStatus: await getPublicConfigStatusAsync(),
    });
  });

  // 3. Analysis history readiness endpoint (paired with Firestore owner-scoped collections)
  app.get('/api/history', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      userId: req.authUser!.uid,
      persistenceMode: 'firestore-client-verified',
      message: 'Analysis history is persisted under authenticated user-isolated Firestore subcollections.',
    });
  });

  // 4. Resume file upload & text/entity extraction endpoint
  app.post(
    '/api/resumes/extract',
    requireFirebaseAuth,
    aiLimiter,
    (req, res, next) => {
      upload.single('resume')(req, res, (err) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({
              error: 'Resume file exceeds the 5 MB size limit.',
              code: 'FILE_TOO_LARGE',
            });
            return;
          }
          res.status(400).json({
            error: err instanceof Error ? err.message : 'File upload failed.',
            code: 'UPLOAD_ERROR',
          });
          return;
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({
            error: 'No resume file provided. Upload a PDF or DOCX file under field "resume".',
            code: 'MISSING_FILE',
          });
          return;
        }

        const requestedModel = typeof req.body?.model === 'string' ? req.body.model : undefined;
        const parsed = await extractTextFromResumeBuffer(
          file.originalname,
          file.mimetype,
          file.buffer,
        );

        let structured: Partial<ExtractedResumeData> = {};
        let extractionMethod: 'gemini-structured' | 'deterministic-only' = 'deterministic-only';
        let extractionWarning: string | undefined;
        let modelUsed: string | undefined;

        try {
          const aiRes = await extractStructuredResumeWithGemini(parsed.rawText, requestedModel);
          structured = aiRes.data;
          modelUsed = aiRes.modelUsed;
          extractionMethod = 'gemini-structured';
        } catch (aiErr) {
          if (aiErr instanceof GeminiServiceError && aiErr.code === 'GEMINI_NOT_CONFIGURED') {
            extractionWarning = aiErr.message;
          } else {
            extractionWarning =
              aiErr instanceof Error
                ? `Text extracted successfully, but structured AI field detection encountered an issue: ${aiErr.message}`
                : 'Structured AI field detection unavailable; please review and complete fields manually.';
          }
        }

        const extractedData = normalizeExtractedData(structured, parsed.baselineContact);

        res.json({
          fileName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          detectedType: parsed.detectedType,
          pageCount: parsed.pageCount,
          rawText: parsed.rawText,
          extractedData,
          extractionMethod,
          modelUsed,
          extractionWarning,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to process resume file.';
        res.status(400).json({ error: message, code: 'EXTRACTION_FAILED' });
      }
    },
  );

  async function sendJsonWithKeepalive<T>(
    res: express.Response,
    work: () => Promise<T>,
    fallbackCode: string,
    fallbackMessage: string,
  ): Promise<void> {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // Send RFC 8259 leading whitespace every 4s to keep proxy/browser connections alive during Gemini reasoning
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(' ');
      }
    }, 4000);

    try {
      const payload = await work();
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        res.end(JSON.stringify(payload));
      }
    } catch (err) {
      clearInterval(heartbeat);
      if (res.writableEnded) return;
      if (err instanceof GeminiServiceError) {
        res.end(
          JSON.stringify({
            __streamError: true,
            status: err.statusCode,
            error: err.message,
            code: err.code,
          }),
        );
        return;
      }
      res.end(
        JSON.stringify({
          __streamError: true,
          status: 500,
          error: err instanceof Error ? err.message : fallbackMessage,
          code: fallbackCode,
        }),
      );
    }
  }

  // 5. AI Resume Analysis endpoint
  app.post('/api/analysis/resume', requireFirebaseAuth, aiLimiter, async (req: AuthenticatedRequest, res) => {
    const { extractedData, rawText, model } = req.body || {};
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 30) {
      res.status(400).json({
        error: 'Valid extracted resume text is required before running AI analysis.',
        code: 'INVALID_RESUME_TEXT',
      });
      return;
    }

    const normalized = normalizeExtractedData(extractedData || {}, {
      email: '',
      phone: '',
      links: [],
    });

    await sendJsonWithKeepalive(
      res,
      async () => {
        const { data, modelUsed } = await analyzeResumeWithGemini(
          normalized,
          rawText.slice(0, 45000),
          typeof model === 'string' ? model : undefined,
        );
        return {
          modelUsed,
          result: data,
          analyzedAt: new Date().toISOString(),
        };
      },
      'ANALYSIS_FAILED',
      'Resume analysis failed.',
    );
  });

  // 6. Job Description Comparison endpoint
  app.post('/api/analysis/job-match', requireFirebaseAuth, aiLimiter, async (req: AuthenticatedRequest, res) => {
    const { extractedData, rawText, jobTitle, companyName, jobDescription, model } = req.body || {};
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 30) {
      res.status(400).json({ error: 'Selected resume text is missing or too short.', code: 'INVALID_RESUME' });
      return;
    }
    if (!jobTitle || typeof jobTitle !== 'string' || jobTitle.trim().length < 2) {
      res.status(400).json({ error: 'Please enter a valid job title.', code: 'INVALID_JOB_TITLE' });
      return;
    }
    if (!jobDescription || typeof jobDescription !== 'string' || jobDescription.trim().length < 40) {
      res.status(400).json({
        error: 'Please paste a full job description (at least 40 characters) for accurate comparison.',
        code: 'INVALID_JOB_DESCRIPTION',
      });
      return;
    }

    const normalized = normalizeExtractedData(extractedData || {}, {
      email: '',
      phone: '',
      links: [],
    });

    await sendJsonWithKeepalive(
      res,
      async () => {
        const { data, modelUsed } = await compareJobDescriptionWithGemini(
          normalized,
          rawText.slice(0, 45000),
          jobTitle.trim().slice(0, 140),
          typeof companyName === 'string' ? companyName.trim().slice(0, 140) : '',
          jobDescription.trim().slice(0, 25000),
          typeof model === 'string' ? model : undefined,
        );
        return {
          modelUsed,
          result: data,
          analyzedAt: new Date().toISOString(),
        };
      },
      'JOB_MATCH_FAILED',
      'Job description comparison failed.',
    );
  });

  // 7. Skill Gap Analysis endpoint
  app.post('/api/analysis/skill-gap', requireFirebaseAuth, aiLimiter, async (req: AuthenticatedRequest, res) => {
    const { extractedData, rawText, targetRole, jobMatchSummaries, model } = req.body || {};
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 30) {
      res.status(400).json({ error: 'Valid resume text is required for skill gap analysis.', code: 'INVALID_RESUME' });
      return;
    }

    const normalized = normalizeExtractedData(extractedData || {}, {
      email: '',
      phone: '',
      links: [],
    });

    const safeSummaries = Array.isArray(jobMatchSummaries)
      ? jobMatchSummaries.slice(0, 10).map((item) => ({
          jobTitle: typeof item?.jobTitle === 'string' ? item.jobTitle.slice(0, 140) : '',
          companyName: typeof item?.companyName === 'string' ? item.companyName.slice(0, 140) : '',
          missingSkills: Array.isArray(item?.missingSkills)
            ? item.missingSkills.filter((s: unknown): s is string => typeof s === 'string').slice(0, 20)
            : [],
          partialSkills: Array.isArray(item?.partialSkills)
            ? item.partialSkills.filter((s: unknown): s is string => typeof s === 'string').slice(0, 20)
            : [],
        }))
      : [];

    await sendJsonWithKeepalive(
      res,
      async () => {
        const { data, modelUsed } = await analyzeSkillGapWithGemini(
          normalized,
          rawText.slice(0, 40000),
          typeof targetRole === 'string' ? targetRole.trim().slice(0, 140) : '',
          safeSummaries,
          typeof model === 'string' ? model : undefined,
        );
        return {
          modelUsed,
          result: data,
          analyzedAt: new Date().toISOString(),
        };
      },
      'SKILL_GAP_FAILED',
      'Skill gap analysis failed.',
    );
  });

  // 8. Personalized Career Roadmap endpoint
  app.post('/api/analysis/career-roadmap', requireFirebaseAuth, aiLimiter, async (req: AuthenticatedRequest, res) => {
    const { extractedData, rawText, targetRole, jobMatchContext, model } = req.body || {};
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 30) {
      res.status(400).json({ error: 'Valid resume text is required to build a career roadmap.', code: 'INVALID_RESUME' });
      return;
    }

    const normalized = normalizeExtractedData(extractedData || {}, {
      email: '',
      phone: '',
      links: [],
    });

    const safeContext =
      jobMatchContext && typeof jobMatchContext === 'object'
        ? {
            jobTitle: typeof jobMatchContext.jobTitle === 'string' ? jobMatchContext.jobTitle.slice(0, 140) : '',
            companyName: typeof jobMatchContext.companyName === 'string' ? jobMatchContext.companyName.slice(0, 140) : '',
            jobDescription:
              typeof jobMatchContext.jobDescription === 'string'
                ? jobMatchContext.jobDescription.slice(0, 15000)
                : '',
            missingSkills: Array.isArray(jobMatchContext.missingSkills)
              ? jobMatchContext.missingSkills
                  .filter((s: unknown): s is string => typeof s === 'string')
                  .slice(0, 20)
              : [],
          }
        : undefined;

    await sendJsonWithKeepalive(
      res,
      async () => {
        const { data, modelUsed } = await generateCareerRoadmapWithGemini(
          normalized,
          rawText.slice(0, 40000),
          typeof targetRole === 'string' ? targetRole.trim().slice(0, 140) : '',
          safeContext,
          typeof model === 'string' ? model : undefined,
        );
        return {
          modelUsed,
          result: data,
          generatedAt: new Date().toISOString(),
        };
      },
      'ROADMAP_FAILED',
      'Career roadmap generation failed.',
    );
  });

  // 9. PDF Report Generation endpoint
  app.post('/api/reports/pdf', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { reportTitle, resume, analysis, jobMatch, roadmap } = req.body || {};
      if (!resume || !resume.fileName || !resume.extractedData) {
        res.status(400).json({ error: 'Resume data is required to generate a PDF report.', code: 'INVALID_REPORT_PAYLOAD' });
        return;
      }

      const payload: PdfReportPayload = {
        reportTitle: typeof reportTitle === 'string' ? reportTitle.slice(0, 160) : 'ResumeIQ Analysis Report',
        generatedForEmail: req.authUser!.email,
        resume,
        analysis,
        jobMatch,
        roadmap,
      };

      const pdfBuffer = await generatePdfReportBuffer(payload);
      const safeFileSlug = String(resume.fileName)
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .slice(0, 50);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ResumeIQ-Report-${safeFileSlug || 'analysis'}.pdf"`,
      );
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate PDF report.',
        code: 'PDF_GENERATION_FAILED',
      });
    }
  });

  // 9b. Fact-Preserving Resume Optimization endpoint (Gemini rewrite + detailed change log)
  app.post('/api/resumes/optimize', requireFirebaseAuth, aiLimiter, async (req: AuthenticatedRequest, res) => {
    const { extractedData, rawText, analysisResult, jobMatchContext, model } = req.body || {};
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 30) {
      res.status(400).json({
        error: 'Valid extracted resume text is required to generate an improved resume.',
        code: 'INVALID_RESUME_TEXT',
      });
      return;
    }

    const normalized = normalizeExtractedData(extractedData || {}, {
      email: '',
      phone: '',
      links: [],
    });

    const safeJobContext =
      jobMatchContext && typeof jobMatchContext === 'object'
        ? {
            jobTitle: typeof jobMatchContext.jobTitle === 'string' ? jobMatchContext.jobTitle.slice(0, 140) : '',
            companyName:
              typeof jobMatchContext.companyName === 'string' ? jobMatchContext.companyName.slice(0, 140) : '',
            missingSkills: Array.isArray(jobMatchContext.missingSkills)
              ? jobMatchContext.missingSkills
                  .filter((s: unknown): s is string => typeof s === 'string')
                  .slice(0, 20)
              : [],
            resumeSuggestions: Array.isArray(jobMatchContext.resumeSuggestions)
              ? jobMatchContext.resumeSuggestions
                  .filter((s: unknown): s is string => typeof s === 'string')
                  .slice(0, 12)
              : [],
          }
        : undefined;

    await sendJsonWithKeepalive(
      res,
      async () => {
        const { data, modelUsed } = await optimizeResumeWithGemini(
          normalized,
          rawText.slice(0, 45000),
          {
            analysisResult: analysisResult && typeof analysisResult === 'object' ? analysisResult : undefined,
            jobMatchContext: safeJobContext,
            model: typeof model === 'string' ? model : undefined,
          },
        );
        return {
          modelUsed,
          result: data,
          generatedAt: new Date().toISOString(),
        };
      },
      'OPTIMIZATION_FAILED',
      'Failed to optimize resume.',
    );
  });

  // 9c. Standalone Executive Improved Resume PDF download endpoint
  app.post(
    '/api/reports/improved-resume-pdf',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { improvedResult, originalFileName } = req.body || {};
        if (!improvedResult || !improvedResult.improvedResume) {
          res.status(400).json({
            error: 'Improved resume data is required to generate the PDF.',
            code: 'INVALID_IMPROVED_RESUME',
          });
          return;
        }

        const pdfBuffer = await generateImprovedResumePdfBuffer({
          improvedResult,
          originalFileName: typeof originalFileName === 'string' ? originalFileName : undefined,
        });

        const baseName =
          String(improvedResult.improvedResume.fullName || originalFileName || 'Resume')
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 50) || 'Resume';

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${baseName}-Improved-Resume.pdf"`,
        );
        res.setHeader('Content-Length', String(pdfBuffer.length));
        res.send(pdfBuffer);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to generate improved resume PDF.',
          code: 'IMPROVED_PDF_FAILED',
        });
      }
    },
  );

  // 10. SMTP Connectivity Check endpoint
  app.post('/api/email/verify-smtp', requireFirebaseAuth, async (_req: AuthenticatedRequest, res) => {
    try {
      clearSmtpHealthCache();
      const status = await verifySmtpConnection();
      res.json(status);
    } catch (err) {
      if (err instanceof SmtpServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          missingVars: err.missingVars,
        });
        return;
      }
      res.status(500).json({ error: 'Unexpected SMTP verification error.', code: 'SMTP_ERROR' });
    }
  });

  // 11. SMTP Email Delivery endpoint (requires verified user email + explicit confirmation)
  app.post('/api/email/send-report', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const {
        confirmedByUser,
        emailType,
        includePdfAttachment,
        reportTitle,
        resume,
        analysis,
        jobMatch,
        roadmap,
        improvedResumeResult,
      } = req.body || {};

      if (confirmedByUser !== true) {
        res.status(400).json({
          error: 'Explicit user confirmation is required before sending any email.',
          code: 'CONFIRMATION_REQUIRED',
        });
        return;
      }

      const authUser = req.authUser!;
      if (!authUser.email) {
        res.status(400).json({
          error: 'Your account does not have an email address on file.',
          code: 'MISSING_USER_EMAIL',
        });
        return;
      }

      if (!authUser.emailVerified) {
        res.status(403).json({
          error:
            'Please verify your email address before sending reports via SMTP. Use the verification button in Profile & Settings.',
          code: 'EMAIL_NOT_VERIFIED',
        });
        return;
      }

      const normalizedType: 'analysis-report' | 'job-match' | 'confirmation' | 'improved-resume' =
        emailType === 'confirmation'
          ? 'confirmation'
          : emailType === 'job-match'
            ? 'job-match'
            : emailType === 'improved-resume'
              ? 'improved-resume'
              : 'analysis-report';

      let payload: PdfReportPayload | undefined;
      let pdfBuffer: Buffer | undefined;
      let pdfFileName: string | undefined;

      if (normalizedType === 'improved-resume') {
        if (!improvedResumeResult || !improvedResumeResult.improvedResume) {
          res.status(400).json({
            error: 'Improved resume result is required to email the updated resume.',
            code: 'INVALID_IMPROVED_RESUME',
          });
          return;
        }
        if (includePdfAttachment !== false) {
          pdfBuffer = await generateImprovedResumePdfBuffer({
            improvedResult: improvedResumeResult,
            originalFileName: resume?.fileName,
          });
          const baseName =
            String(improvedResumeResult.improvedResume.fullName || resume?.fileName || 'Resume')
              .replace(/\.[^.]+$/, '')
              .replace(/[^a-zA-Z0-9_-]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 50) || 'Resume';
          pdfFileName = `${baseName}-Improved-Resume.pdf`;
        }
      } else if (normalizedType !== 'confirmation') {
        if (!resume || !resume.fileName || !resume.extractedData) {
          res.status(400).json({
            error: 'Resume report details are required when sending an analysis or job match email.',
            code: 'INVALID_REPORT_PAYLOAD',
          });
          return;
        }
        payload = {
          reportTitle: typeof reportTitle === 'string' ? reportTitle.slice(0, 160) : 'ResumeIQ Analysis Report',
          generatedForEmail: authUser.email,
          resume,
          analysis,
          jobMatch,
          roadmap,
        };

        if (includePdfAttachment !== false) {
          pdfBuffer = await generatePdfReportBuffer(payload);
          const safeFileSlug = String(resume.fileName)
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '-')
            .slice(0, 50);
          pdfFileName = `ResumeIQ-Report-${safeFileSlug || 'analysis'}.pdf`;
        }
      }

      const delivery = await sendReportEmail({
        toEmail: authUser.email,
        recipientName: authUser.name || authUser.email.split('@')[0],
        emailType: normalizedType,
        payload,
        improvedResumeResult: normalizedType === 'improved-resume' ? improvedResumeResult : undefined,
        originalFileName: resume?.fileName,
        pdfBuffer,
        pdfFileName,
      });

      res.json({
        success: true,
        recipientEmail: authUser.email,
        attachedPdf: Boolean(pdfBuffer),
        ...delivery,
      });
    } catch (err) {
      if (err instanceof SmtpServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          missingVars: err.missingVars,
        });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Email delivery failed.',
        code: 'EMAIL_DELIVERY_FAILED',
      });
    }
  });

  // Global JSON error handler for /api routes so errors never drop connections or return HTML
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error ? err.message : 'An unexpected server error occurred.';
      res.status(status).json({ error: message, code: 'SERVER_ERROR' });
    },
  );

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ResumeIQ server listening on http://0.0.0.0:${port}`);
  });
}

// Allow importing createApp for automated verification without binding a duplicate port
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start ResumeIQ server:', err);
    process.exit(1);
  });
}
