import { useRef } from 'react';
import { Camera, History, Send, Trash2, Upload } from 'lucide-react';
import { PROMPT_PRESETS } from '../lib/quizBank';
import type { CachedScreenshot, SolvedAnswerLogEntry } from '../types';

interface PromptCachePanelProps {
  prompt: string;
  cache: CachedScreenshot[];
  answerLog: SolvedAnswerLogEntry[];
  isSolving: boolean;
  onChangePrompt: (nextPrompt: string) => void;
  onCaptureCurrentScreen: () => void;
  onUploadImageToCache: (file: File) => void;
  onRemoveCacheItem: (id: string) => void;
  onClearCache: () => void;
  onSendCacheToGemini: () => void;
  onShowLogInOverlay: () => void;
  onClearAnswerLog: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function PromptCachePanel({
  prompt,
  cache,
  answerLog,
  isSolving,
  onChangePrompt,
  onCaptureCurrentScreen,
  onUploadImageToCache,
  onRemoveCacheItem,
  onClearCache,
  onSendCacheToGemini,
  onShowLogInOverlay,
  onClearAnswerLog,
}: PromptCachePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadImageToCache(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Prompt trắc nghiệm & Bộ nhớ Cache ảnh
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tùy chỉnh câu lệnh gửi kèm ảnh để Gemini trả về đúng định dạng ngắn gọn nhất, đồng thời kiểm tra hàng đợi ảnh đã chụp bằng chấm tròn nổi.
        </p>
      </div>

      {/* Section 1: Custom Prompt */}
      <section aria-labelledby="prompt-heading" className="space-y-4">
        <div>
          <h2 id="prompt-heading" className="text-base font-semibold text-slate-900">
            01. Khung nhập Prompt cho Gemini
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Prompt này sẽ được đính kèm tự động cùng toàn bộ ảnh trong bộ nhớ cache mỗi khi bạn đè giữ chấm tròn nổi.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          {/* Quick preset buttons */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600">
              Mẫu prompt giải trắc nghiệm nhanh
            </div>
            <div className="flex flex-wrap gap-2">
              {PROMPT_PRESETS.map((preset) => {
                const isActive = prompt.trim() === preset.prompt.trim();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangePrompt(preset.prompt)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="gemini-prompt-textarea"
                className="text-sm font-medium text-slate-800"
              >
                Nội dung Prompt gửi lên AI
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {prompt.length} ký tự
              </span>
            </div>
            <textarea
              id="gemini-prompt-textarea"
              rows={4}
              value={prompt}
              onChange={(e) => onChangePrompt(e.target.value)}
              placeholder='Ví dụ: "Chỉ trả về đáp án A, B, C, D không giải thích gì thêm"'
              className="w-full rounded-lg border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Screenshot Cache Queue */}
      <section aria-labelledby="cache-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="cache-heading" className="text-base font-semibold text-slate-900">
              02. Ảnh chụp màn hình đang lưu trong Cache
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {cache.length} ảnh đang chờ gửi · Tối đa 8 ảnh mỗi lượt đè giữ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tải ảnh đề thi thật</span>
            </button>

            <button
              type="button"
              onClick={onCaptureCurrentScreen}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chụp màn hình vào cache</span>
            </button>

            {cache.length > 0 && (
              <button
                type="button"
                onClick={onClearCache}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa cache</span>
              </button>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          {cache.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">
                Bộ nhớ cache đang trống
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Hãy bấm 1 lần vào chấm tròn nổi trên điện thoại giả lập (hoặc tải ảnh đề trắc nghiệm từ máy) để gom nhiều câu hỏi vào cache trước khi đè giữ gửi Gemini.
              </p>
              <button
                type="button"
                onClick={onCaptureCurrentScreen}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chụp thử màn hình hiện tại</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {cache.map((item, idx) => (
                  <div
                    key={item.id}
                    className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                  >
                    <div className="aspect-[3/4] bg-white border-b border-slate-200 overflow-hidden">
                      <img
                        src={item.dataUrl}
                        alt={`Ảnh cache #${idx + 1} - ${item.sourceLabel}`}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          #{idx + 1} · {item.sourceLabel}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {formatBytes(item.sizeBytes)} ·{' '}
                          {new Date(item.capturedAt).toLocaleTimeString('vi-VN')}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Xóa ảnh cache số ${idx + 1}`}
                        onClick={() => onRemoveCacheItem(item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Sẵn sàng gửi {cache.length} ảnh kèm prompt hiện tại lên Gemini.
                </span>
                <button
                  type="button"
                  disabled={isSolving}
                  onClick={onSendCacheToGemini}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isSolving ? 'Đang gửi Gemini...' : `Gửi ${cache.length} ảnh lên Gemini`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Saved Solved Answer Log */}
      <section aria-labelledby="saved-log-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="saved-log-heading"
              className="text-base font-semibold text-slate-900"
            >
              03. Log đáp án đã giải
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {answerLog.length} đáp án đã lưu · Chạm 2 lần vào chấm tròn nổi để xem & vuốt cuộn
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onShowLogInOverlay}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem trong khung nổi</span>
            </button>

            <button
              type="button"
              onClick={onClearAnswerLog}
              disabled={answerLog.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xoá log đáp án</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {answerLog.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Chưa có log đáp án nào được lưu. Khi bạn đè giữ chấm tròn để gửi Gemini giải bài, đáp án sẽ tự động lưu tại đây.
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {answerLog.map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 py-3 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      #{entry.index} ·{' '}
                      {new Date(entry.timestamp).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}{' '}
                      · {entry.sourceLabel}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 whitespace-pre-wrap break-words">
                      {entry.answer}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {entry.modelId}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
