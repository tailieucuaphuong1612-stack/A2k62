import React, { useEffect, useState } from 'react';
import {
  Camera,
  Palette,
  ArrowRight,
  Calendar,
  MapPin,
  Clock,
  BookOpen,
  Users,
  Grid2x2,
  Heart,
  Film,
  Mail,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SafeImage } from './CommonUI';
import { GENERATED_IMAGES } from '../data/sampleData';
import { formatViDate } from '../utils/mediaUtils';

interface ElapsedTime {
  years: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalDays: number;
}

function calcElapsed(openingDateStr: string): ElapsedTime {
  const start = new Date(`${openingDateStr}T07:30:00`).getTime();
  const now = Date.now();
  const diffMs = Math.max(0, now - (Number.isNaN(start) ? new Date('2023-09-05T07:30:00').getTime() : start));
  const totalSeconds = Math.floor(diffMs / 1000);
  const totalDays = Math.floor(totalSeconds / 86400);
  const years = Math.floor(totalDays / 365);
  const days = totalDays % 365;
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { years, days, hours, minutes, seconds, totalDays };
}

export function HomePage() {
  const {
    siteSettings,
    previewSettings,
    setCoverModalOpen,
    setActiveSection,
    members,
    posts,
    photos,
    videos,
    timelineEvents,
    classEvents,
    showSampleData,
    setShowSampleData,
    liveMembersCount,
  } = useApp();

  const activeSettings = previewSettings ?? siteSettings;
  const [elapsed, setElapsed] = useState<ElapsedTime>(() =>
    calcElapsed(activeSettings.openingDate || '2023-09-05')
  );

  useEffect(() => {
    const id = setInterval(() => {
      setElapsed(calcElapsed(activeSettings.openingDate || '2023-09-05'));
    }, 1000);
    return () => clearInterval(id);
  }, [activeSettings.openingDate]);

  const totalMemories = photos.length + videos.length + posts.length + timelineEvents.length;
  const upcomingEvents = [...classEvents]
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.eventDate.localeCompare(b.eventDate))
    .slice(0, 4);
  const featuredPosts = posts.slice(0, 2);

  return (
    <div className="space-y-12 yearbook-page-enter">
      {/* ==================== HERO COVER YEARBOOK BANNER ==================== */}
      <section className="relative overflow-hidden rounded-2xl border shadow-sm" style={{ borderColor: 'var(--a2-border)' }}>
        <div className="relative h-[430px] sm:h-[500px] lg:h-[540px] w-full overflow-hidden">
          <SafeImage
            src={activeSettings.coverUrl || GENERATED_IMAGES.heroCover}
            alt="Ảnh bìa tập thể lớp A2K62"
            className="w-full h-full object-cover transition-transform duration-500"
            style={{
              objectPosition: `${activeSettings.coverPosX ?? 50}% ${activeSettings.coverPosY ?? 45}%`,
              transform: `scale(${activeSettings.coverZoom || 1})`,
              transformOrigin: `${activeSettings.coverPosX ?? 50}% ${activeSettings.coverPosY ?? 45}%`,
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />

          {/* Top-right Cover & Theme Customization Controls */}
          <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex flex-wrap items-center gap-2.5 z-10">
            <button
              type="button"
              onClick={() => setCoverModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-white/92 text-slate-900 hover:bg-white shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              THAY ĐỔI ẢNH BÌA
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-black/55 text-white border border-white/25 hover:bg-black/75 backdrop-blur-xs transition-all cursor-pointer whitespace-nowrap"
            >
              <Palette className="w-3.5 h-3.5" />
              THAY ĐỔI GIAO DIỆN
            </button>
          </div>

          {/* Bottom Editorial Hero Content */}
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 lg:p-12 text-white">
            <div className="max-w-3xl space-y-3">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-white/85 font-medium">
                <span>Sổ lưu bút điện tử</span>
                <span aria-hidden="true">·</span>
                <span>Niên khóa 2023 – 2026</span>
                <span aria-hidden="true">·</span>
                <span>Ba năm thanh xuân – Một đời thương nhớ</span>
              </div>
              <h1
                className="font-display font-bold tracking-tight leading-[1.12] text-white"
                style={{ fontSize: 'clamp(1.9rem, 4.2vw, 3.5rem)', textWrap: 'balance' }}
              >
                A2K62 – THANH XUÂN CỦA CHÚNG TA
              </h1>
              <p className="text-base sm:text-lg text-white/90 italic font-display max-w-2xl">
                “{activeSettings.slogan || 'Thanh xuân ấy, chúng ta đã từng có nhau'}”
              </p>
              <div className="pt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSection('albums')}
                  className="a2-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  Mở cuốn kỷ yếu
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('emotions')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl bg-white/15 text-white border border-white/25 hover:bg-white/25 backdrop-blur-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  Viết lưu bút gửi lớp
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== DATA MODE CLARITY BANNER (Sample vs Live) ==================== */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs sm:text-sm"
        style={{ backgroundColor: 'var(--a2-surface)', borderColor: 'var(--a2-border)' }}
      >
        <div className="flex items-center gap-2" style={{ color: 'var(--a2-text-muted)' }}>
          <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--a2-accent)' }} />
          <span>
            {showSampleData
              ? `Đang hiển thị dữ liệu thật trên máy chủ Firebase (${liveMembersCount} thành viên đã lưu) kết hợp dữ liệu mẫu minh họa A2K62.`
              : `Đang chỉ hiển thị dữ liệu thật của lớp A2K62 được lưu trên máy chủ Firebase.`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowSampleData(!showSampleData)}
          className="text-xs font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap"
          style={{ color: 'var(--a2-accent)' }}
        >
          {showSampleData ? 'Ẩn dữ liệu mẫu' : 'Hiện dữ liệu mẫu minh họa'}
        </button>
      </div>

      {/* ==================== YOUTH TIME COUNTER & STATS STRIP ==================== */}
      <section className="space-y-6">
        <div className="a2-card p-6 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-1.5 max-w-md">
              <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
                Đồng hồ thanh xuân · Từ ngày khai giảng {formatViDate(activeSettings.openingDate)}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold">
                Hành trình chúng ta bên nhau
              </h2>
              <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
                Từng ngày trôi qua kể từ tiếng trống tựu trường đầu tiên của đại gia đình A2K62.
              </p>
            </div>

            <div className="grid grid-cols-5 gap-2 sm:gap-4 text-center">
              {[
                { val: elapsed.years, label: 'Năm' },
                { val: elapsed.days, label: 'Ngày' },
                { val: elapsed.hours, label: 'Giờ' },
                { val: elapsed.minutes, label: 'Phút' },
                { val: elapsed.seconds, label: 'Giây' },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="px-2 py-3 sm:px-4 sm:py-4 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--a2-surface-subtle)',
                    borderColor: 'var(--a2-border)',
                  }}
                >
                  <div className="font-mono-num text-xl sm:text-3xl font-semibold" style={{ color: 'var(--a2-accent)' }}>
                    {String(unit.val).padStart(2, '0')}
                  </div>
                  <div className="text-[11px] sm:text-xs mt-1" style={{ color: 'var(--a2-text-muted)' }}>
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Full-width 5-column KPI row separated by clean hairline divider */}
          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-7 pt-6 border-t"
            style={{ borderColor: 'var(--a2-border)' }}
          >
            {[
              { label: 'Thành viên', value: members.length, section: 'members' as const },
              { label: 'Bài viết cảm xúc', value: posts.length, section: 'emotions' as const },
              { label: 'Ảnh kỷ niệm', value: photos.length, section: 'albums' as const },
              { label: 'Video lớp', value: videos.length, section: 'videos' as const },
              { label: 'Tổng kỷ niệm', value: totalMemories, section: 'timeline' as const },
            ].map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={() => setActiveSection(stat.section)}
                className="text-left group cursor-pointer"
              >
                <div className="font-mono-num text-2xl sm:text-3xl font-bold group-hover:opacity-80 transition-opacity">
                  {stat.value}
                </div>
                <div className="text-xs mt-0.5 flex items-center gap-1" style={{ color: 'var(--a2-text-muted)' }}>
                  <span>{stat.label}</span>
                  <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== CLASS PORTRAIT SPLIT + UPCOMING EVENTS ==================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Class Group Photo Feature (7 cols) */}
        <div className="lg:col-span-7 a2-card overflow-hidden flex flex-col">
          <div className="relative flex-1 min-h-[280px] sm:min-h-[360px]">
            <SafeImage
              src={activeSettings.classGroupPhotoUrl || GENERATED_IMAGES.classGroup}
              alt="Ảnh tập thể lớp A2K62"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                Ảnh tập thể chính thức · A2K62
              </p>
              <h3 className="font-display text-xl font-semibold">
                Một tập thể, bốn mươi hai nhịp đập tuổi mười tám
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('members')}
              className="a2-btn-secondary px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap self-start sm:self-center"
            >
              Xem tất cả thành viên
            </button>
          </div>
        </div>

        {/* Right: Announcements & Upcoming Events (5 cols) */}
        <div className="lg:col-span-5 a2-card p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                  Bảng tin lớp
                </p>
                <h3 className="font-display text-xl font-semibold">Thông báo & sự kiện sắp tới</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('events')}
                className="text-xs font-semibold hover:underline cursor-pointer whitespace-nowrap"
                style={{ color: 'var(--a2-accent)' }}
              >
                Xem lịch tháng
              </button>
            </div>

            <div className="divide-y" style={{ borderColor: 'var(--a2-border)' }}>
              {upcomingEvents.length === 0 ? (
                <p className="py-8 text-sm text-center" style={{ color: 'var(--a2-text-muted)' }}>
                  Chưa có sự kiện nào được đăng.
                </p>
              ) : (
                upcomingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-3.5 first:pt-1 last:pb-1 space-y-1"
                    style={{ borderColor: 'var(--a2-border)' }}
                  >
                    <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                      <span className="font-mono-num font-medium" style={{ color: 'var(--a2-accent)' }}>
                        {formatViDate(ev.eventDate)}
                      </span>
                      {ev.eventTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{ev.eventTime}</span>
                        </>
                      )}
                      {ev.isSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Mẫu</span>
                        </>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold leading-snug">{ev.title}</h4>
                    {ev.location && (
                      <p className="text-xs flex items-center gap-1" style={{ color: 'var(--a2-text-muted)' }}>
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{ev.location}</span>
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveSection('events')}
            className="a2-btn-secondary w-full py-2.5 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" />
            Mở bảng tin và lịch sự kiện A2K62
          </button>
        </div>
      </section>

      {/* ==================== YEARBOOK CHAPTERS DIRECTORY ==================== */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
              Mục lục sổ lưu bút
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold">
              Lật mở từng trang ký ức A2K62
            </h2>
          </div>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            Chọn một chương để khám phá, đóng góp ảnh và lưu lại lời nhắn của riêng bạn.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              index: '01',
              title: 'Thành viên A2K62',
              desc: 'Hồ sơ kỷ yếu, biệt danh, ước mơ và lời nhắn của từng mảnh ghép trong lớp.',
              section: 'members' as const,
              icon: Users,
            },
            {
              index: '02',
              title: 'Ba năm – Ba dấu ấn',
              desc: 'Sơ đồ chỗ ngồi tương tác lớp 10, 11 và 12 — kéo thả đổi chỗ và xuất ảnh PNG/PDF.',
              section: 'seating' as const,
              icon: Grid2x2,
            },
            {
              index: '03',
              title: 'Góc cảm xúc',
              desc: 'Những trang nhật ký giấy kẻ ô ly, giấy vintage gửi bạn bè, thầy cô và chính mình.',
              section: 'emotions' as const,
              icon: Heart,
            },
            {
              index: '04',
              title: 'Album thanh xuân',
              desc: 'Kho ảnh Masonry phân loại 10 chủ đề với trình chiếu toàn màn hình và gắn thẻ bạn bè.',
              section: 'albums' as const,
              icon: Camera,
            },
            {
              index: '05',
              title: 'Thư viện video',
              desc: 'Phim ngắn kỷ yếu, vlog dã ngoại, phát trực tiếp và lưu danh sách yêu thích.',
              section: 'videos' as const,
              icon: Film,
            },
            {
              index: '06',
              title: 'Hộp thư tương lai',
              desc: 'Gửi lá thư niêm phong cho 1 năm, 3 năm hoặc 5 năm sau — chỉ mở đúng ngày hẹn.',
              section: 'future' as const,
              icon: Mail,
            },
          ].map((chapter) => {
            const Icon = chapter.icon;
            return (
              <button
                key={chapter.index}
                type="button"
                onClick={() => setActiveSection(chapter.section)}
                className="a2-card p-6 text-left group hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
                    Chương {chapter.index}
                  </span>
                  <Icon className="w-4 h-4 opacity-60 group-hover:opacity-100 transition-opacity" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-semibold group-hover:underline underline-offset-4">
                    {chapter.title}
                  </h3>
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                    {chapter.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ==================== FEATURED EMOTION NOTES ==================== */}
      {featuredPosts.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                Trích đoạn lưu bút nổi bật
              </p>
              <h2 className="font-display text-2xl font-semibold">Những dòng viết còn nguyên cảm xúc</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('emotions')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--a2-accent)' }}
            >
              Đọc tất cả bài viết
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {featuredPosts.map((post) => (
              <article
                key={post.id}
                onClick={() => setActiveSection('emotions')}
                className={`p-6 rounded-2xl cursor-pointer transition-transform hover:-translate-y-0.5 ${
                  post.paperStyle === 'vintage'
                    ? 'paper-vintage'
                    : post.paperStyle === 'lined'
                    ? 'paper-lined'
                    : 'paper-handwritten'
                }`}
              >
                <div className="flex items-center gap-2 text-xs opacity-70 mb-2">
                  <span>{post.isAnonymous ? 'Thành viên ẩn danh A2K62' : post.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{post.createdDateLabel || 'Kỷ niệm A2K62'}</span>
                  {post.isSample && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Mẫu</span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-lg font-semibold mb-2">{post.title}</h3>
                <p className="text-sm leading-relaxed line-clamp-3 opacity-90">{post.content}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ==================== TIMELINE TEASER ==================== */}
      <section className="a2-card p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            <Clock className="w-3.5 h-3.5" />
            <span>Dòng thời gian 2023 – 2026</span>
          </div>
          <h3 className="font-display text-xl sm:text-2xl font-semibold">
            Nhìn lại ba năm từ ngày đầu lớp 10 đến lễ trưởng thành lớp 12
          </h3>
          <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            {timelineEvents.length} cột mốc đáng nhớ được sắp xếp theo từng năm học cùng hình ảnh và lời bình.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveSection('timeline')}
          className="a2-btn-primary px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          Xem dòng thời gian
        </button>
      </section>
    </div>
  );
}
