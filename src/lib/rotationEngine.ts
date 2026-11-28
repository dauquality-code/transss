import type { ApiKeyEntry, GeminiModelInfo } from '../types';

export type GeminiErrorKind =
  | 'quota_429'
  | 'invalid_key'
  | 'model_not_found'
  | 'error';

export const DEFAULT_TEXT_MODELS: GeminiModelInfo[] = [
  {
    id: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    description: 'Tốc độ cao, tối ưu đọc ảnh đề trắc nghiệm và trả lời văn bản ngắn.',
    tier: 'flash',
    supportsVision: true,
    priorityScore: 100,
    status: 'ready',
    cooldownUntil: null,
  },
  {
    id: 'gemini-3.1-flash-lite',
    displayName: 'Gemini 3.1 Flash Lite',
    description: 'Siêu nhẹ, quota rộng, ưu tiên dự phòng nhanh khi model chính chạm giới hạn.',
    tier: 'lite',
    supportsVision: true,
    priorityScore: 95,
    status: 'ready',
    cooldownUntil: null,
  },
  {
    id: 'gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash-Lite',
    description: 'Ổn định, phản hồi nhanh và tiết kiệm hạn mức cho câu hỏi trắc nghiệm ngắn.',
    tier: 'lite',
    supportsVision: true,
    priorityScore: 92,
    status: 'ready',
    cooldownUntil: null,
  },
  {
    id: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    description: 'Cân bằng giữa tốc độ nhận diện chữ trong ảnh và độ chính xác trắc nghiệm.',
    tier: 'flash',
    supportsVision: true,
    priorityScore: 86,
    status: 'ready',
    cooldownUntil: null,
  },
];

const DEPRECATED_PATTERNS = [
  /gemini-1\.0/i,
  /gemini-1\.5/i,
  /^gemini-pro$/i,
  /gemini-pro-vision/i,
  /gemini-2\.0/i,
];

const NON_TEXT_QA_PATTERNS = [
  /embedding/i,
  /imagen/i,
  /veo/i,
  /lyria/i,
  /-tts\b/i,
  /transcribe/i,
  /translate/i,
  /\blive\b/i,
  /native-audio/i,
  /-image\b/i,
  /nano-banana/i,
  /genie/i,
  /decision/i,
  /\baqa\b/i,
  /bisheng/i,
  /robotics/i,
  /computer-use/i,
  /deep-research/i,
  /omni/i,
];

export interface RawGeminiModel {
  name?: string;
  displayName?: string;
  description?: string;
  supportedActions?: string[];
  supportedGenerationMethods?: string[];
}

export function normalizeModelId(rawName: string): string {
  return rawName.trim().replace(/^models\//i, '');
}

export function isDeprecatedModel(modelId: string): boolean {
  const id = normalizeModelId(modelId);
  return DEPRECATED_PATTERNS.some((re) => re.test(id));
}

export function isTextAnsweringModel(raw: RawGeminiModel): boolean {
  const id = normalizeModelId(raw.name ?? '');
  if (!id || !id.toLowerCase().includes('gemini')) {
    return false;
  }
  if (isDeprecatedModel(id)) {
    return false;
  }
  if (NON_TEXT_QA_PATTERNS.some((re) => re.test(id))) {
    return false;
  }
  const actions = raw.supportedActions ?? raw.supportedGenerationMethods;
  if (Array.isArray(actions) && actions.length > 0) {
    const canGenerate = actions.some(
      (a) => a.toLowerCase() === 'generatecontent'
    );
    if (!canGenerate) {
      return false;
    }
  }
  return true;
}

export function scoreTextModelPriority(modelId: string): {
  tier: GeminiModelInfo['tier'];
  priorityScore: number;
} {
  const id = normalizeModelId(modelId).toLowerCase();
  if (id === 'gemini-4-hydrogen') {
    return { tier: 'flash', priorityScore: 100 };
  }
  if (id === 'gemini-3.1-flash-lite') {
    return { tier: 'lite', priorityScore: 95 };
  }
  if (id.includes('flash-lite') || id.includes('lite')) {
    return { tier: 'lite', priorityScore: 92 };
  }
  if (id.includes('hydrogen') || id.includes('flash')) {
    const versionBonus = id.includes('4') ? 8 : id.includes('3') ? 5 : 0;
    return { tier: 'flash', priorityScore: 86 + versionBonus };
  }
  if (id.includes('pro') || id.includes('neon') || id.includes('carbon')) {
    const versionBonus = id.includes('4') ? 6 : id.includes('3') ? 3 : 0;
    return { tier: 'pro', priorityScore: 78 + versionBonus };
  }
  return { tier: 'other', priorityScore: 65 };
}

export function filterAndPrioritizeTextModels(
  rawModels: RawGeminiModel[]
): GeminiModelInfo[] {
  const seen = new Set<string>();
  const filtered: GeminiModelInfo[] = [];

  for (const raw of rawModels) {
    if (!isTextAnsweringModel(raw)) continue;
    const id = normalizeModelId(raw.name ?? '');
    if (seen.has(id)) continue;
    seen.add(id);

    const { tier, priorityScore } = scoreTextModelPriority(id);
    filtered.push({
      id,
      displayName: raw.displayName?.trim() || formatModelTitle(id),
      description:
        raw.description?.trim() ||
        'Hỗ trợ đọc ảnh đề bài và trả về đáp án văn bản.',
      tier,
      supportsVision: true,
      priorityScore,
      status: 'ready',
      cooldownUntil: null,
    });
  }

  filtered.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) {
      return b.priorityScore - a.priorityScore;
    }
    return a.id.localeCompare(b.id);
  });

  return filtered.length > 0 ? filtered : [...DEFAULT_TEXT_MODELS];
}

