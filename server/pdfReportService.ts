import PDFDocument from 'pdfkit';
import type {
  CareerRoadmapDocument,
  ImprovedResumeResult,
  JobMatchDocument,
  ResumeAnalysisDocument,
  ResumeDocument,
} from '../src/types/resume.ts';

export interface PdfReportPayload {
  reportTitle: string;
  generatedForEmail: string;
  resume: Pick<ResumeDocument, 'fileName' | 'extractedData'>;
  analysis?: Pick<ResumeAnalysisDocument, 'modelUsed' | 'result'>;
  jobMatch?: Pick<JobMatchDocument, 'jobTitle' | 'companyName' | 'result'>;
  roadmap?: Pick<CareerRoadmapDocument, 'targetRole' | 'result'>;
}

const NAVY = '#0B1324';
const COBALT = '#2563EB';
const SLATE_900 = '#0F172A';
const SLATE_600 = '#475569';
const SLATE_200 = '#E2E8F0';
const BG_LIGHT = '#F8FAFC';

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number) {
  if (doc.y + neededHeight > doc.page.height - 64) {
    doc.addPage();
  }
}

function drawSectionHeading(doc: PDFKit.PDFDocument, title: string) {
  ensureSpace(doc, 44);
  doc.moveDown(0.7);
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor(NAVY)
    .text(title);
  const y = doc.y + 3;
  doc
    .moveTo(50, y)
    .lineTo(doc.page.width - 50, y)
    .strokeColor(COBALT)
    .lineWidth(1.2)
    .stroke();
  doc.moveDown(0.5);
}

function drawBulletList(doc: PDFKit.PDFDocument, items: string[], emptyFallback: string) {
  if (!items || items.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(9.5).fillColor(SLATE_600).text(emptyFallback);
    return;
  }
  for (const item of items) {
    ensureSpace(doc, 24);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(SLATE_900)
      .text(`•  ${item}`, { indent: 8, lineGap: 2 });
  }
}

