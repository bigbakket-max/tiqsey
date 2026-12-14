import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { ApiIntegrationsRuntimeService } from './apiIntegrations';

export const MANDATORY_SENDER_NAME = 'Tiqsey Support';
export const MANDATORY_SENDER_EMAIL = 'support@tiqsey.com';
export const MANDATORY_FROM_HEADER = `${MANDATORY_SENDER_NAME} <${MANDATORY_SENDER_EMAIL}>`;

const RESEND_API_BASE = 'https://api.resend.com';

export type TransactionalEmailTemplateType =
  | 'booking_confirmed'
  | 'booking_rejected'
  | 'booking_cancelled'
  | 'voucher_delivery'
  | 'payment_notification'
  | 'refund_notification'
  | 'account_verification'
  | 'password_reset'
  | 'test_email';

export interface SendTransactionalEmailInput {
  to: string;
  recipientName?: string;
  templateType: TransactionalEmailTemplateType;
  subject: string;
  text: string;
  html?: string;
  bookingId?: string;
  replyTo?: string;
  verifyWithResend?: boolean;
}

export interface EmailDeliveryLogRecord {
  id: string;
  provider: 'resend';
  resendEmailId: string;
  templateType: TransactionalEmailTemplateType;
  bookingId: string;
  fromHeader: string;
  verifiedFromHeader: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  deliveryStatus: 'sent' | 'failed' | 'unconfigured';
  httpStatus: number | null;
  errorMessage: string;
  senderVerified: boolean;
  createdAt: string;
}

export interface EmailSenderConfigStatus {
  provider: 'Resend';
  senderName: string;
  senderEmail: string;
  fromHeader: string;
  configuredFromEnv: string;
  hasApiKey: boolean;
  keySource: 'env' | 'vault' | 'none';
  isVerified: boolean;
  verifiedAt: string | null;
  verifiedResendEmailId: string | null;
  verifiedFromHeader: string | null;
  configError: string | null;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractEmailAddress(headerValue: string): string {
  const trimmed = String(headerValue || '').trim();
  const angleMatch = trimmed.match(/<([^>]+)>/);
  return (angleMatch ? angleMatch[1] : trimmed).trim().toLowerCase();
}

/**
 * Resolves the mandatory sender header exclusively on the backend using EMAIL_FROM_ADDRESS.
 * Explicitly blocks any onboarding@resend.dev fallback and enforces support@tiqsey.com.
 */
export function resolveTiqseyFromHeader(): {
  fromHeader: string;
  configuredRaw: string;
  configError: string | null;
} {
  const rawEnv = String(process.env.EMAIL_FROM_ADDRESS || '').trim();
  if (!rawEnv) {
    return {
      fromHeader: MANDATORY_FROM_HEADER,
      configuredRaw: '',
      configError: null,
    };
  }

  const extracted = extractEmailAddress(rawEnv);
  if (extracted === 'onboarding@resend.dev') {
    console.error(
      '[EmailService] Blocked prohibited sender onboarding@resend.dev in EMAIL_FROM_ADDRESS; enforcing Tiqsey Support <support@tiqsey.com>.'
    );
    return {
      fromHeader: MANDATORY_FROM_HEADER,
      configuredRaw: rawEnv,
      configError: 'Prohibited onboarding@resend.dev sender detected in EMAIL_FROM_ADDRESS; enforced Tiqsey Support <support@tiqsey.com>.',
    };
  }

  if (extracted !== MANDATORY_SENDER_EMAIL) {
    console.warn(
      `[EmailService] EMAIL_FROM_ADDRESS ("${rawEnv}") did not match mandatory ${MANDATORY_SENDER_EMAIL}; enforcing ${MANDATORY_FROM_HEADER}.`
    );
    return {
      fromHeader: MANDATORY_FROM_HEADER,
      configuredRaw: rawEnv,
      configError: `EMAIL_FROM_ADDRESS must use ${MANDATORY_SENDER_EMAIL}; enforced ${MANDATORY_FROM_HEADER}.`,
    };
  }

  return {
    fromHeader: MANDATORY_FROM_HEADER,
    configuredRaw: rawEnv,
    configError: null,
  };
}

/**
 * Resolves the Resend API key strictly on the backend (process.env.RESEND_API_KEY first,
 * falling back to the encrypted Admin API Integrations vault if configured for Resend).
 */
export function resolveResendApiKey(
  apiIntegrationsRuntime?: ApiIntegrationsRuntimeService | null
): { apiKey: string; source: 'env' | 'vault' | 'none' } {
  const envKey = String(process.env.RESEND_API_KEY || '').trim();
  if (envKey) {
    return { apiKey: envKey, source: 'env' };
  }

  try {
    const runtimeCfg = apiIntegrationsRuntime?.getDecryptedRuntimeConfig('email-smtp');
    if (runtimeCfg?.enabled) {
      const candidate = String(runtimeCfg.profile.apiKey || runtimeCfg.profile.apiSecret || '').trim();
      const endpoint = String(runtimeCfg.profile.endpointUrl || '').toLowerCase();
      if (candidate && (candidate.startsWith('re_') || endpoint.includes('resend.com'))) {
        return { apiKey: candidate, source: 'vault' };
      }
    }
  } catch {
    // Vault unavailable; fall through
  }

  return { apiKey: '', source: 'none' };
}

export function buildTiqseyHtmlEmail(subject: string, textBody: string): string {
  const paragraphs = textBody
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 14px;color:#334155;font-size:14px;line-height:1.6;">${escapeHtml(block).replace(
          /\n/g,
          '<br />'
        )}</p>`
    )
    .join('');

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;padding:20px 24px;">
        <div style="font-size:18px;font-weight:800;color:#ffffff;letter-spacing:-0.02em;">Tiqsey</div>
        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${escapeHtml(subject)}</div>
      </div>
      <div style="padding:24px;">
        ${paragraphs}
      </div>
      <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        Sent by <strong>${escapeHtml(MANDATORY_SENDER_NAME)}</strong> (${escapeHtml(MANDATORY_SENDER_EMAIL)})
      </div>
    </div>
  </body>
</html>`;
}

