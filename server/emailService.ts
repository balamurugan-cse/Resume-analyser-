import dns from 'dns';
import nodemailer from 'nodemailer';
import type { ImprovedResumeResult } from '../src/types/resume.ts';
import type { PdfReportPayload } from './pdfReportService.ts';
import { getSmtpConfig, inferProviderSmtpHostFromEmail, type SmtpEnvStatus } from './config.ts';

// Prefer IPv4 in cloud container runtimes where IPv6 egress may time out
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

export class SmtpServiceError extends Error {
  statusCode: number;
  code: string;
  missingVars?: string[];
  smtpCode?: string;
  smtpResponseCode?: number;

  constructor(
    message: string,
    statusCode = 500,
    code = 'SMTP_ERROR',
    missingVars?: string[],
    smtpCode?: string,
    smtpResponseCode?: number,
  ) {
    super(message);
    this.name = 'SmtpServiceError';
    this.statusCode = statusCode;
    this.code = code;
    this.missingVars = missingVars;
    this.smtpCode = smtpCode;
    this.smtpResponseCode = smtpResponseCode;
  }
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface SmtpEndpointCandidate {
  host: string;
  port: number;
  secure: boolean;
}

let lastWorkingEndpoint: (SmtpEndpointCandidate & { cfgKey: string }) | null = null;

function buildCfgKey(cfg: SmtpEnvStatus): string {
  return `${cfg.host}|${cfg.port}|${cfg.user}`;
}

function buildTransporter(
  cfg: SmtpEnvStatus,
  override?: { host?: string; port?: number; secure?: boolean; timeoutMs?: number },
) {
  const host = override?.host ?? cfg.host;
  const port = override?.port ?? cfg.port;
  const secure = override?.secure ?? cfg.secure;
  const timeout = override?.timeoutMs ?? 8000;
  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure && port === 587,
    auth: {
      user: cfg.user,
      pass: cfg.password,
    },
    tls: {
      minVersion: 'TLSv1.2',
      servername: host,
    },
    connectionTimeout: timeout,
    greetingTimeout: timeout,
    socketTimeout: Math.max(timeout, 15000),
  });
}

function createSmtpConfigOrThrow(): SmtpEnvStatus {
  const cfg = getSmtpConfig();
  if (!cfg.configured) {
    throw new SmtpServiceError(
      `SMTP is not fully configured on the server. Missing environment secrets: ${cfg.missingVars.join(', ')}.`,
      503,
      'SMTP_NOT_CONFIGURED',
      cfg.missingVars,
    );
  }
  return cfg;
}

function isAuthError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const code = String((err as { code?: string })?.code || '').toUpperCase();
  const responseCode = Number((err as { responseCode?: number })?.responseCode || 0);
  return (
    code === 'EAUTH' ||
    responseCode === 535 ||
    responseCode === 534 ||
    msg.includes('invalid login') ||
    msg.includes('username and password not accepted') ||
    msg.includes('authentication failed')
  );
}

function getEndpointCandidates(cfg: SmtpEnvStatus, includeFallbacks: boolean): SmtpEndpointCandidate[] {
  const candidates: SmtpEndpointCandidate[] = [];
  const seen = new Set<string>();
  const add = (host: string, port: number, secure: boolean) => {
    const key = `${host.toLowerCase()}:${port}:${secure}`;
    if (!seen.has(key)) {
      seen.add(key);
      candidates.push({ host, port, secure });
    }
  };

  // Prefer previously proven working endpoint first
  const cfgKey = buildCfgKey(cfg);
  if (lastWorkingEndpoint && lastWorkingEndpoint.cfgKey === cfgKey) {
    add(lastWorkingEndpoint.host, lastWorkingEndpoint.port, lastWorkingEndpoint.secure);
  }

  // Primary configured endpoint
  add(cfg.host, cfg.port, cfg.secure);

  if (!includeFallbacks) {
    return candidates;
  }

  // Standard port fallbacks on configured host (587 STARTTLS <-> 465 SSL/TLS)
  add(cfg.host, 587, false);
  add(cfg.host, 465, true);

  // If SMTP_USER belongs to a known provider (e.g., @gmail.com) and SMTP_HOST was misconfigured,
  // try the provider's official SMTP server as a last-resort transport fallback
  const inferredHost = inferProviderSmtpHostFromEmail(cfg.user);
  if (inferredHost && inferredHost.toLowerCase() !== cfg.host.toLowerCase()) {
    add(inferredHost, 587, false);
    add(inferredHost, 465, true);
  }

  return candidates;
}

