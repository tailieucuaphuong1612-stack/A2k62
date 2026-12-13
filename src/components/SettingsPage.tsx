import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  RotateCcw,
  Camera,
  Download,
  Copy,
  Shield,
  Sun,
  Moon,
  Database,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_SITE_SETTINGS,
  THEME_LIST,
  THEME_PRESETS,
} from '../themes/themeConfig';
import {
  BackgroundPattern,
  DecorativeEffect,
  SiteSettings,
  ThemeId,
  UserRole,
} from '../types';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';
import { uploadImageAsset } from '../utils/mediaUtils';

export function SettingsPage() {
  const {
    siteSettings,
    setPreviewSettings,
    saveSiteSettings,
    setCoverModalOpen,
    isDark,
    toggleDark,
    isAdmin,
    allUsers,
    updateUserRoleByAdmin,
    exportFullBackupJson,
    showSampleData,
    setShowSampleData,
    addToast,
  } = useApp();

  const [draft, setDraft] = useState<SiteSettings>(siteSettings);
  const [previewActive, setPreviewActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingGroupPhoto, setUploadingGroupPhoto] = useState(false);
  const groupPhotoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(siteSettings);
  }, [siteSettings]);

  // Clear preview on unmount so unsaved previews don't linger unexpectedly
  useEffect(() => {
    return () => {
      setPreviewSettings(null);
    };
  }, [setPreviewSettings]);

  const updateDraft = (patch: Partial<SiteSettings>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      if (previewActive) {
        setPreviewSettings(next);
      }
      return next;
    });
  };

  const handleSelectTheme = (themeId: ThemeId) => {
    const preset = THEME_PRESETS[themeId];
    updateDraft({
      themeId,
      backgroundPattern: preset.defaultPattern,
      decorativeEffect: preset.defaultEffect,
      customBgColor: '',
      customTextColor: '',
      customAccentColor: '',
    });
  };

  const handleTogglePreview = () => {
    if (previewActive) {
      setPreviewActive(false);
      setPreviewSettings(null);
      addToast('info', 'Đã tắt chế độ xem trước, trở về giao diện đang áp dụng.');
    } else {
      setPreviewActive(true);
      setPreviewSettings(draft);
      addToast('info', 'Đang bật chế độ xem trước trực tiếp! Nhấn "Áp dụng & Lưu" để giữ lại.');
    }
  };

  const handleApplySave = async () => {
    setSaving(true);
    try {
      await saveSiteSettings(draft);
      setPreviewActive(false);
      setPreviewSettings(null);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setDraft(DEFAULT_SITE_SETTINGS);
    if (previewActive) setPreviewSettings(DEFAULT_SITE_SETTINGS);
    addToast('info', 'Đã khôi phục thông số mặc định trên bản nháp. Nhấn Lưu để áp dụng.');
  };

  const handleUploadClassGroupPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGroupPhoto(true);
    try {
      const { url } = await uploadImageAsset(file, 'group_photo', 135000);
      updateDraft({ classGroupPhotoUrl: url });
      addToast('success', 'Đã tải ảnh tập thể lớp mới. Nhấn Lưu thay đổi để cập nhật.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh.');
    } finally {
      setUploadingGroupPhoto(false);
    }
  };

  const inviteLink = `${window.location.origin}?join=${encodeURIComponent(
    draft.inviteCode || 'A2K62'
  )}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      addToast('success', 'Đã sao chép đường dẫn mời thành viên A2K62!');
    } catch {
      addToast('info', `Liên kết mời: ${inviteLink}`);
    }
  };

  return (
    <div className="space-y-9 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 09 · Cá nhân hóa & Quản trị không gian lớp
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            CÀI ĐẶT GIAO DIỆN & QUẢN TRỊ A2K62
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Chuyển đổi linh hoạt giữa 5 phong cách kỷ yếu, xem trước trực tiếp trước khi áp dụng, căn chỉnh ảnh bìa và quản lý thành viên lớp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePreview}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
              previewActive ? 'a2-btn-primary' : 'a2-btn-secondary'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {previewActive ? 'Đang xem trước (Tắt)' : 'Xem trước giao diện'}
          </button>
          <button
            type="button"
            onClick={handleResetDefault}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Mặc định
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleApplySave}
            className="a2-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'Đang lưu...' : 'Áp dụng & Lưu'}
          </button>
        </div>
      </div>

      {/* 1. Five Synchronized Yearbook Themes */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">1. Chọn mẫu giao diện đồng bộ (5 phong cách)</h2>
          <button
            type="button"
            onClick={toggleDark}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium cursor-pointer"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {isDark ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {THEME_LIST.map((theme) => {
            const active = draft.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => handleSelectTheme(theme.id)}
                className={`a2-card p-5 text-left space-y-3 cursor-pointer transition-all ${
                  active ? 'ring-2 ring-[var(--a2-accent)]' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {theme.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-5 h-5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {active && (
                    <span className="text-xs font-semibold" style={{ color: 'var(--a2-accent)' }}>
                      Đang chọn
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold">{theme.name}</h3>
                  <p className="text-xs font-medium opacity-75 mt-0.5">{theme.subtitle}</p>
                  <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                    {theme.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Deep Customization: Colors, Background Pattern, Decorative Effects & Cover */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="a2-card p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold">2. Tùy chỉnh màu sắc, nền & hiệu ứng</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs font-medium">
              <span>Màu nền tùy chỉnh</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.customBgColor || THEME_PRESETS[draft.themeId].light.bg}
                  onChange={(e) => updateDraft({ customBgColor: e.target.value })}
                  className="w-9 h-9 rounded cursor-pointer border"
                  style={{ borderColor: 'var(--a2-border)' }}
                />
                {draft.customBgColor && (
                  <button
                    type="button"
                    onClick={() => updateDraft({ customBgColor: '' })}
                    className="text-[11px] underline cursor-pointer"
                  >
                    Đặt lại
                  </button>
                )}
              </div>
            </label>

            <label className="space-y-1.5 text-xs font-medium">
              <span>Màu chữ tùy chỉnh</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.customTextColor || THEME_PRESETS[draft.themeId].light.text}
                  onChange={(e) => updateDraft({ customTextColor: e.target.value })}
                  className="w-9 h-9 rounded cursor-pointer border"
                  style={{ borderColor: 'var(--a2-border)' }}
                />
                {draft.customTextColor && (
                  <button
                    type="button"
                    onClick={() => updateDraft({ customTextColor: '' })}
                    className="text-[11px] underline cursor-pointer"
                  >
                    Đặt lại
                  </button>
                )}
              </div>
            </label>

            <label className="space-y-1.5 text-xs font-medium">
              <span>Màu điểm nhấn</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.customAccentColor || THEME_PRESETS[draft.themeId].light.accent}
                  onChange={(e) => updateDraft({ customAccentColor: e.target.value })}
                  className="w-9 h-9 rounded cursor-pointer border"
                  style={{ borderColor: 'var(--a2-border)' }}
                />
                {draft.customAccentColor && (
                  <button
                    type="button"
                    onClick={() => updateDraft({ customAccentColor: '' })}
                    className="text-[11px] underline cursor-pointer"
                  >
                    Đặt lại
                  </button>
                )}
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs font-medium">
              <span>Họa tiết hình nền</span>
              <select
                value={draft.backgroundPattern}
                onChange={(e) =>
                  updateDraft({ backgroundPattern: e.target.value as BackgroundPattern })
                }
                className="a2-input w-full px-3 py-2 text-xs"
              >
                <option value="none">Nền trơn tối giản</option>
                <option value="dots">Chấm bi nhẹ nhàng</option>
                <option value="grid">Ô ly vở học trò</option>
                <option value="paper">Kẻ ngang trang nhật ký</option>
                <option value="waves">Sắc trời lan nhẹ</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium">
              <span>Hiệu ứng trang trí nhẹ</span>
              <select
                value={draft.decorativeEffect}
                onChange={(e) =>
                  updateDraft({ decorativeEffect: e.target.value as DecorativeEffect })
                }
                className="a2-input w-full px-3 py-2 text-xs"
              >
                <option value="none">Tắt hiệu ứng</option>
                <option value="petals">Cánh hoa rơi nhẹ nhàng</option>
                <option value="sparkles">Ánh sao kỷ niệm</option>
                <option value="clouds">Mây trời tuổi trẻ</option>
                <option value="paper">Máy bay giấy tuổi học trò</option>
              </select>
            </label>
          </div>

          <div className="pt-3 border-t flex flex-wrap items-center gap-2.5" style={{ borderColor: 'var(--a2-border)' }}>
            <button
              type="button"
              onClick={() => setCoverModalOpen(true)}
              className="a2-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" /> Mở trình chỉnh sửa Ảnh Bìa
            </button>

            <input
              ref={groupPhotoRef}
              type="file"
              accept="image/*"
              onChange={handleUploadClassGroupPhoto}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingGroupPhoto}
              onClick={() => groupPhotoRef.current?.click()}
              className="a2-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadingGroupPhoto ? 'Đang tải...' : 'Đổi ảnh tập thể lớp'}
            </button>
          </div>
        </div>

        {/* 3. Class Configuration & Invite Link */}
        <div className="a2-card p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold">3. Cấu hình lớp A2K62 & Mã mời</h2>

          <label className="block space-y-1 text-xs font-medium">
            <span>Câu khẩu hiệu trang chủ (Slogan)</span>
            <input
              type="text"
              maxLength={200}
              value={draft.slogan}
              onChange={(e) => updateDraft({ slogan: e.target.value })}
              className="a2-input w-full px-3 py-2 text-xs"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs font-medium">
              <span>Ngày khai giảng (đếm thời gian)</span>
              <input
                type="date"
                value={draft.openingDate}
                onChange={(e) => updateDraft({ openingDate: e.target.value })}
                className="a2-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span>Mã lớp tham gia thành viên</span>
              <input
                type="text"
                maxLength={32}
                value={draft.inviteCode}
                onChange={(e) => updateDraft({ inviteCode: e.target.value.toUpperCase() })}
                className="a2-input w-full px-3 py-2 text-xs font-mono-num uppercase"
              />
            </label>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={draft.allowAnonymousPosts}
                onChange={(e) => updateDraft({ allowAnonymousPosts: e.target.checked })}
                className="accent-[var(--a2-accent)]"
              />
              <span>Cho phép thành viên đăng bài ẩn danh trong Góc cảm xúc</span>
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={showSampleData}
                onChange={(e) => setShowSampleData(e.target.checked)}
                className="accent-[var(--a2-accent)]"
              />
              <span>Hiển thị dữ liệu mẫu minh họa bên cạnh dữ liệu thật của lớp</span>
            </label>
          </div>

          <div className="p-3.5 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--a2-surface-subtle)', borderColor: 'var(--a2-border)' }}>
            <p className="text-xs font-semibold">Liên kết mời thành viên tham gia lớp</p>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={inviteLink}
                className="a2-input flex-1 px-3 py-1.5 text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={handleCopyInvite}
                className="a2-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" /> Sao chép
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Admin Role Management (Visible to Admins) */}
      {isAdmin && (
        <section className="a2-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5" style={{ color: 'var(--a2-accent)' }} />
            <h2 className="font-display text-xl font-semibold">4. Phân quyền tài khoản thành viên</h2>
          </div>

          {allUsers.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
              Chưa có tài khoản thành viên nào đăng nhập ngoài quản trị viên.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--a2-border)', color: 'var(--a2-text-muted)' }}>
                    <th className="py-2.5 pr-4 font-semibold">Tên hiển thị</th>
                    <th className="py-2.5 pr-4 font-semibold">Mã UID</th>
                    <th className="py-2.5 pr-4 font-semibold">Vai trò hiện tại</th>
                    <th className="py-2.5 font-semibold">Thay đổi quyền</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--a2-border)' }}>
                  {allUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-3 pr-4 font-medium">{u.displayName}</td>
                      <td className="py-3 pr-4 font-mono-num opacity-65">{u.uid.slice(0, 12)}…</td>
                      <td className="py-3 pr-4 font-semibold">
                        {u.role === 'admin'
                          ? 'Quản trị viên'
                          : u.role === 'member'
                          ? 'Thành viên'
                          : 'Khách xem'}
                      </td>
                      <td className="py-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            void updateUserRoleByAdmin(
                              u.uid,
                              u.displayName,
                              e.target.value as UserRole
                            )
                          }
                          className="a2-input px-2.5 py-1 text-xs"
                        >
                          <option value="guest">Khách xem</option>
                          <option value="member">Thành viên</option>
                          <option value="admin">Quản trị viên</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 5. Backup & Firebase Architecture Documentation */}
      <section className="a2-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5" style={{ color: 'var(--a2-accent)' }} />
            <h2 className="font-display text-xl font-semibold">5. Lưu trữ máy chủ Firebase & Sao lưu dữ liệu</h2>
          </div>
          <button
            type="button"
            onClick={exportFullBackupJson}
            className="a2-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            Tải bản sao lưu toàn bộ dữ liệu (.JSON)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
          <div className="p-4 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--a2-border)' }}>
            <p className="font-semibold" style={{ color: 'var(--a2-text)' }}>
              Thông tin kết nối Firebase hiện tại
            </p>
            <p>
              Project ID: <span className="font-mono-num">{FIREBASE_PROJECT_ID}</span>
            </p>
            <p>
              Firestore Database ID: <span className="font-mono-num">{FIRESTORE_DATABASE_ID}</span>
            </p>
            <p>
              Mọi thành viên, sơ đồ lớp, bài viết, album ảnh, video, dòng thời gian, hộp thư tương lai và sự kiện bạn tạo đều được đồng bộ trực tiếp lên Cloud Firestore, đăng nhập từ mọi thiết bị đều xem lại được.
            </p>
          </div>
          <div className="p-4 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--a2-border)' }}>
            <p className="font-semibold" style={{ color: 'var(--a2-text)' }}>
              Hướng dẫn mở rộng Firebase Storage & Bảo mật
            </p>
            <p>
              1. Hệ thống xác thực Google và Firestore Security Rules phân quyền 3 vai trò (Quản trị viên, Thành viên, Khách xem) đã được triển khai sẵn.
            </p>
            <p>
              2. Khi tải ảnh lên, ứng dụng ưu tiên Firebase Storage và tự động tối ưu dung lượng khi cần để luôn đảm bảo tốc độ tải nhanh. Để tải tệp video dung lượng lớn (MP4/MOV), bật Firebase Storage Rules trong Firebase Console hoặc dán link YouTube trực tiếp.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
