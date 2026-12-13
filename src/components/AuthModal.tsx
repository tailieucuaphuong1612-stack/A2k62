import React, { useEffect, useState } from 'react';
import { X, LogIn, LogOut, KeyRound, ShieldCheck, Copy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AvatarDisplay } from './CommonUI';

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    user,
    role,
    siteSettings,
    loginWithGoogle,
    logout,
    joinWithClassCode,
    addToast,
  } = useApp();

  const [codeInput, setCodeInput] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!authModalOpen) return;
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    if (joinParam) {
      setCodeInput(joinParam.toUpperCase());
    }
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const roleLabel =
    role === 'admin'
      ? 'Quản trị viên lớp A2K62'
      : role === 'member'
      ? 'Thành viên chính thức A2K62'
      : 'Khách xem';

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setJoining(true);
    try {
      const ok = await joinWithClassCode(codeInput);
      if (ok) setCodeInput('');
    } finally {
      setJoining(false);
    }
  };

  const inviteLink = `${window.location.origin}?join=${encodeURIComponent(
    siteSettings.inviteCode || 'A2K62'
  )}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="a2-card max-w-md w-full p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--a2-border)' }}>
          <div>
            <h2 className="font-display text-xl font-semibold">Tài khoản & Thành viên A2K62</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--a2-text-muted)' }}>
              Đăng nhập đồng bộ dữ liệu trên mọi thiết bị
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
              Đăng nhập bằng tài khoản Google để cập nhật hồ sơ cá nhân, đăng ảnh, video, viết lưu bút và gửi thư tương lai cùng tập thể lớp A2K62.
            </p>
            <button
              type="button"
              onClick={loginWithGoogle}
              className="a2-btn-primary w-full py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Đăng nhập bằng Google
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-3.5 p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--a2-surface-subtle)', borderColor: 'var(--a2-border)' }}>
              <AvatarDisplay
                name={user.displayName || 'A2K62'}
                avatarUrl={user.photoURL || undefined}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{user.displayName}</p>
                <p className="text-xs truncate" style={{ color: 'var(--a2-text-muted)' }}>
                  {user.email}
                </p>
                <p className="text-xs font-semibold mt-0.5 flex items-center gap-1" style={{ color: 'var(--a2-accent)' }}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {roleLabel}
                </p>
              </div>
            </div>

            {role === 'guest' && (
              <form onSubmit={handleJoinCode} className="space-y-2.5 p-4 rounded-xl border" style={{ borderColor: 'var(--a2-border)' }}>
                <label className="block text-xs font-semibold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" style={{ color: 'var(--a2-accent)' }} />
                  Nhập mã lớp để xác nhận thành viên chính thức
                </label>
                <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                  Nhập mã lớp (mặc định: <strong>{siteSettings.inviteCode || 'A2K62'}</strong>) để mở quyền đăng bài, tải ảnh và chỉnh sửa sơ đồ lớp.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="Nhập mã A2K62..."
                    className="a2-input flex-1 px-3 py-2 text-xs font-mono-num uppercase"
                  />
                  <button
                    type="submit"
                    disabled={joining}
                    className="a2-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {joining ? 'Đang xác nhận...' : 'Tham gia lớp'}
                  </button>
                </div>
              </form>
            )}

            {/* Invite Classmates */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium" style={{ color: 'var(--a2-text-muted)' }}>
                Mời bạn bè trong lớp bằng liên kết hoặc mã lớp <strong>{siteSettings.inviteCode || 'A2K62'}</strong>
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(inviteLink);
                    addToast('success', 'Đã sao chép liên kết mời thành viên A2K62!');
                  } catch {
                    addToast('info', inviteLink);
                  }
                }}
                className="a2-btn-secondary w-full py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Sao chép liên kết mời bạn cùng lớp
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                await logout();
                setAuthModalOpen(false);
              }}
              className="w-full py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất tài khoản
            </button>
          </div>
        )}

        {/* Role Explanation */}
        <div className="pt-3 border-t text-[11px] space-y-1" style={{ borderColor: 'var(--a2-border)', color: 'var(--a2-text-muted)' }}>
          <p><strong>Quản trị viên:</strong> Toàn quyền quản lý giao diện, ảnh bìa, thành viên và kiểm duyệt.</p>
          <p><strong>Thành viên:</strong> Cập nhật hồ sơ, đăng ảnh/video, viết lưu bút, bình luận và gửi thư tương lai.</p>
          <p><strong>Khách xem:</strong> Xem các nội dung kỷ yếu được lớp công khai.</p>
        </div>
      </div>
    </div>
  );
}
