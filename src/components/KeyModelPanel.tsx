import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { maskApiKey } from '../lib/rotationEngine';
import type {
  ApiKeyEntry,
  GeminiModelInfo,
  SolveAttemptLog,
} from '../types';

interface KeyModelPanelProps {
  apiKeys: ApiKeyEntry[];
  roundRobinCursor: number;
  rotationStrategy: 'round-robin' | 'failover-only';
  autoFallbackModel: boolean;
  simulateQuotaOnFirstAttempt: boolean;
  models: GeminiModelInfo[];
  selectedModelId: string;
  isSyncingModels: boolean;
  modelSyncMessage: string | null;
  modelSyncError: string | null;
  hasServerGeminiKey: boolean;
  attemptLogs: SolveAttemptLog[];
  onAddBulkKeys: (rawInput: string) => { addedCount: number };
  onRemoveKey: (id: string) => void;
  onResetKeyStatuses: () => void;
  onChangeStrategy: (strategy: 'round-robin' | 'failover-only') => void;
  onChangeAutoFallback: (enabled: boolean) => void;
  onChangeSimulateQuota: (enabled: boolean) => void;
  onSyncModels: () => void;
  onSelectModel: (modelId: string) => void;
  onMoveModelPriority: (modelId: string, direction: 'up' | 'down') => void;
}

