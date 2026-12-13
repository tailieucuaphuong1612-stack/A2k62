import React, { useState } from 'react';
import {
  Home,
  Users,
  Grid2x2,
  Heart,
  Camera,
  Film,
  Clock,
  Mail,
  Calendar,
  Settings,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  LogIn,
  ArrowUp,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NavSection } from './types';
import { HomePage } from './components/HomePage';
import { MembersPage } from './components/MembersPage';
import { SeatingChartPage } from './components/SeatingChartPage';
import { EmotionsPage } from './components/EmotionsPage';
import { AlbumsPage } from './components/AlbumsPage';
import { VideosPage } from './components/VideosPage';
import { TimelinePage } from './components/TimelinePage';
import { FutureLettersPage } from './components/FutureLettersPage';
import { EventsPage } from './components/EventsPage';
import { SettingsPage } from './components/SettingsPage';
import { CoverEditorModal } from './components/CoverEditorModal';
import { MemberProfileModal } from './components/MemberProfileModal';
import { AuthModal } from './components/AuthModal';
import { AvatarDisplay, ToastContainer } from './components/CommonUI';
import { DecorativeOverlay } from './components/DecorativeOverlay';

const MENU_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Trang chủ', shortLabel: 'Trang chủ', icon: Home },
  { id: 'members', label: 'Thành viên A2K62', shortLabel: 'Thành viên', icon: Users },
  { id: 'seating', label: 'Sơ đồ lớp 10 – 11 – 12', shortLabel: 'Sơ đồ lớp', icon: Grid2x2 },
  { id: 'emotions', label: 'Góc cảm xúc', shortLabel: 'Góc cảm xúc', icon: Heart },
  { id: 'albums', label: 'Album thanh xuân', shortLabel: 'Album ảnh', icon: Camera },
  { id: 'videos', label: 'Thư viện video', shortLabel: 'Video', icon: Film },
  { id: 'timeline', label: 'Dòng thời gian', shortLabel: 'Timeline', icon: Clock },
  { id: 'future', label: 'Hộp thư tương lai', shortLabel: 'Hộp thư', icon: Mail },
  { id: 'events', label: 'Sự kiện lớp', shortLabel: 'Sự kiện', icon: Calendar },
  { id: 'settings', label: 'Cài đặt giao diện', shortLabel: 'Giao diện', icon: Settings },
];