function formatSmtpError(err: unknown, cfg: SmtpEnvStatus, action: string, tried?: SmtpEndpointCandidate): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown SMTP error');
  const code = String((err as { code?: string })?.code || '').toUpperCase();
  const responseCode = Number((err as { responseCode?: number })?.responseCode || 0);
  const lower = raw.toLowerCase();
  const host = tried?.host || cfg.host;
  const port = tried?.port || cfg.port;

  if (isAuthError(err)) {
    const isGmail =
      host.toLowerCase().includes('gmail') ||
      host.toLowerCase().includes('googlemail') ||
      cfg.user.toLowerCase().endsWith('@gmail.com');
    return isGmail
      ? `${action}: Connected to ${host}:${port}, but Gmail rejected SMTP_USER / SMTP_PASSWORD (535). Enable 2-Step Verification on your Google account, generate a 16-character App Password, and save it as SMTP_PASSWORD in Settings > Secrets.`
      : `${action}: Connected to ${host}:${port}, but SMTP authentication failed (${responseCode || code || 'auth'}). Verify SMTP_USER and SMTP_PASSWORD in Settings > Secrets.`;
  }

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || lower.includes('getaddrinfo')) {
    return `${action}: Could not resolve SMTP_HOST (${host}). Check Settings > Secrets for typos, quotes, or extra prefixes.`;
  }

  if (code === 'ETIMEDOUT' || code === 'ECONNREFUSED' || code === 'ENETUNREACH' || lower.includes('timeout')) {
    return `${action}: Connection to ${host}:${port} timed out or was refused. Verify SMTP_HOST (e.g. smtp.gmail.com) and SMTP_PORT (587 or 465).`;
  }

  if (lower.includes('wrong version number') || code === 'EPROTO') {
    return `${action}: TLS/SSL mismatch with ${host}:${port}. Use port 587 with SMTP_SECURE=false or port 465 with SMTP_SECURE=true.`;
  }

  if (responseCode === 550 || responseCode === 553 || responseCode === 554) {
    return `${action}: SMTP server rejected the sender or recipient (${responseCode}). Ensure SMTP_FROM_EMAIL matches your verified SMTP account (${raw}).`;
  }

  return `${action} (${host}:${port}): ${raw}`;
}

export async function verifySmtpConnection(options?: {
  timeoutMs?: number;
  skipFallback?: boolean;
}): Promise<{
  connected: boolean;
  host: string;
  port: number;
  secure: boolean;
}> {
  const cfg = createSmtpConfigOrThrow();
  const candidates = getEndpointCandidates(cfg, !options?.skipFallback);
  let lastErr: unknown = null;
  let lastTried: SmtpEndpointCandidate = candidates[0];

  for (const candidate of candidates) {
    lastTried = candidate;
    try {
      const transporter = buildTransporter(cfg, {
        ...candidate,
        timeoutMs: options?.timeoutMs,
      });
      await transporter.verify();
      lastWorkingEndpoint = { ...candidate, cfgKey: buildCfgKey(cfg) };
      return {
        connected: true,
        host: candidate.host,
        port: candidate.port,
        secure: candidate.secure,
      };
    } catch (err) {
      lastErr = err;
      // If we successfully connected to the server and it rejected credentials (EAUTH / 535),
      // stop immediately and surface that exact auth error instead of masking it with a timeout.
      if (isAuthError(err)) {
        break;
      }
    }
  }

  const errCode = String((lastErr as { code?: string })?.code || '');
  const respCode = Number((lastErr as { responseCode?: number })?.responseCode || 0) || undefined;
  throw new SmtpServiceError(
    formatSmtpError(lastErr, cfg, 'SMTP connection check failed', lastTried),
    502,
    'SMTP_VERIFY_FAILED',
    undefined,
    errCode || undefined,
    respCode,
  );
}

