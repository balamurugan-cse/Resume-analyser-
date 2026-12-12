import fs from 'fs';
import path from 'path';
import type { SupportedGeminiModel, SystemConfigStatus } from '../src/types/resume.ts';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
}

export const SUPPORTED_GEMINI_MODELS: SystemConfigStatus['availableModels'] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Fast, accurate structured analysis with standard API keys.',
    requiresPaidKey: false,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Deepest career reasoning (requires a billing-enabled Gemini API key).',
    requiresPaidKey: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    description: 'Ultra-low latency extraction and quick comparisons.',
    requiresPaidKey: false,
  },
];

const ALLOWED_MODEL_IDS = new Set<string>(SUPPORTED_GEMINI_MODELS.map((m) => m.id));

let cachedFirebaseConfig: FirebaseAppletConfig | null = null;

export function getFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedFirebaseConfig) {
    return cachedFirebaseConfig;
  }
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json is missing from the project root.');
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  cachedFirebaseConfig = JSON.parse(raw) as FirebaseAppletConfig;
  return cachedFirebaseConfig;
}

export function resolveGeminiModel(requestedModel?: string): SupportedGeminiModel {
  if (requestedModel && ALLOWED_MODEL_IDS.has(requestedModel)) {
    return requestedModel as SupportedGeminiModel;
  }
  const envModel = process.env.GEMINI_MODEL?.trim();
  if (envModel && ALLOWED_MODEL_IDS.has(envModel)) {
    return envModel as SupportedGeminiModel;
  }
  return 'gemini-4-hydrogen';
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export interface SmtpEnvStatus {
  configured: boolean;
  missingVars: string[];
  invalidPort: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromEmail: string;
}

const BARE_PROVIDER_SMTP_HOSTS: Record<string, string> = {
  'gmail.com': 'smtp.gmail.com',
  'mail.google.com': 'smtp.gmail.com',
  'mail.gmail.com': 'smtp.gmail.com',
  'smtp.google.com': 'smtp.gmail.com',
  'googlemail.com': 'smtp.gmail.com',
  'smtp.googlemail.com': 'smtp.gmail.com',
  'outlook.com': 'smtp-mail.outlook.com',
  'hotmail.com': 'smtp-mail.outlook.com',
  'live.com': 'smtp-mail.outlook.com',
  'office365.com': 'smtp.office365.com',
  'yahoo.com': 'smtp.mail.yahoo.com',
  'mail.yahoo.com': 'smtp.mail.yahoo.com',
  'icloud.com': 'smtp.mail.me.com',
  'zoho.com': 'smtp.zoho.com',
  'zoho.in': 'smtp.zoho.in',
};

export function inferProviderSmtpHostFromEmail(email: string): string | null {
  if (!email || !email.includes('@')) return null;
  const domain = email.split('@').pop()?.trim().toLowerCase() || '';
  return BARE_PROVIDER_SMTP_HOSTS[domain] || null;
}

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function extractValidPort(raw: string): number | null {
  if (!raw) return null;
  // Strictly integer string (e.g. "587", "465", "2525")
  if (/^\d{1,5}$/.test(raw)) {
    const direct = Number(raw);
    if (Number.isInteger(direct) && direct >= 1 && direct <= 65535) {
      return direct;
    }
  }
  // Only extract known standard SMTP submission ports if embedded in descriptive text like "587 (STARTTLS)"
  const stdMatch = raw.match(/\b(587|465|2525)\b/);
  if (stdMatch) {
    return Number(stdMatch[1]);
  }
  return null;
}

function normalizeSmtpHost(rawHost: string): string {
  let h = rawHost.replace(/^(?:https?|smtps?):\/\//i, '').replace(/\/+$/, '').trim();
  h = h.replace(/^(?:smtp_host\s*=\s*|host\s*:\s*)/i, '').trim();
  if (h.includes('@')) {
    const domain = h.split('@').pop()?.trim() || '';
    if (domain) h = domain;
  }
  const mapped = BARE_PROVIDER_SMTP_HOSTS[h.toLowerCase()];
  return mapped || h;
}

function isValidSmtpHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  // Must be a valid domain name with at least one dot and alphabetic TLD (e.g. smtp.gmail.com)
  // or a valid IPv4 address. Rejects placeholders like "123456" or "localhost" without dots.
  const domainRegex = /^(?=.{4,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;
  const ipv4Regex = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
  return domainRegex.test(host) || ipv4Regex.test(host);
}

function containsValidEmailAddress(val: string): boolean {
  return /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val);
}

export function getSmtpConfig(): SmtpEnvStatus {
  let host = cleanEnvValue(process.env.SMTP_HOST);
  let portRaw = cleanEnvValue(process.env.SMTP_PORT);
  let secureRaw = cleanEnvValue(process.env.SMTP_SECURE).toLowerCase();
  let user = cleanEnvValue(process.env.SMTP_USER);
  let password = cleanEnvValue(process.env.SMTP_PASSWORD);
  let fromEmail = cleanEnvValue(process.env.SMTP_FROM_EMAIL);

  // Detect accidental swap between SMTP_HOST and SMTP_PORT
  if (/^\d{2,5}$/.test(host) && portRaw.includes('.')) {
    const tmp = host;
    host = portRaw;
    portRaw = tmp;
  }

  // Detect accidental swap between SMTP_PORT and SMTP_SECURE
  if ((portRaw.toLowerCase() === 'true' || portRaw.toLowerCase() === 'false') && extractValidPort(secureRaw)) {
    const tmp = portRaw;
    portRaw = secureRaw;
    secureRaw = tmp.toLowerCase();
  }

  // Handle host:port format in SMTP_HOST
  host = host.replace(/^(?:https?|smtps?):\/\//i, '').replace(/\/+$/, '');
  if (host.includes(':')) {
    const [hostPart, portPart] = host.split(':');
    host = hostPart.trim();
    if (!extractValidPort(portRaw) && portPart) {
      portRaw = portPart.trim();
    }
  }

  host = normalizeSmtpHost(host);

  // Infer official SMTP host from SMTP_USER domain if host is missing/invalid/placeholder
  if (
    (!host || !isValidSmtpHostname(host) || host === 'smtp.example.com' || host === 'MY_SMTP_HOST') &&
    containsValidEmailAddress(user)
  ) {
    const inferred = inferProviderSmtpHostFromEmail(user);
    if (inferred) {
      host = inferred;
    }
  }

  user = user.replace(/^smtp_user\s*=\s*/i, '').trim();

  // Strip spaces from copied 16-character Gmail App Passwords (e.g. "abcd efgh ijkl mnop")
  if (
    password &&
    (host.toLowerCase().includes('gmail.com') ||
      host.toLowerCase().includes('googlemail.com') ||
      user.toLowerCase().endsWith('@gmail.com'))
  ) {
    password = password.replace(/\s+/g, '');
  }

  // Fall back to authenticated SMTP_USER as sender if SMTP_FROM_EMAIL is unset, invalid, or placeholder
  const isFromInvalidOrPlaceholder =
    !fromEmail ||
    !containsValidEmailAddress(fromEmail) ||
    fromEmail.toLowerCase().includes('example.com') ||
    fromEmail === 'MY_SMTP_FROM_EMAIL';
  if (
    isFromInvalidOrPlaceholder &&
    containsValidEmailAddress(user) &&
    !user.toLowerCase().includes('example.com')
  ) {
    fromEmail = `ResumeIQ <${user}>`;
  }

  const extractedPort = extractValidPort(portRaw) ?? extractValidPort(secureRaw);
  const invalidPort = portRaw.length > 0 && extractedPort === null;

  const missingVars: string[] = [];
  if (!host || !isValidSmtpHostname(host) || host === 'smtp.example.com' || host === 'MY_SMTP_HOST') {
    missingVars.push('SMTP_HOST (e.g. smtp.gmail.com)');
  }
  if (invalidPort) {
    missingVars.push('SMTP_PORT (587 or 465)');
  }
  if (!user || user === 'your-smtp-username' || user === 'MY_SMTP_USER') {
    missingVars.push('SMTP_USER');
  }
  if (!password || password === 'your-smtp-password' || password === 'MY_SMTP_PASSWORD') {
    missingVars.push('SMTP_PASSWORD');
  }
  if (
    !fromEmail ||
    !containsValidEmailAddress(fromEmail) ||
    fromEmail.toLowerCase().includes('example.com') ||
    fromEmail === 'MY_SMTP_FROM_EMAIL'
  ) {
    missingVars.push('SMTP_FROM_EMAIL (valid email address)');
  }

  // Port 25 is blocked on cloud runtimes; automatically upgrade to 587 (STARTTLS).
  let port = extractedPort ?? (secureRaw === 'true' ? 465 : 587);
  if (port === 25) {
    port = 587;
  }
  const secure =
    port === 465
      ? true
      : port === 587 || port === 2525
        ? false
        : secureRaw === 'true';

  return {
    configured: missingVars.length === 0,
    missingVars,
    invalidPort,
    host,
    port,
    secure,
    user,
    password,
    fromEmail,
  };
}

let cachedStorageCheck: { bucket: string; enabled: boolean; checkedAt: number } | null = null;

export async function isFirebaseStorageBucketEnabled(storageBucket: string): Promise<boolean> {
  if (!storageBucket) return false;
  const now = Date.now();
  if (
    cachedStorageCheck &&
    cachedStorageCheck.bucket === storageBucket &&
    now - cachedStorageCheck.checkedAt < 60_000
  ) {
    return cachedStorageCheck.enabled;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(storageBucket)}/o`,
      { method: 'GET', signal: controller.signal },
    );
    clearTimeout(timer);
    const enabled = res.status !== 404;
    cachedStorageCheck = { bucket: storageBucket, enabled, checkedAt: now };
    return enabled;
  } catch {
    return cachedStorageCheck?.enabled ?? false;
  }
}

let cachedSmtpHealth: { verified: boolean; message: string; checkedAt: number } | null = null;

async function checkSmtpHealthSafe(smtp: SmtpEnvStatus): Promise<{ verified: boolean; message: string }> {
  if (!smtp.configured) {
    return {
      verified: false,
      message: `SMTP secrets need real provider values in Settings > Secrets: ${smtp.missingVars.join(', ')}.`,
    };
  }

  const now = Date.now();
  if (cachedSmtpHealth && now - cachedSmtpHealth.checkedAt < 60_000) {
    return { verified: cachedSmtpHealth.verified, message: cachedSmtpHealth.message };
  }

  try {
    const { verifySmtpConnection } = await import('./emailService.ts');
    const verified = await verifySmtpConnection({ timeoutMs: 3500, skipFallback: false });
    cachedSmtpHealth = {
      verified: true,
      message: `SMTP authenticated & ready (${verified.host}:${verified.port}, ${verified.secure ? 'SSL/TLS' : 'STARTTLS'}).`,
      checkedAt: now,
    };
    return { verified: true, message: cachedSmtpHealth.message };
  } catch (err) {
    const raw = (err instanceof Error ? err.message : '').toLowerCase();
    const smtpCode = String((err as { smtpCode?: string })?.smtpCode || '').toUpperCase();
    const smtpResp = Number((err as { smtpResponseCode?: number })?.smtpResponseCode || 0);
    const tag = [smtpCode, smtpResp ? String(smtpResp) : ''].filter(Boolean).join(' / ');

    let safeMessage = tag
      ? `SMTP verification failed (${tag}). Click Test SMTP Connection for details.`
      : 'SMTP verification failed. Click Test SMTP Connection for details.';

    if (
      smtpCode === 'EAUTH' ||
      smtpResp === 535 ||
      smtpResp === 534 ||
      raw.includes('authentication failed') ||
      raw.includes('invalid login') ||
      raw.includes('app password')
    ) {
      safeMessage = raw.includes('gmail') || smtp.host.toLowerCase().includes('gmail')
        ? `Gmail rejected SMTP credentials (${tag || '535'}). Enable 2-Step Verification on your Google account, create a 16-character App Password, and save it as SMTP_PASSWORD in Settings > Secrets.`
        : `SMTP authentication failed (${tag || 'EAUTH'}). Verify SMTP_USER and SMTP_PASSWORD in Settings > Secrets.`;
    } else if (
      smtpCode === 'ENOTFOUND' ||
      smtpCode === 'EAI_AGAIN' ||
      smtpCode === 'EDNS' ||
      raw.includes('resolve smtp_host') ||
      raw.includes('enotfound')
    ) {
      safeMessage = `SMTP host could not be resolved (${tag || 'ENOTFOUND'}). Check SMTP_HOST in Settings > Secrets (e.g. smtp.gmail.com).`;
    } else if (
      smtpCode === 'ETIMEDOUT' ||
      smtpCode === 'ECONNREFUSED' ||
      smtpCode === 'ENETUNREACH' ||
      smtpCode === 'ESOCKET' ||
      raw.includes('timed out') ||
      raw.includes('refused')
    ) {
      safeMessage = `SMTP connection timed out or was refused (${tag || 'ETIMEDOUT'}). Verify SMTP_HOST (e.g. smtp.gmail.com) and SMTP_PORT (587 or 465) in Settings > Secrets.`;
    } else if (
      smtpCode === 'EPROTO' ||
      raw.includes('tls/ssl mismatch') ||
      raw.includes('wrong version number') ||
      raw.includes('starttls')
    ) {
      safeMessage = `SMTP TLS/SSL handshake failed (${tag || 'TLS'}). Use port 587 with SMTP_SECURE=false or port 465 with SMTP_SECURE=true.`;
    } else if (raw.includes('cert') || raw.includes('self-signed') || raw.includes('altname')) {
      safeMessage = `SMTP TLS certificate validation failed (${tag || 'CERT'}). Verify SMTP_HOST matches your provider's SMTP hostname.`;
    } else if (raw.includes('closed unexpectedly') || raw.includes('server closed the connection')) {
      safeMessage = `SMTP server closed the connection unexpectedly (${tag || 'ECONNECTION'}). Verify SMTP_PORT (587 or 465) and SMTP_SECURE settings.`;
    }
    cachedSmtpHealth = { verified: false, message: safeMessage, checkedAt: now };
    return { verified: false, message: safeMessage };
  }
}

export function clearSmtpHealthCache() {
  cachedSmtpHealth = null;
}

export async function getPublicConfigStatusAsync(): Promise<SystemConfigStatus> {
  let firebaseProjectId = '';
  let storageBucket = '';
  try {
    const fb = getFirebaseAppletConfig();
    firebaseProjectId = fb.projectId || '';
    storageBucket = fb.storageBucket || '';
  } catch {
    // Handled cleanly in UI config status
  }

  const smtp = getSmtpConfig();
  const [storageConfigured, smtpHealth] = await Promise.all([
    isFirebaseStorageBucketEnabled(storageBucket),
    checkSmtpHealthSafe(smtp),
  ]);

  return {
    geminiConfigured: isGeminiConfigured(),
    defaultModel: resolveGeminiModel(),
    availableModels: SUPPORTED_GEMINI_MODELS,
    smtpConfigured: smtp.configured,
    smtpVerified: smtpHealth.verified,
    smtpStatusMessage: smtpHealth.message,
    smtpMissingVars: smtp.missingVars,
    firebaseProjectId,
    storageBucket,
    storageConfigured,
  };
}

export function getPublicConfigStatus(): SystemConfigStatus {
  let firebaseProjectId = '';
  let storageBucket = '';
  try {
    const fb = getFirebaseAppletConfig();
    firebaseProjectId = fb.projectId || '';
    storageBucket = fb.storageBucket || '';
  } catch {
    // Handled cleanly in UI config status
  }

  const smtp = getSmtpConfig();

  return {
    geminiConfigured: isGeminiConfigured(),
    defaultModel: resolveGeminiModel(),
    availableModels: SUPPORTED_GEMINI_MODELS,
    smtpConfigured: smtp.configured,
    smtpVerified: cachedSmtpHealth?.verified ?? false,
    smtpStatusMessage:
      cachedSmtpHealth?.message ||
      (smtp.configured ? 'SMTP secrets present.' : `Missing server secrets: ${smtp.missingVars.join(', ')}.`),
    smtpMissingVars: smtp.missingVars,
    firebaseProjectId,
    storageBucket,
    storageConfigured: cachedStorageCheck?.enabled ?? false,
  };
}
