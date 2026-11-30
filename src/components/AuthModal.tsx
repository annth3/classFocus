import React, { useEffect, useState } from 'react';
import { Lock, ShieldAlert, UserCheck, X } from 'lucide-react';
import { signInWithFirebaseGoogle, syncUserProfileToFirestore } from '../lib/firebase';
import type { AuthUser, UserRole } from '../types';
import { ClassFocusLogo } from './ClassFocusLogo';

interface AuthModalProps {
  open: boolean;
  defaultRole?: UserRole;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  defaultRole = 'TEACHER',
  onClose,
  onAuthenticated,
}) => {
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('annth3@fpt.edu.vn');
  const [name, setName] = useState('Nguyễn Thị Hà An');
  const [password, setPassword] = useState('');
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setRole(defaultRole);
    setError('');
    if (defaultRole === 'TEACHER') {
      setEmail('annth3@fpt.edu.vn');
      setName('Nguyễn Thị Hà An');
    } else if (defaultRole === 'ADMIN') {
      setEmail('admin@fpt.edu.vn');
      setName('Quản trị viên IT');
    } else {
      setEmail('');
      setName('');
    }
  }, [defaultRole, open]);

  useEffect(() => {
    if (!open) return;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data) => setNeedsAdminSetup(Boolean(data.needsAdminSetup)))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      let authEmail = email || 'annth3@fpt.edu.vn';
      let authName = name || 'Nguyễn Thị Hà An';

      const fbUser = await signInWithFirebaseGoogle();
      authEmail = fbUser.email || authEmail;
      authName = fbUser.displayName || authName;
      await syncUserProfileToFirestore(fbUser, role === 'STUDENT' ? 'STUDENT' : 'TEACHER');

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'google',
          email: authEmail,
          name: authName,
          requestedRole: role === 'STUDENT' ? 'STUDENT' : 'TEACHER',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đăng nhập Google thất bại');
      onAuthenticated(data.user, data.token);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else {
        setError(err?.message || 'Đăng nhập Google thất bại.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (role === 'ADMIN' && needsAdminSetup) {
        const res = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, name, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Thiết lập Admin thất bại');
        onAuthenticated(data.user, data.token);
        return;
      }

      const endpoint = mode === 'register' && role !== 'ADMIN' ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          name,
          password,
          role: role === 'STUDENT' ? 'STUDENT' : 'TEACHER',
          requestedRole: role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Xác thực thất bại');
      onAuthenticated(data.user, data.token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <ClassFocusLogo variant="full" size={28} />
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Role Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
          {(['TEACHER', 'STUDENT', 'ADMIN'] as UserRole[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRole(r);
                setError('');
                if (r === 'ADMIN') setMode('login');
              }}
              className={`py-2 rounded-lg transition-colors whitespace-nowrap ${
                role === r
                  ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-cyan-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {r === 'TEACHER' ? 'Giáo viên' : r === 'STUDENT' ? 'Học sinh' : 'Quản trị viên'}
            </button>
          ))}
        </div>

        {role === 'ADMIN' && needsAdminSetup && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <strong>Thiết lập Quản trị viên lần đầu:</strong> Hệ thống chưa có mật khẩu Admin. Hãy tạo mật khẩu quản trị viên đầu tiên (bảo vệ bằng hàm băm scrypt trên máy chủ).
            </div>
          </div>
        )}

        {role !== 'ADMIN' && (
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2.5 transition-colors"
          >
            <UserCheck className="w-4 h-4 text-blue-600" />
            {role === 'TEACHER'
              ? 'Đăng nhập nhanh tài khoản Giáo viên (Google)'
              : 'Tiếp tục với tài khoản Học sinh (Google)'}
          </button>
        )}

        <div className="relative flex items-center justify-center text-xs text-slate-400">
          <span className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
          <span className="px-3">
            {role === 'ADMIN' ? 'Xác thực Quản trị viên' : 'Hoặc dùng Email & Mật khẩu'}
          </span>
          <span className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {(mode === 'register' || (role === 'ADMIN' && needsAdminSetup)) && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Họ và tên
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Nguyễn Thị Hà An"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email nhà trường
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@fpt.edu.vn"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mật khẩu
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {loading
              ? 'Đang xác thực...'
              : role === 'ADMIN' && needsAdminSetup
              ? 'Tạo tài khoản Quản trị viên'
              : mode === 'register'
              ? 'Đăng ký tài khoản'
              : 'Đăng nhập'}
          </button>
        </form>

        {role !== 'ADMIN' && (
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>
              {mode === 'login' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}
            </span>
            <button
              type="button"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              className="font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
            >
              {mode === 'login' ? 'Đăng ký mới' : 'Quay lại đăng nhập'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