export interface SendReportEmailParams {
  toEmail: string;
  recipientName: string;
  emailType: 'analysis-report' | 'job-match' | 'confirmation' | 'improved-resume';
  payload?: PdfReportPayload;
  improvedResumeResult?: ImprovedResumeResult;
  originalFileName?: string;
  pdfBuffer?: Buffer;
  pdfFileName?: string;
}

function buildHtmlEmail(params: SendReportEmailParams): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.recipientName || 'there');

  if (params.emailType === 'improved-resume' && params.improvedResumeResult) {
    const imp = params.improvedResumeResult;
    const candidateName = imp.improvedResume.fullName || params.recipientName || 'Candidate';
    const subject = `ResumeIQ — Improved Resume PDF & Detailed Change Log (${candidateName})`;

    const highlightsHtml = (imp.optimizationHighlights || [])
      .map(
        (h) =>
          `<li style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#334155;">${escapeHtml(h)}</li>`,
      )
      .join('');

    const changesHtml = (imp.changeLog || [])
      .map(
        (c, idx) => `
      <div style="margin:0 0 14px;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
        <div style="background:#F1F5F9;padding:8px 14px;font-size:12px;font-weight:700;color:#0F172A;">
          ${idx + 1}. ${escapeHtml(c.section)}
        </div>
        <div style="padding:12px 14px;font-size:13px;line-height:1.55;">
          <div style="margin-bottom:8px;padding:8px 10px;background:#FEF2F2;border-left:3px solid #DC2626;border-radius:4px;color:#7F1D1D;">
            <strong style="font-size:11px;text-transform:uppercase;display:block;margin-bottom:3px;">Before (Original)</strong>
            ${escapeHtml(c.originalText || 'Not previously structured')}
          </div>
          <div style="margin-bottom:8px;padding:8px 10px;background:#ECFDF5;border-left:3px solid #059669;border-radius:4px;color:#065F46;">
            <strong style="font-size:11px;text-transform:uppercase;display:block;margin-bottom:3px;">After (Improved)</strong>
            ${escapeHtml(c.improvedText)}
          </div>
          <div style="font-size:12px;color:#475569;">
            <strong>Why changed:</strong> ${escapeHtml(c.reason)}
          </div>
        </div>
      </div>`,
      )
      .join('');

    const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:660px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
    <tr><td style="background:#0B1324;padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">ResumeIQ</div>
      <div style="font-size:13px;color:#94A3B8;margin-top:4px;">Improved Resume PDF &amp; Detailed Change Breakdown</div>
    </td></tr>
    <tr><td style="padding:28px;">
      <p style="margin:0 0 12px;font-size:14px;color:#334155;">Hello ${safeName},</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
        Your ATS-optimized resume PDF${params.originalFileName ? ` (based on <strong>${escapeHtml(params.originalFileName)}</strong>)` : ''} is attached and ready to submit.
      </p>

      <div style="margin:0 0 18px;padding:12px 14px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:6px;font-size:12.5px;line-height:1.55;color:#1E3A8A;">
        <strong>Factual Integrity Verified:</strong> ${escapeHtml(imp.preservedFactsNotice)}
      </div>

      ${
        highlightsHtml
          ? `<h3 style="margin:0 0 8px;font-size:14px;color:#0F172A;">Key Improvements Applied</h3>
             <ul style="margin:0 0 20px;padding-left:18px;">${highlightsHtml}</ul>`
          : ''
      }

      <h3 style="margin:0 0 12px;font-size:14px;color:#0F172A;">Detailed Section-by-Section Changes (${imp.changeLog.length})</h3>
      ${changesHtml || '<p style="font-size:13px;color:#475569;">Formatting and executive layout standardized while keeping all original details intact.</p>'}

      <p style="margin:20px 0 0;font-size:12px;color:#64748B;">This email was sent only upon your explicit confirmation inside ResumeIQ.</p>
    </td></tr>
  </table>
</body>
</html>`;

    const textChanges = (imp.changeLog || [])
      .map(
        (c, i) =>
          `${i + 1}. ${c.section}\n   BEFORE: ${c.originalText}\n   AFTER: ${c.improvedText}\n   WHY: ${c.reason}`,
      )
      .join('\n\n');

    const text = `ResumeIQ — Improved Resume PDF & Detailed Change Breakdown\n\nFactual Integrity Verified: ${imp.preservedFactsNotice}\n\nDetailed Changes (${imp.changeLog.length}):\n\n${textChanges}`;

    return { subject, html, text };
  }

  if (params.emailType === 'confirmation') {
    const subject = 'ResumeIQ — Email Delivery Confirmed';
    const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
    <tr><td style="background:#0B1324;padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">ResumeIQ</div>
      <div style="font-size:13px;color:#94A3B8;margin-top:4px;">AI Resume Analyzer &amp; Career Assistant</div>
    </td></tr>
    <tr><td style="padding:28px;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#0F172A;">SMTP Email Confirmation</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">Hello ${safeName},</p>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">This message confirms that your verified ResumeIQ email address can receive resume analysis reports, job match breakdowns, and attached executive PDF summaries.</p>
      <p style="margin:0;font-size:12px;color:#64748B;">Sent at ${escapeHtml(new Date().toUTCString())}</p>
    </td></tr>
  </table>
</body>
</html>`;
    return {
      subject,
      html,
      text: `Hello ${params.recipientName || 'there'},\n\nYour ResumeIQ email delivery is confirmed.\nSent at ${new Date().toUTCString()}`,
    };
  }

  const p = params.payload!;
  const isJobMatch = params.emailType === 'job-match' && p.jobMatch;
  const subject = isJobMatch
    ? `ResumeIQ Job Match Report: ${p.jobMatch!.jobTitle}${p.jobMatch!.companyName ? ` at ${p.jobMatch!.companyName}` : ''}`
    : `ResumeIQ Analysis Report: ${p.resume.fileName}`;

  const analysisSection = p.analysis
    ? `<div style="margin:18px 0;padding:16px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;">
        <div style="font-size:12px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Resume Quality &amp; AI ATS Readability</div>
        <div style="margin-top:8px;font-size:15px;color:#0F172A;">
          <strong>Quality Score:</strong> <span style="color:#2563EB;">${p.analysis.result.overallQualityScore}/100</span>
          &nbsp;&nbsp;|&nbsp;&nbsp;
          <strong>ATS Readability Estimate:</strong> ${p.analysis.result.atsReadabilityScore}/100
        </div>
        <p style="margin:10px 0 0;font-size:13px;line-height:1.6;color:#334155;">${escapeHtml(p.analysis.result.overallAssessment)}</p>
        <p style="margin:8px 0 0;font-size:11px;color:#64748B;"><em>${escapeHtml(p.analysis.result.atsDisclaimer)}</em></p>
      </div>`
    : '';

  const jobMatchSection = p.jobMatch
    ? `<div style="margin:18px 0;padding:16px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;">
        <div style="font-size:12px;font-weight:600;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Job Description Compatibility</div>
        <div style="margin-top:8px;font-size:15px;color:#0F172A;">
          <strong>${escapeHtml(p.jobMatch.jobTitle)}</strong>${p.jobMatch.companyName ? ` — ${escapeHtml(p.jobMatch.companyName)}` : ''}:
          <span style="color:#2563EB;font-weight:700;">${p.jobMatch.result.compatibilityScore}% Match</span>
        </div>
        <p style="margin:10px 0 0;font-size:13px;line-height:1.6;color:#334155;">${escapeHtml(p.jobMatch.result.executiveSummary)}</p>
        ${
          p.jobMatch.result.missingSkills.length > 0
            ? `<p style="margin:10px 0 0;font-size:13px;color:#B91C1C;"><strong>Key Missing Skills:</strong> ${escapeHtml(
                p.jobMatch.result.missingSkills
                  .slice(0, 8)
                  .map((s) => s.skill)
                  .join(', '),
              )}</p>`
            : ''
        }
      </div>`
    : '';

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
    <tr><td style="background:#0B1324;padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">ResumeIQ</div>
      <div style="font-size:13px;color:#94A3B8;margin-top:4px;">${escapeHtml(p.reportTitle || 'Career Analysis Report')}</div>
    </td></tr>
    <tr><td style="padding:28px;">
      <p style="margin:0 0 12px;font-size:14px;color:#334155;">Hello ${safeName},</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">Your requested ResumeIQ report for <strong>${escapeHtml(p.resume.fileName)}</strong> is ready.${params.pdfBuffer ? ' A formatted PDF copy is attached to this email.' : ''}</p>
      ${analysisSection}
      ${jobMatchSection}
      <p style="margin:20px 0 0;font-size:12px;color:#64748B;">This email was sent only upon your explicit request inside ResumeIQ.</p>
    </td></tr>
  </table>
