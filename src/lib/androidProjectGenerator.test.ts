import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeKotlinString,
  generateAndroidProjectFiles,
  hexToAndroidColorLiteral,
} from './androidProjectGenerator';
import { DEFAULT_TEXT_MODELS } from './rotationEngine';
import type { AppSettings } from '../types';

test('escapeKotlinString safely escapes quotes, dollar signs, and newlines', () => {
  assert.equal(
    escapeKotlinString('Trả về "$A"\nkhông giải thích'),
    'Trả về \\"\\$A\\"\\nkhông giải thích'
  );
});

test('hexToAndroidColorLiteral converts 6-digit hex to Android ARGB Int literal', () => {
  assert.equal(hexToAndroidColorLiteral('#2563eb'), '0xFF2563EB.toInt()');
  assert.equal(hexToAndroidColorLiteral('invalid'), '0xFF111827.toInt()');
});

test('generateAndroidProjectFiles embeds live settings and required Android permissions', () => {
  const settings: AppSettings = {
    permissions: {
      overlayGranted: true,
      screenCaptureGranted: true,
      foregroundServiceEnabled: true,
    },
    dot: {
      color: '#EF4444',
      sizeDp: 34,
      opacity: 42,
      longPressMs: 650,
      autoClearCacheAfterSend: true,
      posXPercent: 80,
      posYPercent: 60,
    },
    answerBox: {
      widthDp: 180,
      heightDp: 90,
      boxColor: '#0F172A',
      boxOpacity: 75,
      hideBoxFrame: true,
      textColor: '#FDE047',
      textOpacity: 88,
      fontSizeSp: 16,
      posXPercent: 12,
      posYPercent: 14,
    },
    prompt: 'Chỉ trả về đáp án A, B, C, D không giải thích gì thêm',
    rotationStrategy: 'round-robin',
    autoFallbackModel: true,
    selectedModelId: 'gemini-4-hydrogen',
    apiKeys: [],
    roundRobinCursor: 0,
    simulateQuotaOnFirstAttempt: false,
  };

  const files = generateAndroidProjectFiles(settings, DEFAULT_TEXT_MODELS);
  const manifest = files.find((f) => f.path.endsWith('AndroidManifest.xml'));
  const config = files.find((f) => f.path.endsWith('AppConfig.kt'));
  const service = files.find((f) => f.path.endsWith('FloatingDotService.kt'));
  const activity = files.find((f) => f.path.endsWith('MainActivity.kt'));

  assert.ok(manifest);
  assert.ok(manifest.content.includes('android.permission.SYSTEM_ALERT_WINDOW'));
  assert.ok(
    manifest.content.includes('android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION')
  );

  assert.ok(config);
  assert.ok(config.content.includes('val sizeDp: Int = 34'));
  assert.ok(config.content.includes('val opacityPercent: Int = 42'));
  assert.ok(config.content.includes('val hideBoxFrame: Boolean = true'));
  assert.ok(config.content.includes('val textOpacityPercent: Int = 88'));
  assert.ok(config.content.includes('0xFFFDE047.toInt()'));

  assert.ok(service);
  assert.ok(service.content.includes('handleSingleTapCaptureToCache'));
  assert.ok(service.content.includes('handleLongPressSendToGemini'));
  assert.ok(service.content.includes('showAnswerLogOverlay'));
  assert.ok(service.content.includes('appendAnswerLog'));

  assert.ok(activity);
  assert.ok(activity.content.includes('Xoá log đáp án đã lưu'));
});