export function ensureEmailDeliverySchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS email_delivery_logs (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      resend_email_id TEXT,
      template_type TEXT NOT NULL,
      booking_id TEXT,
      from_header TEXT NOT NULL,
      verified_from_header TEXT,
      recipient_email TEXT NOT NULL,
      recipient_name TEXT,
      subject TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      http_status INTEGER,
      error_message TEXT,
      sender_verified INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_delivery_created_at ON email_delivery_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_email_delivery_booking_id ON email_delivery_logs(booking_id);
  `);
}

function getLatestVerifiedRecord(db: Database.Database): {
  verifiedAt: string | null;
  verifiedResendEmailId: string | null;
  verifiedFromHeader: string | null;
} {
  try {
    ensureEmailDeliverySchema(db);
    const row = db
      .prepare(
        `SELECT resend_email_id, verified_from_header, created_at
         FROM email_delivery_logs
         WHERE sender_verified = 1 AND delivery_status = 'sent'
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get() as
      | { resend_email_id?: string; verified_from_header?: string; created_at?: string }
      | undefined;

    if (row && extractEmailAddress(row.verified_from_header || '') === MANDATORY_SENDER_EMAIL) {
      return {
        verifiedAt: row.created_at || null,
        verifiedResendEmailId: row.resend_email_id || null,
        verifiedFromHeader: row.verified_from_header || null,
      };
    }
  } catch {
    // Table may not exist yet
  }
  return {
    verifiedAt: null,
    verifiedResendEmailId: null,
    verifiedFromHeader: null,
  };
}

