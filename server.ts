import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

function createTtsClient() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PRAISE_PHRASE_TEXT: Record<string, string> = {
  explain_complete: 'مَا شَاءَ اللَّهُ! فَهِمْتَ الدَّرْسَ بِسُرْعَةٍ، هَيَّا نَبْدَأُ رِحْلَةَ النُّجُومِ!',
  letters_complete: 'عَمَلٌ رَائِعٌ! اكْتَشَفْتَ كُلَّ الْحُرُوفِ الثَّلَاثَةِ بِذَكَاءٍ وَإِتْقَانٍ!',
  words_complete: 'بَارَكَ اللَّهُ فِيكَ! اصْطَدْتَ الْحُرُوفَ اللَّثَوِيَّةَ وَسَطَ الْكَلِمَاتِ بِمَهَارَةٍ!',
  audio_perfect: 'مَا شَاءَ اللَّهُ تَبَارَكَ اللَّهُ! أُذُنُكَ مُنْتَبِهَةٌ وَإِجَابَاتُكَ رَائِعَةٌ يَا نَجْمَ التَّجْوِيدِ!',
  audio_good: 'مُحَاوَلَةٌ جَمِيلَةٌ جِدًّا! وَاصِلِ التَّدْرِيبَ وَسَتُصْبِحُ أَسْرَعَ وَأَمْهَرَ فِي الْمَرَّةِ الْقَادِمَةِ!',
  apply_complete: 'رَائِعٌ! بَارَكَ اللَّهُ فِي تِلَاوَتِكَ وَزَادَكَ عِلْمًا وَنُورًا يَا قَارِئَ الْقُرْآنِ!',
};

const PRAISE_DISK_CACHE_DIR = path.resolve(process.cwd(), '.cache', 'tts-praise');
const praiseWavCache = new Map<string, Buffer>();
const praiseWavInflight = new Map<string, Promise<Buffer>>();

let quotaCooldownUntil = 0;
let quotaCooldownKeyFingerprint = '';
let lastLoggedCooldownNoticeAt = 0;

class TtsServiceError extends Error {
  status: number;
  code: string;
  retryAfterSeconds?: number;

  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'TtsServiceError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function getKeyFingerprint(apiKey: string | undefined): string {
  if (!apiKey) return '';
  return crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
}

function getDiskCachePath(phraseId: string, text: string): string {
  const hash = crypto.createHash('sha256').update(`${phraseId}\n${text}`).digest('hex').slice(0, 12);
  return path.join(PRAISE_DISK_CACHE_DIR, `${phraseId}_${hash}.wav`);
}

function readDiskCachedWav(phraseId: string, text: string): Buffer | null {
  try {
    const filePath = getDiskCachePath(phraseId, text);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 44) return buf;
    }
  } catch {
    // Ignore disk cache read errors
  }
  return null;
}

function writeDiskCachedWav(phraseId: string, text: string, wavBuffer: Buffer): void {
  try {
    fs.mkdirSync(PRAISE_DISK_CACHE_DIR, { recursive: true });
    fs.writeFileSync(getDiskCachePath(phraseId, text), wavBuffer);
  } catch {
    // Ignore disk cache write errors
  }
}

function classifyGeminiTtsError(error: unknown): TtsServiceError {
  const errObj = error as { status?: number; code?: number; message?: string } | null;
  const rawMsg = errObj?.message || String(error || '');
  const numericStatus = Number(errObj?.status ?? errObj?.code);

  if (
    numericStatus === 429 ||
    rawMsg.includes('"code":429') ||
    rawMsg.includes('RESOURCE_EXHAUSTED')
  ) {
    return new TtsServiceError(
      429,
      'QUOTA_EXCEEDED',
      'تم الوصول للحد اليومي المجاني لصوت التشجيع حاليًا. يمكنك تفعيل مفتاح مدفوع في Settings > Secrets أو المحاولة لاحقًا.',
      120
    );
  }

  if (
    numericStatus === 403 ||
    numericStatus === 401 ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('API_KEY_INVALID')
  ) {
    return new TtsServiceError(
      403,
      'API_KEY_ERROR',
      'يرجى التحقق من صلاحية مفتاح Gemini API في Settings > Secrets.'
    );
  }

  return new TtsServiceError(
    502,
    'TTS_UPSTREAM_ERROR',
    'تعذر توليد الصوت التشجيعي حاليًا، يرجى المحاولة بعد قليل.'
  );
}

