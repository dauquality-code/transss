import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  History,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { formatAnswerLogForOverlay } from '../lib/answerLog';
import type {
  AndroidPermissions,
  AnswerBoxConfig,
  FloatingDotConfig,
  QuizSlide,
  SolvedAnswerLogEntry,
} from '../types';

interface AndroidPhoneSimulatorProps {
  permissions: AndroidPermissions;
  dot: FloatingDotConfig;
  answerBox: AnswerBoxConfig;
  activeSlide: QuizSlide;
  slideIndex: number;
  totalSlides: number;
  customScreenUrl: string | null;
  cacheCount: number;
  isSolving: boolean;
  answerText: string | null;
  answerMeta: string | null;
  answerVisible: boolean;
  overlayMode: 'answer' | 'log';
  answerLog: SolvedAnswerLogEntry[];
  errorText: string | null;
  captureFlashTick: number;
  onGrantPermissions: () => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onClearCustomScreen: () => void;
  onTapCapture: () => void;
  onDoubleTapShowLog: () => void;
  onLongPressSolve: () => void;
  onHideAnswer: () => void;
  onUpdateDotPosition: (xPercent: number, yPercent: number) => void;
  onUpdateAnswerPosition: (xPercent: number, yPercent: number) => void;
  onResizeAnswerBox: (widthDp: number, heightDp: number) => void;
}