export function KeyModelPanel({
  apiKeys,
  roundRobinCursor,
  rotationStrategy,
  autoFallbackModel,
  simulateQuotaOnFirstAttempt,
  models,
  selectedModelId,
  isSyncingModels,
  modelSyncMessage,
  modelSyncError,
  hasServerGeminiKey,
  attemptLogs,
  onAddBulkKeys,
  onRemoveKey,
  onResetKeyStatuses,
  onChangeStrategy,
  onChangeAutoFallback,
  onChangeSimulateQuota,
  onSyncModels,
  onSelectModel,
  onMoveModelPriority,
}: KeyModelPanelProps) {
  const [bulkInput, setBulkInput] = useState('');
  const [addFeedback, setAddFeedback] = useState<string | null>(null);

  const handleAddKeys = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkInput.trim()) {
      setAddFeedback('Hãy nhập ít nhất 1 API Key hợp lệ (tối thiểu 10 ký tự).');
      return;
    }
    const { addedCount } = onAddBulkKeys(bulkInput);
    if (addedCount === 0) {
      setAddFeedback(
        'Không có key mới nào được thêm (có thể key bị trùng hoặc sai định dạng).'
      );
      return;
    }
    setBulkInput('');
    setAddFeedback(`Đã thêm ${addedCount} API Key vào hàng đợi xoay vòng.`);
  };

  const activeKeyCount = apiKeys.filter((k) => k.status === 'active').length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Xoay vòng API Key & Tự động chuyển Model
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Thêm nhiều Gemini API Key để xoay vòng tránh hết quota giữa chừng, tự động tải danh sách model ưu tiên trả lời văn bản cho bài tập trắc nghiệm.
        </p>
      </div>

      {/* Section 1: Multi-API-Key Pool */}
      <section aria-labelledby="keys-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="keys-heading" className="text-base font-semibold text-slate-900">
              01. Hàng đợi API Key xoay vòng
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {apiKeys.length > 0
                ? `${activeKeyCount}/${apiKeys.length} key sẵn sàng · Con trỏ xoay vòng hiện tại: #${(roundRobinCursor % Math.max(activeKeyCount, 1)) + 1}`
                : hasServerGeminiKey
                  ? 'Đang dùng Gemini Key mặc định của máy chủ để thử nghiệm trực tiếp. Thêm danh sách key riêng bên dưới để kiểm thử xoay vòng hoặc đóng gói vào app Android.'
                  : 'Thêm 1 hoặc nhiều Gemini API Key (mỗi dòng 1 key) để bắt đầu xoay vòng.'}
            </p>
          </div>
          {apiKeys.length > 0 && (
            <button
              type="button"
              onClick={onResetKeyStatuses}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Gỡ trạng thái nghỉ 429</span>
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {/* Bulk add form */}
          <form onSubmit={handleAddKeys} className="space-y-3">
            <label
              htmlFor="bulk-api-keys"
              className="block text-sm font-medium text-slate-800"
            >
              Thêm nhiều API Key (mỗi dòng 1 key hoặc phân tách bằng dấu phẩy)
            </label>
            <textarea
              id="bulk-api-keys"
              rows={3}
              value={bulkInput}
              onChange={(e) => {
                setBulkInput(e.target.value);
                if (addFeedback) setAddFeedback(null);
              }}
              placeholder="AIzaSy...key_thu_1&#10;AIzaSy...key_thu_2&#10;AIzaSy...key_thu_3"
              className="w-full rounded-lg border border-slate-300 bg-slate-50/50 px-3 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {addFeedback ? (
                  <span className="text-blue-700 font-medium">{addFeedback}</span>
                ) : (
                  'Key chỉ dùng qua route máy chủ /api/gemini/* và được chèn vào AppConfig.kt khi xuất Android.'
                )}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm vào hàng xoay vòng</span>
              </button>
            </div>
          </form>

          {/* Strategy & Test controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">
                Chế độ xoay vòng key
              </div>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeStrategy('round-robin')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    rotationStrategy === 'round-robin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Xoay vòng đều (Round-Robin)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStrategy('failover-only')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    rotationStrategy === 'failover-only'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đổi khi gặp 429
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Mô phỏng lỗi hết quota (429) ở lượt đầu
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Bật để xem hệ thống tự động xoay key / đổi model dự phòng ngay lập tức.
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Mô phỏng lỗi hết quota 429 ở lượt đầu"
                checked={simulateQuotaOnFirstAttempt}
                onChange={(e) => onChangeSimulateQuota(e.target.checked)}
                className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
              />
            </div>
          </div>

          {/* Keys table */}
          <div className="pt-2 border-t border-slate-100">
            {apiKeys.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500">
                Chưa có API Key riêng nào trong khung. Máy chủ sẽ tự dùng Gemini Key mặc định cho trình giả lập cho đến khi bạn thêm key riêng.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Thứ tự</th>
                      <th className="py-2 pr-3 font-medium">Mã Key (ẩn)</th>
                      <th className="py-2 pr-3 font-medium">Trạng thái</th>
                      <th className="py-2 pr-3 font-medium text-right">Lượt gọi</th>
                      <th className="py-2 pl-3 font-medium text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {apiKeys.map((entry, idx) => {
                      const statusText =
                        entry.status === 'active'
                          ? 'Sẵn sàng'
                          : entry.status === 'cooldown'
                            ? 'Tạm nghỉ 429'
                            : 'Key không hợp lệ';
                      const statusColor =
                        entry.status === 'active'
                          ? 'text-emerald-700'
                          : entry.status === 'cooldown'
                            ? 'text-amber-700'
                            : 'text-red-700';

                      return (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                            #{idx + 1}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-slate-900">
                            {maskApiKey(entry.key)}
                          </td>
                          <td className={`py-2.5 pr-3 font-medium ${statusColor}`}>
                            {statusText}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-right text-slate-700">
                            {entry.usageCount}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <button
                              type="button"
                              aria-label={`Xóa ${entry.label}`}
                              onClick={() => onRemoveKey(entry.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Auto-synced Text-First Models */}
      <section aria-labelledby="models-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="models-heading" className="text-base font-semibold text-slate-900">
              02. Chọn Model & Ưu tiên dự phòng trả lời text
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động lọc bỏ model tạo nhạc/ảnh/embedding, ưu tiên model trả lời chữ tốc độ cao cho trắc nghiệm.
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncModels}
            disabled={isSyncingModels}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncingModels ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isSyncingModels ? 'Đang tải model...' : 'Cập nhật Model tự động'}
            </span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          {modelSyncMessage && (
            <div className="text-xs font-medium text-emerald-700">
              {modelSyncMessage}
            </div>
          )}
          {modelSyncError && (
            <div className="text-xs font-medium text-red-700">
              {modelSyncError}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Tự động chuyển model khác khi hết quota
              </div>
              <div className="text-xs text-slate-500">
                Khi model chính bị 429 trên tất cả key, tự động trượt xuống model tiếp theo trong danh sách ưu tiên.
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="Tự động chuyển model khác khi hết quota"
              checked={autoFallbackModel}
              onChange={(e) => onChangeAutoFallback(e.target.checked)}
              className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
            />
          </div>

          <div className="divide-y divide-slate-100">
            {models.map((model, idx) => {
              const isSelected = model.id === selectedModelId;
              return (
                <div
                  key={model.id}
                  className={`py-3 flex items-center justify-between gap-3 ${
                    isSelected ? 'bg-blue-50/40 -mx-5 px-5' : ''
                  }`}
                >
                  <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="radio"
                      name="primary-gemini-model"
                      checked={isSelected}
                      onChange={() => onSelectModel(model.id)}
                      className="mt-1 w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {model.displayName}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {model.id}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Ưu tiên #{idx + 1} · Nhóm {model.tier} · {model.description}
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Tăng ưu tiên cho ${model.id}`}
                      onClick={() => onMoveModelPriority(model.id, 'up')}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === models.length - 1}
                      aria-label={`Giảm ưu tiên cho ${model.id}`}
                      onClick={() => onMoveModelPriority(model.id, 'down')}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 3: Recent Rotation Execution History */}
      <section aria-labelledby="history-heading" className="space-y-3">
        <h2 id="history-heading" className="text-base font-semibold text-slate-900">
          03. Lịch sử xoay vòng & Chuyển model gần nhất
        </h2>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {attemptLogs.length === 0 ? (
            <div className="p-5 text-xs text-slate-500 text-center">
              Chưa có lượt gọi nào. Chạm chấm tròn trên điện thoại giả lập để chụp ảnh vào cache, rồi đè giữ để gửi Gemini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2.5 px-4 font-medium">Thời gian</th>
                    <th className="py-2.5 px-3 font-medium">Key sử dụng</th>
                    <th className="py-2.5 px-3 font-medium">Model</th>
                    <th className="py-2.5 px-3 font-medium">Kết quả</th>
                    <th className="py-2.5 px-4 font-medium text-right">Độ trễ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attemptLogs.slice(0, 10).map((log) => {
                    const outcomeColor =
                      log.outcome === 'success'
                        ? 'text-emerald-700'
                        : log.outcome === 'quota_429'
                          ? 'text-amber-700'
                          : 'text-red-700';
                    const outcomeLabel =
                      log.outcome === 'success'
                        ? 'Thành công'
                        : log.outcome === 'quota_429'
                          ? '429 Hết quota'
                          : log.outcome === 'model_not_found'
                            ? '404 Đổi model'
                            : 'Lỗi';

                    return (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleTimeString('vi-VN')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                          {log.keyLabel}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {log.modelId}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`font-medium ${outcomeColor}`}>
                            {outcomeLabel}
                          </span>
                          <span className="text-slate-500"> · {log.detail}</span>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                          {log.latencyMs} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
