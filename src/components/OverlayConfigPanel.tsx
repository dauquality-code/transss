import { History, RotateCcw, Trash2 } from 'lucide-react';
import type {
  AndroidPermissions,
  AnswerBoxConfig,
  FloatingDotConfig,
} from '../types';

interface OverlayConfigPanelProps {
  permissions: AndroidPermissions;
  dot: FloatingDotConfig;
  answerBox: AnswerBoxConfig;
  answerLogCount: number;
  onChangePermissions: (next: AndroidPermissions) => void;
  onChangeDot: (next: FloatingDotConfig) => void;
  onChangeAnswerBox: (next: AnswerBoxConfig) => void;
  onShowLogInOverlay: () => void;
  onClearAnswerLog: () => void;
  onResetDefaults: () => void;
}

const DOT_SWATCHES = [
  { hex: '#0F172A', name: 'Đen than' },
  { hex: '#64748B', name: 'Xám trung tính' },
  { hex: '#FFFFFF', name: 'Trắng mờ' },
  { hex: '#2563EB', name: 'Xanh dương' },
  { hex: '#DC2626', name: 'Đỏ thẫm' },
  { hex: '#16A34A', name: 'Xanh lá' },
  { hex: '#D97706', name: 'Vàng hổ phách' },
];

const BOX_SWATCHES = [
  { hex: '#0F172A', name: 'Nền tối' },
  { hex: '#1E293B', name: 'Xám đậm' },
  { hex: '#FFFFFF', name: 'Trắng sáng' },
  { hex: '#FEF9C3', name: 'Vàng nhạt' },
];

const TEXT_SWATCHES = [
  { hex: '#FFFFFF', name: 'Trắng' },
  { hex: '#0F172A', name: 'Đen' },
  { hex: '#DC2626', name: 'Đỏ nổi bật' },
  { hex: '#2563EB', name: 'Xanh dương' },
  { hex: '#16A34A', name: 'Xanh lá' },
  { hex: '#FDE047', name: 'Vàng sáng' },
];