export function getEmailSenderConfigStatus(
  db: Database.Database,
  apiIntegrationsRuntime?: ApiIntegrationsRuntimeService | null
): EmailSenderConfigStatus {
  const { fromHeader, configuredRaw, configError } = resolveTiqseyFromHeader();
  const { apiKey, source } = resolveResendApiKey(apiIntegrationsRuntime);
  const verified = getLatestVerifiedRecord(db);

  return {
    provider: 'Resend',
    senderName: MANDATORY_SENDER_NAME,
    senderEmail: MANDATORY_SENDER_EMAIL,
    fromHeader,
    configuredFromEnv: configuredRaw || MANDATORY_FROM_HEADER,
    hasApiKey: Boolean(apiKey),
    keySource: source,
    isVerified: Boolean(apiKey && verified.verifiedFromHeader),
    verifiedAt: verified.verifiedAt,
    verifiedResendEmailId: verified.verifiedResendEmailId,
    verifiedFromHeader: verified.verifiedFromHeader,
    configError,
  };
}

export function listRecentEmailDeliveryLogs(
  db: Database.Database,
  limit: number = 25
): EmailDeliveryLogRecord[] {
  ensureEmailDeliverySchema(db);
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const rows = db
    .prepare(
      `SELECT * FROM email_delivery_logs ORDER BY created_at DESC LIMIT ?`
    )
    .all(safeLimit) as any[];

  return rows.map((row) => ({
    id: row.id,
    provider: 'resend',
    resendEmailId: row.resend_email_id || '',
    templateType: row.template_type as TransactionalEmailTemplateType,
    bookingId: row.booking_id || '',
    fromHeader: row.from_header || MANDATORY_FROM_HEADER,
    verifiedFromHeader: row.verified_from_header || '',
    recipientEmail: row.recipient_email,
    recipientName: row.recipient_name || '',
    subject: row.subject,
    deliveryStatus: row.delivery_status as 'sent' | 'failed' | 'unconfigured',
    httpStatus: row.http_status ?? null,
    errorMessage: row.error_message || '',
    senderVerified: Boolean(row.sender_verified),
    createdAt: row.created_at,
  }));
}