function AppShell() {
  const {
    activeSection,
    setActiveSection,
    globalSearch,
    setGlobalSearch,
    isDark,
    toggleDark,
    user,
    role,
    siteSettings,
    previewSettings,
    selectedMemberForModal,
    setSelectedMemberForModal,
    setAuthModalOpen,
    toasts,
    dismissToast,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const effectiveSettings = previewSettings ?? siteSettings;
  const patternClass =
    effectiveSettings.backgroundPattern && effectiveSettings.backgroundPattern !== 'none'
      ? `pattern-${effectiveSettings.backgroundPattern}`
      : '';

  const navigateTo = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={`min-h-screen flex flex-col relative ${patternClass}`}>
      <DecorativeOverlay effect={effectiveSettings.decorativeEffect} />

      {/* Clean Single-Row Sticky Top Bar (≤ 64px height, 3-zone structure) */}
      <header
        className="sticky top-0 z-30 h-16 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--a2-surface) 90%, transparent)',
          borderColor: 'var(--a2-border)',
        }}
      >
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Mobile Menu Trigger + Single-line Brand Wordmark (Return Home) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Mở menu điều hướng"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 group"
            >
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center font-display font-bold text-xs tracking-tight shrink-0"
                style={{
                  backgroundColor: 'var(--a2-accent)',
                  color: 'var(--a2-accent-text)',
                }}
              >
                A2
              </span>
              <span className="font-display text-base sm:text-lg font-bold tracking-tight">
                A2K62
              </span>
            </button>
          </div>

          {/* Zone 2: Global Site Search Input */}
          <div className="hidden md:flex items-center flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Tìm nhanh thành viên, bài viết, ảnh, video..."
                className="a2-input w-full pl-10 pr-8 py-2 text-xs"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Zone 3: Theme Toggle + Account CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleDark}
              className="p-2 rounded-lg border cursor-pointer hover:opacity-80 transition-opacity"
              style={{ borderColor: 'var(--a2-border)' }}
              title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              aria-label="Chuyển đổi giao diện sáng tối"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className={
                user
                  ? 'a2-btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap'
                  : 'a2-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap'
              }
            >
              {user ? (
                <>
                  <AvatarDisplay
                    name={user.displayName || 'A2'}
                    avatarUrl={user.photoURL || undefined}
                    size="xs"
                  />
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {user.displayName || 'Tài khoản'}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Đăng nhập</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-16 z-40 bg-black/50 backdrop-blur-xs">
          <nav
            className="w-72 max-w-[85vw] h-full p-5 overflow-y-auto space-y-4 border-r shadow-xl"
            style={{
              backgroundColor: 'var(--a2-surface)',
              borderColor: 'var(--a2-border)',
            }}
          >
            {/* Mobile Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Tìm kiếm toàn trang..."
                className="a2-input w-full pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              {MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                      active ? 'a2-btn-primary' : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Main 1440px Desktop Workspace Layout: Sidebar + Content */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex relative z-10">
        {/* Desktop Persistent Navigation Sidebar (All 10 Menu Sections) */}
        <aside
          className="hidden lg:flex flex-col justify-between w-64 shrink-0 border-r px-4 py-6 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--a2-surface) 80%, transparent)',
            borderColor: 'var(--a2-border)',
          }}
        >
          <div className="space-y-6">
            <div className="px-3">
              <p className="text-xs font-medium" style={{ color: 'var(--a2-text-muted)' }}>
                Niên khóa 2023 – 2026
              </p>
              <p className="font-display text-sm font-semibold italic mt-0.5">
                Ba năm thanh xuân – Một đời thương nhớ
              </p>
            </div>

            <nav className="space-y-1" aria-label="Menu chính A2K62">
              {MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'font-semibold'
                        : 'font-medium opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--a2-accent-soft)',
                            color: 'var(--a2-accent)',
                          }
                        : undefined
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div
            className="pt-4 mt-6 border-t px-3 space-y-1 text-xs"
            style={{ borderColor: 'var(--a2-border)', color: 'var(--a2-text-muted)' }}
          >
            <p className="font-medium">
              Vai trò:{' '}
              <span style={{ color: 'var(--a2-text)' }}>
                {role === 'admin' ? 'Quản trị viên' : role === 'member' ? 'Thành viên' : 'Khách xem'}
              </span>
            </p>
            {activeSection !== 'home' && (
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="text-xs font-semibold hover:underline cursor-pointer pt-1"
                style={{ color: 'var(--a2-accent)' }}
              >
                ← Quay về trang chủ
              </button>
            )}
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 px-4 sm:px-8 lg:px-10 py-8 sm:py-10">
          {previewSettings && (
            <div
              className="mb-6 px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: 'var(--a2-accent-soft)',
                borderColor: 'var(--a2-accent)',
              }}
            >
              <span className="font-medium">
                Đang xem trước giao diện mới — Vào mục Cài đặt giao diện để lưu áp dụng hoặc hủy xem trước.
              </span>
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="font-semibold underline cursor-pointer"
                style={{ color: 'var(--a2-accent)' }}
              >
                Về trang Cài đặt
              </button>
            </div>
          )}

          {activeSection === 'home' && <HomePage />}
          {activeSection === 'members' && <MembersPage />}
          {activeSection === 'seating' && <SeatingChartPage />}
          {activeSection === 'emotions' && <EmotionsPage />}
          {activeSection === 'albums' && <AlbumsPage />}
          {activeSection === 'videos' && <VideosPage />}
          {activeSection === 'timeline' && <TimelinePage />}
          {activeSection === 'future' && <FutureLettersPage />}
          {activeSection === 'events' && <EventsPage />}
          {activeSection === 'settings' && <SettingsPage />}

          {/* Quiet Yearbook Footer */}
          <footer
            className="mt-16 pt-8 pb-4 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-xs"
            style={{ borderColor: 'var(--a2-border)', color: 'var(--a2-text-muted)' }}
          >
            <div className="text-center sm:text-left">
              <p className="font-display font-semibold text-sm" style={{ color: 'var(--a2-text)' }}>
                A2K62 – THANH XUÂN CỦA CHÚNG TA
              </p>
              <p className="mt-0.5">Ba năm thanh xuân – Một đời thương nhớ · Lưu bút điện tử tập thể A2K62</p>
            </div>
            <div className="flex items-center gap-4">
              {activeSection !== 'home' && (
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="hover:underline cursor-pointer"
                >
                  Về trang chủ
                </button>
              )}
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" /> Lên đầu trang
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Global Modals & Notifications */}
      <CoverEditorModal />
      <AuthModal />
      <MemberProfileModal
        member={selectedMemberForModal}
        onClose={() => setSelectedMemberForModal(null)}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
