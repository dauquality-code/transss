import { useCallback, useEffect, useState } from 'react';
import JSZip from 'jszip';
import { AndroidCodePanel } from './components/AndroidCodePanel';
import { AndroidPhoneSimulator } from './components/AndroidPhoneSimulator';
import { KeyModelPanel } from './components/KeyModelPanel';
import { OverlayConfigPanel } from './components/OverlayConfigPanel';
import { PromptCachePanel } from './components/PromptCachePanel';
import { TopBar } from './components/TopBar';
import { generateAndroidProjectFiles } from './lib/androidProjectGenerator';
import { appendAnswerLog, parseStoredAnswerLog } from './lib/answerLog';
import { PROMPT_PRESETS, QUIZ_SLIDES, renderQuizSlideToPng } from './lib/quizBank';
import {
  buildRotationPlan,
  DEFAULT_TEXT_MODELS,
  parseBulkApiKeys,
} from './lib/rotationEngine';
import type {
  AppSettings,
  CachedScreenshot,
  GeminiModelInfo,
  SolveAttemptLog,
  SolvedAnswerLogEntry,
  WorkspaceTab,
} from './types';

const STORAGE_KEY = 'dotsolve_studio_settings_v1';
const ANSWER_LOG_STORAGE_KEY = 'dotsolve_answer_log_v1';

const DEFAULT_SETTINGS: AppSettings = {
  permissions: {
    overlayGranted: true,
    screenCaptureGranted: true,
    foregroundServiceEnabled: true,
  },
  dot: {
    color: '#0F172A',
    sizeDp: 36,
    opacity: 65,
    longPressMs: 600,
    autoClearCacheAfterSend: true,
    posXPercent: 100,
    posYPercent: 84,
  },
  answerBox: {
    widthDp: 210,
    heightDp: 68,
    boxColor: '#0F172A',
    boxOpacity: 85,
    hideBoxFrame: false,
    textColor: '#FFFFFF',
    textOpacity: 95,
    fontSizeSp: 16,
    posXPercent: 5,
    posYPercent: 78,
  },
  prompt: PROMPT_PRESETS[0].prompt,
  rotationStrategy: 'round-robin',
  autoFallbackModel: true,
  selectedModelId: DEFAULT_TEXT_MODELS[0].id,
  apiKeys: [],
  roundRobinCursor: 0,
  simulateQuotaOnFirstAttempt: false,
};

function loadSavedSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      permissions: {
        ...DEFAULT_SETTINGS.permissions,
        ...(parsed.permissions ?? {}),
      },
      dot: {
        ...DEFAULT_SETTINGS.dot,
        ...(parsed.dot ?? {}),
      },
      answerBox: {
        ...DEFAULT_SETTINGS.answerBox,
        ...(parsed.answerBox ?? {}),
      },
      apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overlay');
  const [mobilePane, setMobilePane] = useState<'config' | 'simulator'>('config');

  const [settings, setSettings] = useState<AppSettings>(loadSavedSettings);
  const [models, setModels] = useState<GeminiModelInfo[]>(DEFAULT_TEXT_MODELS);
  const [hasServerGeminiKey, setHasServerGeminiKey] = useState(true);
  const [isSyncingModels, setIsSyncingModels] = useState(false);
  const [modelSyncMessage, setModelSyncMessage] = useState<string | null>(null);
  const [modelSyncError, setModelSyncError] = useState<string | null>(null);

  const [slideIndex, setSlideIndex] = useState(0);
  const [customScreen, setCustomScreen] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    label: string;
    sizeBytes: number;
  } | null>(null);

  const [cache, setCache] = useState<CachedScreenshot[]>([]);
  const [captureFlashTick, setCaptureFlashTick] = useState(0);

  const [isSolving, setIsSolving] = useState(false);
  const [answerText, setAnswerText] = useState<string | null>('B');
  const [answerMeta, setAnswerMeta] = useState<string | null>(
    'Mẫu xem trước · Chạm chấm tròn để chụp và đè giữ để giải'
  );
  const [answerVisible, setAnswerVisible] = useState(true);
  const [overlayMode, setOverlayMode] = useState<'answer' | 'log'>('answer');
  const [answerLog, setAnswerLog] = useState<SolvedAnswerLogEntry[]>(() => {
    try {
      return parseStoredAnswerLog(
        window.localStorage.getItem(ANSWER_LOG_STORAGE_KEY)
      );
    } catch {
      return [];
    }
  });
  const [errorText, setErrorText] = useState<string | null>(null);
  const [attemptLogs, setAttemptLogs] = useState<SolveAttemptLog[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  // Persist user settings in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Persist solved answer log in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        ANSWER_LOG_STORAGE_KEY,
        JSON.stringify(answerLog)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [answerLog]);

  // Check server health & auto-fetch prioritized text models once on startup
  const syncModels = useCallback(
    async (explicitKey?: string) => {
      setIsSyncingModels(true);
      setModelSyncError(null);
      setModelSyncMessage(null);
      try {
        const firstActiveKey =
          explicitKey ??
          settings.apiKeys.find((k) => k.status === 'active')?.key ??
          undefined;

        const resp = await fetch('/api/gemini/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(firstActiveKey ? { apiKey: firstActiveKey } : {}),
        });
        const data = await resp.json();

        if (Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
          setSettings((prev) => {
            const exists = data.models.some(
              (m: GeminiModelInfo) => m.id === prev.selectedModelId
            );
            return exists
              ? prev
              : { ...prev, selectedModelId: data.models[0].id };
          });
        }

        if (!resp.ok) {
          setModelSyncError(
            data.error || 'Không thể tải danh sách model từ Gemini API.'
          );
        } else {
          setModelSyncMessage(
            `Đã đồng bộ tự động ${data.models.length} model ưu tiên trả lời văn bản (${
              data.source === 'custom-pool-key' ? 'từ Key trong danh sách' : 'từ Server Key'
            }).`
          );
        }
      } catch {
        setModelSyncError('Không kết nối được tới máy chủ /api/gemini/models.');
      } finally {
        setIsSyncingModels(false);
      }
    },
    [settings.apiKeys]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const hasKey = Boolean(data.hasServerGeminiKey);
        setHasServerGeminiKey(hasKey);
        if (hasKey) {
          void syncModels();
        }
      })
      .catch(() => {
        if (!active) return;
        setHasServerGeminiKey(false);
      });
    return () => {
      active = false;
    };
    // Run initial health check and automatic model sync once on startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeSlide = QUIZ_SLIDES[slideIndex];

  const captureCurrentScreenToCache = useCallback((): CachedScreenshot | null => {
    if (
      !settings.permissions.overlayGranted ||
      !settings.permissions.screenCaptureGranted
    ) {
      return null;
    }

    let item: CachedScreenshot;
    if (customScreen) {
      item = {
        id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        capturedAt: Date.now(),
        sourceLabel: customScreen.label,
        mimeType: customScreen.mimeType,
        dataUrl: customScreen.dataUrl,
        base64: customScreen.base64,
        sizeBytes: customScreen.sizeBytes,
      };
    } else {
      const rendered = renderQuizSlideToPng(activeSlide);
      item = {
        id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        capturedAt: Date.now(),
        sourceLabel: `${activeSlide.subject} · Câu ${activeSlide.questionNumber}`,
        mimeType: rendered.mimeType,
        dataUrl: rendered.dataUrl,
        base64: rendered.base64,
        sizeBytes: rendered.sizeBytes,
      };
    }

    setCache((prev) => [...prev.slice(-7), item]);
    setCaptureFlashTick((t) => t + 1);
    return item;
  }, [
    activeSlide,
    customScreen,
    settings.permissions.overlayGranted,
    settings.permissions.screenCaptureGranted,
  ]);

  const handleUploadImageToCache = useCallback((file: File) => {
    const allowed: Array<'image/png' | 'image/jpeg' | 'image/webp'> = [
      'image/png',
      'image/jpeg',
      'image/webp',
    ];
    if (!allowed.includes(file.type as 'image/png' | 'image/jpeg' | 'image/webp')) {
      setErrorText('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.');
      setAnswerVisible(true);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const base64 = dataUrl.split(',')[1] ?? '';
      const mimeType = file.type as 'image/png' | 'image/jpeg' | 'image/webp';
      const label = file.name.slice(0, 28);

      setCustomScreen({
        dataUrl,
        base64,
        mimeType,
        label,
        sizeBytes: file.size,
      });

      const cachedItem: CachedScreenshot = {
        id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        capturedAt: Date.now(),
        sourceLabel: label,
        mimeType,
        dataUrl,
        base64,
        sizeBytes: file.size,
      };
      setCache((prev) => [...prev.slice(-7), cachedItem]);
      setCaptureFlashTick((t) => t + 1);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleSolveCachedScreenshots = useCallback(async () => {
    if (isSolving) return;
    if (
      !settings.permissions.overlayGranted ||
      !settings.permissions.screenCaptureGranted
    ) {
      return;
    }

    let framesToSend = cache;
    if (framesToSend.length === 0) {
      const quickCapture = captureCurrentScreenToCache();
      if (!quickCapture) return;
      framesToSend = [quickCapture];
    }

    const plan = buildRotationPlan({
      keys: settings.apiKeys,
      roundRobinCursor: settings.roundRobinCursor,
      rotationStrategy: settings.rotationStrategy,
      selectedModelId: settings.selectedModelId,
      availableModels: models,
      autoFallbackModel: settings.autoFallbackModel,
    });

    setIsSolving(true);
    setErrorText(null);
    setOverlayMode('answer');
    setAnswerVisible(true);

    try {
      const resp = await fetch('/api/gemini/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: framesToSend.map((f) => ({
            mimeType: f.mimeType,
            data: f.base64,
          })),
          prompt: settings.prompt,
          candidates: plan.candidates,
          simulateQuotaOnFirstAttempt: settings.simulateQuotaOnFirstAttempt,
        }),
      });

      const data = await resp.json();
      const newAttempts: SolveAttemptLog[] = Array.isArray(data.attempts)
        ? data.attempts
        : [];

      if (newAttempts.length > 0) {
        setAttemptLogs((prev) => [...newAttempts.reverse(), ...prev].slice(0, 30));
      }

      const cooldownIds = new Set<string>(
        Array.isArray(data.cooldownKeyIds) ? data.cooldownKeyIds : []
      );
      const invalidIds = new Set<string>(
        Array.isArray(data.invalidKeyIds) ? data.invalidKeyIds : []
      );

      setSettings((prev) => ({
        ...prev,
        roundRobinCursor: plan.nextCursor,
        apiKeys: prev.apiKeys.map((entry) => {
          if (invalidIds.has(entry.id)) {
            return {
              ...entry,
              status: 'invalid',
              lastError: 'API key không hợp lệ',
            };
          }
          if (cooldownIds.has(entry.id)) {
            return {
              ...entry,
              status: 'cooldown',
              cooldownUntil: Date.now() + 60_000,
              lastError: 'Hết quota 429',
            };
          }
          if (resp.ok && data.usedKeyId === entry.id) {
            return {
              ...entry,
              status: 'active',
              usageCount: entry.usageCount + 1,
              lastError: null,
            };
          }
          return entry;
        }),
      }));

      if (!resp.ok) {
        setErrorText(data.error || 'Không nhận được đáp án từ Gemini.');
        setAnswerMeta(null);
      } else {
        setAnswerText(data.answer);
        setOverlayMode('answer');
        setAnswerMeta(
          `${data.usedModel} · ${data.usedKeyLabel}${
            data.rotated ? ' · Đã xoay vòng dự phòng' : ''
          }`
        );
        const sourceSummary =
          framesToSend.length === 1
            ? framesToSend[0].sourceLabel
            : `${framesToSend.length} ảnh (${framesToSend[0].sourceLabel}...)`;
        setAnswerLog((prev) =>
          appendAnswerLog(prev, {
            answer: String(data.answer ?? ''),
            modelId: String(data.usedModel ?? settings.selectedModelId),
            sourceLabel: sourceSummary,
            imageCount: framesToSend.length,
          })
        );
        if (settings.dot.autoClearCacheAfterSend) {
          setCache([]);
        }
      }
    } catch {
      setErrorText('Lỗi kết nối tới máy chủ xử lý Gemini.');
      setAnswerMeta(null);
    } finally {
      setIsSolving(false);
    }
  }, [
    cache,
    captureCurrentScreenToCache,
    isSolving,
    models,
    settings,
  ]);

  const handleExportAndroidZip = useCallback(async () => {
    setIsExporting(true);
    try {
      const files = generateAndroidProjectFiles(settings, models);
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'DotSolve-Android-Kotlin.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  }, [models, settings]);

  const handleAddBulkKeys = useCallback(
    (rawInput: string) => {
      const added = parseBulkApiKeys(rawInput, settings.apiKeys);
      if (added.length > 0) {
        setSettings((prev) => ({
          ...prev,
          apiKeys: [...prev.apiKeys, ...added],
        }));
      }
      return { addedCount: added.length };
    },
    [settings.apiKeys]
  );

  const handleDoubleTapShowLog = useCallback(() => {
    if (!settings.permissions.overlayGranted) return;
    setOverlayMode('log');
    setAnswerVisible(true);
  }, [settings.permissions.overlayGranted]);

  const handleClearAnswerLog = useCallback(() => {
    setAnswerLog([]);
  }, []);

  const handleMoveModelPriority = useCallback(
    (modelId: string, direction: 'up' | 'down') => {
      setModels((prev) => {
        const idx = prev.findIndex((m) => m.id === modelId);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        const next = [...prev];
        const [item] = next.splice(idx, 1);
        next.splice(targetIdx, 0, item);
        return next;
      });
    },
    []
  );

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setMobilePane('config');
        }}
        onExportZip={handleExportAndroidZip}
        isExporting={isExporting}
      />

      {/* Mobile View Switcher (Config vs Phone Simulator) */}
      <div className="lg:hidden px-4 pt-3">
        <div className="grid grid-cols-2 p-1 bg-slate-200/75 rounded-lg">
          <button
            type="button"
            onClick={() => setMobilePane('config')}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mobilePane === 'config'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Cấu hình ứng dụng
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('simulator')}
            className={`py-2 text-xs font-semibold rounded-md transition-colors ${
              mobilePane === 'simulator'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Giả lập Android ({cache.length})
          </button>
        </div>
      </div>

      {/* Main Two-Column Desktop Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col lg:flex-row items-start gap-8">
          {/* Left / Center Configuration Workspace */}
          <div
            className={`flex-1 min-w-0 w-full ${
              mobilePane === 'simulator' ? 'hidden lg:block' : 'block'
            }`}
          >
            {activeTab === 'overlay' && (
              <OverlayConfigPanel
                permissions={settings.permissions}
                dot={settings.dot}
                answerBox={settings.answerBox}
                answerLogCount={answerLog.length}
                onChangePermissions={(permissions) =>
                  setSettings((prev) => ({ ...prev, permissions }))
                }
                onChangeDot={(dot) => setSettings((prev) => ({ ...prev, dot }))}
                onChangeAnswerBox={(answerBox) => {
                  setSettings((prev) => ({ ...prev, answerBox }));
                  setAnswerVisible(true);
                }}
                onShowLogInOverlay={handleDoubleTapShowLog}
                onClearAnswerLog={handleClearAnswerLog}
                onResetDefaults={() => {
                  setSettings((prev) => ({
                    ...DEFAULT_SETTINGS,
                    apiKeys: prev.apiKeys,
                  }));
                  setOverlayMode('answer');
                  setAnswerVisible(true);
                }}
              />
            )}

            {activeTab === 'keys' && (
              <KeyModelPanel
                apiKeys={settings.apiKeys}
                roundRobinCursor={settings.roundRobinCursor}
                rotationStrategy={settings.rotationStrategy}
                autoFallbackModel={settings.autoFallbackModel}
                simulateQuotaOnFirstAttempt={settings.simulateQuotaOnFirstAttempt}
                models={models}
                selectedModelId={settings.selectedModelId}
                isSyncingModels={isSyncingModels}
                modelSyncMessage={modelSyncMessage}
                modelSyncError={modelSyncError}
                hasServerGeminiKey={hasServerGeminiKey}
                attemptLogs={attemptLogs}
                onAddBulkKeys={handleAddBulkKeys}
                onRemoveKey={(id) =>
                  setSettings((prev) => ({
                    ...prev,
                    apiKeys: prev.apiKeys.filter((k) => k.id !== id),
                  }))
                }
                onResetKeyStatuses={() =>
                  setSettings((prev) => ({
                    ...prev,
                    apiKeys: prev.apiKeys.map((k) => ({
                      ...k,
                      status: 'active',
                      cooldownUntil: null,
                      lastError: null,
                    })),
                  }))
                }
                onChangeStrategy={(rotationStrategy) =>
                  setSettings((prev) => ({ ...prev, rotationStrategy }))
                }
                onChangeAutoFallback={(autoFallbackModel) =>
                  setSettings((prev) => ({ ...prev, autoFallbackModel }))
                }
                onChangeSimulateQuota={(simulateQuotaOnFirstAttempt) =>
                  setSettings((prev) => ({ ...prev, simulateQuotaOnFirstAttempt }))
                }
                onSyncModels={() => syncModels()}
                onSelectModel={(selectedModelId) =>
                  setSettings((prev) => ({ ...prev, selectedModelId }))
                }
                onMoveModelPriority={handleMoveModelPriority}
              />
            )}

            {activeTab === 'prompt' && (
              <PromptCachePanel
                prompt={settings.prompt}
                cache={cache}
                answerLog={answerLog}
                isSolving={isSolving}
                onChangePrompt={(prompt) =>
                  setSettings((prev) => ({ ...prev, prompt }))
                }
                onCaptureCurrentScreen={captureCurrentScreenToCache}
                onUploadImageToCache={handleUploadImageToCache}
                onRemoveCacheItem={(id) =>
                  setCache((prev) => prev.filter((item) => item.id !== id))
                }
                onClearCache={() => setCache([])}
                onSendCacheToGemini={handleSolveCachedScreenshots}
                onShowLogInOverlay={handleDoubleTapShowLog}
                onClearAnswerLog={handleClearAnswerLog}
              />
            )}

            {activeTab === 'android' && (
              <AndroidCodePanel
                settings={settings}
                models={models}
                onExportZip={handleExportAndroidZip}
                isExporting={isExporting}
              />
            )}
          </div>

          {/* Right Persistent Interactive Android Simulator */}
          <div
            className={`w-full lg:w-auto lg:pl-8 lg:border-l lg:border-slate-200 ${
              mobilePane === 'config' ? 'hidden lg:block' : 'block'
            }`}
          >
            <AndroidPhoneSimulator
              permissions={settings.permissions}
              dot={settings.dot}
              answerBox={settings.answerBox}
              activeSlide={activeSlide}
              slideIndex={slideIndex}
              totalSlides={QUIZ_SLIDES.length}
              customScreenUrl={customScreen?.dataUrl ?? null}
              cacheCount={cache.length}
              isSolving={isSolving}
              answerText={answerText}
              answerMeta={answerMeta}
              answerVisible={answerVisible}
              overlayMode={overlayMode}
              answerLog={answerLog}
              errorText={errorText}
              captureFlashTick={captureFlashTick}
              onGrantPermissions={() =>
                setSettings((prev) => ({
                  ...prev,
                  permissions: {
                    overlayGranted: true,
                    screenCaptureGranted: true,
                    foregroundServiceEnabled: true,
                  },
                }))
              }
              onPrevSlide={() => {
                setCustomScreen(null);
                setSlideIndex(
                  (i) => (i - 1 + QUIZ_SLIDES.length) % QUIZ_SLIDES.length
                );
              }}
              onNextSlide={() => {
                setCustomScreen(null);
                setSlideIndex((i) => (i + 1) % QUIZ_SLIDES.length);
              }}
              onClearCustomScreen={() => setCustomScreen(null)}
              onTapCapture={captureCurrentScreenToCache}
              onDoubleTapShowLog={handleDoubleTapShowLog}
              onLongPressSolve={handleSolveCachedScreenshots}
              onHideAnswer={() => setAnswerVisible(false)}
              onUpdateDotPosition={(posXPercent, posYPercent) =>
                setSettings((prev) => ({
                  ...prev,
                  dot: { ...prev.dot, posXPercent, posYPercent },
                }))
              }
              onUpdateAnswerPosition={(posXPercent, posYPercent) =>
                setSettings((prev) => ({
                  ...prev,
                  answerBox: { ...prev.answerBox, posXPercent, posYPercent },
                }))
              }
              onResizeAnswerBox={(widthDp, heightDp) =>
                setSettings((prev) => ({
                  ...prev,
                  answerBox: { ...prev.answerBox, widthDp, heightDp },
                }))
              }
            />
          </div>
        </div>
      </main>
    </div>
  );
}
