import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentResponse,
} from '@google/genai';
import {
  classifyGeminiError,
  DEFAULT_TEXT_MODELS,
  filterAndPrioritizeTextModels,
  isDeprecatedModel,
  normalizeModelId,
  type RawGeminiModel,
} from './src/lib/rotationEngine.ts';
import type { SolveAttemptLog } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{2,80}$/;

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeKeyInput(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (trimmed.length < 10 || trimmed.length > 256 || /\s/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

interface IncomingCandidate {
  keyId: string;
  keyLabel: string;
  apiKey: string | null;
  modelId: string;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/gemini/models', async (req, res) => {
    try {
      const requestedKey = sanitizeKeyInput(req.body?.apiKey);
      const effectiveKey = requestedKey || process.env.GEMINI_API_KEY?.trim() || '';

      if (!effectiveKey) {
        res.status(400).json({
          error:
            'Chưa có GEMINI_API_KEY trên máy chủ hoặc trong danh sách key. Hãy cấu hình key trong Settings > Secrets hoặc thêm key vào khung xoay vòng.',
          models: DEFAULT_TEXT_MODELS,
        });
        return;
      }

      const ai = createGeminiClient(effectiveKey);
      const collected: RawGeminiModel[] = [];
      const pager = await ai.models.list();

      let count = 0;
      for await (const model of pager) {
        collected.push({
          name: model.name,
          displayName: model.displayName,
          description: model.description,
          supportedActions: model.supportedActions,
        });
        count += 1;
        if (count >= 120) break;
      }

      const prioritized = filterAndPrioritizeTextModels(collected);

      res.json({
        models: prioritized,
        totalDiscovered: collected.length,
        source: requestedKey ? 'custom-pool-key' : 'server-key',
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      const status =
        classified.kind === 'invalid_key'
          ? 401
          : classified.kind === 'quota_429'
            ? 429
            : 502;
      res.status(status).json({
        error: classified.message,
        kind: classified.kind,
        models: DEFAULT_TEXT_MODELS,
      });
    }
  });

  app.post('/api/gemini/solve', async (req, res) => {
    const rawImages = req.body?.images;
    const rawPrompt = req.body?.prompt;
    const rawCandidates = req.body?.candidates;
    const simulateQuotaOnFirstAttempt = Boolean(
      req.body?.simulateQuotaOnFirstAttempt
    );

    if (!Array.isArray(rawImages) || rawImages.length === 0 || rawImages.length > 8) {
      res.status(400).json({
        error: 'Cần gửi từ 1 đến 8 ảnh chụp màn hình trong bộ nhớ cache.',
      });
      return;
    }

    const validatedImages: Array<{ mimeType: string; data: string }> = [];
    for (const img of rawImages) {
      if (
        !img ||
        typeof img.mimeType !== 'string' ||
        !ALLOWED_MIME_TYPES.has(img.mimeType) ||
        typeof img.data !== 'string' ||
        img.data.length < 32 ||
        img.data.length > 8_000_000
      ) {
        res.status(400).json({
          error: 'Định dạng ảnh chụp màn hình không hợp lệ (chỉ hỗ trợ PNG, JPEG, WebP).',
        });
        return;
      }
      validatedImages.push({ mimeType: img.mimeType, data: img.data });
    }

    const promptText =
      typeof rawPrompt === 'string' && rawPrompt.trim().length > 0
        ? rawPrompt.trim().slice(0, 4000)
        : 'Chỉ trả về đáp án A, B, C, D tương ứng với câu hỏi trong ảnh. Không giải thích gì thêm.';

    const candidates: IncomingCandidate[] = [];
    if (Array.isArray(rawCandidates) && rawCandidates.length > 0) {
      for (const item of rawCandidates.slice(0, 24)) {
        if (!item || typeof item.modelId !== 'string') continue;
        const cleanModel = normalizeModelId(item.modelId);
        if (!MODEL_ID_REGEX.test(cleanModel) || isDeprecatedModel(cleanModel)) {
          continue;
        }
        candidates.push({
          keyId: typeof item.keyId === 'string' ? item.keyId.slice(0, 80) : 'server-managed',
          keyLabel:
            typeof item.keyLabel === 'string'
              ? item.keyLabel.slice(0, 80)
              : 'Server Gemini Key',
          apiKey: sanitizeKeyInput(item.apiKey),
          modelId: cleanModel,
        });
      }
    }

    if (candidates.length === 0) {
      candidates.push(
        {
          keyId: 'server-managed',
          keyLabel: 'Server Gemini Key (Mặc định)',
          apiKey: null,
          modelId: DEFAULT_TEXT_MODELS[0].id,
        },
        {
          keyId: 'server-managed',
          keyLabel: 'Server Gemini Key (Mặc định)',
          apiKey: null,
          modelId: DEFAULT_TEXT_MODELS[1].id,
        }
      );
    }

    const serverKey = process.env.GEMINI_API_KEY?.trim() || '';
    const attempts: SolveAttemptLog[] = [];
    const cooldownKeyIds = new Set<string>();
    const invalidKeyIds = new Set<string>();
    const skippedModels = new Set<string>();

    const parts = [
      ...validatedImages.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      })),
      { text: promptText },
    ];

    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      if (invalidKeyIds.has(candidate.keyId)) continue;
      if (skippedModels.has(candidate.modelId)) continue;

      const startedAt = Date.now();

      // Optional user-controlled test mode to observe live key/model failover on first attempt
      if (simulateQuotaOnFirstAttempt && i === 0 && candidates.length > 1) {
        if (candidate.keyId !== 'server-managed') {
          cooldownKeyIds.add(candidate.keyId);
        }
        attempts.push({
          id: `att-${startedAt}-${i}`,
          timestamp: startedAt,
          keyLabel: candidate.keyLabel,
          modelId: candidate.modelId,
          outcome: 'quota_429',
          detail: 'Mô phỏng 429 hết quota — tự động xoay sang key / model dự phòng.',
          latencyMs: 120,
        });
        continue;
      }

      const effectiveKey = candidate.apiKey || serverKey;
      if (!effectiveKey) {
        attempts.push({
          id: `att-${startedAt}-${i}`,
          timestamp: startedAt,
          keyLabel: candidate.keyLabel,
          modelId: candidate.modelId,
          outcome: 'invalid_key',
          detail:
            'Chưa có GEMINI_API_KEY trên máy chủ. Hãy cấu hình key trong Settings > Secrets hoặc thêm key vào danh sách xoay vòng.',
          latencyMs: Date.now() - startedAt,
        });
        continue;
      }

      try {
        const ai = createGeminiClient(effectiveKey);
        const supportsLowThinking =
          candidate.modelId === 'gemini-4-hydrogen' ||
          candidate.modelId === 'gemini-4-neon';

        const response: GenerateContentResponse = await ai.models.generateContent({
          model: candidate.modelId,
          contents: { parts },
          ...(supportsLowThinking
            ? { config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } }
            : {}),
        });

        const answerText = response.text?.trim();
        if (!answerText) {
          throw new Error('Model trả về nội dung rỗng.');
        }

        const latencyMs = Date.now() - startedAt;
        attempts.push({
          id: `att-${startedAt}-${i}`,
          timestamp: startedAt,
          keyLabel: candidate.keyLabel,
          modelId: candidate.modelId,
          outcome: 'success',
          detail: `Nhận đáp án thành công (${validatedImages.length} ảnh).`,
          latencyMs,
        });

        res.json({
          answer: answerText,
          usedModel: candidate.modelId,
          usedKeyId: candidate.keyId,
          usedKeyLabel: candidate.keyLabel,
          rotated: i > 0,
          attempts,
          cooldownKeyIds: Array.from(cooldownKeyIds),
          invalidKeyIds: Array.from(invalidKeyIds),
        });
        return;
      } catch (err) {
        const latencyMs = Date.now() - startedAt;
        const classified = classifyGeminiError(err);

        attempts.push({
          id: `att-${startedAt}-${i}`,
          timestamp: startedAt,
          keyLabel: candidate.keyLabel,
          modelId: candidate.modelId,
          outcome: classified.kind,
          detail: classified.message,
          latencyMs,
        });

        if (classified.kind === 'quota_429') {
          if (candidate.keyId !== 'server-managed') {
            cooldownKeyIds.add(candidate.keyId);
          }
          continue;
        }
        if (classified.kind === 'invalid_key') {
          if (candidate.keyId !== 'server-managed') {
            invalidKeyIds.add(candidate.keyId);
          }
          continue;
        }
        if (classified.kind === 'model_not_found') {
          skippedModels.add(candidate.modelId);
          continue;
        }
      }
    }

    const lastAttempt = attempts[attempts.length - 1];
    res.status(502).json({
      error:
        lastAttempt?.detail ||
        'Tất cả API Key và model dự phòng đều không thể trả về đáp án.',
      attempts,
      cooldownKeyIds: Array.from(cooldownKeyIds),
      invalidKeyIds: Array.from(invalidKeyIds),
    });
  });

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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DotSolve server running on http://localhost:${PORT}`);
  });
}

startServer();
