import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Users,
  MessageCircle,
  Send,
  Trash2,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { motion } from 'motion/react';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { useApp } from '../context/AppContext';
import { CommentItem, ReactionKey, TimelineEvent } from '../types';
import { ConfirmModal, ReactionBar, SafeImage } from './CommonUI';
import { formatViDate, generateSafeId, getYoutubeEmbedUrl, uploadImageAsset } from '../utils/mediaUtils';

const GRADE_CHAPTERS: Array<{
  grade: '10' | '11' | '12';
  heading: string;
  subtitle: string;
  period: string;
}> = [
  {
    grade: '10',
    heading: 'Năm lớp 10: Những ngày đầu bỡ ngỡ',
    subtitle: 'Lần đầu gặp nhau dưới mái trường mới, làm quen từng gương mặt và viết nên những kỷ niệm đầu tiên.',
    period: '2023 – 2024',
  },
  {
    grade: '11',
    heading: 'Năm lớp 11: Những người bạn, những kỷ niệm',
    subtitle: 'Những chuyến dã ngoại, hội trại, giờ học sôi nổi và tình bạn ngày càng gắn bó bền chặt.',
    period: '2024 – 2025',
  },
  {
    grade: '12',
    heading: 'Năm lớp 12: Những ngày cuối cùng của tuổi học trò',
    subtitle: 'Mùa ôn thi rực lửa, bộ ảnh kỷ yếu trắng tinh khôi và lễ trưởng thành đong đầy nước mắt nụ cười.',
    period: '2025 – 2026',
  },
];

