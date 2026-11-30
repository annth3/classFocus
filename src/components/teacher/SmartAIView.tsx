import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AccessMode, AccessPolicy, ClassroomSession, LessonContext, LiveDevice, WebsiteEvent } from '../../types';

interface SmartAIViewProps {
  authToken: string | null;
  session: ClassroomSession | null;
  devices: LiveDevice[];
  events: WebsiteEvent[];
  onApplyPolicy: (nextPolicy: { mode: AccessMode; allowlist: string[]; blocklist: string[]; name?: string }) => void;
}

interface ClassificationResult {
  domain: string;
  category: string;
  relevance: string;
  recommendation: string;
  reason: string;
  uncertainty: string;
  requiresTeacherReview: boolean;
}

interface GeneratedPolicyResult {
  recommendedAllowlist: string[];
  recommendedBlocklist: string[];
  conditionalWebsites: Array<{ domain: string; note: string }>;
  aiExplanation: string;
  technicalReview: string;
}

const COPILOT_SUGGESTIONS = [
  'Website nào đang được sử dụng nhiều nhất?',
  'Laptop nào chưa áp dụng chính sách?',
  'Hãy đề xuất danh sách website cho tiết Coding.',
  'Hãy tạo chính sách truy cập cho tiết Robotics.',
  'Có bao nhiêu website cần xác minh?',
  'Hãy tổng hợp tình hình sử dụng laptop.',
  'Hãy đề xuất cách quản lý website hiệu quả hơn.',
  'Hãy tạo báo cáo cuối tiết.',
];

