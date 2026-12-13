import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  List,
  Plus,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Clock,
  Pin,
  Trash2,
  X,
} from 'lucide-react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { useApp } from '../context/AppContext';
import { ClassEvent, ClassEventType } from '../types';
import { ConfirmModal } from './CommonUI';
import { formatViDate, generateSafeId } from '../utils/mediaUtils';

const EVENT_TYPE_LABELS: Record<ClassEventType, string> = {
  reunion: 'Lịch họp lớp',
  birthday: 'Sinh nhật thành viên',
  anniversary: 'Ngày kỷ niệm',
  event: 'Sự kiện quan trọng',
  announcement: 'Thông báo ban cán sự',
};

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function EventsPage() {
  const {
    classEvents,
    members,
    user,
    isAdmin,
    isMember,
    refreshCollection,
    setAuthModalOpen,
    addToast,
  } = useApp();

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [typeFilter, setTypeFilter] = useState<'all' | ClassEventType>('all');
  const [currentMonth, setCurrentMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);

  // Add event modal
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [eventTime, setEventTime] = useState('18:00');
  const [location, setLocation] = useState('');
  const [eventType, setEventType] = useState<ClassEventType>('reunion');
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClassEvent | null>(null);

  // Auto-derive member birthdays for the currently viewed year so birthdays always appear on the monthly calendar!
  const allCombinedEvents = useMemo(() => {
    const viewYear = currentMonth.getFullYear();
    const birthdayEvents: ClassEvent[] = members
      .filter((m) => m.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(m.birthDate))
      .map((m) => {
        const md = m.birthDate!.slice(5);
        return {
          id: `bday_${m.id}_${viewYear}`,
          title: `Sinh nhật ${m.fullName}${m.nickname ? ` (${m.nickname})` : ''}`,
          description: `Chúc mừng sinh nhật thành viên ${m.fullName} của đại gia đình A2K62!`,
          eventDate: `${viewYear}-${md}`,
          eventType: 'birthday' as const,
          isPinned: false,
          isPublic: true,
          createdBy: 'system',
          authorName: 'Lịch sinh nhật A2K62',
          isSample: true,
        };
      });

    // Avoid duplicate birthday entries on same date+name
    const existingKeys = new Set(classEvents.map((e) => `${e.eventDate}_${e.title.toLowerCase()}`));
    const uniqueBirthdays = birthdayEvents.filter(
      (b) => !existingKeys.has(`${b.eventDate}_${b.title.toLowerCase()}`)
    );

    return [...classEvents, ...uniqueBirthdays].sort(
      (a, b) => Number(b.isPinned) - Number(a.isPinned) || a.eventDate.localeCompare(b.eventDate)
    );
  }, [classEvents, members, currentMonth]);

  const filteredEvents = useMemo(() => {
    return allCombinedEvents.filter(
      (e) => typeFilter === 'all' || e.eventType === typeFilter
    );
  }, [allCombinedEvents, typeFilter]);

  // Calendar grid computation (Monday-first)
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = (firstDay.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ dateStr: `${year}-${mStr}-${dStr}`, dayNum: d });
    }
    return cells;
  }, [currentMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, ClassEvent[]>();
    filteredEvents.forEach((e) => {
      const arr = map.get(e.eventDate) || [];
      arr.push(e);
      map.set(e.eventDate, arr);
    });
    return map;
  }, [filteredEvents]);

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (!title.trim() || !eventDate) return;

    setSaving(true);
    const id = generateSafeId('ev');
    const path = `classEvents/${id}`;
    try {
      await setDoc(doc(db, 'classEvents', id), {
        title: title.trim().slice(0, 180),
        description: description.trim().slice(0, 2000),
        eventDate,
        eventTime: eventTime.trim().slice(0, 32),
        location: location.trim().slice(0, 200),
        eventType,
        isPinned: isAdmin ? isPinned : false,
        isPublic: true,
        createdBy: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('classEvents');
      setAddOpen(false);
      setTitle('');
      setDescription('');
      setLocation('');
      addToast('success', 'Đã đăng sự kiện/thông báo lên Bảng tin lớp A2K62!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteTarget || deleteTarget.isSample) return;
    const path = `classEvents/${deleteTarget.id}`;
    try {
      await deleteDoc(doc(db, 'classEvents', deleteTarget.id));
      await refreshCollection('classEvents');
      setDeleteTarget(null);
      addToast('success', 'Đã xóa sự kiện khỏi bảng tin.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const monthLabel = currentMonth.toLocaleDateString('vi-VN', {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayEvents = selectedDayStr ? eventsByDate.get(selectedDayStr) || [] : [];

  return (
    <div className="space-y-7 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 08 · Thông báo & lịch hẹn tập thể
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            BẢNG TIN & SỰ KIỆN LỚP A2K62
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Cập nhật lịch họp lớp, sinh nhật thành viên, ngày kỷ niệm và các thông báo quan trọng từ ban cán sự.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl border" style={{ backgroundColor: 'var(--a2-surface-subtle)', borderColor: 'var(--a2-border)' }}>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                viewMode === 'calendar' ? 'a2-btn-primary' : ''
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" /> Lịch tháng
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                viewMode === 'list' ? 'a2-btn-primary' : ''
              }`}
            >
              <List className="w-3.5 h-3.5" /> Danh sách
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isMember) {
                setAuthModalOpen(true);
                addToast('info', 'Đăng nhập thành viên A2K62 để tạo thông báo hoặc sự kiện mới.');
                return;
              }
              setAddOpen(true);
            }}
            className="a2-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo sự kiện / Thông báo
          </button>
        </div>
      </div>

      {/* Type Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTypeFilter('all')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
            typeFilter === 'all' ? 'a2-btn-primary' : 'a2-btn-secondary'
          }`}
        >
          Tất cả
        </button>
        {(Object.keys(EVENT_TYPE_LABELS) as ClassEventType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              typeFilter === t ? 'a2-btn-primary' : 'a2-btn-secondary'
            }`}
          >
            {EVENT_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Monthly Grid */}
          <div className="lg:col-span-8 a2-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold capitalize">{monthLabel}</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)
                    )
                  }
                  className="a2-btn-secondary p-2 cursor-pointer"
                  aria-label="Tháng trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  }}
                  className="a2-btn-secondary px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)
                    )
                  }
                  className="a2-btn-secondary p-2 cursor-pointer"
                  aria-label="Tháng sau"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold pb-1" style={{ color: 'var(--a2-text-muted)' }}>
              {WEEKDAYS_VI.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell.dateStr) {
                  return <div key={`blank_${idx}`} className="min-h-[68px] sm:min-h-[82px]" />;
                }
                const dayEvents = eventsByDate.get(cell.dateStr) || [];
                const isSelected = selectedDayStr === cell.dateStr;
                const isToday = cell.dateStr === new Date().toISOString().slice(0, 10);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDayStr(cell.dateStr)}
                    className={`min-h-[68px] sm:min-h-[82px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected ? 'ring-2 ring-[var(--a2-accent)]' : ''
                    }`}
                    style={{
                      backgroundColor: isToday ? 'var(--a2-accent-soft)' : 'var(--a2-surface)',
                      borderColor: 'var(--a2-border)',
                    }}
                  >
                    <span
                      className={`text-xs font-mono-num font-semibold ${
                        isToday ? 'underline' : ''
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    <div className="space-y-0.5 w-full overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="text-[10px] leading-tight truncate px-1 py-0.5 rounded font-medium"
                          style={{
                            backgroundColor: 'var(--a2-accent)',
                            color: 'var(--a2-accent-text)',
                          }}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <div className="text-[10px] font-mono-num opacity-70">
                          +{dayEvents.length - 2} nữa
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Selected Day or Upcoming Events */}
          <aside className="lg:col-span-4 a2-card p-5 space-y-4">
            <div>
              <h3 className="font-display text-lg font-semibold">
                {selectedDayStr
                  ? `Sự kiện ngày ${formatViDate(selectedDayStr)}`
                  : 'Sự kiện & thông báo nổi bật'}
              </h3>
              {selectedDayStr && (
                <button
                  type="button"
                  onClick={() => setSelectedDayStr(null)}
                  className="text-xs hover:underline cursor-pointer mt-0.5"
                  style={{ color: 'var(--a2-accent)' }}
                >
                  Xem lại danh sách tổng hợp
                </button>
              )}
            </div>

            <div className="divide-y" style={{ borderColor: 'var(--a2-border)' }}>
              {(selectedDayStr ? selectedDayEvents : filteredEvents.slice(0, 6)).length === 0 ? (
                <p className="py-8 text-xs text-center" style={{ color: 'var(--a2-text-muted)' }}>
                  Không có sự kiện nào trong ngày này.
                </p>
              ) : (
                (selectedDayStr ? selectedDayEvents : filteredEvents.slice(0, 6)).map((ev) => (
                  <div key={ev.id} className="py-3.5 first:pt-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                      <span className="font-mono-num font-semibold" style={{ color: 'var(--a2-accent)' }}>
                        {formatViDate(ev.eventDate)} · {EVENT_TYPE_LABELS[ev.eventType]}
                      </span>
                      {!ev.isSample &&
                        (isAdmin || (user && ev.createdBy === user.uid)) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ev)}
                            className="p-1 text-rose-600 cursor-pointer"
                            title="Xóa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                    <h4 className="text-sm font-semibold">{ev.title}</h4>
                    {ev.description && (
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                        {ev.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: 'var(--a2-text-muted)' }}>
                      {ev.eventTime && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {ev.eventTime}
                        </span>
                      )}
                      {ev.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {ev.location}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      ) : (
        /* Event List View */
        <div className="space-y-4">
          {filteredEvents.length === 0 ? (
            <div className="a2-card p-12 text-center text-sm" style={{ color: 'var(--a2-text-muted)' }}>
              Chưa có sự kiện nào phù hợp với bộ lọc.
            </div>
          ) : (
            filteredEvents.map((ev) => (
              <article
                key={ev.id}
                className="a2-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                    <span className="font-mono-num font-semibold" style={{ color: 'var(--a2-accent)' }}>
                      {formatViDate(ev.eventDate)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{EVENT_TYPE_LABELS[ev.eventType]}</span>
                    {ev.isPinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--a2-accent)' }}>
                          <Pin className="w-3 h-3" /> Ghim quan trọng
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-xl font-semibold">{ev.title}</h3>
                  {ev.description && (
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                      {ev.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 text-xs pt-1" style={{ color: 'var(--a2-text-muted)' }}>
                    {ev.eventTime && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {ev.eventTime}
                      </span>
                    )}
                    {ev.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {ev.location}
                      </span>
                    )}
                    <span>Đăng bởi: {ev.authorName}</span>
                  </div>
                </div>

                {!ev.isSample &&
                  (isAdmin || (user && ev.createdBy === user.uid)) && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ev)}
                      className="a2-btn-secondary px-3 py-2 text-xs text-rose-600 inline-flex items-center gap-1 self-start sm:self-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Xóa
                    </button>
                  )}
              </article>
            ))
          )}
        </div>
      )}

      {/* Create Event Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form onSubmit={handleAddEvent} className="a2-card max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">Đăng sự kiện / Thông báo mới</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1 text-xs font-medium">
              <span>Phân loại</span>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as ClassEventType)}
                className="a2-input w-full px-3 py-2 text-xs"
              >
                {(Object.keys(EVENT_TYPE_LABELS) as ClassEventType[]).map((t) => (
                  <option key={t} value={t}>
                    {EVENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Tiêu đề *</span>
              <input
                required
                type="text"
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Lịch họp lớp Tết Nguyên Đán A2K62"
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium">
                <span>Ngày *</span>
                <input
                  required
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Giờ</span>
                <input
                  type="time"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs font-medium">
              <span>Địa điểm</span>
              <input
                type="text"
                maxLength={200}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Trường cũ, quán cà phê..."
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Nội dung chi tiết</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            {isAdmin && (
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="accent-[var(--a2-accent)]"
                />
                <span>Ghim thông báo quan trọng lên đầu trang chủ</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <button type="button" onClick={() => setAddOpen(false)} className="a2-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer">
                {saving ? 'Đang đăng...' : 'Đăng lên bảng tin'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa sự kiện"
        message={`Bạn có chắc muốn xóa sự kiện "${deleteTarget?.title}"?`}
        onConfirm={handleDeleteEvent}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
