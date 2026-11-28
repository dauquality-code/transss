export type WorkspaceTab = 'overlay' | 'keys' | 'prompt' | 'android';

export interface AndroidPermissions {
  overlayGranted: boolean; // SYSTEM_ALERT_WINDOW
  screenCaptureGranted: boolean; // MediaProjection
  foregroundServiceEnabled: boolean;
}

export interface FloatingDotConfig {
  color: string; // Hex color for monochrome dot
  sizeDp: number; // 16 - 72
  opacity: number; // 0 - 100
  longPressMs: number; // 350 - 1500
  autoClearCacheAfterSend: boolean;
  posXPercent: number; // 0 - 100 within phone viewport
  posYPercent: number; // 0 - 100 within phone viewport
}

export interface AnswerBoxConfig {
  widthDp: number; // 100 - 320
  heightDp: number; // 48 - 260
  boxColor: string; // Hex background color
  boxOpacity: number; // 0 - 100
  hideBoxFrame: boolean; // Hide box entirely, text-only mode
  textColor: string; // Hex text color
  textOpacity: number; // 0 - 100
  fontSizeSp: number; // 11 - 28
  posXPercent: number;
  posYPercent: number;
}

export type KeyHealthStatus = 'active' | 'cooldown' | 'invalid';

export interface ApiKeyEntry {
  id: string;
  label: string;
  key: string;
  status: KeyHealthStatus;
  cooldownUntil: number | null; // epoch ms
  usageCount: number;
  lastError: string | null;
}

export interface GeminiModelInfo {
  id: string;
  displayName: string;
  description: string;
  tier: 'flash' | 'lite' | 'pro' | 'other';
  supportsVision: boolean;
  priorityScore: number;
  status: 'ready' | 'cooldown';
  cooldownUntil: number | null;
}

export interface CachedScreenshot {
  id: string;
  capturedAt: number;
  sourceLabel: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataUrl: string;
  base64: string;
  sizeBytes: number;
}

export interface SolveAttemptLog {
  id: string;
  timestamp: number;
  keyLabel: string;
  modelId: string;
  outcome: 'success' | 'quota_429' | 'invalid_key' | 'model_not_found' | 'error';
  detail: string;
  latencyMs: number;
}

export interface SolvedAnswerLogEntry {
  id: string;
  index: number;
  timestamp: number;
  answer: string;
  modelId: string;
  sourceLabel: string;
  imageCount: number;
}

export interface SolveResponsePayload {
  answer: string;
  usedModel: string;
  usedKeyId: string;
  usedKeyLabel: string;
  rotated: boolean;
  attempts: SolveAttemptLog[];
}

export interface QuizSlide {
  id: string;
  subject: string;
  examTitle: string;
  questionNumber: number;
  questionText: string;
  options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }>;
  hintAnswer: 'A' | 'B' | 'C' | 'D';
}

export interface AppSettings {
  permissions: AndroidPermissions;
  dot: FloatingDotConfig;
  answerBox: AnswerBoxConfig;
  prompt: string;
  rotationStrategy: 'round-robin' | 'failover-only';
  autoFallbackModel: boolean;
  selectedModelId: string;
  apiKeys: ApiKeyEntry[];
  roundRobinCursor: number;
  simulateQuotaOnFirstAttempt: boolean;
}
