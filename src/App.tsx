import React, { useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { StudentInterface } from './components/StudentInterface';
import { TeacherCommandCenter } from './components/TeacherCommandCenter';
import { auth, signOut } from './lib/firebase';
import type { AppMode, AuthUser, UserRole } from './types';

type AppView = 'LANDING' | 'TEACHER' | 'STUDENT';

function AppContent() {
  const [view, setView] = useState<AppView>('LANDING');
  const [initialMode, setInitialMode] = useState<AppMode>('DEMO');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultRole, setAuthDefaultRole] = useState<UserRole>('TEACHER');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [darkMode, setDarkMode] = useState(false);

  // Sync dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Handle QR Join URL (?join=CF8A26)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code) {
      setJoinCode(code.toUpperCase());
      setView('STUDENT');
    }
  }, []);

  const handleOpenAuth = (role: UserRole = 'TEACHER') => {
    setAuthDefaultRole(role);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (authedUser: AuthUser, token: string) => {
    setUser(authedUser);
    setAuthToken(token);
    setAuthModalOpen(false);
    if (authedUser.role === 'STUDENT') {
      setView('STUDENT');
    } else {
      setInitialMode('LIVE');
      setView('TEACHER');
    }
  };

  const handleEnterDemo = () => {
    setUser({
      id: 'demo-teacher-haan',
      email: 'annth3@fpt.edu.vn',
      name: 'Nguyễn Thị Hà An',
      role: 'TEACHER',
      schoolId: 'fpt-schools-hanam',
    });
    setInitialMode('DEMO');
    setView('TEACHER');
  };

  if (view === 'STUDENT') {
    return (
      <StudentInterface
        initialSessionCode={joinCode}
        onExit={() => {
          setJoinCode('');
          setView('LANDING');
        }}
      />
    );
  }

  if (view === 'TEACHER' && user) {
    return (
      <TeacherCommandCenter
        user={user}
        authToken={authToken}
        initialMode={initialMode}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onLogout={() => {
          signOut(auth).catch(() => {});
          setUser(null);
          setAuthToken(null);
          setView('LANDING');
        }}
      />
    );
  }

  return (
    <>
      <LandingPage
        onOpenAuth={handleOpenAuth}
        onEnterDemo={handleEnterDemo}
        onEnterStudent={() => setView('STUDENT')}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
      <AuthModal
        open={authModalOpen}
        defaultRole={authDefaultRole}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
