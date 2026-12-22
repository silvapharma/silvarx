import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 5_500_000; // ~4 MB decoded image

function loadFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    return (parsed.projectId || '').trim();
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google auth certificates (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  certCache = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedFirebaseUser | null> {
  if (!FIREBASE_PROJECT_ID) {
    console.warn('verify-rx auth rejected: missing-project-id');
    return null;
  }
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    console.warn('verify-rx auth rejected: missing-bearer-header');
    return null;
  }
  const token = match[1].trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    console.warn('verify-rx auth rejected: malformed-jwt');
    return null;
  }

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
      console.warn('verify-rx auth rejected: unsupported-alg-or-kid');
      return null;
    }

    let certs = await getGoogleCerts(false);
    let pem = certs[header.kid];
    if (!pem) {
      certs = await getGoogleCerts(true);
      pem = certs[header.kid];
    }
    if (!pem) {
      console.warn('verify-rx auth rejected: unknown-kid');
      return null;
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signature = decodeBase64Url(parts[2]);
    if (!verifier.verify(pem, signature)) {
      console.warn('verify-rx auth rejected: invalid-signature');
      return null;
    }

    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) {
      console.warn('verify-rx auth rejected: aud-mismatch');
      return null;
    }
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
      console.warn('verify-rx auth rejected: iss-mismatch');
      return null;
    }
    if (typeof payload.sub !== 'string' || !payload.sub) {
      console.warn('verify-rx auth rejected: missing-sub');
      return null;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      console.warn('verify-rx auth rejected: token-expired');
      return null;
    }
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) {
      console.warn('verify-rx auth rejected: invalid-iat');
      return null;
    }
    if (payload.email_verified !== true) {
      console.warn('verify-rx auth rejected: email-not-verified');
      return null;
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: true,
    };
  } catch (err) {
    console.warn('verify-rx auth rejected:', err instanceof Error ? err.message : 'parse-error');
    return null;
  }
}

interface RxAiVerdict {
  isPrescription: boolean;
  hasPadHeader: boolean;
  hasDoctorSeal: boolean;
  hasDoctorSignature: boolean;
  isScreenOrEdited: boolean;
  isBlurryOrUnreadable: boolean;
  confidence: number;
  summaryBn: string;
  summaryEn: string;
}

const RX_VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    isPrescription: {
      type: 'boolean',
      description: 'True only if the image is a genuine medical prescription (Rx). False for unrelated photos, selfies, products, receipts, blank pages, or plain text notes.',
    },
    hasPadHeader: {
      type: 'boolean',
      description: 'True if the doctor prescription pad letterhead/header (doctor name, credentials, clinic/hospital name or logo area) is visibly present.',
    },
    hasDoctorSeal: {
      type: 'boolean',
      description: 'True if a stamped rubber seal or printed doctor registration/name stamp is visible.',
    },
    hasDoctorSignature: {
      type: 'boolean',
      description: 'True if a handwritten doctor signature is visible on the prescription.',
    },
    isScreenOrEdited: {
      type: 'boolean',
      description: 'True if the photo appears taken from another phone/computer screen, digitally edited/fabricated, or visibly tampered.',
    },
    isBlurryOrUnreadable: {
      type: 'boolean',
      description: 'True if the image is too blurry, dark, glared, or heavily cropped to verify header, seal, or signature.',
    },
    confidence: {
      type: 'integer',
      description: 'Confidence score from 0 to 100.',
    },
    summaryBn: {
      type: 'string',
      description: 'Short 1-sentence Bengali summary (max 120 chars) stating only what prescription elements are present or missing. Never include any patient name, age, phone, or diagnosis.',
    },
    summaryEn: {
      type: 'string',
      description: 'Short 1-sentence English summary (max 120 chars) stating only what prescription elements are present or missing. Never include any patient name, age, phone, or diagnosis.',
    },
  },
  required: [
    'isPrescription',
    'hasPadHeader',
    'hasDoctorSeal',
    'hasDoctorSignature',
    'isScreenOrEdited',
    'isBlurryOrUnreadable',
    'confidence',
    'summaryBn',
    'summaryEn',
  ],
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildFlagsFromVerdict(v: RxAiVerdict): string[] {
  const flags: string[] = [];
  if (!v.isPrescription) {
    flags.push('not_prescription');
  }
  if (!v.hasPadHeader) {
    flags.push('missing_header');
  }
  if (!v.hasDoctorSeal) {
    flags.push('missing_seal');
  }
  if (!v.hasDoctorSignature) {
    flags.push('missing_signature');
  }
  if (v.isScreenOrEdited) {
    flags.push('screen_or_edited');
  }
  if (v.isBlurryOrUnreadable) {
    flags.push('blurry');
  }
  return flags;
}

