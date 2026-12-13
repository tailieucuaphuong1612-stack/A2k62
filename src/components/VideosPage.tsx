import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Play,
  Heart,
  Search,
  Trash2,
  X,
  Upload,
  Youtube,
  Send,
  MessageCircle,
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
  increment,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { useApp } from '../context/AppContext';
import { CommentItem, ReactionKey, VideoMemory } from '../types';
import { ConfirmModal, ReactionBar, SafeImage } from './CommonUI';
import {
  extractYoutubeId,
  formatViDate,
  generateSafeId,
  getYoutubeEmbedUrl,
  getYoutubeThumb,
  uploadImageAsset,
  uploadVideoAsset,
} from '../utils/mediaUtils';

export function VideosPage() {
  const {
    videos,
    favoriteVideoIds,
    user,
    isAdmin,
    isMember,
    globalSearch,
    refreshCollection,
    setAuthModalOpen,
    addToast,
  } = useApp();

  const [yearFilter, setYearFilter] = useState<'all' | '10' | '11' | '12'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [localSampleFavs, setLocalSampleFavs] = useState<string[]>([]);
  const [sampleReactions, setSampleReactions] = useState<Record<string, VideoMemory['reactionCounts']>>({});

  // Video Player modal
  const [activeVideo, setActiveVideo] = useState<VideoMemory | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentInput, setCommentInput] = useState('');

  // Add video modal
  const [addOpen, setAddOpen] = useState(false);
  const [sourceType, setSourceType] = useState<'youtube' | 'upload'>('youtube');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [albumName, setAlbumName] = useState('Phim ngắn kỷ yếu A2K62');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [recordedDate, setRecordedDate] = useState(new Date().toISOString().slice(0, 10));
  const [schoolYear, setSchoolYear] = useState<'10' | '11' | '12'>('12');
  const [eventTag, setEventTag] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const thumbRef = useRef<HTMLInputElement>(null);

  const [deleteTarget, setDeleteTarget] = useState<VideoMemory | null>(null);

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  const isFav = (vid: VideoMemory) =>
    vid.isSample ? localSampleFavs.includes(vid.id) : favoriteVideoIds.includes(vid.id);

  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      if (yearFilter !== 'all' && v.schoolYear !== yearFilter) return false;
      if (onlyFavorites && !isFav(v)) return false;
      if (!effectiveSearch) return true;
      return (
        v.title.toLowerCase().includes(effectiveSearch) ||
        (v.description || '').toLowerCase().includes(effectiveSearch) ||
        v.albumName.toLowerCase().includes(effectiveSearch) ||
        (v.eventTag || '').toLowerCase().includes(effectiveSearch)
      );
    });
  }, [videos, yearFilter, onlyFavorites, effectiveSearch, favoriteVideoIds, localSampleFavs]);

  const openVideoPlayer = async (vid: VideoMemory) => {
    setActiveVideo(vid);
    if (vid.isSample) {
      setComments([
        {
          id: 'sv_1',
          authorUid: 'sample',
          authorName: 'Hoàng Gia Bảo',
          content: 'Xem lại thước phim này mà nổi da gà, nhớ lớp mình quá!',
          createdDateLabel: 'Mẫu',
          isSample: true,
        },
      ]);
      return;
    }
    try {
      const snap = await getDocs(query(collection(db, 'videos', vid.id, 'comments'), limit(40)));
      setComments(
        snap.docs.map((d) => {
          const raw = d.data() as Omit<CommentItem, 'id'> & { createdAt?: { toDate?: () => Date } };
          return {
            id: d.id,
            ...raw,
            createdDateLabel: raw.createdAt?.toDate
              ? raw.createdAt.toDate().toLocaleDateString('vi-VN')
              : 'Vừa xong',
          };
        })
      );
    } catch {
      setComments([]);
    }
  };

  const handleToggleFavorite = async (vid: VideoMemory) => {
    if (vid.isSample) {
      setLocalSampleFavs((prev) =>
        prev.includes(vid.id) ? prev.filter((id) => id !== vid.id) : [...prev, vid.id]
      );
      return;
    }
    if (!user) {
      setAuthModalOpen(true);
      addToast('info', 'Đăng nhập để lưu danh sách video yêu thích của bạn.');
      return;
    }
    const favPath = `users/${user.uid}/favorites/${vid.id}`;
    try {
      if (favoriteVideoIds.includes(vid.id)) {
        await deleteDoc(doc(db, 'users', user.uid, 'favorites', vid.id));
        addToast('info', 'Đã gỡ khỏi danh sách video yêu thích.');
      } else {
        await setDoc(doc(db, 'users', user.uid, 'favorites', vid.id), {
          videoId: vid.id,
          createdAt: serverTimestamp(),
        });
        addToast('success', 'Đã thêm vào danh sách video yêu thích!');
      }
      await refreshCollection('favorites');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, favPath);
    }
  };

  const handleReactVideo = async (vid: VideoMemory, key: ReactionKey) => {
    if (vid.isSample) {
      const cur = sampleReactions[vid.id] || vid.reactionCounts;
      setSampleReactions((prev) => ({
        ...prev,
        [vid.id]: { ...cur, [key]: (cur[key] || 0) + 1 },
      }));
      return;
    }
    if (!isMember) {
      setAuthModalOpen(true);
      return;
    }
    const path = `videos/${vid.id}`;
    try {
      await updateDoc(doc(db, 'videos', vid.id), {
        reactionCounts: {
          ...vid.reactionCounts,
          [key]: (vid.reactionCounts?.[key] || 0) + 1,
        },
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('videos');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { url } = await uploadImageAsset(file, 'video_thumbs', 110000);
      setThumbnailUrl(url);
      addToast('success', 'Đã tải ảnh bìa đại diện cho video.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh bìa.');
    }
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (!title.trim()) {
      addToast('error', 'Vui lòng nhập tiêu đề video.');
      return;
    }

    setSubmitting(true);
    try {
      let finalVideoUrl = '';
      let finalThumb = thumbnailUrl;

      if (sourceType === 'youtube') {
        const ytId = extractYoutubeId(youtubeUrl);
        if (!ytId) {
          addToast('error', 'Đường dẫn YouTube không hợp lệ. Vui lòng dán link YouTube chuẩn.');
          setSubmitting(false);
          return;
        }
        finalVideoUrl = `https://www.youtube.com/watch?v=${ytId}`;
        if (!finalThumb) finalThumb = getYoutubeThumb(ytId) || '';
      } else {
        if (!videoFile) {
          addToast('error', 'Vui lòng chọn tệp video để tải lên.');
          setSubmitting(false);
          return;
        }
        finalVideoUrl = await uploadVideoAsset(videoFile);
      }

      const vidId = generateSafeId('vid');
      const path = `videos/${vidId}`;
      try {
        await setDoc(doc(db, 'videos', vidId), {
          albumName: (albumName.trim() || 'Kỷ niệm lớp A2K62').slice(0, 120),
          title: title.trim().slice(0, 160),
          description: description.trim().slice(0, 1200),
          sourceType,
          videoUrl: finalVideoUrl.slice(0, 2000),
          thumbnailUrl: finalThumb.slice(0, 150000),
          recordedDate,
          schoolYear,
          eventTag: eventTag.trim().slice(0, 100),
          uploadedBy: user.uid,
          uploaderName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
          isPublic: true,
          reactionCounts: { heart: 0, laugh: 0, love: 0, sad: 0, star: 0 },
          commentCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }

      await refreshCollection('videos');
      setAddOpen(false);
      setTitle('');
      setDescription('');
      setYoutubeUrl('');
      setVideoFile(null);
      setThumbnailUrl('');
      addToast('success', 'Đã thêm video vào Thư viện Video A2K62!');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải video lên.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddComment = async () => {
    if (!activeVideo || !commentInput.trim()) return;
    if (activeVideo.isSample) {
      setComments((prev) => [
        ...prev,
        {
          id: generateSafeId('svc'),
          authorUid: user?.uid || 'guest',
          authorName: user?.displayName || 'Bạn',
          content: commentInput.trim(),
          createdDateLabel: 'Xem thử',
          isSample: true,
        },
      ]);
      setCommentInput('');
      return;
    }
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    const cId = generateSafeId('vc');
    const path = `videos/${activeVideo.id}/comments/${cId}`;
    try {
      await setDoc(doc(db, 'videos', activeVideo.id, 'comments', cId), {
        authorUid: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        content: commentInput.trim().slice(0, 1200),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'videos', activeVideo.id), {
        commentCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setComments((prev) => [
        ...prev,
        {
          id: cId,
          authorUid: user.uid,
          authorName: user.displayName || 'Thành viên A2K62',
          content: commentInput.trim(),
          createdDateLabel: 'Vừa xong',
        },
      ]);
      setCommentInput('');
      await refreshCollection('videos');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDeleteVideo = async () => {
    if (!deleteTarget || deleteTarget.isSample) return;
    const path = `videos/${deleteTarget.id}`;
    try {
      await deleteDoc(doc(db, 'videos', deleteTarget.id));
      await refreshCollection('videos');
      setDeleteTarget(null);
      setActiveVideo(null);
      addToast('success', 'Đã xóa video khỏi thư viện.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-7 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 05 · Những thước phim tuổi học trò
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">THƯ VIỆN VIDEO</h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Phim kỷ yếu, clip văn nghệ, vlog dã ngoại và những khoảnh khắc ngẫu hứng đáng nhớ của lớp A2K62.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isMember) {
              setAuthModalOpen(true);
              addToast('info', 'Đăng nhập thành viên A2K62 để tải video hoặc nhúng link YouTube.');
              return;
            }
            setAddOpen(true);
          }}
          className="a2-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer self-start lg:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Thêm video mới
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Tìm video theo tiêu đề, sự kiện, album..."
            className="a2-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              onlyFavorites ? 'a2-btn-primary' : 'a2-btn-secondary'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
            Video yêu thích
          </button>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value as 'all' | '10' | '11' | '12')}
            className="a2-input px-3 py-2 text-xs font-medium"
          >
            <option value="all">Cả 3 năm học</option>
            <option value="10">Lớp 10</option>
            <option value="11">Lớp 11</option>
            <option value="12">Lớp 12</option>
          </select>
        </div>
      </div>

      {/* Video Cards Grid */}
      {filteredVideos.length === 0 ? (
        <div className="a2-card p-12 text-center space-y-2">
          <p className="font-display text-lg font-semibold">Chưa có video nào phù hợp</p>
          <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            Thêm video từ máy tính/điện thoại hoặc dán đường dẫn YouTube kỷ yếu của lớp.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredVideos.map((vid) => {
            const fav = isFav(vid);
            return (
              <article key={vid.id} className="a2-card overflow-hidden flex flex-col justify-between">
                <div>
                  <div
                    onClick={() => openVideoPlayer(vid)}
                    className="relative aspect-video overflow-hidden cursor-pointer group"
                  >
                    <SafeImage
                      src={vid.thumbnailUrl || getYoutubeThumb(vid.videoUrl) || undefined}
                      alt={vid.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/35 group-hover:bg-black/45 transition-colors flex items-center justify-center">
                      <div className="w-14 h-14 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                        <Play className="w-6 h-6 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{vid.albumName}</span>
                        <span aria-hidden="true">·</span>
                        <span>Lớp {vid.schoolYear}</span>
                        {vid.recordedDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{formatViDate(vid.recordedDate)}</span>
                          </>
                        )}
                        {vid.isSample && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Mẫu</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(vid)}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          fav ? 'text-rose-600' : 'opacity-60 hover:opacity-100'
                        }`}
                        title={fav ? 'Bỏ yêu thích' : 'Lưu vào yêu thích'}
                      >
                        <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <h3
                      onClick={() => openVideoPlayer(vid)}
                      className="font-display text-lg font-semibold leading-snug cursor-pointer hover:underline underline-offset-4"
                    >
                      {vid.title}
                    </h3>

                    {vid.description && (
                      <p className="text-xs sm:text-sm line-clamp-2 leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                        {vid.description}
                      </p>
                    )}
                  </div>
                </div>

                <div
                  className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: 'var(--a2-border)' }}
                >
                  <ReactionBar
                    counts={sampleReactions[vid.id] || vid.reactionCounts}
                    onReact={(k) => handleReactVideo(vid, k)}
                  />
                  <button
                    type="button"
                    onClick={() => openVideoPlayer(vid)}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--a2-accent)' }}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Xem & bình luận
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Video Player Modal */}
      {activeVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs overflow-y-auto">
          <div className="a2-card max-w-4xl w-full my-8 overflow-hidden shadow-2xl">
            <div className="aspect-video w-full bg-black">
              {activeVideo.sourceType === 'youtube' ? (
                <iframe
                  src={getYoutubeEmbedUrl(activeVideo.videoUrl) || ''}
                  title={activeVideo.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video src={activeVideo.videoUrl} controls className="w-full h-full" />
              )}
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                    {activeVideo.albumName} · Đăng bởi {activeVideo.uploaderName} · Lớp {activeVideo.schoolYear}
                    {activeVideo.recordedDate ? ` · Quay ngày ${formatViDate(activeVideo.recordedDate)}` : ''}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold">{activeVideo.title}</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {!activeVideo.isSample &&
                    (isAdmin || (user && activeVideo.uploadedBy === user.uid)) && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(activeVideo)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Xóa video"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {activeVideo.description && (
                <p className="text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                  {activeVideo.description}
                </p>
              )}

              <ReactionBar
                counts={sampleReactions[activeVideo.id] || activeVideo.reactionCounts}
                onReact={(k) => handleReactVideo(activeVideo, k)}
              />

              {/* Comments */}
              <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--a2-border)' }}>
                <p className="text-xs font-semibold">Bình luận ({comments.length})</p>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {comments.map((c) => (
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
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddComment();
                      }
                    }}
                    placeholder="Chia sẻ cảm nghĩ về video này..."
                    className="a2-input flex-1 px-3 py-2 text-xs"
                  />
                  <button type="button" onClick={handleAddComment} className="a2-btn-primary p-2 cursor-pointer">
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Video Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <form onSubmit={handleAddVideo} className="a2-card max-w-xl w-full my-8 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">Thêm video kỷ niệm mới</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSourceType('youtube')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  sourceType === 'youtube' ? 'a2-btn-primary' : 'a2-btn-secondary'
                }`}
              >
                <Youtube className="w-4 h-4" /> Đường dẫn YouTube
              </button>
              <button
                type="button"
                onClick={() => setSourceType('upload')}
                className={`inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  sourceType === 'upload' ? 'a2-btn-primary' : 'a2-btn-secondary'
                }`}
              >
                <Upload className="w-4 h-4" /> Tải tệp video từ máy
              </button>
            </div>

            {sourceType === 'youtube' ? (
              <label className="block space-y-1 text-xs font-medium">
                <span>Đường dẫn YouTube hợp lệ *</span>
                <input
                  required
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
            ) : (
              <label className="block space-y-1 text-xs font-medium">
                <span>Chọn tệp video (MP4/WebM/MOV ≤ 60MB) *</span>
                <input
                  required
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
            )}

            <label className="block space-y-1 text-xs font-medium">
              <span>Tiêu đề video *</span>
              <input
                required
                type="text"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Văn nghệ 20/11 tập thể 12A2"
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium">
                <span>Thuộc album video</span>
                <input
                  type="text"
                  maxLength={120}
                  value={albumName}
                  onChange={(e) => setAlbumName(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Năm học</span>
                <select
                  value={schoolYear}
                  onChange={(e) => setSchoolYear(e.target.value as '10' | '11' | '12')}
                  className="a2-input w-full px-3 py-2 text-xs"
                >
                  <option value="10">Lớp 10</option>
                  <option value="11">Lớp 11</option>
                  <option value="12">Lớp 12</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Ngày quay</span>
                <input
                  type="date"
                  value={recordedDate}
                  onChange={(e) => setRecordedDate(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Sự kiện</span>
                <input
                  type="text"
                  maxLength={100}
                  value={eventTag}
                  onChange={(e) => setEventTag(e.target.value)}
                  placeholder="Hội trại, Bế giảng..."
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs font-medium">
              <span>Mô tả video</span>
              <textarea
                rows={2}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <div className="flex items-center gap-3">
              <input ref={thumbRef} type="file" accept="image/*" onChange={handleThumbUpload} className="hidden" />
              <button type="button" onClick={() => thumbRef.current?.click()} className="a2-btn-secondary px-3 py-1.5 text-xs cursor-pointer">
                {thumbnailUrl ? 'Đổi ảnh bìa đại diện' : 'Tải ảnh bìa đại diện (tùy chọn)'}
              </button>
              {thumbnailUrl && <span className="text-xs text-emerald-600">Đã chọn ảnh bìa</span>}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <button type="button" onClick={() => setAddOpen(false)} className="a2-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Hủy
              </button>
              <button type="submit" disabled={submitting} className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer">
                {submitting ? 'Đang lưu...' : 'Đăng video'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa video kỷ niệm"
        message={`Bạn có chắc muốn xóa video "${deleteTarget?.title}"?`}
        onConfirm={handleDeleteVideo}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
