import React, { useState, useRef } from 'react';
import { X, Upload, RotateCcw, ZoomIn, Move, Image as ImageIcon, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uploadImageAsset } from '../utils/mediaUtils';
import { GENERATED_IMAGES } from '../data/sampleData';
import { SafeImage } from './CommonUI';

export function CoverEditorModal() {
  const {
    coverModalOpen,
    setCoverModalOpen,
    siteSettings,
    saveSiteSettings,
    photos,
    isAdmin,
    addToast,
  } = useApp();

  const [draftUrl, setDraftUrl] = useState(siteSettings.coverUrl);
  const [draftZoom, setDraftZoom] = useState(siteSettings.coverZoom || 1);
  const [draftPosX, setDraftPosX] = useState(siteSettings.coverPosX ?? 50);
  const [draftPosY, setDraftPosY] = useState(siteSettings.coverPosY ?? 45);
  const [tab, setTab] = useState<'upload' | 'library'>('upload');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (coverModalOpen) {
      setDraftUrl(siteSettings.coverUrl);
      setDraftZoom(siteSettings.coverZoom || 1);
      setDraftPosX(siteSettings.coverPosX ?? 50);
      setDraftPosY(siteSettings.coverPosY ?? 45);
    }
  }, [coverModalOpen, siteSettings]);

  if (!coverModalOpen) return null;

  const libraryOptions = [
    { id: 'gen_1', title: 'Sân trường phượng đỏ A2K62', url: GENERATED_IMAGES.heroCover },
    { id: 'gen_2', title: 'Ảnh tập thể lớp trên bậc thềm', url: GENERATED_IMAGES.classGroup },
    { id: 'gen_3', title: 'Chuyến đi đồi thông', url: GENERATED_IMAGES.schoolTrip },
    { id: 'gen_4', title: 'Lễ trưởng thành thả máy bay giấy', url: GENERATED_IMAGES.graduation },
    { id: 'gen_5', title: 'Hành lang nắng chiều', url: GENERATED_IMAGES.campusReel },
    ...photos
      .filter((p) => !p.isSample)
      .map((p) => ({ id: p.id, title: p.title, url: p.imageUrl })),
  ];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadImageAsset(file, 'covers', 135000);
      setDraftUrl(url);
      setDraftZoom(1);
      setDraftPosX(50);
      setDraftPosY(50);
      addToast('success', 'Đã tải ảnh bìa lên. Bạn có thể căn chỉnh khung hình rồi bấm Lưu.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRestorePrevious = () => {
    if (!siteSettings.previousCoverUrl) {
      addToast('info', 'Chưa có ảnh bìa cũ nào để khôi phục.');
      return;
    }
    setDraftUrl(siteSettings.previousCoverUrl);
    setDraftZoom(1);
    setDraftPosX(50);
    setDraftPosY(50);
    addToast('info', 'Đã khôi phục ảnh bìa trước đó. Nhấn Lưu thay đổi để áp dụng.');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const prevCover =
        draftUrl !== siteSettings.coverUrl
          ? siteSettings.coverUrl
          : siteSettings.previousCoverUrl;
      await saveSiteSettings({
        coverUrl: draftUrl,
        previousCoverUrl: prevCover,
        coverZoom: draftZoom,
        coverPosX: draftPosX,
        coverPosY: draftPosY,
      });
      setCoverModalOpen(false);
    } catch {
      addToast('error', 'Không thể lưu ảnh bìa. Vui lòng kiểm tra quyền Quản trị viên.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="a2-card max-w-3xl w-full p-6 my-8 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--a2-border)' }}>
          <div>
            <h2 className="font-display text-xl font-semibold">Thay đổi & căn chỉnh ảnh bìa</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--a2-text-muted)' }}>
              {isAdmin
                ? 'Thay đổi sẽ được lưu lên máy chủ và hiển thị cho toàn bộ thành viên lớp A2K62.'
                : 'Chế độ xem thử cục bộ — đăng nhập bằng tài khoản Quản trị viên để lưu cho toàn lớp.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCoverModalOpen(false)}
            className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Cover Preview Frame */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--a2-text-muted)' }}>
            <span>Xem trước khung ảnh bìa (tỷ lệ trang chủ)</span>
            <span className="font-mono-num">
              Phóng to {Math.round(draftZoom * 100)}% · Vị trí {draftPosX}% / {draftPosY}%
            </span>
          </div>
          <div className="relative h-56 sm:h-64 w-full overflow-hidden rounded-xl border" style={{ borderColor: 'var(--a2-border)' }}>
            <SafeImage
              src={draftUrl}
              alt="Xem trước ảnh bìa A2K62"
              className="w-full h-full object-cover transition-transform duration-150"
              style={{
                objectPosition: `${draftPosX}% ${draftPosY}%`,
                transform: `scale(${draftZoom})`,
                transformOrigin: `${draftPosX}% ${draftPosY}%`,
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none flex flex-col justify-end p-5">
              <p className="text-white/80 text-xs">A2K62 · 2023 – 2026</p>
              <p className="font-display text-white text-xl font-semibold">
                A2K62 – THANH XUÂN CỦA CHÚNG TA
              </p>
            </div>
          </div>
        </div>

        {/* Framing Controls: Zoom & Position */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl" style={{ backgroundColor: 'var(--a2-surface-subtle)' }}>
          <label className="space-y-1.5 text-xs">
            <span className="flex items-center justify-between font-medium">
              <span className="inline-flex items-center gap-1.5"><ZoomIn className="w-3.5 h-3.5" /> Phóng to / Thu nhỏ</span>
              <span className="font-mono-num">{Math.round(draftZoom * 100)}%</span>
            </span>
            <input
              type="range"
              min={1}
              max={2.2}
              step={0.05}
              value={draftZoom}
              onChange={(e) => setDraftZoom(Number(e.target.value))}
              className="w-full accent-[var(--a2-accent)] cursor-pointer"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="flex items-center justify-between font-medium">
              <span className="inline-flex items-center gap-1.5"><Move className="w-3.5 h-3.5" /> Dịch ngang (X)</span>
              <span className="font-mono-num">{draftPosX}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={draftPosX}
              onChange={(e) => setDraftPosX(Number(e.target.value))}
              className="w-full accent-[var(--a2-accent)] cursor-pointer"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="flex items-center justify-between font-medium">
              <span className="inline-flex items-center gap-1.5"><Move className="w-3.5 h-3.5" /> Dịch dọc (Y)</span>
              <span className="font-mono-num">{draftPosY}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={draftPosY}
              onChange={(e) => setDraftPosY(Number(e.target.value))}
              className="w-full accent-[var(--a2-accent)] cursor-pointer"
            />
          </label>
        </div>

        {/* Source Switcher */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'upload' ? 'a2-btn-primary' : 'a2-btn-secondary'
              }`}
            >
              Tải ảnh từ máy tính / điện thoại
            </button>
            <button
              type="button"
              onClick={() => setTab('library')}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'library' ? 'a2-btn-primary' : 'a2-btn-secondary'
              }`}
            >
              Chọn từ thư viện kỷ niệm ({libraryOptions.length})
            </button>
          </div>

          {tab === 'upload' ? (
            <div
              className="border border-dashed rounded-xl p-6 text-center space-y-3"
              style={{ borderColor: 'var(--a2-border)' }}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload className="w-7 h-7 mx-auto opacity-60" />
              <div className="space-y-1">
                <p className="text-sm font-medium">Tải ảnh bìa mới lên từ thiết bị</p>
                <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                  Hỗ trợ JPG, PNG, WebP (tối đa 10MB). Nên dùng ảnh ngang tỷ lệ 16:9 để hiển thị sắc nét.
                </p>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="a2-btn-secondary px-4 py-2 text-xs font-medium cursor-pointer"
              >
                {uploading ? 'Đang xử lý ảnh...' : 'Chọn tệp ảnh từ thiết bị'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-52 overflow-y-auto pr-1">
              {libraryOptions.map((item) => {
                const selected = draftUrl === item.url;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDraftUrl(item.url);
                      setDraftZoom(1);
                      setDraftPosX(50);
                      setDraftPosY(50);
                    }}
                    className={`relative rounded-xl overflow-hidden border text-left group cursor-pointer transition-all ${
                      selected ? 'ring-2 ring-[var(--a2-accent)]' : ''
                    }`}
                    style={{ borderColor: 'var(--a2-border)' }}
                  >
                    <SafeImage
                      src={item.url}
                      alt={item.title}
                      className="w-full h-24 object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <div className="p-2 text-[11px] font-medium truncate" style={{ backgroundColor: 'var(--a2-surface)' }}>
                      {item.title}
                    </div>
                    {selected && (
                      <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: 'var(--a2-accent)' }}>
                        <Check className="w-3 h-3" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--a2-border)' }}>
          <button
            type="button"
            onClick={handleRestorePrevious}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Khôi phục ảnh bìa cũ
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCoverModalOpen(false)}
              className="a2-btn-secondary px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving || uploading}
              onClick={handleSave}
              className="a2-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium cursor-pointer disabled:opacity-60"
            >
              <ImageIcon className="w-4 h-4" />
              {saving ? 'Đang lưu...' : 'Lưu ảnh bìa'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
