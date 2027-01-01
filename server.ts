import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import {createServer as createViteServer} from 'vite';
import {GoogleGenAI} from '@google/genai';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({limit: '1mb'}));
app.use(express.urlencoded({extended: false, limit: '1mb'}));

const ALLOWED_AI_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

function sha512Upper(input: string): string {
  return crypto.createHash('sha512').update(input, 'utf8').digest('hex').toUpperCase();
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'cchenje@gmail.com';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    return {
      projectId: parsed.projectId || '',
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    return {projectId: '', firestoreDatabaseId: '(default)'};
  }
}

const firebaseAppletConfig = loadFirebaseConfig();

interface AdminPaynowRuntimeConfig {
  integrationId: string;
  integrationKey: string;
  returnUrl: string;
  resultUrl: string;
  updatedBy: string;
  updatedAt: string;
}

// In-memory runtime fallback hydrated from Super Admin-only Firestore doc privateConfig/paynow.
// Never logged, never written to local disk, and never sent back as plaintext.
let adminPaynowConfig: AdminPaynowRuntimeConfig | null = null;

function maskSecret(val: string): string {
  if (!val) return '';
  if (val.length <= 4) return '••••';
  return `••••${val.slice(-4)}`;
}

function isValidCallbackUrl(raw: string): boolean {
  if (!raw) return true;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getEffectivePaynowConfig(): {
  configured: boolean;
  source: 'env' | 'admin' | 'none';
  integrationId: string;
  integrationKey: string;
  returnUrl: string;
  resultUrl: string;
  updatedBy?: string;
  updatedAt?: string;
} {
  const envId = (process.env.PAYNOW_INTEGRATION_ID || '').trim();
  const envKey = (process.env.PAYNOW_INTEGRATION_KEY || '').trim();
  if (envId && envKey) {
    return {
      configured: true,
      source: 'env',
      integrationId: envId,
      integrationKey: envKey,
      returnUrl: (process.env.PAYNOW_RETURN_URL || '').trim(),
      resultUrl: (process.env.PAYNOW_RESULT_URL || '').trim(),
    };
  }
  if (adminPaynowConfig?.integrationId && adminPaynowConfig?.integrationKey) {
    return {
      configured: true,
      source: 'admin',
      ...adminPaynowConfig,
    };
  }
  return {
    configured: false,
    source: 'none',
    integrationId: '',
    integrationKey: '',
    returnUrl: '',
    resultUrl: '',
  };
}

let cachedGoogleCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedGoogleCerts).length > 0) {
    return cachedGoogleCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase token verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(3600, Math.max(60, Number(maxAgeMatch[1]))) : 300;
  cachedGoogleCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + ttlSec * 1000;
  return cachedGoogleCerts;
}

interface VerifiedUser {
  uid: string;
  email: string;
  idToken: string;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

function getFirestoreDocUrl(docPath: string): string {
  const dbId = encodeURIComponent(firebaseAppletConfig.firestoreDatabaseId);
  return `https://firestore.googleapis.com/v1/projects/${firebaseAppletConfig.projectId}/databases/${dbId}/documents/${docPath}`;
}

async function verifySuperAdmin(req: express.Request): Promise<VerifiedUser | null> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !firebaseAppletConfig.projectId) return null;

  const idToken = match[1].trim();
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = decodeBase64UrlJson<{alg?: string; kid?: string}>(parts[0]);
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBase64 = parts[2].replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(parts[2].length / 4) * 4, '=');
    const sigValid = verifier.verify(cert, Buffer.from(sigBase64, 'base64'));
    if (!sigValid) return null;

    const payload = decodeBase64UrlJson<{
      iss?: string;
      aud?: string;
      sub?: string;
      email?: string;
      email_verified?: boolean;
      exp?: number;
      iat?: number;
    }>(parts[1]);

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.iss !== `https://securetoken.google.com/${firebaseAppletConfig.projectId}` ||
      payload.aud !== firebaseAppletConfig.projectId ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 60
    ) {
      return null;
    }

    const email = payload.email.toLowerCase();
    if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
      return {uid: payload.sub, email, idToken};
    }

    const adminResp = await fetch(getFirestoreDocUrl(`admins/${encodeURIComponent(payload.sub)}`), {
      headers: {Authorization: `Bearer ${idToken}`},
    });
    if (!adminResp.ok) return null;
    const adminDoc = (await adminResp.json()) as {
      fields?: {adminRole?: {stringValue?: string}};
    };
    if (adminDoc.fields?.adminRole?.stringValue !== 'super_admin') return null;

    return {uid: payload.sub, email, idToken};
  } catch {
    return null;
  }
}