export function OverlayConfigPanel({
  permissions,
  dot,
  answerBox,
  answerLogCount,
  onChangePermissions,
  onChangeDot,
  onChangeAnswerBox,
  onShowLogInOverlay,
  onClearAnswerLog,
  onResetDefaults,
}: OverlayConfigPanelProps) {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Nút chấm tròn nổi & Khung đáp án
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cấp quyền hiển thị nổi Android, tùy chỉnh chấm tròn đơn sắc và giao diện trả lời trắc nghiệm theo thời gian thực.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClearAnswerLog}
            disabled={answerLogCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Xoá log ({answerLogCount})</span>
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Khôi phục mặc định</span>
          </button>
        </div>
      </div>

      {/* Section 1: Android Permissions */}
      <section aria-labelledby="perm-heading" className="space-y-4">
        <div>
          <h2 id="perm-heading" className="text-base font-semibold text-slate-900">
            01. Quyền hệ thống Android bắt buộc
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ứng dụng yêu cầu 2 quyền này trước khi khởi chạy dịch vụ nổi trên các ứng dụng thi trắc nghiệm khác.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900">
                Hiển thị trên ứng dụng khác
              </div>
              <div className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                android.permission.SYSTEM_ALERT_WINDOW
              </div>
            </div>
            <label className="inline-flex items-center gap-2.5 shrink-0">
              <span
                className={`text-xs font-medium ${
                  permissions.overlayGranted ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {permissions.overlayGranted ? 'Đã cấp quyền' : 'Chưa cấp'}
              </span>
              <input
                type="checkbox"
                aria-label="Cấp quyền hiển thị trên ứng dụng khác"
                checked={permissions.overlayGranted}
                onChange={(e) =>
                  onChangePermissions({
                    ...permissions,
                    overlayGranted: e.target.checked,
                  })
                }
                className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>

          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900">
                Chụp màn hình lưu bộ nhớ đệm
              </div>
              <div className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                MediaProjection · FOREGROUND_SERVICE_MEDIA_PROJECTION
              </div>
            </div>
            <label className="inline-flex items-center gap-2.5 shrink-0">
              <span
                className={`text-xs font-medium ${
                  permissions.screenCaptureGranted
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {permissions.screenCaptureGranted ? 'Đã cấp quyền' : 'Chưa cấp'}
              </span>
              <input
                type="checkbox"
                aria-label="Cấp quyền chụp màn hình MediaProjection"
                checked={permissions.screenCaptureGranted}
                onChange={(e) =>
                  onChangePermissions({
                    ...permissions,
                    screenCaptureGranted: e.target.checked,
                  })
                }
                className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Section 2: Floating Monochrome Dot */}
      <section aria-labelledby="dot-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 id="dot-heading" className="text-base font-semibold text-slate-900">
              02. Chấm tròn đơn sắc nổi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chạm 1 lần chụp ảnh lưu cache · Chạm 2 lần xem log đáp án đã giải · Đè giữ gửi toàn bộ ảnh trong cache lên Gemini.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
            {dot.sizeDp}dp · {dot.opacity}% mờ
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {/* Color swatches & hex picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="dot-color-input"
                className="text-sm font-medium text-slate-800"
              >
                Màu đơn sắc chấm tròn
              </label>
              <span className="text-xs font-mono uppercase text-slate-500">
                {dot.color}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {DOT_SWATCHES.map((swatch) => {
                const selected =
                  dot.color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    aria-label={`Chọn màu chấm tròn ${swatch.name}`}
                    title={swatch.name}
                    onClick={() => onChangeDot({ ...dot, color: swatch.hex })}
                    className={`w-8 h-8 rounded-full border transition-transform ${
                      selected
                        ? 'ring-2 ring-blue-600 ring-offset-2 scale-105 border-slate-300'
                        : 'border-slate-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
              <label className="inline-flex items-center gap-2 sm:pl-2.5 sm:border-l sm:border-slate-200 text-xs text-slate-600">
                <span>Tùy chọn</span>
                <input
                  id="dot-color-input"
                  type="color"
                  value={dot.color}
                  onChange={(e) => onChangeDot({ ...dot, color: e.target.value })}
                  className="w-8 h-8 rounded cursor-pointer border border-slate-200 bg-transparent"
                />
              </label>
            </div>
          </div>

          {/* Size & Opacity sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="dot-size-slider" className="font-medium text-slate-800">
                  Kích cỡ chấm tròn
                </label>
                <span className="font-mono tabular-nums text-xs text-slate-600">
                  {dot.sizeDp} dp
                </span>
              </div>
              <input
                id="dot-size-slider"
                type="range"
                min={14}
                max={72}
                step={1}
                value={dot.sizeDp}
                onChange={(e) =>
                  onChangeDot({ ...dot, sizeDp: Number(e.target.value) })
                }
                className="w-full"
              />
              <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>14 dp</span>
                <span>40 dp</span>
                <span>72 dp</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label
                  htmlFor="dot-opacity-slider"
                  className="font-medium text-slate-800"
                >
                  Độ mờ hiển thị (0–100%)
                </label>
                <span className="font-mono tabular-nums text-xs text-slate-600">
                  {dot.opacity}%
                </span>
              </div>
              <input
                id="dot-opacity-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={dot.opacity}
                onChange={(e) =>
                  onChangeDot({ ...dot, opacity: Number(e.target.value) })
                }
                className="w-full"
              />
              <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>0% (Tàng hình)</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* Long press duration + Auto clear cache */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label
                  htmlFor="dot-longpress-slider"
                  className="font-medium text-slate-800"
                >
                  Thời gian đè giữ gửi AI
                </label>
                <span className="font-mono tabular-nums text-xs text-slate-600">
                  {dot.longPressMs} ms
                </span>
              </div>
              <input
                id="dot-longpress-slider"
                type="range"
                min={350}
                max={1500}
                step={50}
                value={dot.longPressMs}
                onChange={(e) =>
                  onChangeDot({ ...dot, longPressMs: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-800">
                  Tự xóa cache sau khi gửi
                </div>
                <div className="text-xs text-slate-500">
                  Dọn sạch ảnh chụp cũ ngay khi Gemini trả đáp án.
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Tự xóa cache sau khi gửi Gemini"
                checked={dot.autoClearCacheAfterSend}
                onChange={(e) =>
                  onChangeDot({
                    ...dot,
                    autoClearCacheAfterSend: e.target.checked,
                  })
                }
                className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Floating Answer Box & Text-Only Mode */}
      <section aria-labelledby="answer-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2
              id="answer-heading"
              className="text-base font-semibold text-slate-900"
            >
              03. Khung vuông hiển thị đáp án & Chế độ chỉ chữ
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tùy chỉnh kích thước, độ mờ khung vuông hoặc ẩn hẳn khung để chỉ hiển thị văn bản đáp án nổi.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
            {answerBox.widthDp}×{answerBox.heightDp}dp
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {/* Hide box frame toggle */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Ẩn khung vuông, chỉ để lại chữ
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Xóa hoàn toàn nền và viền hộp; chỉ chữ đáp án nổi trực tiếp trên màn hình đề thi.
              </div>
            </div>
            <label className="inline-flex items-center gap-2.5 shrink-0">
              <span className="text-xs font-medium text-slate-600">
                {answerBox.hideBoxFrame ? 'Đang ẩn khung' : 'Hiện khung vuông'}
              </span>
              <input
                type="checkbox"
                aria-label="Ẩn khung vuông chỉ để lại chữ"
                checked={answerBox.hideBoxFrame}
                onChange={(e) =>
                  onChangeAnswerBox({
                    ...answerBox,
                    hideBoxFrame: e.target.checked,
                  })
                }
                className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>

          {/* Box size & opacity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="box-width-slider" className="font-medium text-slate-800">
                  Chiều rộng
                </label>
                <span className="font-mono tabular-nums text-xs text-slate-600">
                  {answerBox.widthDp} dp
                </span>
              </div>
              <input
                id="box-width-slider"
                type="range"
                min={90}
                max={300}
                step={5}
                value={answerBox.widthDp}
                onChange={(e) =>
                  onChangeAnswerBox({
                    ...answerBox,
                    widthDp: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label
                  htmlFor="box-height-slider"
                  className="font-medium text-slate-800"
                >
                  Chiều cao
                </label>
                <span className="font-mono tabular-nums text-xs text-slate-600">
                  {answerBox.heightDp} dp
                </span>
              </div>
              <input
                id="box-height-slider"
                type="range"
                min={44}
                max={240}
                step={4}
                value={answerBox.heightDp}
                onChange={(e) =>
                  onChangeAnswerBox({
                    ...answerBox,
                    heightDp: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label
                  htmlFor="box-opacity-slider"
                  className={`font-medium ${
                    answerBox.hideBoxFrame ? 'text-slate-400' : 'text-slate-800'
                  }`}
                >
                  Độ mờ khung vuông
                </label>
                <span className="font-mono tabular-nums text-xs text-slate-600">
                  {answerBox.hideBoxFrame ? '0%' : `${answerBox.boxOpacity}%`}
                </span>
              </div>
              <input
                id="box-opacity-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={answerBox.hideBoxFrame}
                value={answerBox.boxOpacity}
                onChange={(e) =>
                  onChangeAnswerBox({
                    ...answerBox,
                    boxOpacity: Number(e.target.value),
                  })
                }
                className="w-full disabled:opacity-40"
              />
            </div>
          </div>

          {/* Box background color (only active when frame visible) */}
          {!answerBox.hideBoxFrame && (
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="box-color-input"
                  className="text-sm font-medium text-slate-800"
                >
                  Màu nền khung vuông
                </label>
                <span className="text-xs font-mono uppercase text-slate-500">
                  {answerBox.boxColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {BOX_SWATCHES.map((swatch) => {
                  const selected =
                    answerBox.boxColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      aria-label={`Chọn màu nền khung ${swatch.name}`}
                      onClick={() =>
                        onChangeAnswerBox({ ...answerBox, boxColor: swatch.hex })
                      }
                      className={`w-7 h-7 rounded-md border transition-transform ${
                        selected
                          ? 'ring-2 ring-blue-600 ring-offset-2 border-slate-300'
                          : 'border-slate-300 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
                <input
                  id="box-color-input"
                  type="color"
                  aria-label="Chọn màu nền khung tùy chỉnh"
                  value={answerBox.boxColor}
                  onChange={(e) =>
                    onChangeAnswerBox({ ...answerBox, boxColor: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer border border-slate-200 bg-transparent"
                />
              </div>
            </div>
          )}

          {/* Answer Text Color, Opacity, Size */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="text-color-input"
                  className="text-sm font-medium text-slate-800"
                >
                  Màu chữ đáp án
                </label>
                <span className="text-xs font-mono uppercase text-slate-500">
                  {answerBox.textColor}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {TEXT_SWATCHES.map((swatch) => {
                  const selected =
                    answerBox.textColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      aria-label={`Chọn màu chữ đáp án ${swatch.name}`}
                      onClick={() =>
                        onChangeAnswerBox({ ...answerBox, textColor: swatch.hex })
                      }
                      className={`w-7 h-7 rounded-full border transition-transform ${
                        selected
                          ? 'ring-2 ring-blue-600 ring-offset-2 border-slate-300'
                          : 'border-slate-300 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
                <input
                  id="text-color-input"
                  type="color"
                  aria-label="Chọn màu chữ đáp án tùy chỉnh"
                  value={answerBox.textColor}
                  onChange={(e) =>
                    onChangeAnswerBox({ ...answerBox, textColor: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer border border-slate-200 bg-transparent"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <label
                    htmlFor="text-opacity-slider"
                    className="font-medium text-slate-800"
                  >
                    Độ mờ chữ đáp án (0–100%)
                  </label>
                  <span className="font-mono tabular-nums text-xs text-slate-600">
                    {answerBox.textOpacity}%
                  </span>
                </div>
                <input
                  id="text-opacity-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={answerBox.textOpacity}
                  onChange={(e) =>
                    onChangeAnswerBox({
                      ...answerBox,
                      textOpacity: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <label
                    htmlFor="text-size-slider"
                    className="font-medium text-slate-800"
                  >
                    Cỡ chữ đáp án
                  </label>
                  <span className="font-mono tabular-nums text-xs text-slate-600">
                    {answerBox.fontSizeSp} sp
                  </span>
                </div>
                <input
                  id="text-size-slider"
                  type="range"
                  min={11}
                  max={28}
                  step={1}
                  value={answerBox.fontSizeSp}
                  onChange={(e) =>
                    onChangeAnswerBox({
                      ...answerBox,
                      fontSizeSp: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Solved Answer Log Controls */}
      <section aria-labelledby="answer-log-quick-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2
              id="answer-log-quick-heading"
              className="text-base font-semibold text-slate-900"
            >
              04. Log đáp án đã giải
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mọi đáp án Gemini trả về đều được lưu tự động. Nhấn vào biểu tượng chấm tròn nổi 2 lần để xem lại trong khung đáp án (vuốt dọc để cuộn nếu có nhiều câu).
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
            {answerLogCount} đáp án
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            {answerLogCount === 0
              ? 'Chưa có đáp án nào được lưu trong bộ nhớ.'
              : `Đang lưu ${answerLogCount} đáp án đã giải trong bộ nhớ ứng dụng.`}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onShowLogInOverlay}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem log trên khung nổi</span>
            </button>
            <button
              type="button"
              onClick={onClearAnswerLog}
              disabled={answerLogCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xoá log đáp án</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