function hexToRgba(hex: string, opacityPercent: number): string {
  const cleaned = hex.replace('#', '').trim();
  const alpha = Math.max(0, Math.min(100, opacityPercent)) / 100;
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `rgba(15, 23, 42, ${alpha})`;
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function AndroidPhoneSimulator({
  permissions,
  dot,
  answerBox,
  activeSlide,
  slideIndex,
  totalSlides,
  customScreenUrl,
  cacheCount,
  isSolving,
  answerText,
  answerMeta,
  answerVisible,
  overlayMode,
  answerLog,
  errorText,
  captureFlashTick,
  onGrantPermissions,
  onPrevSlide,
  onNextSlide,
  onClearCustomScreen,
  onTapCapture,
  onDoubleTapShowLog,
  onLongPressSolve,
  onHideAnswer,
  onUpdateDotPosition,
  onUpdateAnswerPosition,
  onResizeAnswerBox,
}: AndroidPhoneSimulatorProps) {
  const screenRef = useRef<HTMLDivElement | null>(null);
  const answerScrollRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapAtRef = useRef<number>(0);
  const onTapCaptureRef = useRef(onTapCapture);
  onTapCaptureRef.current = onTapCapture;

  const dragStateRef = useRef<{
    target: 'dot' | 'answer' | 'resize' | null;
    answerGestureMode: 'pending' | 'scroll' | 'move';
    startX: number;
    startY: number;
    origXPercent: number;
    origYPercent: number;
    origWidth: number;
    origHeight: number;
    origScrollTop: number;
    moved: boolean;
    longPressFired: boolean;
  }>({
    target: null,
    answerGestureMode: 'pending',
    startX: 0,
    startY: 0,
    origXPercent: 0,
    origYPercent: 0,
    origWidth: 210,
    origHeight: 68,
    origScrollTop: 0,
    moved: false,
    longPressFired: false,
  });

  const [isHoldingDot, setIsHoldingDot] = useState(false);
  const [dotDragPx, setDotDragPx] = useState<{ x: number; y: number } | null>(
    null
  );
  const [flashActive, setFlashActive] = useState(false);

  useEffect(() => {
    if (captureFlashTick === 0) return;
    setFlashActive(true);
    const t = window.setTimeout(() => setFlashActive(false), 240);
    return () => window.clearTimeout(t);
  }, [captureFlashTick]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHoldingDot(false);
  };

  const clearSingleTapTimer = () => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  };

  const handleDotPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragStateRef.current = {
      target: 'dot',
      answerGestureMode: 'pending',
      startX: e.clientX,
      startY: e.clientY,
      origXPercent: dot.posXPercent,
      origYPercent: dot.posYPercent,
      origWidth: answerBox.widthDp,
      origHeight: answerBox.heightDp,
      origScrollTop: 0,
      moved: false,
      longPressFired: false,
    };

    setIsHoldingDot(true);
    holdTimerRef.current = window.setTimeout(() => {
      if (!dragStateRef.current.moved) {
        dragStateRef.current.longPressFired = true;
        clearSingleTapTimer();
        lastTapAtRef.current = 0;
        setIsHoldingDot(false);
        onLongPressSolve();
      }
    }, dot.longPressMs);
  };

  const handleDotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (dragStateRef.current.target !== 'dot' || !screenRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;

    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragStateRef.current.moved = true;
      clearHoldTimer();
      clearSingleTapTimer();
      lastTapAtRef.current = 0;
      const rect = screenRef.current.getBoundingClientRect();
      const clampedX = Math.max(
        dot.sizeDp / 2,
        Math.min(rect.width - dot.sizeDp / 2, e.clientX - rect.left)
      );
      const clampedY = Math.max(
        34 + dot.sizeDp / 2,
        Math.min(rect.height - 24 - dot.sizeDp / 2, e.clientY - rect.top)
      );
      setDotDragPx({ x: clampedX, y: clampedY });
    }
  };

  const handleDotPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (dragStateRef.current.target !== 'dot') return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    const { moved, longPressFired } = dragStateRef.current;
    dragStateRef.current.target = null;
    clearHoldTimer();

    if (moved && screenRef.current) {
      const rect = screenRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      const snappedEdgeX = relX < rect.width / 2 ? 0 : 100;
      const clampedYPercent = Math.max(
        10,
        Math.min(90, Math.round((relY / rect.height) * 100))
      );
      setDotDragPx(null);
      onUpdateDotPosition(snappedEdgeX, clampedYPercent);
      return;
    }

    setDotDragPx(null);
    if (!moved && !longPressFired) {
      const now = Date.now();
      if (singleTapTimerRef.current !== null && now - lastTapAtRef.current <= 280) {
        clearSingleTapTimer();
        lastTapAtRef.current = 0;
        onDoubleTapShowLog();
      } else {
        lastTapAtRef.current = now;
        singleTapTimerRef.current = window.setTimeout(() => {
          singleTapTimerRef.current = null;
          onTapCaptureRef.current();
        }, 220);
      }
    }
  };

  const handleAnswerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      target: 'answer',
      answerGestureMode: 'pending',
      startX: e.clientX,
      startY: e.clientY,
      origXPercent: answerBox.posXPercent,
      origYPercent: answerBox.posYPercent,
      origWidth: answerBox.widthDp,
      origHeight: answerBox.heightDp,
      origScrollTop: answerScrollRef.current?.scrollTop ?? 0,
      moved: false,
      longPressFired: false,
    };
  };

  const handleAnswerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.target !== 'answer' || !screenRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      dragStateRef.current.moved = true;

      if (dragStateRef.current.answerGestureMode === 'pending') {
        const scroller = answerScrollRef.current;
        const canScrollVertically = Boolean(
          scroller && scroller.scrollHeight > scroller.clientHeight + 2
        );
        if (canScrollVertically && Math.abs(dy) >= Math.abs(dx)) {
          dragStateRef.current.answerGestureMode = 'scroll';
        } else {
          dragStateRef.current.answerGestureMode = 'move';
        }
      }

      if (dragStateRef.current.answerGestureMode === 'scroll') {
        if (answerScrollRef.current) {
          answerScrollRef.current.scrollTop =
            dragStateRef.current.origScrollTop - dy;
        }
        return;
      }

      const rect = screenRef.current.getBoundingClientRect();
      const nextX = Math.max(
        2,
        Math.min(72, dragStateRef.current.origXPercent + (dx / rect.width) * 100)
      );
      const nextY = Math.max(
        6,
        Math.min(82, dragStateRef.current.origYPercent + (dy / rect.height) * 100)
      );
      onUpdateAnswerPosition(Math.round(nextX), Math.round(nextY));
    }
  };

  const handleAnswerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.target !== 'answer') return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    const { moved } = dragStateRef.current;
    dragStateRef.current.target = null;
    dragStateRef.current.answerGestureMode = 'pending';

    if (!moved) {
      onHideAnswer();
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      target: 'resize',
      answerGestureMode: 'pending',
      startX: e.clientX,
      startY: e.clientY,
      origXPercent: answerBox.posXPercent,
      origYPercent: answerBox.posYPercent,
      origWidth: answerBox.widthDp,
      origHeight: answerBox.heightDp,
      origScrollTop: 0,
      moved: false,
      longPressFired: false,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.target !== 'resize') return;
    e.stopPropagation();
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    const nextWidth = Math.max(
      90,
      Math.min(300, Math.round(dragStateRef.current.origWidth + dx))
    );
    const nextHeight = Math.max(
      44,
      Math.min(240, Math.round(dragStateRef.current.origHeight + dy))
    );
    onResizeAnswerBox(nextWidth, nextHeight);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.target !== 'resize') return;
    e.stopPropagation();
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragStateRef.current.target = null;
  };

  const canShowDot = permissions.overlayGranted;
  const displayAnswer =
    overlayMode === 'log'
      ? formatAnswerLogForOverlay(answerLog)
      : isSolving
        ? 'Đang gửi Gemini...'
        : errorText
          ? errorText
          : answerText ?? 'B';

  const footerMeta =
    overlayMode === 'log'
      ? `Log (${answerLog.length}) · Vuốt cuộn · Nhấn ẩn`
      : answerMeta;

  const effectiveBoxHeight =
    overlayMode === 'log'
      ? Math.max(answerBox.heightDp, 136)
      : answerBox.heightDp;
  const effectiveBoxTopPercent =
    overlayMode === 'log'
      ? Math.min(answerBox.posYPercent, 64)
      : answerBox.posYPercent;
  const effectiveFontSizeSp =
    overlayMode === 'log'
      ? Math.min(answerBox.fontSizeSp, 13)
      : answerBox.fontSizeSp;

  return (
    <aside
      aria-label="Trình giả lập màn hình Android trực tiếp"
      className="w-full lg:w-[410px] shrink-0"
    >
      <div className="lg:sticky lg:top-20 space-y-4">
        {/* Simulator top header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Giả lập màn hình Android
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Cache: {cacheCount} ảnh · Log: {answerLog.length} đáp án
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevSlide}
              aria-label="Câu hỏi trước"
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-600 px-1.5">
              {slideIndex + 1}/{totalSlides}
            </span>
            <button
              type="button"
              onClick={onNextSlide}
              aria-label="Câu hỏi tiếp theo"
              className="p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Realistic Android Bezel */}
        <div className="mx-auto w-full max-w-[360px] rounded-[34px] bg-slate-900 p-2.5 shadow-xl shadow-slate-900/15">
          {/* Phone Screen */}
          <div
            ref={screenRef}
            data-testid="android-sim-screen"
            className="relative h-[610px] w-full rounded-[26px] bg-white overflow-hidden select-none flex flex-col"
          >
            {/* Android Status Bar */}
            <div className="h-7 px-4 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-700 shrink-0">
              <span>09:41</span>
              <span className="text-[10px] text-slate-500">
                {permissions.overlayGranted && permissions.screenCaptureGranted
                  ? 'Overlay sẵn sàng'
                  : 'Thiếu quyền'}
              </span>
              <span>5G · 92%</span>
            </div>

            {/* Simulated Exam App Content */}
            <div className="flex-1 overflow-y-auto bg-white">
              {customScreenUrl ? (
                <div className="relative h-full flex flex-col">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      Ảnh đề thi đã tải lên
                    </span>
                    <button
                      type="button"
                      onClick={onClearCustomScreen}
                      className="text-blue-600 hover:underline font-medium"
                    >
                      Về đề mẫu
                    </button>
                  </div>
                  <div className="flex-1 bg-slate-100 flex items-center justify-center p-2">
                    <img
                      src={customScreenUrl}
                      alt="Ảnh đề thi trên màn hình điện thoại"
                      className="max-h-full max-w-full object-contain rounded"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 pb-28 space-y-4">
                  <div className="pb-3 border-b border-slate-100">
                    <div className="text-xs font-semibold text-blue-600">
                      {activeSlide.subject}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {activeSlide.examTitle}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-500 font-mono tabular-nums">
                      Câu {activeSlide.questionNumber}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                      {activeSlide.questionText}
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    {activeSlide.options.map((opt) => (
                      <div
                        key={opt.key}
                        className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start gap-2.5 text-xs text-slate-800"
                      >
                        <span className="font-bold text-slate-900 shrink-0">
                          {opt.key}.
                        </span>
                        <span className="leading-snug">{opt.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Capture Flash Feedback */}
            {flashActive && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-white/75 border-4 border-blue-500/60 transition-opacity"
              />
            )}

            {/* Permission Required Overlay Sheet inside Phone */}
            {(!permissions.overlayGranted || !permissions.screenCaptureGranted) && (
              <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl bg-slate-900/95 text-white p-4 space-y-2.5 shadow-lg">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="text-xs leading-relaxed">
                    <div className="font-semibold">
                      Cần cấp quyền Android để chạy nổi
                    </div>
                    <div className="text-slate-300 mt-0.5">
                      {!permissions.overlayGranted &&
                        'Thiếu quyền hiển thị trên ứng dụng khác. '}
                      {!permissions.screenCaptureGranted &&
                        'Thiếu quyền chụp màn hình MediaProjection.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGrantPermissions}
                  className="w-full py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100 transition-colors"
                >
                  Cấp đủ quyền ngay
                </button>
              </div>
            )}

            {/* Floating Answer Overlay (Box OR Text-only mode) — tap directly to hide, vertical swipe to scroll, drag to move */}
            {canShowDot && answerVisible && (
              <div
                role="button"
                tabIndex={0}
                data-testid="floating-answer-overlay"
                data-hide-frame={answerBox.hideBoxFrame ? 'true' : 'false'}
                data-overlay-mode={overlayMode}
                aria-label={
                  overlayMode === 'log'
                    ? `Khung log đáp án đã giải (${answerLog.length} mục) — vuốt dọc để xem thêm, nhấn trực tiếp để ẩn`
                    : 'Khung đáp án nổi — nhấn trực tiếp để ẩn, vuốt dọc để cuộn hoặc kéo để di chuyển'
                }
                title="Nhấn trực tiếp để ẩn · Vuốt dọc để cuộn · Kéo để di chuyển"
                onPointerDown={handleAnswerPointerDown}
                onPointerMove={handleAnswerPointerMove}
                onPointerUp={handleAnswerPointerUp}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onHideAnswer();
                  }
                }}
                style={{
                  left: `${answerBox.posXPercent}%`,
                  top: `${effectiveBoxTopPercent}%`,
                  width: `${Math.min(answerBox.widthDp, 300)}px`,
                  height: `${effectiveBoxHeight}px`,
                  backgroundColor: answerBox.hideBoxFrame
                    ? 'transparent'
                    : hexToRgba(answerBox.boxColor, answerBox.boxOpacity),
                  border: answerBox.hideBoxFrame
                    ? 'none'
                    : '1px solid rgba(148, 163, 184, 0.35)',
                }}
                className="group absolute z-20 rounded-xl p-2.5 pr-4 cursor-pointer active:cursor-grabbing touch-none flex flex-col justify-between overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <div
                  ref={answerScrollRef}
                  data-testid="floating-answer-text"
                  style={{
                    color: hexToRgba(answerBox.textColor, answerBox.textOpacity),
                    fontSize: `${effectiveFontSizeSp}px`,
                  }}
                  className="font-semibold leading-snug whitespace-pre-wrap break-words overflow-y-auto overscroll-contain flex-1 min-h-0"
                >
                  {displayAnswer}
                </div>
                {footerMeta && !answerBox.hideBoxFrame && (
                  <div
                    style={{
                      color: hexToRgba(
                        answerBox.textColor,
                        Math.max(answerBox.textOpacity * 0.72, 20)
                      ),
                    }}
                    className="text-[10px] font-mono mt-1 truncate shrink-0 pr-3"
                  >
                    {footerMeta}
                  </div>
                )}

                {/* Bottom-right corner resize handle (hidden completely when frame is hidden) */}
                {!answerBox.hideBoxFrame && (
                  <div
                    data-testid="answer-resize-handle"
                    aria-label="Kéo góc dưới bên phải để chỉnh kích cỡ khung đáp án"
                    title="Kéo góc dưới phải để chỉnh kích cỡ"
                    onPointerDown={handleResizePointerDown}
                    onPointerMove={handleResizePointerMove}
                    onPointerUp={handleResizePointerUp}
                    className="absolute bottom-0 right-0 w-5 h-5 flex items-end justify-end p-1 cursor-nwse-resize touch-none opacity-70 hover:opacity-100 transition-opacity"
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M9 3L3 9M9 6.5L6.5 9"
                        stroke={hexToRgba(
                          answerBox.textColor,
                          Math.max(answerBox.textOpacity, 55)
                        )}
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                )}
              </div>
            )}

            {/* Floating Monochrome Dot Overlay — flush edge-snapping at all sizes */}
            {canShowDot && (
              <button
                type="button"
                data-testid="floating-monochrome-dot"
                data-edge={dot.posXPercent < 50 ? 'left' : 'right'}
                aria-label={`Chấm tròn nổi — chạm 1 lần chụp cache (${cacheCount} ảnh), chạm 2 lần xem log (${answerLog.length} đáp án), đè giữ gửi Gemini`}
                title="Chạm 1 lần: Chụp vào cache | Chạm 2 lần: Xem log đáp án | Đè giữ: Gửi Gemini | Kéo để chuyển mép"
                onPointerDown={handleDotPointerDown}
                onPointerMove={handleDotPointerMove}
                onPointerUp={handleDotPointerUp}
                onPointerCancel={() => {
                  setDotDragPx(null);
                  clearHoldTimer();
                  clearSingleTapTimer();
                }}
                style={
                  dotDragPx
                    ? {
                        left: `${dotDragPx.x}px`,
                        top: `${dotDragPx.y}px`,
                        width: `${dot.sizeDp}px`,
                        height: `${dot.sizeDp}px`,
                        backgroundColor: dot.color,
                        opacity: dot.opacity / 100,
                        transform: 'translate(-50%, -50%)',
                      }
                    : {
                        ...(dot.posXPercent < 50 ? { left: 0 } : { right: 0 }),
                        top: `${dot.posYPercent}%`,
                        width: `${dot.sizeDp}px`,
                        height: `${dot.sizeDp}px`,
                        backgroundColor: dot.color,
                        opacity: dot.opacity / 100,
                        transform: `translateY(-50%) scale(${isHoldingDot ? 0.86 : 1})`,
                      }
                }
                className="absolute z-30 rounded-full touch-none transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              />
            )}

            {/* Subtle Android Navigation Indicator */}
            <div className="h-5 bg-white flex items-center justify-center shrink-0">
              <div className="w-24 h-1 rounded-full bg-slate-300" />
            </div>
          </div>
        </div>

        {/* Accessible Gesture Action Bar below Phone */}
        <div className="max-w-[360px] mx-auto space-y-2">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onTapCapture}
              disabled={!permissions.overlayGranted || !permissions.screenCaptureGranted}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Chạm 1 lần: Chụp ({cacheCount})</span>
            </button>

            <button
              type="button"
              onClick={onLongPressSolve}
              disabled={
                isSolving ||
                !permissions.overlayGranted ||
                !permissions.screenCaptureGranted
              }
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isSolving ? 'Đang giải...' : 'Đè giữ: Gửi Gemini'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onDoubleTapShowLog}
            disabled={!permissions.overlayGranted}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-45 transition-colors"
          >
            <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Chạm 2 lần: Xem log đáp án ({answerLog.length})</span>
          </button>
        </div>

        <p className="max-w-[360px] mx-auto text-[11px] text-slate-500 text-center leading-relaxed">
          Chạm chấm tròn 2 lần để xem log · Vuốt dọc trong khung để cuộn · Nhấn khung để ẩn.
        </p>
      </div>
    </aside>
  );
}