type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

function parseImagePayload(body: unknown): { mimeType: AllowedImageMime; data: string } | null {
  if (!body || typeof body !== 'object') return null;
  const obj = body as { imageDataUrl?: unknown; imageBase64?: unknown; mimeType?: unknown };

  if (typeof obj.imageDataUrl === 'string') {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(obj.imageDataUrl.trim());
    if (!match) return null;
    const rawMime = match[1].toLowerCase();
    const mimeType = (rawMime === 'image/jpg' ? 'image/jpeg' : rawMime) as AllowedImageMime;
    const data = match[2].replace(/\s+/g, '');
    if (!data || data.length > MAX_BASE64_LENGTH) return null;
    return { mimeType, data };
  }

  if (typeof obj.imageBase64 === 'string' && typeof obj.mimeType === 'string') {
    const rawMime = obj.mimeType.trim().toLowerCase();
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIME_TYPES.has(mimeType)) return null;
    const data = obj.imageBase64.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(data) || !data || data.length > MAX_BASE64_LENGTH) return null;
    return { mimeType: mimeType as AllowedImageMime, data };
  }

  return null;
}

function clampString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '7mb' }));

  app.post('/api/verify-rx', async (req: Request, res: Response): Promise<void> => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'সাইন-ইন সেশন যাচাই হয়নি। আবার সাইন-ইন করে চেষ্টা করুন।' });
      return;
    }

    const img = parseImagePayload(req.body);
    if (!img) {
      res.status(400).json({ error: 'অসমর্থিত ছবির ফরম্যাট। অনুগ্রহ করে JPEG, PNG বা WebP ছবি দিন।' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'সার্ভারে AI যাচাই সেবা সেটআপ করা নেই।',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        generation_config: { thinking_level: 'minimal' },
        system_instruction:
          'You are a strict pharmaceutical prescription (Rx) document quality verifier in Bangladesh. ' +
          'Inspect ONLY structural authenticity elements: (1) is it a real medical prescription, ' +
          '(2) is the doctor/clinic prescription pad header visible at the top, ' +
          '(3) is a doctor rubber stamp / seal visible, ' +
          '(4) is a handwritten doctor signature visible, ' +
          '(5) does it look photographed from a phone/monitor screen or digitally edited/forged, and ' +
          '(6) is it too blurry/dark/cropped to read. ' +
          'Never extract, store, or mention any patient name, age, gender, phone number, address, or diagnosis in your summary. ' +
          'Be careful and conservative: if a seal, signature, or pad header is missing, cut off, or not clearly visible, mark that field false.',
        input: [
          {
            type: 'image',
            mime_type: img.mimeType,
            data: img.data,
          },
          {
            type: 'text',
            text:
              'Verify this uploaded image against prescription authenticity standards and return the JSON verdict. ' +
              'Remember: do NOT include any patient details in summaryBn or summaryEn.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RX_VERDICT_SCHEMA,
        },
      });

      const rawText = (interaction.output_text || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty verification response from AI service.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<RxAiVerdict>;
      const verdict: RxAiVerdict = {
        isPrescription: parsed.isPrescription === true,
        hasPadHeader: parsed.hasPadHeader === true,
        hasDoctorSeal: parsed.hasDoctorSeal === true,
        hasDoctorSignature: parsed.hasDoctorSignature === true,
        isScreenOrEdited: parsed.isScreenOrEdited === true,
        isBlurryOrUnreadable: parsed.isBlurryOrUnreadable === true,
        confidence:
          typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
            ? Math.max(0, Math.min(100, Math.round(parsed.confidence)))
            : 0,
        summaryBn: clampString(parsed.summaryBn, 220),
        summaryEn: clampString(parsed.summaryEn, 220),
      };

      const flags = buildFlagsFromVerdict(verdict);
      const status = flags.length === 0 ? 'ok' : 'warning';

      res.json({
        status,
        flags,
        ...verdict,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('verify-rx error:', msg);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'AI verification quota reached temporarily. Try again shortly.',
        });
        return;
      }
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        res.status(503).json({
          error: 'AI verification key is invalid or unauthorized. Please check Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({
        error: 'Could not verify the photo right now. Please retry or submit for manual review.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req: Request, res: Response, next: NextFunction) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Silva Pharmaceuticals PLC server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
