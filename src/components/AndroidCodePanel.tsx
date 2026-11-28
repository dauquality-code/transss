import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode } from 'lucide-react';
import { generateAndroidProjectFiles } from '../lib/androidProjectGenerator';
import type { AppSettings, GeminiModelInfo } from '../types';

interface AndroidCodePanelProps {
  settings: AppSettings;
  models: GeminiModelInfo[];
  onExportZip: () => void;
  isExporting: boolean;
}

export function AndroidCodePanel({
  settings,
  models,
  onExportZip,
  isExporting,
}: AndroidCodePanelProps) {
  const files = useMemo(
    () => generateAndroidProjectFiles(settings, models),
    [settings, models]
  );

  const [selectedPath, setSelectedPath] = useState<string>(
    'app/src/main/java/com/dotsolve/quizoverlay/FloatingDotService.kt'
  );
  const [copied, setCopied] = useState(false);

  const activeFile =
    files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Mã nguồn Android Studio (Kotlin)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Toàn bộ cấu hình chấm tròn nổi, khung đáp án, chế độ ẩn khung, prompt và danh sách model được đồng bộ tự động vào tệp Kotlin sẵn sàng build APK.
          </p>
        </div>
        <button
          type="button"
          onClick={onExportZip}
          disabled={isExporting}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{isExporting ? 'Đang đóng gói...' : 'Tải toàn bộ Project (.zip)'}</span>
        </button>
      </div>

      {/* File Selector + Code Viewer */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/70 p-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Danh sách tệp Android">
            {files.map((file) => {
              const fileName = file.path.split('/').pop() ?? file.path;
              const isSelected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedPath(file.path)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-slate-900 text-white font-medium'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fileName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active file metadata bar */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-mono font-medium text-slate-900 truncate">
              {activeFile.path}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {activeFile.description}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Đã sao chép</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sao chép tệp</span>
              </>
            )}
          </button>
        </div>

        {/* Code surface */}
        <div className="bg-slate-950 text-slate-100 overflow-x-auto max-h-[540px] overflow-y-auto">
          <pre className="p-4 text-xs font-mono leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