</body>
</html>`;

  const text = `ResumeIQ Report: ${p.resume.fileName}\n\n${
    p.analysis
      ? `Overall Quality: ${p.analysis.result.overallQualityScore}/100 | ATS Readability Estimate: ${p.analysis.result.atsReadabilityScore}/100\n${p.analysis.result.overallAssessment}\n\n`
      : ''
  }${
    p.jobMatch
      ? `Job Match (${p.jobMatch.jobTitle}): ${p.jobMatch.result.compatibilityScore}%\n${p.jobMatch.result.executiveSummary}\n`
      : ''
  }`;

  return { subject, html, text };
}

export async function sendReportEmail(params: SendReportEmailParams): Promise<{
  messageId: string;
  accepted: string[];
  rejected: string[];
  sentAt: string;
}> {
  const cfg = createSmtpConfigOrThrow();
  const { subject, html, text } = buildHtmlEmail(params);

  const attachments =
    params.pdfBuffer && params.pdfFileName
      ? [
          {
            filename: params.pdfFileName,
            content: params.pdfBuffer,
            contentType: 'application/pdf',
          },
        ]
      : [];

  const mailOptions = {
    from: cfg.fromEmail,
    to: params.toEmail,
    subject,
    text,
    html,
    attachments,
  };

  const candidates = getEndpointCandidates(cfg, true);
  let lastErr: unknown = null;
  let lastTried: SmtpEndpointCandidate = candidates[0];

  for (const candidate of candidates) {
    lastTried = candidate;
    try {
      const transporter = buildTransporter(cfg, candidate);
      const info = await transporter.sendMail(mailOptions);
      const accepted = (info.accepted || []).map(String);
      const rejected = (info.rejected || []).map(String);

      if (accepted.length === 0 && rejected.length > 0) {
        throw new SmtpServiceError(
          `SMTP server rejected recipient (${rejected.join(', ')}). Check your account email and SMTP sender domain.`,
          502,
          'SMTP_RECIPIENT_REJECTED',
        );
      }

      lastWorkingEndpoint = { ...candidate, cfgKey: buildCfgKey(cfg) };
      return {
        messageId: info.messageId || 'sent',
        accepted,
        rejected,
        sentAt: new Date().toISOString(),
      };
    } catch (err) {
      if (err instanceof SmtpServiceError) {
        throw err;
      }
      lastErr = err;
      if (isAuthError(err)) {
        break;
      }
    }
  }

  const errCode = String((lastErr as { code?: string })?.code || '');
  const respCode = Number((lastErr as { responseCode?: number })?.responseCode || 0) || undefined;
  throw new SmtpServiceError(
    formatSmtpError(lastErr, cfg, 'SMTP delivery error', lastTried),
    502,
    'SMTP_SEND_FAILED',
    undefined,
    errCode || undefined,
    respCode,
  );
}