async function readPaynowDocFromFirestore(idToken: string): Promise<AdminPaynowRuntimeConfig | null> {
  try {
    const resp = await fetch(getFirestoreDocUrl('privateConfig/paynow'), {
      headers: {Authorization: `Bearer ${idToken}`},
    });
    if (!resp.ok) return null;
    const docData = (await resp.json()) as {
      fields?: {
        integrationId?: {stringValue?: string};
        integrationKey?: {stringValue?: string};
        returnUrl?: {stringValue?: string};
        resultUrl?: {stringValue?: string};
        updatedBy?: {stringValue?: string};
        updatedAt?: {stringValue?: string; timestampValue?: string};
      };
    };
    const f = docData.fields;
    const integrationId = f?.integrationId?.stringValue?.trim() || '';
    const integrationKey = f?.integrationKey?.stringValue?.trim() || '';
    if (!integrationId || !integrationKey) return null;
    return {
      integrationId,
      integrationKey,
      returnUrl: f?.returnUrl?.stringValue?.trim() || '',
      resultUrl: f?.resultUrl?.stringValue?.trim() || '',
      updatedBy: f?.updatedBy?.stringValue || '',
      updatedAt: f?.updatedAt?.timestampValue || f?.updatedAt?.stringValue || '',
    };
  } catch {
    return null;
  }
}

function getGatewayStatus() {
  const paynow = getEffectivePaynowConfig();
  return [
    {
      id: 'paynow',
      name: 'Paynow Zimbabwe',
      supportedMethods: ['EcoCash', 'OneMoney', 'InnBucks', 'Visa / Mastercard'],
      configured: paynow.configured,
      source: paynow.source,
      currency: 'USD / ZiG',
      note:
        paynow.source === 'env'
          ? 'Live checkout active via server environment secrets.'
          : paynow.source === 'admin'
            ? 'Live checkout active via Admin Paynow configuration.'
            : 'Configure Paynow Integration ID and Key in Admin Finance (or server secrets) to enable live checkout.',
    },
    {
      id: 'ecocash',
      name: 'EcoCash Direct',
      supportedMethods: ['Mobile Money USSD Push'],
      configured: Boolean(process.env.ECOCASH_MERCHANT_CODE && process.env.ECOCASH_API_KEY),
      source: process.env.ECOCASH_MERCHANT_CODE ? 'env' : 'none',
      currency: 'USD / ZiG',
      note: process.env.ECOCASH_MERCHANT_CODE
        ? 'Merchant code configured on server.'
        : 'Available via Paynow or direct EcoCash merchant credentials (ECOCASH_MERCHANT_CODE, ECOCASH_API_KEY).',
    },
    {
      id: 'innbucks',
      name: 'InnBucks',
      supportedMethods: ['InnBucks Wallet'],
      configured: Boolean(process.env.INNBUCKS_API_KEY),
      source: process.env.INNBUCKS_API_KEY ? 'env' : 'none',
      currency: 'USD',
      note: process.env.INNBUCKS_API_KEY
        ? 'API key configured on server.'
        : 'Available via Paynow or direct InnBucks merchant credentials (INNBUCKS_API_KEY).',
    },
    {
      id: 'payoneer',
      name: 'Payoneer',
      supportedMethods: ['Diaspora / International Cards & Accounts'],
      configured: Boolean(process.env.PAYONEER_API_KEY && process.env.PAYONEER_PROGRAM_ID),
      source: process.env.PAYONEER_API_KEY ? 'env' : 'none',
      currency: 'USD / GBP / EUR',
      note: process.env.PAYONEER_API_KEY
        ? 'Payoneer credentials configured on server.'
        : 'Subject to Payoneer business receiving approval (PAYONEER_API_KEY, PAYONEER_PROGRAM_ID).',
    },
  ];
}

