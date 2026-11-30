import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Globe, Send, ShieldCheck } from 'lucide-react';

interface BlockedWebsitePreviewProps {
  domain: string;
  lessonTopic: string;
  teacherName: string;
  mode: string;
  remainingMinutes: number;
  allowlist: string[];
  onBackToLearning?: () => void;
  onSubmitAccessRequest?: (domain: string, reason: string) => Promise<void> | void;
}

export const BlockedWebsitePreview: React.FC<BlockedWebsitePreviewProps> = ({
  domain,
  lessonTopic,
  teacherName,
  mode,
  remainingMinutes,
  allowlist,
  onBackToLearning,
  onSubmitAccessRequest,
}) => {
  const [showAllowlist, setShowAllowlist] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    await onSubmitAccessRequest?.(domain, reason.trim());
    setSubmitted(true);
    setReason('');
  };

  return (
    <div className="w-full rounded-2xl bg-gradient-to-br from-blue-50 via-sky-50 to-cyan-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 border border-blue-200/80 dark:border-slate-700 p-6 md:p-8 flex items-center justify-center">
      <div className="max-w-lg w-full bg-white dark:bg-slate-950 border border-blue-100 dark:border-slate-800 rounded-2xl p-6 md:p-8 shadow-sm text-center">
        <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900 flex items-center justify-center">
          <ShieldCheck className="w-8 h-8 text-blue-600 dark:text-cyan-400" />
        </div>

        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
          HÃY TẬP TRUNG VÀO BÀI HỌC NHÉ!
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Website này chưa nằm trong danh sách truy cập được giáo viên cho phép trong tiết học hiện tại.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 text-left bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Tên website</span>
            <strong className="font-mono text-slate-900 dark:text-slate-100">{domain}</strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Chế độ quản lý</span>
            <strong className="text-blue-600 dark:text-cyan-400">{mode}</strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Tên bài học</span>
            <strong className="text-slate-900 dark:text-slate-100 line-clamp-1">{lessonTopic}</strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Giáo viên · Còn lại</span>
            <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
              {teacherName} · {remainingMinutes} phút
            </strong>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onBackToLearning}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay về website học tập
          </button>
          <button
            type="button"
            onClick={() => setShowAllowlist((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            Xem danh sách website được phép
          </button>
          <button
            type="button"
            onClick={() => setShowRequestForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:hover:bg-cyan-900/60 text-cyan-800 dark:text-cyan-300 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Gửi yêu cầu truy cập
          </button>
        </div>

        {showAllowlist && (
          <div className="mt-4 text-left bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
              Danh sách website được phép:
            </p>
            <div className="flex flex-wrap gap-2 text-xs font-mono text-blue-600 dark:text-cyan-400">
              {allowlist.length === 0 ? (
                <span className="text-slate-500">Chưa có danh sách cụ thể.</span>
              ) : (
                allowlist.map((item) => (
                  <span key={item} className="underline underline-offset-2">
                    {item}
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        {showRequestForm && (
          <form
            onSubmit={handleRequest}
            className="mt-4 text-left bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
          >
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              Lý do học tập cần mở <span className="font-mono text-blue-600">{domain}</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                placeholder="VD: Em cần xem video hướng dẫn lập trình Scratch..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <div className="flex items-center justify-between gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                Gửi yêu cầu cho giáo viên
              </button>
              {submitted && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Đã gửi thành công
                </span>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