export const SmartAIView: React.FC<SmartAIViewProps> = ({
  authToken,
  session,
  devices,
  events,
  onApplyPolicy,
}) => {
  const [context, setContext] = useState<LessonContext>(
    session?.lessonContext || {
      subject: 'Coding 11',
      gradeLevel: '11',
      topic: 'Vibe Coding – Môi trường xanh',
      goal: 'Học sinh sử dụng Google AI Studio để tạo website và tìm kiếm tài nguyên minh họa.',
      tools: ['Google AI Studio', 'Scratch', 'Canva', 'GitHub'],
      plannedActivities: 'Thiết kế giao diện, viết mã nguồn và trình bày sản phẩm.',
    }
  );
  const [toolsInput, setToolsInput] = useState(context.tools.join(', '));

  // Website Classifier
  const [domainToTest, setDomainToTest] = useState('youtube.com');
  const [classifying, setClassifying] = useState(false);
  const [classifyError, setClassifyError] = useState('');
  const [classifyResult, setClassifyResult] = useState<ClassificationResult | null>(null);

  // Policy Generator
  const [generatingPolicy, setGeneratingPolicy] = useState(false);
  const [policyError, setPolicyError] = useState('');
  const [generatedPolicy, setGeneratedPolicy] = useState<GeneratedPolicyResult | null>(null);
  const [newAllowDraft, setNewAllowDraft] = useState('');

  // Copilot Chat
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    {
      role: 'ai',
      text: 'Xin chào Thầy/Cô! Tôi là ClassFocus Copilot. Tôi chỉ phân tích dựa trên dữ liệu phiên học thực tế đang hiển thị và luôn chờ Thầy/Cô xác nhận trước khi áp dụng mọi chính sách.',
    },
  ]);

  const syncedContext: LessonContext = {
    ...context,
    tools: toolsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };

  const handleClassify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainToTest.trim()) return;
    setClassifying(true);
    setClassifyError('');
    try {
      const res = await fetch('/api/ai/classify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          domain: domainToTest.trim(),
          lessonContext: syncedContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể phân tích website.');
      setClassifyResult(data.result);
    } catch (err: any) {
      setClassifyError(err.message);
    } finally {
      setClassifying(false);
    }
  };

  const handleGeneratePolicy = async () => {
    setGeneratingPolicy(true);
    setPolicyError('');
    try {
      const res = await fetch('/api/ai/generate-policy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ lessonContext: syncedContext }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo chính sách AI.');
      setGeneratedPolicy(data.result);
    } catch (err: any) {
      setPolicyError(err.message);
    } finally {
      setGeneratingPolicy(false);
    }
  };

  const sendCopilotQuestion = async (question: string) => {
    if (!question.trim()) return;
    const q = question.trim();
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setChatInput('');
    setChatLoading(true);

    const snapshot = {
      session: session
        ? {
            code: session.code,
            className: session.className,
            subject: session.subject,
            topic: session.topic,
            mode: session.mode,
            policy: session.policy,
          }
        : null,
      deviceSummary: {
        total: devices.length,
        online: devices.filter((d) => d.online).length,
        offline: devices.filter((d) => !d.online).length,
        locked: devices.filter((d) => d.locked).length,
        needsReview: devices.filter((d) => d.status === 'Needs Review').length,
      },
      activeDomains: devices
        .filter((d) => d.online)
        .map((d) => ({
          deviceCode: d.deviceCode,
          domain: d.currentDomain,
          category: d.websiteCategory,
          status: d.status,
          policyVersion: d.policyVersion,
          policyAcknowledged: d.policyAcknowledged,
        })),
      recentBlockedEvents: events.filter((e) => e.status === 'Blocked').slice(0, 15),
    };

    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ question: q, sessionSnapshot: snapshot }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ClassFocus Copilot gặp sự cố.');
      setMessages((prev) => [...prev, { role: 'ai', text: data.answer }]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: `Không thể kết nối Gemini AI: ${err.message}` },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Lesson Context & Policy Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-600" />
              Ngữ cảnh bài học & AI Policy Generator
            </h3>
            <span className="text-[11px] text-slate-400">Powered by Gemini AI</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Môn học</span>
              <input
                type="text"
                value={context.subject}
                onChange={(e) => setContext({ ...context, subject: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Khối lớp</span>
              <input
                type="text"
                value={context.gradeLevel}
                onChange={(e) => setContext({ ...context, gradeLevel: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Công cụ cần dùng</span>
              <input
                type="text"
                value={toolsInput}
                onChange={(e) => setToolsInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Chủ đề bài học</span>
              <input
                type="text"
                value={context.topic}
                onChange={(e) => setContext({ ...context, topic: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Mục tiêu sử dụng laptop</span>
              <input
                type="text"
                value={context.goal}
                onChange={(e) => setContext({ ...context, goal: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500">
              AI chỉ đề xuất chính sách. Giáo viên kiểm tra, chỉnh sửa và xác nhận trước khi áp dụng.
            </p>
            <button
              type="button"
              disabled={generatingPolicy}
              onClick={handleGeneratePolicy}
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generatingPolicy ? 'Đang tạo chính sách...' : 'GENERATE SMART POLICY'}
            </button>
          </div>

          {policyError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {policyError}
            </div>
          )}

          {generatedPolicy && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-violet-200 dark:border-violet-900 p-4 space-y-3 text-xs">
              <div>
                <p className="font-semibold text-violet-700 dark:text-violet-300 mb-1">Giải thích của AI:</p>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{generatedPolicy.aiExplanation}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
                    Recommended Allowlist (có thể sửa):
                  </p>
                  <div className="flex gap-1.5 mb-2">
                    <input
                      type="text"
                      value={newAllowDraft}
                      onChange={(e) => setNewAllowDraft(e.target.value)}
                      placeholder="Thêm domain..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newAllowDraft.trim()) return;
                        setGeneratedPolicy({
                          ...generatedPolicy,
                          recommendedAllowlist: [...generatedPolicy.recommendedAllowlist, newAllowDraft.trim()],
                        });
                        setNewAllowDraft('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <ul className="space-y-1">
                    {generatedPolicy.recommendedAllowlist.map((d) => (
                      <li key={d} className="flex items-center justify-between font-mono bg-white dark:bg-slate-900 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800">
                        <span>{d}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setGeneratedPolicy({
                              ...generatedPolicy,
                              recommendedAllowlist: generatedPolicy.recommendedAllowlist.filter((x) => x !== d),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="font-semibold text-rose-700 dark:text-rose-400 mb-1.5">
                    Recommended Blocklist:
                  </p>
                  <ul className="space-y-1">
                    {generatedPolicy.recommendedBlocklist.map((d) => (
                      <li key={d} className="flex items-center justify-between font-mono bg-white dark:bg-slate-900 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800">
                        <span>{d}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setGeneratedPolicy({
                              ...generatedPolicy,
                              recommendedBlocklist: generatedPolicy.recommendedBlocklist.filter((x) => x !== d),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {generatedPolicy.conditionalWebsites.length > 0 && (
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-400 mb-1">Website đa mục đích cần xác minh:</p>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                    {generatedPolicy.conditionalWebsites.map((cw) => (
                      <li key={cw.domain}>
                        <strong className="font-mono">{cw.domain}</strong>: {cw.note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="text-[11px] text-slate-500 border-t border-slate-200 dark:border-slate-800 pt-2">
                <strong>Technical Review:</strong> {generatedPolicy.technicalReview}
              </div>

              <button
                type="button"
                onClick={() =>
                  onApplyPolicy({
                    mode: 'FOCUS',
                    allowlist: generatedPolicy.recommendedAllowlist,
                    blocklist: generatedPolicy.recommendedBlocklist,
                    name: `Chính sách AI – ${context.topic}`,
                  })
                }
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Xác nhận và áp dụng chính sách
              </button>
            </div>
          )}
        </div>

        {/* Context-Aware Website Classifier */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="font-display text-sm font-bold">Phân loại website theo ngữ cảnh bài học</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Cùng một website (như youtube.com) sẽ được đánh giá khác nhau tùy môn Coding, Robotics, AI Video hay Kiểm tra.
          </p>

          <form onSubmit={handleClassify} className="flex gap-2">
            <input
              type="text"
              value={domainToTest}
              onChange={(e) => setDomainToTest(e.target.value)}
              placeholder="Nhập tên miền (vd: youtube.com)"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={classifying}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              {classifying ? 'Đang phân tích...' : 'Phân tích AI'}
            </button>
          </form>

          {classifyError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
              {classifyError}
            </div>
          )}

          {classifyResult && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <strong className="font-mono text-sm text-blue-600 dark:text-cyan-400">
                  {classifyResult.domain}
                </strong>
                <span className="font-semibold text-violet-600 dark:text-violet-400">
                  {classifyResult.recommendation}
                </span>
              </div>
              <p><strong>Nhóm:</strong> {classifyResult.category} · <strong>Mức phù hợp:</strong> {classifyResult.relevance}</p>
              <p className="text-slate-600 dark:text-slate-300"><strong>Lý do:</strong> {classifyResult.reason}</p>
              <p className="text-slate-500"><strong>Độ bất định:</strong> {classifyResult.uncertainty}</p>
              <p className="text-amber-700 dark:text-amber-400 font-medium">
                Cần giáo viên xem xét: {classifyResult.requiresTeacherReview ? 'Có' : 'Không'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ClassFocus Copilot Full Panel */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-600" />
            <h3 className="font-display text-sm font-bold">ClassFocus Copilot – Trợ lý AI dành cho giáo viên</h3>
          </div>
          <span className="text-[11px] text-slate-400">Không gửi dữ liệu cá nhân · Không tự động xử phạt</span>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {COPILOT_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendCopilotQuestion(s)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-50 dark:hover:bg-violet-950/50 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left"
              >
                {s}
              </button>
            ))}
          </div>

          <div className="h-64 overflow-y-auto rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {chatLoading && (
              <p className="text-xs text-violet-600 dark:text-violet-400">ClassFocus Copilot đang phân tích dữ liệu phiên học...</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendCopilotQuestion(chatInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Hỏi ClassFocus Copilot về tình hình lớp học hiện tại..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs"
            />
            <button
              type="submit"
              disabled={chatLoading}
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> Gửi
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