export async function generatePdfReportBuffer(payload: PdfReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
        info: {
          Title: payload.reportTitle || 'ResumeIQ Analysis Report',
          Author: 'ResumeIQ – AI Resume Analyzer & Career Assistant',
          Subject: 'Resume Analysis, Job Matching & Career Roadmap Report',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(0, 0, doc.page.width, 96).fill(NAVY);
      doc
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor('#FFFFFF')
        .text('ResumeIQ', 50, 26);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#94A3B8')
        .text('AI Resume Analyzer & Career Assistant — Comprehensive Report', 50, 52);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#CBD5E1')
        .text(
          `Prepared for: ${payload.resume.extractedData.fullName || payload.generatedForEmail}  |  Source: ${payload.resume.fileName}  |  Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`,
          50,
          70,
        );

      doc.y = 114;

      // 1. Resume Summary & Candidate Snapshot
      drawSectionHeading(doc, '1. Resume Summary & Verified Profile');
      const ext = payload.resume.extractedData;
      const metaRows = [
        ['Candidate Name', ext.fullName || 'Not specified in resume'],
        ['Email', ext.email || 'Not specified in resume'],
        ['Phone', ext.phone || 'Not specified in resume'],
        ['Location', ext.location || 'Not specified in resume'],
        ['Experience Duration', ext.experienceDuration || 'Not explicitly dated'],
      ];

      for (const [label, value] of metaRows) {
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor(SLATE_600)
          .text(`${label}: `, { continued: true })
          .font('Helvetica')
          .fillColor(SLATE_900)
          .text(value);
      }

      if (ext.summary) {
        doc.moveDown(0.4);
        doc.font('Helvetica').fontSize(9.5).fillColor(SLATE_900).text(ext.summary, { lineGap: 2 });
      }

      // 2. Extracted Skills
      drawSectionHeading(doc, '2. Extracted Skills');
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor(SLATE_900)
        .text('Technical Skills (Verified from Document)');
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor(SLATE_600)
        .text(
          ext.technicalSkills.length > 0
            ? ext.technicalSkills.join('  ·  ')
            : 'No technical skills explicitly listed.',
          { lineGap: 3 },
        );

      doc.moveDown(0.35);
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor(SLATE_900)
        .text('Soft Skills (Verified from Document)');
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor(SLATE_600)
        .text(
          ext.softSkills.length > 0
            ? ext.softSkills.join('  ·  ')
            : 'No soft skills explicitly listed.',
          { lineGap: 3 },
        );

      // 3. Experience & Education Summary
      drawSectionHeading(doc, '3. Experience & Education Summary');
      if (ext.workExperience.length > 0) {
        for (const role of ext.workExperience.slice(0, 6)) {
          ensureSpace(doc, 46);
          doc
            .font('Helvetica-Bold')
            .fontSize(10)
            .fillColor(NAVY)
            .text(`${role.role || 'Role'} — ${role.company || 'Organization'}`);
          if (role.duration || role.location) {
            doc
              .font('Helvetica')
              .fontSize(8.5)
              .fillColor(SLATE_600)
              .text([role.duration, role.location].filter(Boolean).join(' · '));
          }
          for (const h of role.highlights.slice(0, 3)) {
            doc.font('Helvetica').fontSize(9).fillColor(SLATE_900).text(`•  ${h}`, { indent: 8 });
          }
          doc.moveDown(0.3);
        }
      } else {
        doc
          .font('Helvetica-Oblique')
          .fontSize(9.5)
          .fillColor(SLATE_600)
          .text('No formal work experience roles extracted.');
      }

      if (ext.education.length > 0) {
        doc.moveDown(0.3);
        doc.font('Helvetica-Bold').fontSize(10).fillColor(SLATE_900).text('Education');
        for (const ed of ext.education) {
          doc
            .font('Helvetica')
            .fontSize(9.5)
            .fillColor(SLATE_900)
            .text(
              `•  ${[ed.degree, ed.fieldOfStudy, ed.institution, ed.duration].filter(Boolean).join(' — ')}`,
              { indent: 8 },
            );
        }
      }

      // 4. AI Resume Evaluation
      if (payload.analysis) {
        const res = payload.analysis.result;
        drawSectionHeading(doc, '4. AI Resume Evaluation & ATS Readability');

        ensureSpace(doc, 60);
        const boxY = doc.y;
        doc.rect(50, boxY, 235, 48).fillAndStroke(BG_LIGHT, SLATE_200);
        doc.rect(305, boxY, 240, 48).fillAndStroke(BG_LIGHT, SLATE_200);

        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(SLATE_600)
          .text('OVERALL QUALITY SCORE', 62, boxY + 9);
        doc
          .font('Helvetica-Bold')
          .fontSize(18)
          .fillColor(COBALT)
          .text(`${res.overallQualityScore} / 100`, 62, boxY + 23);

        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(SLATE_600)
          .text('AI ATS READABILITY ESTIMATE', 317, boxY + 9);
        doc
          .font('Helvetica-Bold')
          .fontSize(18)
          .fillColor(NAVY)
          .text(`${res.atsReadabilityScore} / 100`, 317, boxY + 23);

        doc.y = boxY + 58;

        doc.font('Helvetica').fontSize(9.5).fillColor(SLATE_900).text(res.overallAssessment, { lineGap: 2 });
        doc.moveDown(0.3);
        doc
          .font('Helvetica-Oblique')
          .fontSize(8.5)
          .fillColor(SLATE_600)
          .text(`Note: ${res.atsDisclaimer} (Model: ${payload.analysis.modelUsed})`);

        // Strengths & Weaknesses
        drawSectionHeading(doc, '5. Strengths, Weaknesses & Improvement Plan');
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#15803D').text('Key Strengths');
        drawBulletList(
          doc,
          res.strengths.map((s) => `${s.title}: ${s.explanation}`),
          'No strengths recorded.',
        );

        doc.moveDown(0.4);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#B91C1C').text('Identified Weaknesses');
        drawBulletList(
          doc,
          res.weaknesses.map((w) => `${w.title}: ${w.explanation}`),
          'No weaknesses recorded.',
        );

        doc.moveDown(0.4);
        doc.font('Helvetica-Bold').fontSize(10).fillColor(NAVY).text('Prioritized Recommendations');
        drawBulletList(
          doc,
          res.improvementSuggestions.map(
            (s) => `[${s.priority.toUpperCase()}] ${s.title} — ${s.explanation} Action: ${s.actionStep}`,
          ),
          'No improvement suggestions recorded.',
        );
      }

      // 6. Job Description Matching
      if (payload.jobMatch) {
        const jm = payload.jobMatch.result;
        drawSectionHeading(
          doc,
          `6. Job Description Match: ${payload.jobMatch.jobTitle}${payload.jobMatch.companyName ? ` at ${payload.jobMatch.companyName}` : ''}`,
        );
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(COBALT)
          .text(`Compatibility Score: ${jm.compatibilityScore} / 100`);
        doc.moveDown(0.2);
        doc.font('Helvetica').fontSize(9.5).fillColor(SLATE_900).text(jm.executiveSummary, { lineGap: 2 });

        doc.moveDown(0.35);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(NAVY).text('Explicitly Found Matching Skills:');
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(SLATE_600)
          .text(
            jm.matchingExplicitSkills.length > 0
              ? jm.matchingExplicitSkills.map((s) => s.skill).join(' · ')
              : 'None identified explicitly.',
          );

        doc.moveDown(0.25);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(NAVY).text('AI-Inferred Matching Skills:');
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(SLATE_600)
          .text(
            jm.matchingInferredSkills.length > 0
              ? jm.matchingInferredSkills.map((s) => `${s.skill} (${s.evidence})`).join('; ')
              : 'None inferred.',
          );

        doc.moveDown(0.3);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#B91C1C').text('Missing Skills & Qualifications:');
        drawBulletList(
          doc,
          jm.missingSkills.map((m) => `${m.skill} [${m.importance}] — ${m.explanation}`),
          'No missing skills identified.',
        );
      }

      // 7. Career Roadmap
      if (payload.roadmap) {
        const rm = payload.roadmap.result;
        drawSectionHeading(doc, `7. Personalized Career Roadmap (${payload.roadmap.targetRole})`);
        doc.font('Helvetica').fontSize(9.5).fillColor(SLATE_900).text(rm.targetRoleSummary, { lineGap: 2 });

        doc.moveDown(0.35);
        doc.font('Helvetica-Bold').fontSize(10).fillColor(NAVY).text('Action Milestones');
        drawBulletList(
          doc,
          rm.milestones.map(
            (m) =>
              `[${m.completed ? 'DONE' : 'TODO'}] ${m.phase} (${m.timeframe}) — ${m.title}: ${m.description}`,
          ),
          'No milestones generated.',
        );

        if (rm.recommendedProjects.length > 0) {
          doc.moveDown(0.35);
          doc
            .font('Helvetica-Bold')
            .fontSize(10)
            .fillColor(NAVY)
            .text('Recommended Portfolio Projects (To Build)');
          drawBulletList(
            doc,
            rm.recommendedProjects.map(
              (p) => `${p.title} (${p.estimatedEffort}) — ${p.description}`,
            ),
            'None.',
          );
        }

        if (rm.certificationRecommendations.length > 0) {
          doc.moveDown(0.35);
          doc
            .font('Helvetica-Bold')
            .fontSize(10)
            .fillColor(NAVY)
            .text('Recommended Certifications (To Pursue)');
          drawBulletList(
            doc,
            rm.certificationRecommendations.map(
              (c) => `${c.name} (${c.provider}, ${c.difficulty}) — ${c.relevance}`,
            ),
            'None.',
          );
        }
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

export interface ImprovedResumePdfPayload {
  improvedResult: ImprovedResumeResult;
  originalFileName?: string;
}

function drawResumeSectionTitle(doc: PDFKit.PDFDocument, label: string) {
  ensureSpace(doc, 42);
  doc.moveDown(0.45);
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor(NAVY)
    .text(label.toUpperCase(), { characterSpacing: 0.8 });
  const ruleY = doc.y + 2;
  doc
    .moveTo(46, ruleY)
    .lineTo(doc.page.width - 46, ruleY)
    .strokeColor(COBALT)
    .lineWidth(1.0)
    .stroke();
  doc.moveDown(0.32);
}

export async function generateImprovedResumePdfBuffer(
  payload: ImprovedResumePdfPayload,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const { improvedResult } = payload;
      const r = improvedResult.improvedResume;
      const contentWidth = 595.28 - 92; // A4 width minus 46pt left/right margins

      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 38, bottom: 38, left: 46, right: 46 },
        info: {
          Title: r.fullName ? `${r.fullName} — Professional Resume` : 'Improved Resume',
          Author: r.fullName || 'ResumeIQ',
          Subject: 'ATS-Optimized Executive Resume',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Candidate Header (Executive 2-line layout with clean divider)
      doc
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor(NAVY)
        .text(r.fullName || 'Candidate Resume', { align: 'left' });

      if (improvedResult.headline) {
        doc
          .moveDown(0.08)
          .font('Helvetica-Bold')
          .fontSize(10)
          .fillColor(COBALT)
          .text(improvedResult.headline);
      }

      const contactItems = [r.email, r.phone, r.location, ...(r.links || []).slice(0, 3)].filter(
        Boolean,
      );
      if (contactItems.length > 0) {
        doc
          .moveDown(0.18)
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor(SLATE_600)
          .text(contactItems.join('   •   '), { lineGap: 1.5 });
      }

      const headerRuleY = doc.y + 5;
      doc
        .moveTo(46, headerRuleY)
        .lineTo(doc.page.width - 46, headerRuleY)
        .strokeColor(SLATE_200)
        .lineWidth(0.75)
        .stroke();
      doc.y = headerRuleY + 4;

      // 1. Professional Summary
      const summaryText = improvedResult.professionalSummary || r.summary;
      if (summaryText) {
        drawResumeSectionTitle(doc, 'Professional Summary');
        doc
          .font('Helvetica')
          .fontSize(9.2)
          .fillColor(SLATE_900)
          .text(summaryText, { lineGap: 2.2, align: 'left' });
      }

      // 2. Core Skills (Grouped cleanly)
      const categories = (improvedResult.skillCategories || []).filter(
        (c) => c.category && c.skills && c.skills.length > 0,
      );
      if (categories.length > 0 || r.technicalSkills.length > 0 || r.softSkills.length > 0) {
        drawResumeSectionTitle(doc, 'Core Skills');
        if (categories.length > 0) {
          for (const cat of categories) {
            ensureSpace(doc, 18);
            doc
              .font('Helvetica-Bold')
              .fontSize(9.0)
              .fillColor(NAVY)
              .text(`${cat.category}: `, { continued: true })
              .font('Helvetica')
              .fillColor(SLATE_900)
              .text(cat.skills.join(', '), { lineGap: 1.8 });
            doc.moveDown(0.08);
          }
        } else {
          if (r.technicalSkills.length > 0) {
            doc
              .font('Helvetica-Bold')
              .fontSize(9.0)
              .fillColor(NAVY)
              .text('Technical Skills: ', { continued: true })
              .font('Helvetica')
              .fillColor(SLATE_900)
              .text(r.technicalSkills.join(', '), { lineGap: 1.8 });
          }
          if (r.softSkills.length > 0) {
            doc
              .moveDown(0.08)
              .font('Helvetica-Bold')
              .fontSize(9.0)
              .fillColor(NAVY)
              .text('Core Strengths: ', { continued: true })
              .font('Helvetica')
              .fillColor(SLATE_900)
              .text(r.softSkills.join(', '), { lineGap: 1.8 });
          }
        }
      }

      // 3. Professional Experience (Right-aligned duration/location)
      if (r.workExperience && r.workExperience.length > 0) {
        drawResumeSectionTitle(doc, 'Professional Experience');
        for (const role of r.workExperience) {
          ensureSpace(doc, 42);
          const rowY = doc.y;
          const leftHeading = [role.role, role.company].filter(Boolean).join('  —  ');
          const rightMeta = [role.duration, role.location].filter(Boolean).join('  |  ');

          doc
            .font('Helvetica-Bold')
            .fontSize(9.8)
            .fillColor(NAVY)
            .text(leftHeading || 'Experience', 46, rowY, {
              width: rightMeta ? contentWidth * 0.70 : contentWidth,
            });

          const leftBottomY = doc.y;
          if (rightMeta) {
            doc
              .font('Helvetica')
              .fontSize(8.5)
              .fillColor(SLATE_600)
              .text(rightMeta, 46 + contentWidth * 0.70, rowY + 0.5, {
                width: contentWidth * 0.30,
                align: 'right',
              });
          }
          doc.y = Math.max(leftBottomY, doc.y) + 1.5;

          for (const bullet of role.highlights || []) {
            ensureSpace(doc, 20);
            doc
              .font('Helvetica')
              .fontSize(9.0)
              .fillColor(SLATE_900)
              .text(`•  ${bullet}`, 52, doc.y, {
                width: contentWidth - 6,
                lineGap: 1.8,
              });
          }
          doc.moveDown(0.28);
        }
      }

      // 4. Internships (Only when present)
      if (r.internships && r.internships.length > 0) {
        drawResumeSectionTitle(doc, 'Internships');
        for (const intern of r.internships) {
          ensureSpace(doc, 38);
          const rowY = doc.y;
          const leftHeading = [intern.role, intern.company].filter(Boolean).join('  —  ');
          const rightMeta = [intern.duration, intern.location].filter(Boolean).join('  |  ');

          doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .fillColor(NAVY)
            .text(leftHeading || 'Internship', 46, rowY, {
              width: rightMeta ? contentWidth * 0.70 : contentWidth,
            });
          const leftBottomY = doc.y;
          if (rightMeta) {
            doc
              .font('Helvetica')
              .fontSize(8.5)
              .fillColor(SLATE_600)
              .text(rightMeta, 46 + contentWidth * 0.70, rowY + 0.5, {
                width: contentWidth * 0.30,
                align: 'right',
              });
          }
          doc.y = Math.max(leftBottomY, doc.y) + 1.5;

          for (const bullet of intern.highlights || []) {
            ensureSpace(doc, 20);
            doc
              .font('Helvetica')
              .fontSize(9.0)
              .fillColor(SLATE_900)
              .text(`•  ${bullet}`, 52, doc.y, {
                width: contentWidth - 6,
                lineGap: 1.8,
              });
          }
          doc.moveDown(0.25);
        }
      }

      // 5. Key Projects
      if (r.projects && r.projects.length > 0) {
        drawResumeSectionTitle(doc, 'Key Projects');
        for (const proj of r.projects) {
          ensureSpace(doc, 34);
          const titleLine = [proj.name, proj.role].filter(Boolean).join('  |  ');
          doc.font('Helvetica-Bold').fontSize(9.5).fillColor(NAVY).text(titleLine || 'Project');
          if (proj.technologies && proj.technologies.length > 0) {
            doc
              .font('Helvetica-Oblique')
              .fontSize(8.5)
              .fillColor(COBALT)
              .text(`Technologies: ${proj.technologies.join(', ')}`);
          }
          if (proj.description) {
            doc
              .moveDown(0.08)
              .font('Helvetica')
              .fontSize(9.0)
              .fillColor(SLATE_900)
              .text(proj.description, { lineGap: 1.8 });
          }
          doc.moveDown(0.25);
        }
      }

      // 6. Education
      if (r.education && r.education.length > 0) {
        drawResumeSectionTitle(doc, 'Education');
        for (const ed of r.education) {
          ensureSpace(doc, 28);
          const rowY = doc.y;
          const degreeLine = [ed.degree, ed.fieldOfStudy].filter(Boolean).join(' in ');
          const instLine = [ed.institution, ed.gpa ? `GPA: ${ed.gpa}` : ''].filter(Boolean).join('  ·  ');

          doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .fillColor(NAVY)
            .text(degreeLine || ed.institution || 'Education', 46, rowY, {
              width: ed.duration ? contentWidth * 0.72 : contentWidth,
            });
          const leftBottomY = doc.y;
          if (ed.duration) {
            doc
              .font('Helvetica')
              .fontSize(8.5)
              .fillColor(SLATE_600)
              .text(ed.duration, 46 + contentWidth * 0.72, rowY + 0.5, {
                width: contentWidth * 0.28,
                align: 'right',
              });
          }
          doc.y = Math.max(leftBottomY, doc.y);
          if (instLine) {
            doc.font('Helvetica').fontSize(9.0).fillColor(SLATE_600).text(instLine);
          }
          doc.moveDown(0.2);
        }
      }

      // 7. Certifications
      if (r.certifications && r.certifications.length > 0) {
        drawResumeSectionTitle(doc, 'Certifications');
        for (const cert of r.certifications) {
          ensureSpace(doc, 16);
          doc
            .font('Helvetica')
            .fontSize(9.0)
            .fillColor(SLATE_900)
            .text(`•  ${cert}`, 52, doc.y, { width: contentWidth - 6, lineGap: 1.5 });
        }
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