function buildMaskedPaynowStatus() {
  const effective = getEffectivePaynowConfig();
  return {
    configured: effective.configured,
    source: effective.source,
    envOverride: effective.source === 'env',
    integrationId: effective.integrationId,
    hasIntegrationKey: Boolean(effective.integrationKey),
    integrationKeyMask: maskSecret(effective.integrationKey),
    returnUrl: effective.returnUrl,
    resultUrl: effective.resultUrl,
    updatedBy: effective.updatedBy || '',
    updatedAt: effective.updatedAt || '',
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ok: true, service: 'zimbabwe-maids-centre'});
});

app.get('/api/payments/gateways', (_req, res) => {
  res.json({gateways: getGatewayStatus()});
});

app.get('/api/admin/paynow-config', async (req, res) => {
  const admin = await verifySuperAdmin(req);
  if (!admin) {
    res.status(403).json({error: 'Super Admin authentication required.'});
    return;
  }

  // Hydrate in-memory runtime credentials from Super Admin-only Firestore store after restart.
  if (!adminPaynowConfig && !(process.env.PAYNOW_INTEGRATION_ID && process.env.PAYNOW_INTEGRATION_KEY)) {
    const stored = await readPaynowDocFromFirestore(admin.idToken);
    if (stored) {
      adminPaynowConfig = stored;
    }
  }

  res.json(buildMaskedPaynowStatus());
});

