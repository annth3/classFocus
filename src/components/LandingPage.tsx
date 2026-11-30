import React from 'react';
import {
  ArrowRight,
  Cpu,
  Globe,
  Laptop,
  Lock,
  Monitor,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import { ClassFocusLogo } from './ClassFocusLogo';

interface LandingPageProps {
  onOpenAuth: (defaultRole?: 'TEACHER' | 'STUDENT' | 'ADMIN') => void;
  onEnterDemo: () => void;
  onEnterStudent: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onEnterDemo,
  onEnterStudent,
  darkMode,
  onToggleDarkMode,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <ClassFocusLogo variant="full" size={30} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#top" className="hover:text-blue-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0">
              Trang chủ
            </a>
            <a href="#features" className="hover:text-blue-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0">
              Tính năng
            </a>
            <a href="#technology" className="hover:text-blue-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0">
              Công nghệ
            </a>
            <a href="#guide" className="hover:text-blue-600 dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0">
              Hướng dẫn sử dụng
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenAuth('TEACHER')}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Đăng nhập
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-semibold tracking-wider text-blue-600 dark:text-cyan-400">
                ClassFocus V2.0 · AI-Educamp – Digital School · FPT Schools Hà Nam
              </p>

              <h1
                className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.12]"
                style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.35rem)', textWrap: 'balance' }}
              >
                LÀM CHỦ LỚP HỌC SỐ CÙNG CLASSFOCUS
              </h1>

              <p className="text-base md:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Quan sát laptop, kiểm soát website và điều phối lớp học thông minh với sức mạnh của trí tuệ nhân tạo. Giáo viên làm chủ lớp học – Học sinh làm chủ sự tập trung.
              </p>

              {/* Two Clear Role Choices: Teacher & Student */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('TEACHER')}
                  className="group rounded-2xl bg-blue-600 hover:bg-blue-700 text-white p-4 text-left shadow-sm transition-colors flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between">
                    <Monitor className="w-5 h-5 text-cyan-200" />
                    <ArrowRight className="w-4 h-4 opacity-80 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div>
                    <span className="block font-display text-sm font-bold">
                      Tôi là giáo viên – Teacher
                    </span>
                    <span className="block text-[11px] text-blue-100 mt-0.5">
                      Đăng nhập, tạo phiên học &amp; điều phối lớp
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onEnterStudent}
                  className="group rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-cyan-400 text-slate-900 dark:text-slate-100 p-4 text-left transition-colors flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between">
                    <Users className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div>
                    <span className="block font-display text-sm font-bold">
                      Tôi là học sinh – Student
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Nhập họ tên &amp; mã phiên học 6 ký tự
                    </span>
                  </div>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 text-cyan-400" />
                  Trải nghiệm Demo nhanh (30 máy mô phỏng)
                </button>
              </div>

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Focus Better. Learn Smarter.</span>
                <span aria-hidden="true">·</span>
                <span>Tác giả: Nguyễn Thị Hà An</span>
                <span aria-hidden="true">·</span>
                <span>Tổ STEM & Công nghệ</span>
              </div>
            </div>

            {/* Right Interactive Command Center Showcase */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 md:p-5 shadow-xl text-slate-100 space-y-4">
                {/* Top Mock Window Bar */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <ClassFocusLogo variant="icon" theme="dark" size={24} />
                    <span className="font-semibold text-white">Command Center · Lớp 11A1</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-cyan-400">CF8A26</span>
                  </div>
                  <span className="text-emerald-400 font-medium tabular-nums">28/30 Trực tuyến</span>
                </div>

                {/* Classroom Lab Photo + Live Mini Grid Overlay */}
                <div className="relative rounded-xl overflow-hidden border border-slate-800 aspect-[16/9] bg-slate-950">
                  <img
                    src="/src/assets/images/hero_digital_classroom_1796025181908.jpg"
                    alt="Phòng học STEM & Coding ứng dụng ClassFocus V2.0"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 grid grid-cols-3 gap-2.5">
                    <div className="rounded-lg bg-slate-900/90 backdrop-blur border border-slate-700/80 p-2.5">
                      <span className="text-[11px] text-slate-400 block">LAPTOP-01</span>
                      <span className="text-xs font-mono text-emerald-400 block truncate">aistudio.google.com</span>
                    </div>
                    <div className="rounded-lg bg-slate-900/90 backdrop-blur border border-slate-700/80 p-2.5">
                      <span className="text-[11px] text-slate-400 block">LAPTOP-02</span>
                      <span className="text-xs font-mono text-cyan-400 block truncate">scratch.mit.edu</span>
                    </div>
                    <div className="rounded-lg bg-slate-900/90 backdrop-blur border border-amber-500/60 p-2.5">
                      <span className="text-[11px] text-amber-300 block">AI Cảnh báo</span>
                      <span className="text-xs font-mono text-amber-200 block truncate">youtube.com · Cần xác minh</span>
                    </div>
                  </div>
                </div>

                {/* Compact Metrics Strip */}
                <div className="grid grid-cols-4 gap-3 pt-1 text-center">
                  <div className="rounded-xl bg-slate-800/70 p-2.5">
                    <span className="text-xs text-slate-400 block">Đang học tốt</span>
                    <strong className="text-base font-bold text-emerald-400 tabular-nums">24</strong>
                  </div>
                  <div className="rounded-xl bg-slate-800/70 p-2.5">
                    <span className="text-xs text-slate-400 block">Cần xác minh</span>
                    <strong className="text-base font-bold text-amber-400 tabular-nums">4</strong>
                  </div>
                  <div className="rounded-xl bg-slate-800/70 p-2.5">
                    <span className="text-xs text-slate-400 block">Chế độ web</span>
                    <strong className="text-sm font-semibold text-violet-400">Focus Mode</strong>
                  </div>
                  <div className="rounded-xl bg-slate-800/70 p-2.5">
                    <span className="text-xs text-slate-400 block">Đã chặn</span>
                    <strong className="text-base font-bold text-rose-400 tabular-nums">6</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Section - 4 Core Modules */}
        <section id="features" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold text-blue-600 dark:text-cyan-400 mb-2">
                Phạm vi phát triển tập trung
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                Bốn module cốt lõi cho lớp học số sử dụng laptop
              </h2>
              <p className="mt-3 text-sm md:text-base text-slate-600 dark:text-slate-300">
                Thiết kế chuyên biệt cho các tiết học Tin học, Coding, Robotics, STEM và AI — không rườm rà tính năng ngoài phạm vi điều phối thiết bị.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  num: '01',
                  title: 'Smart Monitor',
                  icon: Monitor,
                  color: 'text-blue-600 dark:text-blue-400',
                  desc: 'Quan sát lưới màn hình laptop (2×2 đến 6×6) theo thời gian thực qua WebRTC Screen Capture và Device Connector được cấp quyền.',
                },
                {
                  num: '02',
                  title: 'Smart Web',
                  icon: Globe,
                  color: 'text-cyan-600 dark:text-cyan-400',
                  desc: 'Theo dõi tên miền đang mở, thiết lập 3 chế độ Free / Restricted / Focus Mode với Chrome Extension Manifest V3 thực thụ.',
                },
                {
                  num: '03',
                  title: 'Smart Control',
                  icon: Sliders,
                  color: 'text-emerald-600 dark:text-emerald-400',
                  desc: 'Mở website đồng loạt, trình chiếu màn hình giáo viên, gửi thông báo tức thì và khóa/mở khóa qua công cụ thiết bị hợp lệ.',
                },
                {
                  num: '04',
                  title: 'Smart AI',
                  icon: Sparkles,
                  color: 'text-violet-600 dark:text-violet-400',
                  desc: 'Gemini AI phân loại website theo ngữ cảnh bài học, tạo bộ chính sách đề xuất, cảnh báo thông minh và tổng hợp báo cáo cuối tiết.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <span className="font-mono text-xs font-semibold text-slate-400">{feat.num}</span>
                        <Icon className={`w-5 h-5 ${feat.color}`} />
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="guide" className="py-16 lg:py-20 max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-blue-600 dark:text-cyan-400 mb-2">
              Quy trình vận hành lớp học
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Triển khai trong 5 bước đơn giản mỗi tiết học
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {[
              { step: 'Bước 01', title: 'Giáo viên tạo phiên học', desc: 'Nhập lớp, môn học, chủ đề và nhận mã phiên 6 ký tự cùng mã QR.' },
              { step: 'Bước 02', title: 'Laptop học sinh kết nối', desc: 'Kết nối qua Chrome Extension Student Connect và cổng học sinh.' },
              { step: 'Bước 03', title: 'Thiết lập chính sách', desc: 'Chọn mẫu Coding/Robotics/AI hoặc nhờ Gemini AI tạo Allowlist.' },
              { step: 'Bước 04', title: 'Quan sát & điều phối', desc: 'Theo dõi lưới màn hình, mở URL đồng loạt, phê duyệt yêu cầu.' },
              { step: 'Bước 05', title: 'AI tổng hợp báo cáo', desc: 'Kết thúc phiên, tự động gỡ giới hạn tạm thời và xuất báo cáo PDF/CSV.' },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2"
              >
                <span className="font-mono text-xs font-semibold text-blue-600 dark:text-cyan-400">
                  {item.step}
                </span>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Technology & Privacy Principles */}
        <section id="technology" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 bg-slate-50 dark:bg-slate-900">
              <Cpu className="w-6 h-6 text-violet-600 dark:text-violet-400" />
              <h3 className="font-display text-base font-bold">Gemini Context-Aware AI</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Phân tích tên miền theo đúng ngữ cảnh môn học. Không gửi ảnh màn hình học sinh tới AI và không tự động xử phạt khi chưa có xác nhận của giáo viên.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 bg-slate-50 dark:bg-slate-900">
              <Laptop className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              <h3 className="font-display text-base font-bold">WebRTC & Manifest V3 Extension</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Chia sẻ màn hình chuẩn WebRTC kết hợp tiện ích Chrome Declarative Net Request giúp điều phối tab hợp lệ và tự động khôi phục khi hết tiết.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 bg-slate-50 dark:bg-slate-900">
              <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-display text-base font-bold">Bảo mật & Minh bạch dữ liệu</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Chỉ quản lý thiết bị đã đăng ký trong phiên học. Không đọc mật khẩu, tin nhắn, biểu mẫu cá nhân và không tự bật camera/micro.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="space-y-1">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              ClassFocus V2.0 · AI-Powered Digital Classroom Control
            </p>
            <p>
              Developed by Nguyễn Thị Hà An · STEM & Technology – FPT Schools Hà Nam
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
            >
              {darkMode ? 'Chế độ Sáng' : 'Chế độ Tối'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('ADMIN')}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-600"
            >
              <Lock className="w-3.5 h-3.5" />
              Quản trị IT
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
