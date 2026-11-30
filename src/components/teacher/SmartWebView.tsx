import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  Filter,
  Globe,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AccessMode,
  AccessPolicy,
  LiveDevice,
  WebsiteCategory,
  WebsiteEvent,
} from '../../types';
import { BlockedWebsitePreview } from '../BlockedWebsitePreview';

interface SmartWebViewProps {
  devices: LiveDevice[];
  events: WebsiteEvent[];
  policy: AccessPolicy;
  sessionTopic: string;
  teacherName: string;
  remainingMinutes: number;
  onApplyPolicy: (nextPolicy: { mode: AccessMode; allowlist: string[]; blocklist: string[]; name?: string }) => void;
  onSendReminder: (deviceId: string, domain: string) => void;
}

const POLICY_TEMPLATES: Array<{
  id: string;
  name: string;
  mode: AccessMode;
  allowlist: string[];
  blocklist: string[];
}> = [
  {
    id: 'coding',
    name: 'Coding Mode',
    mode: 'FOCUS',
    allowlist: ['scratch.mit.edu', 'aistudio.google.com', 'github.com', 'replit.com'],
    blocklist: ['poki.com', 'y8.com', 'tiktok.com', 'facebook.com'],
  },
  {
    id: 'robotics',
    name: 'Robotics Mode',
    mode: 'FOCUS',
    allowlist: ['vexrobotics.com', 'codeiq.vex.com', 'vr.vex.com', 'arduino.cc', 'tinkercad.com'],
    blocklist: ['poki.com', 'tiktok.com', 'facebook.com'],
  },
  {
    id: 'ai',
    name: 'AI Mode',
    mode: 'FOCUS',
    allowlist: ['aistudio.google.com', 'gemini.google.com', 'canva.com'],
    blocklist: ['poki.com', 'tiktok.com', 'facebook.com'],
  },
  {
    id: 'stem',
    name: 'STEM Research Mode',
    mode: 'RESTRICTED',
    allowlist: ['google.com', 'wikipedia.org', 'scholar.google.com', 'nasa.gov'],
    blocklist: ['poki.com', 'tiktok.com', 'facebook.com', 'instagram.com'],
  },
  {
    id: 'assessment',
    name: 'Assessment Mode',
    mode: 'ASSESSMENT',
    allowlist: ['forms.google.com', 'docs.google.com'],
    blocklist: ['youtube.com', 'facebook.com', 'tiktok.com', 'poki.com'],
  },
];

const CATEGORIES: Array<WebsiteCategory | 'ALL'> = [
  'ALL',
  'Education',
  'Coding',
  'Artificial Intelligence',
  'Robotics',
  'Research',
  'Design',
  'Video',
  'Social Media',
  'Gaming',
  'Unknown',
];