app.post('/api/admin/paynow-config', async (req, res) => {
  const admin = await verifySuperAdmin(req);
  if (!admin) {
    res.status(403).json({error: 'Super Admin authentication required.'});
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const integrationId = typeof body.integrationId === 'string' ? body.integrationId.trim() : '';
  const rawKey = typeof body.integrationKey === 'string' ? body.integrationKey.trim() : '';
  const returnUrl = typeof body.returnUrl === 'string' ? body.returnUrl.trim() : '';
  const resultUrl = typeof body.resultUrl === 'string' ? body.resultUrl.trim() : '';

  if (!/^[a-zA-Z0-9_-]{2,32}$/.test(integrationId)) {
    res.status(400).json({error: 'Enter a valid Paynow Integration ID (2–32 letters or digits).'});
    return;
  }

  const existingStored =
    adminPaynowConfig || (await readPaynowDocFromFirestore(admin.idToken));
  const integrationKey = rawKey || existingStored?.integrationKey || '';

  if (integrationKey.length < 8 || integrationKey.length > 160) {
    res.status(400).json({
      error: 'Enter a valid Paynow Integration Key (8–160 characters).',
    });
    return;
  }

  if (returnUrl.length > 300 || !isValidCallbackUrl(returnUrl)) {
    res.status(400).json({error: 'Return URL must be a valid public http(s) URL.'});
    return;
  }

  if (resultUrl.length > 300 || !isValidCallbackUrl(resultUrl)) {
    res.status(400).json({error: 'Result/Webhook URL must be a valid public http(s) URL.'});
    return;
  }

  const updatedAt = new Date().toISOString();
  const payload = {
    fields: {
      integrationId: {stringValue: integrationId},
      integrationKey: {stringValue: integrationKey},
      returnUrl: {stringValue: returnUrl},
      resultUrl: {stringValue: resultUrl},
      updatedBy: {stringValue: admin.email},
      updatedAt: {timestampValue: updatedAt},
    },
  };

  let persistedToFirestore = false;
  try {
    const writeResp = await fetch(getFirestoreDocUrl('privateConfig/paynow'), {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${admin.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    persistedToFirestore = writeResp.ok;
    if (!writeResp.ok) {
      const errBody = await writeResp.text();
      res.status(502).json({
        error: `Could not persist Paynow settings to database (${writeResp.status}). Ensure Firestore rules are deployed.`,
        detail: errBody.slice(0, 200),
      });
      return;
    }
  } catch {
    res.status(502).json({error: 'Unable to reach database while saving Paynow configuration.'});
    return;
  }

  adminPaynowConfig = {
    integrationId,
    integrationKey,
    returnUrl,
    resultUrl,
    updatedBy: admin.email,
    updatedAt,
  };

  res.json({
    ...buildMaskedPaynowStatus(),
    persistedToFirestore,
    message:
      process.env.PAYNOW_INTEGRATION_ID && process.env.PAYNOW_INTEGRATION_KEY
        ? 'Saved to database. Note: server environment secrets currently take priority over admin-saved keys.'
        : 'Paynow live checkout credentials saved and activated on the server.',
  });
});

app.delete('/api/admin/paynow-config', async (req, res) => {
  const admin = await verifySuperAdmin(req);
  if (!admin) {
    res.status(403).json({error: 'Super Admin authentication required.'});
    return;
  }

  try {
    await fetch(getFirestoreDocUrl('privateConfig/paynow'), {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${admin.idToken}`},
    });
  } catch {
    // Non-fatal if doc does not exist
  }

  adminPaynowConfig = null;
  res.json({
    ...buildMaskedPaynowStatus(),
    message: 'Admin-saved Paynow credentials cleared.',
  });
});

app.post('/api/payments/initiate', async (req, res) => {
  const {gateway, amount, reference, email, description} = req.body ?? {};
  const numericAmount = Number(amount);

  if (
    typeof reference !== 'string' ||
    reference.trim().length < 4 ||
    reference.length > 80 ||
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0 ||
    numericAmount > 50000
  ) {
    res.status(400).json({error: 'Invalid payment reference or amount.'});
    return;
  }

  if (gateway === 'paynow') {
    const paynow = getEffectivePaynowConfig();
    if (!paynow.configured) {
      res.status(503).json({
        configured: false,
        error:
          'Paynow merchant credentials are not configured yet. Configure them in Admin Finance or submit a pending EcoCash/Bank/Office reference for Finance verification.',
      });
      return;
    }

    try {
      const returnUrl = paynow.returnUrl || `${process.env.APP_URL || ''}/`;
      const resultUrl =
        paynow.resultUrl || `${process.env.APP_URL || ''}/api/payments/paynow/webhook`;

      const fields: Record<string, string> = {
        id: paynow.integrationId,
        reference: reference.trim(),
        amount: numericAmount.toFixed(2),
        additionalinfo: typeof description === 'string' ? description.slice(0, 120) : 'ZMC Payment',
        returnurl: returnUrl,
        resulturl: resultUrl,
        authemail: typeof email === 'string' ? email.slice(0, 120) : '',
        status: 'Message',
      };

      const hashInput = Object.values(fields).join('') + paynow.integrationKey;
      fields.hash = sha512Upper(hashInput);

      const response = await fetch('https://www.paynow.co.zw/interface/initiatetransaction', {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams(fields).toString(),
      });

      const raw = await response.text();
      const parsed = Object.fromEntries(new URLSearchParams(raw));

      if (parsed.status?.toLowerCase() === 'ok' && parsed.browserurl) {
        res.json({
          configured: true,
          status: 'initiated',
          browserUrl: parsed.browserurl,
          pollUrl: parsed.pollurl || '',
        });
        return;
      }

      res.status(502).json({
        configured: true,
        error: parsed.error || 'Paynow did not accept the transaction request.',
      });
    } catch {
      res.status(502).json({
        configured: true,
        error: 'Unable to reach Paynow gateway right now. Please try again shortly.',
      });
    }
    return;
  }

  res.status(503).json({
    configured: false,
    error: `Direct ${String(gateway || 'gateway')} API credentials are not configured yet. Submit your transaction reference as Pending so our Finance team can verify and activate your service.`,
  });
});

app.post('/api/payments/paynow/webhook', (req, res) => {
  const paynow = getEffectivePaynowConfig();
  if (!paynow.configured || !paynow.integrationKey) {
    res.status(503).send('Gateway not configured');
    return;
  }

  const body = req.body as Record<string, string>;
  const receivedHash = typeof body?.hash === 'string' ? body.hash.toUpperCase() : '';
  const valuesWithoutHash = Object.entries(body)
    .filter(([k]) => k.toLowerCase() !== 'hash')
    .map(([, v]) => String(v))
    .join('');
  const expectedHash = sha512Upper(valuesWithoutHash + paynow.integrationKey);

  if (!receivedHash || receivedHash.length !== expectedHash.length) {
    res.status(401).send('Invalid signature');
    return;
  }

  const valid = crypto.timingSafeEqual(
    Buffer.from(receivedHash, 'utf8'),
    Buffer.from(expectedHash, 'utf8'),
  );
  if (!valid) {
    res.status(401).send('Invalid signature');
    return;
  }

  res.status(200).send('OK');
});

app.get('/api/admin/ai-status', (_req, res) => {
  res.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    supportedModels: Array.from(ALLOWED_AI_MODELS),
    defaultModel: 'gemini-helium',
  });
});

app.post('/api/admin/ai-brief', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'AI Brief is unavailable because the server Gemini key is not configured. Check Settings > Secrets.',
    });
    return;
  }

  const {metrics, model, tone, customInstructions} = req.body ?? {};
  if (!metrics || typeof metrics !== 'object') {
    res.status(400).json({error: 'Missing operational metrics snapshot for briefing.'});
    return;
  }

  const selectedModel =
    typeof model === 'string' && ALLOWED_AI_MODELS.has(model) ? model : 'gemini-helium';
  const selectedTone =
    tone === 'concise' || tone === 'detailed' ? tone : 'executive';
  const safeCustom =
    typeof customInstructions === 'string' ? customInstructions.trim().slice(0, 500) : '';

  const safeMetricsJson = JSON.stringify(metrics).slice(0, 4000);
  const lengthGuide =
    selectedTone === 'concise'
      ? 'Keep it crisp: 3 short bullet takeaways and 2 priority actions.'
      : selectedTone === 'detailed'
        ? 'Provide a thorough operations brief covering revenue, hiring pipeline, verification health, alerts, and 4 concrete next actions.'
        : 'Provide a balanced executive brief: a 2-sentence health summary, 3 key insights, and 3 priority actions for today.';

  const systemInstruction = [
    'You are the operations analyst for Zimbabwe Maids Centre (ZMC), a domestic placement agency in Zimbabwe.',
    'Write plain, factual English grounded strictly in the provided JSON metrics. Do not invent numbers, names, or facts.',
    'Never include markdown code blocks or raw JSON.',
    lengthGuide,
    safeCustom ? `Additional agency focus: ${safeCustom}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  try {
    const interaction = await ai.interactions.create({
      model: selectedModel,
      input: `Generate today's Zimbabwe Maids Centre admin operations brief from these live aggregate metrics:\n${safeMetricsJson}`,
      system_instruction: systemInstruction,
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({error: 'The AI model returned an empty briefing. Please try again.'});
      return;
    }

    res.json({
      brief: text,
      model: selectedModel,
      generatedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to generate AI briefing right now.';
    res.status(502).json({error: message});
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zimbabwe Maids Centre server running on http://localhost:${PORT}`);
  });
}

startServer();