export function TimelinePage() {
  const {
    timelineEvents,
    user,
    isAdmin,
    isMember,
    globalSearch,
    refreshCollection,
    setAuthModalOpen,
    addToast,
  } = useApp();

  const [gradeFilter, setGradeFilter] = useState<'all' | '10' | '11' | '12'>('all');
  const [sampleReactions, setSampleReactions] = useState<Record<string, TimelineEvent['reactionCounts']>>({});
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, CommentItem[]>>({});
  const [commentText, setCommentText] = useState('');

  // Add milestone modal
  const [addOpen, setAddOpen] = useState(false);
  const [grade, setGrade] = useState<'10' | '11' | '12'>('12');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [participantsStr, setParticipantsStr] = useState('Tập thể A2K62');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  const [deleteTarget, setDeleteTarget] = useState<TimelineEvent | null>(null);

  const searchLower = globalSearch.trim().toLowerCase();

  const filteredEvents = useMemo(() => {
    return timelineEvents.filter((ev) => {
      if (gradeFilter !== 'all' && ev.grade !== gradeFilter) return false;
      if (!searchLower) return true;
      return (
        ev.title.toLowerCase().includes(searchLower) ||
        ev.description.toLowerCase().includes(searchLower)
      );
    });
  }, [timelineEvents, gradeFilter, searchLower]);

  const handleUploadImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const { url } = await uploadImageAsset(file, 'timeline', 135000);
      setImageUrl(url);
      addToast('success', 'Đã tải ảnh minh họa cho mốc thời gian.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (!title.trim() || !description.trim()) return;

    setSaving(true);
    const id = generateSafeId('tl');
    const path = `timelineEvents/${id}`;
    const participants = participantsStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 45);

    try {
      await setDoc(doc(db, 'timelineEvents', id), {
        grade,
        eventDate,
        title: title.trim().slice(0, 180),
        description: description.trim().slice(0, 2000),
        imageUrl: imageUrl.slice(0, 150000),
        videoUrl: videoUrl.trim().slice(0, 1000),
        participants,
        createdBy: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        isPublic: true,
        reactionCounts: { heart: 0, laugh: 0, love: 0, sad: 0, star: 0 },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('timelineEvents');
      setAddOpen(false);
      setTitle('');
      setDescription('');
      setImageUrl('');
      setVideoUrl('');
      addToast('success', 'Đã thêm mốc thời gian mới vào hành trình A2K62!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleReact = async (ev: TimelineEvent, key: ReactionKey) => {
    if (ev.isSample) {
      const cur = sampleReactions[ev.id] || ev.reactionCounts;
      setSampleReactions((prev) => ({
        ...prev,
        [ev.id]: { ...cur, [key]: (cur[key] || 0) + 1 },
      }));
      return;
    }
    if (!isMember) {
      setAuthModalOpen(true);
      return;
    }
    const path = `timelineEvents/${ev.id}`;
    try {
      await updateDoc(doc(db, 'timelineEvents', ev.id), {
        reactionCounts: {
          ...ev.reactionCounts,
          [key]: (ev.reactionCounts?.[key] || 0) + 1,
        },
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('timelineEvents');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const toggleComments = async (ev: TimelineEvent) => {
    if (openCommentsId === ev.id) {
      setOpenCommentsId(null);
      return;
    }
    setOpenCommentsId(ev.id);
    if (ev.isSample) {
      setCommentsMap((prev) => ({
        ...prev,
        [ev.id]: prev[ev.id] || [
          {
            id: 'stl_1',
            authorUid: 'sample',
            authorName: 'Phạm Đức Huy',
            content: 'Ngày hôm ấy vui không thể nào quên được!',
            createdDateLabel: 'Mẫu',
            isSample: true,
          },
        ],
      }));
      return;
    }
    try {
      const snap = await getDocs(query(collection(db, 'timelineEvents', ev.id, 'comments'), limit(40)));
      setCommentsMap((prev) => ({
        ...prev,
        [ev.id]: snap.docs.map((d) => {
          const raw = d.data() as Omit<CommentItem, 'id'> & { createdAt?: { toDate?: () => Date } };
          return {
            id: d.id,
            ...raw,
            createdDateLabel: raw.createdAt?.toDate
              ? raw.createdAt.toDate().toLocaleDateString('vi-VN')
              : 'Vừa xong',
          };
        }),
      }));
    } catch {
      // ignore
    }
  };

  const handleSubmitComment = async (ev: TimelineEvent) => {
    const text = commentText.trim();
    if (!text) return;
    if (ev.isSample) {
      setCommentsMap((prev) => ({
        ...prev,
        [ev.id]: [
          ...(prev[ev.id] || []),
          {
            id: generateSafeId('stlc'),
            authorUid: user?.uid || 'guest',
            authorName: user?.displayName || 'Bạn',
            content: text,
            createdDateLabel: 'Xem thử',
            isSample: true,
          },
        ],
      }));
      setCommentText('');
      return;
    }
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    const cId = generateSafeId('tlc');
    const path = `timelineEvents/${ev.id}/comments/${cId}`;
    try {
      await setDoc(doc(db, 'timelineEvents', ev.id, 'comments', cId), {
        authorUid: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        content: text.slice(0, 1200),
        createdAt: serverTimestamp(),
      });
      setCommentsMap((prev) => ({
        ...prev,
        [ev.id]: [
          ...(prev[ev.id] || []),
          {
            id: cId,
            authorUid: user.uid,
            authorName: user.displayName || 'Thành viên A2K62',
            content: text,
            createdDateLabel: 'Vừa xong',
          },
        ],
      }));
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteTarget.isSample) return;
    const path = `timelineEvents/${deleteTarget.id}`;
    try {
      await deleteDoc(doc(db, 'timelineEvents', deleteTarget.id));
      await refreshCollection('timelineEvents');
      setDeleteTarget(null);
      addToast('success', 'Đã xóa mốc thời gian.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const visibleChapters = GRADE_CHAPTERS.filter(
    (ch) => gradeFilter === 'all' || ch.grade === gradeFilter
  );

  return (
    <div className="space-y-8 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 06 · Hành trình ba năm cấp ba
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            DÒNG THỜI GIAN THANH XUÂN
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Đi ngược dòng ký ức qua ba mùa khai giảng và ba mùa phượng đỏ cùng tập thể A2K62.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isMember) {
              setAuthModalOpen(true);
              addToast('info', 'Đăng nhập thành viên A2K62 để bổ sung mốc kỷ niệm.');
              return;
            }
            setAddOpen(true);
          }}
          className="a2-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer self-start lg:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Thêm mốc thời gian
        </button>
      </div>

      {/* Stage Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'all' as const, label: 'Cả 3 năm học' },
          { key: '10' as const, label: 'Năm lớp 10' },
          { key: '11' as const, label: 'Năm lớp 11' },
          { key: '12' as const, label: 'Năm lớp 12' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setGradeFilter(tab.key)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
              gradeFilter === tab.key ? 'a2-btn-primary' : 'a2-btn-secondary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3-Stage Vertical Timeline */}
      <div className="space-y-12">
        {visibleChapters.map((chapter) => {
          const items = filteredEvents.filter((ev) => ev.grade === chapter.grade);
          return (
            <section key={chapter.grade} className="space-y-6">
              <div className="border-b pb-4" style={{ borderColor: 'var(--a2-border)' }}>
                <p className="text-xs font-mono-num font-medium" style={{ color: 'var(--a2-accent)' }}>
                  Niên khóa {chapter.period}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-1">
                  {chapter.heading}
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--a2-text-muted)' }}>
                  {chapter.subtitle}
                </p>
              </div>

              {items.length === 0 ? (
                <p className="text-sm py-4" style={{ color: 'var(--a2-text-muted)' }}>
                  Chưa có mốc sự kiện nào trong năm lớp {chapter.grade}.
                </p>
              ) : (
                <div className="relative pl-6 sm:pl-10 space-y-8">
                  {/* Vertical hairline spine */}
                  <div
                    className="absolute left-2 sm:left-3.5 top-2 bottom-2 w-px"
                    style={{ backgroundColor: 'var(--a2-border)' }}
                  />

                  {items.map((ev) => {
                    const ytEmbed = ev.videoUrl ? getYoutubeEmbedUrl(ev.videoUrl) : null;
                    const commentsOpen = openCommentsId === ev.id;
                    const evComments = commentsMap[ev.id] || [];

                    return (
                      <motion.article
                        key={ev.id}
                        initial={{ opacity: 0, y: 18 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.15 }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="relative a2-card p-6 space-y-4"
                      >
                        {/* Timeline node marker */}
                        <div
                          className="absolute -left-[22px] sm:-left-[34px] top-7 w-3.5 h-3.5 rounded-full border-2"
                          style={{
                            backgroundColor: 'var(--a2-accent)',
                            borderColor: 'var(--a2-bg)',
                          }}
                        />

                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                              <span className="font-mono-num font-semibold" style={{ color: 'var(--a2-accent)' }}>
                                {formatViDate(ev.eventDate)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>Ghi lại bởi {ev.authorName}</span>
                              {ev.isSample && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Mẫu</span>
                                </>
                              )}
                            </div>
                            <h3 className="font-display text-xl sm:text-2xl font-semibold">
                              {ev.title}
                            </h3>
                          </div>

                          {!ev.isSample &&
                            (isAdmin || (user && ev.createdBy === user.uid)) && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(ev)}
                                className="p-1.5 text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                                title="Xóa mốc thời gian"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                        </div>

                        <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-line" style={{ color: 'var(--a2-text-muted)' }}>
                          {ev.description}
                        </p>

                        {ev.imageUrl && (
                          <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--a2-border)' }}>
                            <SafeImage
                              src={ev.imageUrl}
                              alt={ev.title}
                              className="w-full max-h-[380px] object-cover"
                            />
                          </div>
                        )}

                        {ytEmbed && (
                          <div className="aspect-video rounded-xl overflow-hidden bg-black">
                            <iframe
                              src={ytEmbed}
                              title={ev.title}
                              className="w-full h-full"
                              allowFullScreen
                            />
                          </div>
                        )}

                        {ev.participants && ev.participants.length > 0 && (
                          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span>Tham gia: {ev.participants.join(', ')}</span>
                          </div>
                        )}

                        <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--a2-border)' }}>
                          <ReactionBar
                            counts={sampleReactions[ev.id] || ev.reactionCounts}
                            onReact={(k) => handleReact(ev, k)}
                          />
                          <button
                            type="button"
                            onClick={() => toggleComments(ev)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Lời bình ({evComments.length})
                          </button>
                        </div>

                        {commentsOpen && (
                          <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--a2-border)' }}>
                            <div className="space-y-2 max-h-40 overflow-y-auto">
                              {evComments.map((c) => (
                                <div key={c.id} className="p-2.5 rounded-lg text-xs" style={{ backgroundColor: 'var(--a2-surface-subtle)' }}>
                                  <div className="flex justify-between font-semibold mb-0.5">
                                    <span>{c.authorName}</span>
                                    <span className="font-normal opacity-60">{c.createdDateLabel}</span>
                                  </div>
                                  <p>{c.content}</p>
                                </div>
                              ))}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleSubmitComment(ev);
                                  }
                                }}
                                placeholder="Gửi lời bình kỷ niệm..."
                                className="a2-input flex-1 px-3 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSubmitComment(ev)}
                                className="a2-btn-primary p-2 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </motion.article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Add Milestone Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <form onSubmit={handleAddMilestone} className="a2-card max-w-xl w-full my-8 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">Thêm cột mốc thanh xuân</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium">
                <span>Giai đoạn năm học</span>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as '10' | '11' | '12')}
                  className="a2-input w-full px-3 py-2 text-xs"
                >
                  <option value="10">Năm lớp 10</option>
                  <option value="11">Năm lớp 11</option>
                  <option value="12">Năm lớp 12</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Ngày diễn ra *</span>
                <input
                  required
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs font-medium">
              <span>Tiêu đề sự kiện *</span>
              <input
                required
                type="text"
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Ngày hội thể thao khối 11"
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Mô tả kỷ niệm *</span>
              <textarea
                required
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Thành viên tham gia (ngăn cách bởi dấu phẩy)</span>
              <input
                type="text"
                value={participantsStr}
                onChange={(e) => setParticipantsStr(e.target.value)}
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <input ref={imgRef} type="file" accept="image/*" onChange={handleUploadImg} className="hidden" />
              <button
                type="button"
                disabled={uploadingImg}
                onClick={() => imgRef.current?.click()}
                className="a2-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {uploadingImg ? 'Đang tải ảnh...' : imageUrl ? 'Đổi ảnh sự kiện' : 'Đính kèm ảnh'}
              </button>
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Hoặc dán link YouTube (tùy chọn)"
                className="a2-input flex-1 px-3 py-1.5 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <button type="button" onClick={() => setAddOpen(false)} className="a2-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Hủy
              </button>
              <button type="submit" disabled={saving || uploadingImg} className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer">
                {saving ? 'Đang lưu...' : 'Lưu mốc thời gian'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa mốc thời gian"
        message={`Bạn có chắc muốn xóa mốc "${deleteTarget?.title}" khỏi dòng thời gian?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