export function formatModelTitle(id: string): string {
  return id
    .split('-')
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) {
    return '••••' + trimmed.slice(-2);
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function parseBulkApiKeys(
  rawInput: string,
  existingKeys: ApiKeyEntry[]
): ApiKeyEntry[] {
  const existingSet = new Set(existingKeys.map((k) => k.key.trim()));
  const tokens = rawInput
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10 && !/\s/.test(s));

  const added: ApiKeyEntry[] = [];
  let index = existingKeys.length + 1;

  for (const token of tokens) {
    if (existingSet.has(token)) continue;
    existingSet.add(token);
    added.push({
      id: `key-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      label: `Key #${index} (${maskApiKey(token)})`,
      key: token,
      status: 'active',
      cooldownUntil: null,
      usageCount: 0,
      lastError: null,
    });
    index += 1;
  }

  return added;
}

export function clearExpiredCooldowns(
  keys: ApiKeyEntry[],
  nowMs: number = Date.now()
): ApiKeyEntry[] {
  return keys.map((entry) => {
    if (
      entry.status === 'cooldown' &&
      entry.cooldownUntil !== null &&
      nowMs >= entry.cooldownUntil
    ) {
      return {
        ...entry,
        status: 'active',
        cooldownUntil: null,
        lastError: null,
      };
    }
    return entry;
  });
}

export interface RotationCandidate {
  keyId: string;
  keyLabel: string;
  apiKey: string | null; // null means use server default GEMINI_API_KEY
  modelId: string;
}

export function orderModelsForFallback(
  selectedModelId: string,
  availableModels: GeminiModelInfo[],
  autoFallbackModel: boolean
): string[] {
  const orderedIds: string[] = [];
  if (selectedModelId && !isDeprecatedModel(selectedModelId)) {
    orderedIds.push(selectedModelId);
  }
  if (autoFallbackModel) {
    for (const model of availableModels) {
      if (!orderedIds.includes(model.id) && !isDeprecatedModel(model.id)) {
        orderedIds.push(model.id);
      }
    }
  }
  if (orderedIds.length === 0) {
    orderedIds.push(DEFAULT_TEXT_MODELS[0].id);
  }
  return orderedIds;
}

export function buildRotationPlan(params: {
  keys: ApiKeyEntry[];
  roundRobinCursor: number;
  rotationStrategy: 'round-robin' | 'failover-only';
  selectedModelId: string;
  availableModels: GeminiModelInfo[];
  autoFallbackModel: boolean;
  nowMs?: number;
}): {
  candidates: RotationCandidate[];
  nextCursor: number;
} {
  const nowMs = params.nowMs ?? Date.now();
  const refreshedKeys = clearExpiredCooldowns(params.keys, nowMs);
  const usableKeys = refreshedKeys.filter((k) => k.status === 'active');
  const orderedModels = orderModelsForFallback(
    params.selectedModelId,
    params.availableModels,
    params.autoFallbackModel
  );

  // If user has no custom keys configured, fall back cleanly to server-managed default key
  // while still supporting multi-model quota failover!
  if (usableKeys.length === 0) {
    const candidates: RotationCandidate[] = orderedModels.map((modelId) => ({
      keyId: 'server-managed',
      keyLabel: 'Server Gemini Key (Mặc định)',
      apiKey: null,
      modelId,
    }));
    return { candidates, nextCursor: 0 };
  }

  const startOffset =
    params.rotationStrategy === 'round-robin'
      ? ((params.roundRobinCursor % usableKeys.length) + usableKeys.length) %
        usableKeys.length
      : 0;

  const rotatedKeys = [
    ...usableKeys.slice(startOffset),
    ...usableKeys.slice(0, startOffset),
  ];

  const candidates: RotationCandidate[] = [];
  // For each model in priority order, try all available keys in rotated order
  // so quota exhaustion on Key 1 rotates to Key 2 first, and if all keys exhaust
  // quota on Model 1, it automatically moves to Model 2!
  for (const modelId of orderedModels) {
    for (const entry of rotatedKeys) {
      candidates.push({
        keyId: entry.id,
        keyLabel: entry.label,
        apiKey: entry.key,
        modelId,
      });
    }
  }

  const nextCursor =
    params.rotationStrategy === 'round-robin'
      ? (startOffset + 1) % usableKeys.length
      : 0;

  return { candidates, nextCursor };
}

export function classifyGeminiError(err: unknown): {
  kind: GeminiErrorKind;
  message: string;
} {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : JSON.stringify(err);
  const sanitized = rawMessage.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]');
  const lower = sanitized.toLowerCase();

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      kind: 'quota_429',
      message: 'Hết quota (429 RESOURCE_EXHAUSTED) — tự động xoay vòng.',
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('401')
  ) {
    return {
      kind: 'invalid_key',
      message: 'API key không hợp lệ hoặc bị từ chối quyền (401/403).',
    };
  }

  if (
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('is not found')
  ) {
    return {
      kind: 'model_not_found',
      message: 'Model không khả dụng với key này (404) — chuyển model dự phòng.',
    };
  }

  return {
    kind: 'error',
    message: sanitized.slice(0, 160) || 'Lỗi kết nối Gemini API.',
  };
}