async function generateTtsWithTransientRetry(text: string): Promise<Buffer> {
  const ttsAi = createTtsClient();
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: 'Warm, joyful, encouraging Arabic teacher praising a child smoothly and clearly',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('TTS model returned empty audio data');
      }
      return Buffer.from(base64Audio, 'base64');
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiTtsError(err);
      if (classified.status === 429 || classified.status === 403 || attempt === 1) {
        throw classified;
      }
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }
  throw classifyGeminiTtsError(lastError);
}

async function synthesizePraiseWav(phraseId: string): Promise<Buffer> {
  const text = PRAISE_PHRASE_TEXT[phraseId];
  if (!text) {
    throw new TtsServiceError(400, 'INVALID_PHRASE_ID', 'معرّف العبارة التشجيعية غير صالح.');
  }

  const cacheKey = `${phraseId}:${text}`;
  const cached = praiseWavCache.get(cacheKey);
  if (cached) return cached;

  const diskCached = readDiskCachedWav(phraseId, text);
  if (diskCached) {
    praiseWavCache.set(cacheKey, diskCached);
    return diskCached;
  }

  const currentKeyFp = getKeyFingerprint(process.env.GEMINI_API_KEY);
  if (quotaCooldownKeyFingerprint !== currentKeyFp) {
    quotaCooldownUntil = 0;
    quotaCooldownKeyFingerprint = currentKeyFp;
  }

  if (Date.now() < quotaCooldownUntil) {
    throw new TtsServiceError(
      429,
      'QUOTA_EXCEEDED',
      'تم الوصول للحد اليومي المجاني لصوت التشجيع حاليًا. يمكنك تفعيل مفتاح مدفوع في Settings > Secrets أو المحاولة لاحقًا.',
      Math.max(1, Math.ceil((quotaCooldownUntil - Date.now()) / 1000))
    );
  }

  const existing = praiseWavInflight.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const wavBuffer = await generateTtsWithTransientRetry(text);
      praiseWavCache.set(cacheKey, wavBuffer);
      writeDiskCachedWav(phraseId, text, wavBuffer);
      return wavBuffer;
    } catch (err) {
      const serviceErr = err instanceof TtsServiceError ? err : classifyGeminiTtsError(err);
      if (serviceErr.status === 429) {
        quotaCooldownUntil = Date.now() + 2 * 60_000;
        quotaCooldownKeyFingerprint = currentKeyFp;
      }
      throw serviceErr;
    }
  })();

  praiseWavInflight.set(cacheKey, promise);
  promise.finally(() => {
    if (praiseWavInflight.get(cacheKey) === promise) {
      praiseWavInflight.delete(cacheKey);
    }
  });

  return promise;
}

function resolvePort(): number {
  const portEqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (portEqArg) {
    const cliPort = Number(portEqArg.slice('--port='.length));
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  const nginxPort = Number(process.env.NGINX_PORT);
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return defaultAppPort;
}

const PORT = resolvePort();
const IS_PROD = process.env.NODE_ENV === 'production';

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/tts/encourage', async (req, res) => {
    const phraseId = typeof req.query.id === 'string' ? req.query.id : '';
    if (!PRAISE_PHRASE_TEXT[phraseId]) {
      res.status(400).json({ error: 'Invalid praise phrase identifier.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'مفتاح Gemini API غير مضبوط على السيرفر.' });
      return;
    }

    try {
      const wavBuffer = await synthesizePraiseWav(phraseId);
      const hasVersion = typeof req.query.v === 'string' && req.query.v.length > 0;
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wavBuffer.length));
      res.setHeader('Cache-Control', hasVersion ? 'public, max-age=86400' : 'no-store');
      res.send(wavBuffer);
    } catch (error) {
      const serviceErr = error instanceof TtsServiceError ? error : classifyGeminiTtsError(error);
      if (serviceErr.status === 429) {
        if (Date.now() - lastLoggedCooldownNoticeAt > 60_000) {
          lastLoggedCooldownNoticeAt = Date.now();
          console.warn('[TTS Encourage Quota]: Free tier daily limit reached (429); cooling down requests.');
        }
        if (serviceErr.retryAfterSeconds) {
          res.setHeader('Retry-After', String(serviceErr.retryAfterSeconds));
        }
      } else {
        console.error('[TTS Encourage Error]:', serviceErr.code, serviceErr.message);
      }
      res.status(serviceErr.status).json({
        error: serviceErr.message,
        code: serviceErr.code,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          ...(disableHmr
            ? { ws: false, hmr: false }
            : { ws: { server: httpServer }, hmr: true }),
        },
        appType: 'spa',
      })
    );
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev server:', err);
      process.exit(1);
    });
    app.use((req, res, next) => {
      vitePromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.on('error', (err) => {
    console.error(`HTTP server error on port ${PORT}:`, err);
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
