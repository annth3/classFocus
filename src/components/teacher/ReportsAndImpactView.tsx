import React, { useState } from 'react';
import { Download, FileText, Plus, Printer, Sparkles, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ImpactMeasurement, SessionReport, TestResultRecord } from '../../types';

interface ReportsAndImpactViewProps {
  authToken: string | null;
  reports: SessionReport[];
  impacts: ImpactMeasurement[];
  testResults: TestResultRecord[];
  onUpdateReportNotes: (reportId: string, notes: string) => void;
  onUpdateReportAISummary: (reportId: string, summary: SessionReport['aiSummary']) => void;
  onAddImpact: (item: Omit<ImpactMeasurement, 'id'>) => void;
  onDeleteImpact: (id: string) => void;
  onUpdateTestResult: (id: string, patch: Partial<TestResultRecord>) => void;
}

export const ReportsAndImpactView: React.FC<ReportsAndImpactViewProps> = ({
  authToken,
  reports,
  impacts,
  testResults,
  onUpdateReportNotes,
  onUpdateReportAISummary,
  onAddImpact,
  onDeleteImpact,
  onUpdateTestResult,
}) => {
  const [tab, setTab] = useState<'reports' | 'impact' | 'tests'>('reports');
  const [selectedReportId, setSelectedReportId] = useState<string>(reports[0]?.id || '');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Impact Entry Form State (never pre-fabricated)
  const [impForm, setImpForm] = useState({
    label: 'Lớp 11A1 – Tiết Coding',
    className: '11A1',
    recordedAt: new Date().toISOString().slice(0, 10),
    phase: 'Before' as 'Before' | 'After',
    teacherManagementMinutes: 12,
    websiteReminderCount: 8,
    classOpenUrlSeconds: 180,
    outOfPolicyVisits: 15,
    commandSuccessRate: 0,
    teacherSatisfaction: 3,
    studentConvenience: 3,
  });

  const activeReport = reports.find((r) => r.id === selectedReportId) || reports[0];

  const handleGenerateAISummary = async () => {
    if (!activeReport) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await fetch('/api/ai/session-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          reportId: activeReport.id,
          reportPayload: activeReport,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tổng hợp báo cáo AI.');
      onUpdateReportAISummary(activeReport.id, data.summary);
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const exportCsv = () => {
    if (!activeReport) return;
    const rows = [
      ['ClassFocus V2.0 Session Report'],
      ['Lop', activeReport.className],
      ['Mon hoc', activeReport.subject],
      ['Chu de', activeReport.topic],
      ['Giao vien', activeReport.teacherName],
      ['Thoi luong (phut)', String(activeReport.durationMinutes)],
      ['Laptop ket noi', `${activeReport.connectedDevices}/${activeReport.totalDevices}`],
      ['Lenh thanh cong', `${activeReport.executedCommands}/${activeReport.totalCommands}`],
      ['Luot bi chan', String(activeReport.blockedAttempts)],
      ['Yeu cau truy cap', `${activeReport.accessRequestsApproved}/${activeReport.accessRequestsTotal}`],
      [],
      ['Top Website', 'So luot', 'Nhom'],
      ...activeReport.topDomains.map((d) => [d.domain, String(d.count), d.category]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classfocus-report-${activeReport.className}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const beforeItems = impacts.filter((i) => i.phase === 'Before');
  const afterItems = impacts.filter((i) => i.phase === 'After');
  const avg = (arr: ImpactMeasurement[], key: keyof ImpactMeasurement) =>
    arr.length === 0
      ? 0
      : Number((arr.reduce((sum, x) => sum + Number(x[key] || 0), 0) / arr.length).toFixed(1));

  const comparisonData = [
    {
      metric: 'Thời gian quản lý (phút)',
      Before: avg(beforeItems, 'teacherManagementMinutes'),
      After: avg(afterItems, 'teacherManagementMinutes'),
    },
    {
      metric: 'Số lần nhắc nhở web',
      Before: avg(beforeItems, 'websiteReminderCount'),
      After: avg(afterItems, 'websiteReminderCount'),
    },
    {
      metric: 'Truy cập ngoài chính sách',
      Before: avg(beforeItems, 'outOfPolicyVisits'),
      After: avg(afterItems, 'outOfPolicyVisits'),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold w-fit no-print">
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
            tab === 'reports' ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Báo cáo cuối tiết (Session Report)
        </button>
        <button
          type="button"
          onClick={() => setTab('impact')}
          className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
            tab === 'impact' ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Đánh giá hiệu quả (Impact Dashboard)
        </button>
        <button
          type="button"
          onClick={() => setTab('tests')}
          className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
            tab === 'tests' ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Bảng kiểm thử thực tế (Test Results)
        </button>
      </div>

      {tab === 'reports' && (
        <div className="space-y-4">
          {!activeReport ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
              Chưa có báo cáo phiên học nào. Hãy kết thúc một phiên học để tự động tạo báo cáo.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                <select
                  value={activeReport.id}
                  onChange={(e) => setSelectedReportId(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold"
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.className} · {r.subject} · {new Date(r.createdAt).toLocaleString('vi-VN')}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleGenerateAISummary}
                    className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiLoading ? 'Đang tổng hợp...' : 'AI Tổng hợp báo cáo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> In / Xuất PDF
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Xuất CSV
                  </button>
                </div>
              </div>

              {aiError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
                  {aiError}
                </div>
              )}

              {/* Printable Report Sheet */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
                <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-blue-600">CLASSFOCUS V2.0 · BÁO CÁO PHIÊN HỌC</p>
                    <h3 className="font-display text-xl font-bold mt-1">
                      {activeReport.className} – {activeReport.subject}: {activeReport.topic}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Giáo viên: {activeReport.teacherName} · Thời lượng: {activeReport.durationMinutes} phút
                    </p>
                  </div>
                  <FileText className="w-6 h-6 text-slate-400" />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-slate-500 block">Thiết bị kết nối</span>
                    <strong className="text-lg font-bold tabular-nums">
                      {activeReport.connectedDevices}/{activeReport.totalDevices}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-slate-500 block">Lệnh điều phối thành công</span>
                    <strong className="text-lg font-bold text-emerald-600 tabular-nums">
                      {activeReport.executedCommands}/{activeReport.totalCommands}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-slate-500 block">Lượt truy cập bị giới hạn</span>
                    <strong className="text-lg font-bold text-rose-600 tabular-nums">
                      {activeReport.blockedAttempts}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 border border-slate-200/70 dark:border-slate-800">
                    <span className="text-slate-500 block">Yêu cầu mở web được duyệt</span>
                    <strong className="text-lg font-bold text-blue-600 tabular-nums">
                      {activeReport.accessRequestsApproved}/{activeReport.accessRequestsTotal}
                    </strong>
                  </div>
                </div>

                <div>
                  <h4 className="font-display text-sm font-bold mb-2">Website được sử dụng nhiều nhất</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                    {activeReport.topDomains.map((d) => (
                      <div key={d.domain} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                        <span className="font-mono font-medium">{d.domain}</span>
                        <span className="text-slate-500 tabular-nums">{d.count} lượt · {d.category}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {activeReport.aiSummary && (
                  <div className="rounded-xl bg-violet-50/60 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900 p-4 space-y-2 text-xs">
                    <p className="font-bold text-violet-800 dark:text-violet-300">Tổng hợp từ Gemini AI (không xếp hạng học sinh)</p>
                    <p><strong>Tình hình thiết bị:</strong> {activeReport.aiSummary.deviceUsageSummary}</p>
                    <p><strong>Hiệu quả chính sách:</strong> {activeReport.aiSummary.policyEffectiveness}</p>
                    <p><strong>Vấn đề phát sinh:</strong> {activeReport.aiSummary.incidents}</p>
                    <div>
                      <strong>Đề xuất cho tiết học tiếp theo:</strong>
                      <ul className="list-disc pl-5 mt-1 space-y-0.5">
                        {activeReport.aiSummary.nextLessonRecommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Nhận xét của giáo viên</label>
                  <textarea
                    rows={3}
                    value={activeReport.teacherNotes}
                    onChange={(e) => onUpdateReportNotes(activeReport.id, e.target.value)}
                    placeholder="Nhập nhận xét chuyên môn sau tiết học..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'impact' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold">Đo lường hiệu quả thực nghiệm Before / After (AI-Educamp)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chỉ sử dụng số liệu thực nghiệm do giáo viên tự nhập. Hệ thống không tự tạo số liệu minh chứng.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onAddImpact(impForm);
              }}
              className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <label className="space-y-1">
                <span>Tên đợt đo</span>
                <input
                  type="text"
                  required
                  value={impForm.label}
                  onChange={(e) => setImpForm({ ...impForm, label: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Giai đoạn</span>
                <select
                  value={impForm.phase}
                  onChange={(e) => setImpForm({ ...impForm, phase: e.target.value as 'Before' | 'After' })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                >
                  <option value="Before">Trước khi dùng ClassFocus</option>
                  <option value="After">Sau khi dùng ClassFocus</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>Thời gian quản lý laptop (phút)</span>
                <input
                  type="number"
                  min={0}
                  value={impForm.teacherManagementMinutes}
                  onChange={(e) => setImpForm({ ...impForm, teacherManagementMinutes: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Số lần nhắc nhở website</span>
                <input
                  type="number"
                  min={0}
                  value={impForm.websiteReminderCount}
                  onChange={(e) => setImpForm({ ...impForm, websiteReminderCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Thời gian mở cùng URL (giây)</span>
                <input
                  type="number"
                  min={0}
                  value={impForm.classOpenUrlSeconds}
                  onChange={(e) => setImpForm({ ...impForm, classOpenUrlSeconds: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Truy cập ngoài chính sách</span>
                <input
                  type="number"
                  min={0}
                  value={impForm.outOfPolicyVisits}
                  onChange={(e) => setImpForm({ ...impForm, outOfPolicyVisits: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Hài lòng GV (1–5)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step={0.1}
                  value={impForm.teacherSatisfaction}
                  onChange={(e) => setImpForm({ ...impForm, teacherSatisfaction: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Lưu số liệu thực
                </button>
              </div>
            </form>

            {impacts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Chưa có số liệu thực nghiệm Before/After. Hãy nhập dữ liệu sau các tiết dạy thử nghiệm thực tế.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Before" name="Trước ClassFocus" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="After" name="Sau ClassFocus" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={impacts}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="classOpenUrlSeconds" name="Giây mở URL cả lớp" stroke="#06B6D4" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {impacts.length > 0 && (
              <div className="space-y-1.5 text-xs">
                {impacts.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span>
                      <strong>{m.phase === 'Before' ? 'Trước' : 'Sau'}</strong> · {m.label} ({m.recordedAt}) — {m.teacherManagementMinutes}p quản lý, {m.websiteReminderCount} nhắc nhở
                    </span>
                    <button type="button" onClick={() => onDeleteImpact(m.id)} className="text-slate-400 hover:text-rose-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'tests' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-sm font-bold">Bảng ghi nhận kết quả kiểm thử thực tế (2 Laptop)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Các mục mặc định ở trạng thái &ldquo;Not Tested&rdquo;. Chỉ đánh dấu &ldquo;Passed&rdquo; sau khi kiểm thử trực tiếp trên thiết bị thật.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-3 px-4">Test Case</th>
                  <th className="py-3 px-4">Kết quả kỳ vọng</th>
                  <th className="py-3 px-4">Kết quả thực tế</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {testResults.map((tc) => (
                  <tr key={tc.id}>
                    <td className="py-2.5 px-4 font-semibold">{tc.testCase}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{tc.expectedResult}</td>
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        value={tc.actualResult}
                        onChange={(e) => onUpdateTestResult(tc.id, { actualResult: e.target.value })}
                        placeholder="Ghi nhận kết quả..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <select
                        value={tc.status}
                        onChange={(e) =>
                          onUpdateTestResult(tc.id, {
                            status: e.target.value as TestResultRecord['status'],
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-semibold"
                      >
                        <option value="Not Tested">Not Tested</option>
                        <option value="Passed">Passed</option>
                        <option value="Failed">Failed</option>
                        <option value="Blocked">Blocked</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        value={tc.notes}
                        onChange={(e) => onUpdateTestResult(tc.id, { notes: e.target.value })}
                        placeholder="Ghi chú..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