async function verifyResendEmailFromHeader(
  apiKey: string,
  resendEmailId: string
): Promise<{ verified: boolean; actualFrom: string; error?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`${RESEND_API_BASE}/emails/${encodeURIComponent(resendEmailId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return {
        verified: false,
        actualFrom: '',
        error: `Resend verification lookup returned HTTP ${resp.status}`,
      };
    }

    const data = (await resp.json()) as { from?: string };
    const actualFrom = String(data?.from || '').trim();
    const actualEmail = extractEmailAddress(actualFrom);
    const matchesSupport = actualEmail === MANDATORY_SENDER_EMAIL;

    return {
      verified: matchesSupport,
      actualFrom,
      error: matchesSupport
        ? undefined
        : `Resend reported From header "${actualFrom || '(empty)'}", expected ${MANDATORY_SENDER_EMAIL}.`,
    };
  } catch (err: any) {
    return {
      verified: false,
      actualFrom: '',
      error: err?.message || 'Unable to verify From header with Resend API.',
    };
  }
}

/**
 * Central Resend transactional email dispatcher used across the entire Tiqsey website and Admin Panel.
 */
export async function sendTransactionalEmail(
  db: Database.Database,
  input: SendTransactionalEmailInput,
  apiIntegrationsRuntime?: ApiIntegrationsRuntimeService | null
): Promise<EmailDeliveryLogRecord> {
  ensureEmailDeliverySchema(db);

  const recipientEmail = String(input.to || '').trim();
  const recipientName = String(input.recipientName || '').trim();
  const subject = String(input.subject || '').trim().slice(0, 240);
  const text = String(input.text || '').trim();
  const html = input.html || buildTiqseyHtmlEmail(subject, text);
  const { fromHeader } = resolveTiqseyFromHeader();
  const { apiKey } = resolveResendApiKey(apiIntegrationsRuntime);

  const id = `eml-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const createdAt = new Date().toISOString();

  let deliveryStatus: 'sent' | 'failed' | 'unconfigured' = 'unconfigured';
  let resendEmailId = '';
  let verifiedFromHeader = '';
  let senderVerified = false;
  let httpStatus: number | null = null;
  let errorMessage = '';

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!recipientEmail || !emailRegex.test(recipientEmail)) {
    deliveryStatus = 'failed';
    errorMessage = 'Invalid or missing recipient email address.';
  } else if (!apiKey) {
    deliveryStatus = 'unconfigured';
    errorMessage =
      'RESEND_API_KEY is not configured on the backend server. Configure RESEND_API_KEY in server environment secrets (with tiqsey.com verified in Resend) to enable live delivery.';
    console.warn(
      `[EmailService] Skipped live Resend send (${input.templateType} -> ${recipientEmail}): RESEND_API_KEY not set.`
    );
  } else {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const resp = await fetch(`${RESEND_API_BASE}/emails`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [recipientEmail],
          reply_to: input.replyTo || MANDATORY_SENDER_EMAIL,
          subject,
          text,
          html,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      httpStatus = resp.status;
      const bodyText = await resp.text();
      let parsed: any = null;
      try {
        parsed = bodyText ? JSON.parse(bodyText) : null;
      } catch {
        parsed = null;
      }

      if (resp.ok && parsed?.id) {
        deliveryStatus = 'sent';
        resendEmailId = String(parsed.id);

        if (input.verifyWithResend) {
          const check = await verifyResendEmailFromHeader(apiKey, resendEmailId);
          verifiedFromHeader = check.actualFrom;
          senderVerified = check.verified;
          if (!check.verified && check.error) {
            errorMessage = check.error;
          }
        }
        console.log(
          `[EmailService] Sent ${input.templateType} via Resend (id=${resendEmailId}, from="${fromHeader}", to="${recipientEmail}"${
            verifiedFromHeader ? `, verifiedFrom="${verifiedFromHeader}"` : ''
          })`
        );
      } else {
        deliveryStatus = 'failed';
        errorMessage =
          parsed?.message ||
          parsed?.error?.message ||
          `Resend API rejected email send (HTTP ${resp.status}). Verify that tiqsey.com is verified in Resend and RESEND_API_KEY has sending permissions.`;
        console.error(
          `[EmailService] Failed ${input.templateType} via Resend (HTTP ${resp.status}): ${errorMessage}`
        );
      }
    } catch (err: any) {
      deliveryStatus = 'failed';
      errorMessage = err?.name === 'AbortError'
        ? 'Resend API request timed out after 10 seconds.'
        : err?.message || 'Network error while contacting Resend API.';
      console.error(`[EmailService] Exception sending ${input.templateType}:`, errorMessage);
    }
  }

  try {
    db.prepare(`
      INSERT INTO email_delivery_logs (
        id, provider, resend_email_id, template_type, booking_id,
        from_header, verified_from_header, recipient_email, recipient_name,
        subject, delivery_status, http_status, error_message, sender_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      'resend',
      resendEmailId,
      input.templateType,
      input.bookingId || '',
      fromHeader,
      verifiedFromHeader,
      recipientEmail,
      recipientName,
      subject,
      deliveryStatus,
      httpStatus,
      errorMessage,
      senderVerified ? 1 : 0,
      createdAt
    );
  } catch (dbErr) {
    console.warn('[EmailService] Failed to persist email_delivery_logs row:', dbErr);
  }

  return {
    id,
    provider: 'resend',
    resendEmailId,
    templateType: input.templateType,
    bookingId: input.bookingId || '',
    fromHeader,
    verifiedFromHeader,
    recipientEmail,
    recipientName,
    subject,
    deliveryStatus,
    httpStatus,
    errorMessage,
    senderVerified,
    createdAt,
  };
}