const CHART_COLORS = ['#2563EB', '#06B6D4', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444'];

export const SmartWebView: React.FC<SmartWebViewProps> = ({
  devices,
  events,
  policy,
  sessionTopic,
  teacherName,
  remainingMinutes,
  onApplyPolicy,
  onSendReminder,
}) => {
  const [subTab, setSubTab] = useState<'monitor' | 'control' | 'blocked-preview'>('monitor');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<WebsiteCategory | 'ALL'>('ALL');
  const [onlyNeedsReview, setOnlyNeedsReview] = useState(false);

  // Editable Policy Draft
  const [draftMode, setDraftMode] = useState<AccessMode>(policy.mode);
  const [draftAllow, setDraftAllow] = useState<string[]>(policy.allowlist);
  const [draftBlock, setDraftBlock] = useState<string[]>(policy.blocklist);
  const [newAllowInput, setNewAllowInput] = useState('');
  const [newBlockInput, setNewBlockInput] = useState('');
  const [validationOpen, setValidationOpen] = useState(false);

  const onlineDevices = devices.filter((d) => d.online);

  const filteredDevices = onlineDevices.filter((d) => {
    if (onlyNeedsReview && d.status !== 'Needs Review') return false;
    if (categoryFilter !== 'ALL' && d.websiteCategory !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        d.deviceCode.toLowerCase().includes(q) ||
        (d.studentName || '').toLowerCase().includes(q) ||
        d.currentDomain.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const analytics = useMemo(() => {
    const domainCounts = new Map<string, number>();
    const catCounts = new Map<string, number>();
    for (const d of onlineDevices) {
      if (!d.currentDomain || d.currentDomain === '—') continue;
      domainCounts.set(d.currentDomain, (domainCounts.get(d.currentDomain) || 0) + 1);
      catCounts.set(d.websiteCategory, (catCounts.get(d.websiteCategory) || 0) + 1);
    }
    const topWebsites = Array.from(domainCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
    const categoryData = Array.from(catCounts.entries()).map(([name, count]) => ({ name, count }));
    const blockedCount = events.filter((e) => e.status === 'Blocked').length;
    return { topWebsites, categoryData, blockedCount };
  }, [onlineDevices, events]);

  const normalizeDomain = (raw: string) =>
    raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];

  const isValidDomain = (d: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(d);

  const validationIssues = useMemo(() => {
    const issues: string[] = [];
    const conflicts = draftAllow.filter((d) => draftBlock.includes(d));
    if (conflicts.length > 0) {
      issues.push(`Xung đột Allowlist & Blocklist tại tên miền: ${conflicts.join(', ')}`);
    }
    const invalidAllow = draftAllow.filter((d) => !isValidDomain(d));
    const invalidBlock = draftBlock.filter((d) => !isValidDomain(d));
    if (invalidAllow.length || invalidBlock.length) {
      issues.push(`Tên miền chưa đúng định dạng: ${[...invalidAllow, ...invalidBlock].join(', ')}`);
    }
    if ((draftMode === 'FOCUS' || draftMode === 'ASSESSMENT') && draftAllow.length === 0) {
      issues.push('Focus/Assessment Mode đang có Allowlist trống, học sinh sẽ bị chặn toàn bộ trang web.');
    }
    return issues;
  }, [draftAllow, draftBlock, draftMode]);

  const addDomain = (target: 'allow' | 'block') => {
    const raw = target === 'allow' ? newAllowInput : newBlockInput;
    const clean = normalizeDomain(raw);
    if (!clean) return;
    if (target === 'allow') {
      if (!draftAllow.includes(clean)) setDraftAllow([...draftAllow, clean]);
      setNewAllowInput('');
    } else {
      if (!draftBlock.includes(clean)) setDraftBlock([...draftBlock, clean]);
      setNewBlockInput('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('monitor')}
            className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'monitor'
                ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Website Monitor & Thống kê
          </button>
          <button
            type="button"
            onClick={() => setSubTab('control')}
            className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'control'
                ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Kiểm soát & Thư viện Chính sách
          </button>
          <button
            type="button"
            onClick={() => setSubTab('blocked-preview')}
            className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap ${
              subTab === 'blocked-preview'
                ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Xem trước trang thông báo chặn
          </button>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          Chế độ hiện tại:{' '}
          <strong className="text-slate-900 dark:text-white">{policy.mode}</strong> · Phiên bản{' '}
          <span className="font-mono">v{policy.version}</span>
        </div>
      </div>

      {subTab === 'monitor' && (
        <div className="space-y-5">
          {/* Analytics Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-bold">Top website đang được sử dụng</h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {onlineDevices.length} laptop trực tuyến
                </span>
              </div>
              <div className="h-52">
                {analytics.topWebsites.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Chưa có dữ liệu tên miền trong phiên học.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.topWebsites} layout="vertical" margin={{ left: 10, right: 16 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Số laptop" radius={[0, 6, 6, 0]}>
                        {analytics.topWebsites.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-bold">Phân bố nhóm website</h3>
                <span className="text-xs text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
                  {analytics.blockedCount} lượt bị giới hạn
                </span>
              </div>
              <div className="h-52">
                {analytics.categoryData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Chưa có dữ liệu phân loại.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.categoryData}>
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Số thiết bị" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Filter & Monitor Table */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Filter className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Lọc theo laptop hoặc tên miền..."
                  className="w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as WebsiteCategory | 'ALL')}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c === 'ALL' ? 'Tất cả nhóm website' : c}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyNeedsReview}
                    onChange={(e) => setOnlyNeedsReview(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Chỉ hiện website cần xác minh
                </label>
              </div>
              <span className="text-xs text-slate-400">
                Chỉ thu thập tên miền · Không đọc nội dung trang hay mật khẩu
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">STT</th>
                    <th className="py-3 px-4 font-semibold">Mã laptop</th>
                    <th className="py-3 px-4 font-semibold">Học sinh</th>
                    <th className="py-3 px-4 font-semibold">Tên miền đang hoạt động</th>
                    <th className="py-3 px-4 font-semibold">Nhóm website</th>
                    <th className="py-3 px-4 font-semibold">Cập nhật</th>
                    <th className="py-3 px-4 font-semibold">Trạng thái</th>
                    <th className="py-3 px-4 font-semibold">Đề xuất AI</th>
                    <th className="py-3 px-4 font-semibold text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDevices.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        Không có thiết bị phù hợp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredDevices.map((d, idx) => (
                      <tr key={d.deviceId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 tabular-nums text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-4 font-mono font-semibold">{d.deviceCode}</td>
                        <td className="py-2.5 px-4">{d.studentName || '—'}</td>
                        <td className="py-2.5 px-4 font-mono text-blue-600 dark:text-cyan-400">{d.currentDomain}</td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{d.websiteCategory}</td>
                        <td className="py-2.5 px-4 tabular-nums text-slate-400">
                          {new Date(d.lastSeen).toLocaleTimeString('vi-VN')}
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          <span
                            className={
                              d.status === 'Needs Review'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {d.status === 'Needs Review' ? 'Cần xác minh' : 'Cho phép'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={
                              d.aiRecommendation === 'Recommended Restrict'
                                ? 'text-rose-600 dark:text-rose-400 font-medium'
                                : d.aiRecommendation === 'Conditional Access'
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {d.aiRecommendation === 'Recommended Allow'
                              ? 'Nên cho phép'
                              : d.aiRecommendation === 'Conditional Access'
                              ? 'Cần xác minh'
                              : d.aiRecommendation === 'Recommended Restrict'
                              ? 'Đề xuất giới hạn'
                              : 'Chưa rõ'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                          {!draftBlock.includes(d.currentDomain) && (
                            <button
                              type="button"
                              onClick={() => {
                                setDraftBlock((prev) => [...prev, d.currentDomain]);
                                setSubTab('control');
                              }}
                              className="text-rose-600 hover:underline font-medium"
                            >
                              Thêm vào chặn
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSendReminder(d.deviceId, d.currentDomain)}
                            className="text-blue-600 dark:text-cyan-400 hover:underline font-medium"
                          >
                            Nhắc nhở
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'control' && (
        <div className="space-y-5">
          {/* 3+1 Access Modes */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
            {(
              [
                {
                  mode: 'FREE' as AccessMode,
                  title: 'Free Mode – Tự do',
                  desc: 'Theo chính sách nhà trường, AI hỗ trợ phân loại.',
                  activeCls: 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30',
                  icon: Globe,
                  iconCls: 'text-emerald-600',
                },
                {
                  mode: 'RESTRICTED' as AccessMode,
                  title: 'Restricted Mode – Giới hạn',
                  desc: 'Chặn website thuộc Blocklist, mở phần còn lại.',
                  activeCls: 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30',
                  icon: ShieldAlert,
                  iconCls: 'text-amber-600',
                },
                {
                  mode: 'FOCUS' as AccessMode,
                  title: 'Focus Mode – Tập trung',
                  desc: 'Chỉ cho phép Allowlist và ngoại lệ xác thực.',
                  activeCls: 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30',
                  icon: ShieldCheck,
                  iconCls: 'text-violet-600',
                },
                {
                  mode: 'ASSESSMENT' as AccessMode,
                  title: 'Assessment – Kiểm tra',
                  desc: 'Chỉ mở cổng bài kiểm tra được phê duyệt.',
                  activeCls: 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30',
                  icon: Shield,
                  iconCls: 'text-blue-600',
                },
              ]
            ).map((m) => {
              const Icon = m.icon;
              const active = draftMode === m.mode;
              return (
                <button
                  key={m.mode}
                  type="button"
                  onClick={() => setDraftMode(m.mode)}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    active
                      ? m.activeCls
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon className={`w-5 h-5 ${m.iconCls}`} />
                    {active && <Check className="w-4 h-4 text-slate-900 dark:text-white" />}
                  </div>
                  <p className="font-display text-sm font-bold">{m.title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Website Policy Library */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">Thư viện chính sách mẫu (Website Policy Library)</h3>
              <span className="text-xs text-slate-400">Giáo viên xác nhận trước khi áp dụng</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {POLICY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setDraftMode(tpl.mode);
                    setDraftAllow(tpl.allowlist);
                    setDraftBlock(tpl.blocklist);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 bg-slate-50 dark:bg-slate-950 text-xs font-semibold transition-colors"
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>

          {/* Allowlist & Blocklist Editors */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Allowlist */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  Danh sách cho phép (Allowlist · {draftAllow.length})
                </h3>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAllowInput}
                  onChange={(e) => setNewAllowInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addDomain('allow'))}
                  placeholder="Thêm tên miền (vd: scratch.mit.edu)"
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => addDomain('allow')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm
                </button>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {draftAllow.map((d) => (
                  <div
                    key={d}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs font-mono"
                  >
                    <span>{d}</span>
                    <button
                      type="button"
                      onClick={() => setDraftAllow(draftAllow.filter((x) => x !== d))}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={`Xóa ${d}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Blocklist */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-rose-700 dark:text-rose-400">
                  Danh sách giới hạn (Blocklist · {draftBlock.length})
                </h3>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newBlockInput}
                  onChange={(e) => setNewBlockInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addDomain('block'))}
                  placeholder="Thêm tên miền (vd: poki.com)"
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => addDomain('block')}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm
                </button>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {draftBlock.map((d) => (
                  <div
                    key={d}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs font-mono"
                  >
                    <span>{d}</span>
                    <button
                      type="button"
                      onClick={() => setDraftBlock(draftBlock.filter((x) => x !== d))}
                      className="text-slate-400 hover:text-rose-600"
                      aria-label={`Xóa ${d}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Validate & Apply Bar */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Ngoại lệ xác thực được giữ mặc định:{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">
                accounts.google.com, oauth2.googleapis.com, login.microsoftonline.com
              </span>
            </div>
            <button
              type="button"
              onClick={() => setValidationOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              Kiểm tra & Áp dụng chính sách cho lớp
            </button>
          </div>
        </div>
      )}

      {subTab === 'blocked-preview' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Eye className="w-4 h-4" />
            <span>Giao diện thân thiện học sinh nhìn thấy khi truy cập website ngoài danh sách được phép:</span>
          </div>
          <BlockedWebsitePreview
            domain={draftBlock[0] || 'poki.com'}
            lessonTopic={sessionTopic}
            teacherName={teacherName}
            mode={draftMode}
            remainingMinutes={remainingMinutes}
            allowlist={draftAllow}
          />
        </div>
      )}

      {/* Policy Validation Preview Modal */}
      {validationOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Kiểm tra chính sách trước khi áp dụng</h3>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
              <p>Chế độ áp dụng: <strong>{draftMode}</strong></p>
              <p>Số website cho phép: <strong className="tabular-nums">{draftAllow.length}</strong></p>
              <p>Số website giới hạn: <strong className="tabular-nums">{draftBlock.length}</strong></p>
              <p className="text-slate-500">
                Phạm vi thực thi: Trình duyệt Chrome/Edge đã cài Extension ClassFocus Student Connect.
              </p>
            </div>

            {validationIssues.length > 0 && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Cảnh báo xung đột / kiểm tra kỹ thuật:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {validationIssues.map((iss, i) => (
                    <li key={i}>{iss}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setValidationOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Chỉnh sửa lại
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyPolicy({
                    mode: draftMode,
                    allowlist: draftAllow,
                    blocklist: draftBlock,
                  });
                  setValidationOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Xác nhận và áp dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
