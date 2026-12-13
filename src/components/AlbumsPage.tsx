import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  FolderPlus,
  Search,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Download,
  X,
  Trash2,
  MapPin,
  Calendar,
  Tag,
  Send,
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
import { CommentItem, PhotoMemory, ReactionKey } from '../types';
import { PRESET_ALBUM_CATEGORIES } from '../data/sampleData';
import { ConfirmModal, ReactionBar, SafeImage } from './CommonUI';
import { formatViDate, generateSafeId, uploadImageAsset } from '../utils/mediaUtils';

export function AlbumsPage() {
  const {
    albums,
    photos,
    members,
    user,
    isAdmin,
    isMember,
    globalSearch,
    refreshCollection,
    setAuthModalOpen,
    addToast,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<'all' | '10' | '11' | '12'>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'popular'>('newest');
  const [localSearch, setLocalSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(12);

  // Lightbox & Slideshow state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);
  const [photoComments, setPhotoComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');

  // Upload multiple photos modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadCategory, setUploadCategory] = useState<string>(PRESET_ALBUM_CATEGORIES[0].key);
  const [uploadYear, setUploadYear] = useState<'10' | '11' | '12'>('12');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadDate, setUploadDate] = useState(new Date().toISOString().slice(0, 10));
  const [uploadLocation, setUploadLocation] = useState('');
  const [uploadTags, setUploadTags] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const multiFileRef = useRef<HTMLInputElement>(null);

  // Create new album modal
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumDesc, setNewAlbumDesc] = useState('');
  const [newAlbumYear, setNewAlbumYear] = useState<'10' | '11' | '12' | 'all'>('all');
  const [creatingAlbum, setCreatingAlbum] = useState(false);

  // Sample reactions state
  const [sampleReactions, setSampleReactions] = useState<Record<string, PhotoMemory['reactionCounts']>>({});

  // Delete target
  const [deleteTarget, setDeleteTarget] = useState<PhotoMemory | null>(null);

  const allCategoryChoices = useMemo(() => {
    const map = new Map<string, string>();
    PRESET_ALBUM_CATEGORIES.forEach((c) => map.set(c.key, c.title));
    albums.forEach((a) => {
      if (!map.has(a.categoryKey)) map.set(a.categoryKey, a.title);
    });
    return Array.from(map.entries()).map(([key, title]) => ({ key, title }));
  }, [albums]);

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  const filteredPhotos = useMemo(() => {
    const list = photos.filter((p) => {
      if (selectedCategory !== 'all' && p.albumCategory !== selectedCategory) return false;
      if (selectedYear !== 'all' && p.schoolYear !== selectedYear) return false;
      if (!effectiveSearch) return true;
      return (
        p.title.toLowerCase().includes(effectiveSearch) ||
        (p.caption || '').toLowerCase().includes(effectiveSearch) ||
        (p.location || '').toLowerCase().includes(effectiveSearch) ||
        (p.taggedNames || []).some((n) => n.toLowerCase().includes(effectiveSearch))
      );
    });

    const sorted = [...list];
    if (sortOrder === 'oldest') {
      sorted.sort((a, b) => (a.takenDate || '').localeCompare(b.takenDate || ''));
    } else if (sortOrder === 'popular') {
      const sum = (r: PhotoMemory['reactionCounts']) =>
        (r?.heart || 0) + (r?.love || 0) + (r?.star || 0) + (r?.laugh || 0) + (r?.sad || 0);
      sorted.sort((a, b) => sum(b.reactionCounts) - sum(a.reactionCounts));
    } else {
      sorted.sort((a, b) => (b.takenDate || '').localeCompare(a.takenDate || ''));
    }
    return sorted;
  }, [photos, selectedCategory, selectedYear, effectiveSearch, sortOrder]);

  const activePhoto =
    lightboxIndex !== null && filteredPhotos[lightboxIndex] ? filteredPhotos[lightboxIndex] : null;

  // Slideshow timer
  useEffect(() => {
    if (!slideshowPlaying || lightboxIndex === null || filteredPhotos.length <= 1) return;
    const id = setInterval(() => {
      setLightboxIndex((prev) =>
        prev === null ? null : (prev + 1) % filteredPhotos.length
      );
    }, 3500);
    return () => clearInterval(id);
  }, [slideshowPlaying, lightboxIndex, filteredPhotos.length]);

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
        setSlideshowPlaying(false);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((p) => (p === null ? null : (p + 1) % filteredPhotos.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((p) =>
          p === null ? null : (p - 1 + filteredPhotos.length) % filteredPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, filteredPhotos.length]);

  // Load comments when opening photo in lightbox
  useEffect(() => {
    if (!activePhoto) {
      setPhotoComments([]);
      return;
    }
    if (activePhoto.isSample) {
      setPhotoComments([
        {
          id: 'sp_c1',
          authorUid: 'sample',
          authorName: 'Vũ Khánh Linh',
          content: 'Tấm này ánh nắng đẹp quá, giữ mãi kỷ niệm A2K62 nhé!',
          createdDateLabel: 'Mẫu',
          isSample: true,
        },
      ]);
      return;
    }
    getDocs(query(collection(db, 'photos', activePhoto.id, 'comments'), limit(40)))
      .then((snap) => {
        setPhotoComments(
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
      })
      .catch(() => setPhotoComments([]));
  }, [activePhoto?.id]);

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (!newAlbumTitle.trim()) return;
    setCreatingAlbum(true);
    const albumId = generateSafeId('alb');
    const catKey = `custom_${albumId}`;
    const path = `albums/${albumId}`;
    try {
      await setDoc(doc(db, 'albums', albumId), {
        title: newAlbumTitle.trim().slice(0, 120),
        description: newAlbumDesc.trim().slice(0, 500),
        categoryKey: catKey,
        schoolYear: newAlbumYear,
        isPublic: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('albums');
      setSelectedCategory(catKey);
      setAlbumModalOpen(false);
      setNewAlbumTitle('');
      setNewAlbumDesc('');
      addToast('success', 'Đã tạo album ảnh mới thành công!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setCreatingAlbum(false);
    }
  };

  const handleUploadPhotos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (uploadFiles.length === 0) {
      addToast('error', 'Vui lòng chọn ít nhất 1 bức ảnh để tải lên.');
      return;
    }

    setUploading(true);
    let uploadedCount = 0;
    try {
      const filesToUpload = uploadFiles.slice(0, 12);
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        const { url } = await uploadImageAsset(file, 'photos', 150000);
        const photoId = generateSafeId('pho');
        const photoPath = `photos/${photoId}`;
        const computedTitle =
          uploadTitle.trim()
            ? filesToUpload.length > 1
              ? `${uploadTitle.trim()} (${i + 1})`
              : uploadTitle.trim()
            : file.name.replace(/\.[^/.]+$/, '');

        try {
          await setDoc(doc(db, 'photos', photoId), {
            albumId: uploadCategory,
            albumCategory: uploadCategory,
            title: computedTitle.slice(0, 160),
            caption: uploadCaption.trim().slice(0, 1000),
            imageUrl: url,
            takenDate: uploadDate,
            location: uploadLocation.trim().slice(0, 160),
            schoolYear: uploadYear,
            taggedNames: uploadTags.slice(0, 25),
            uploadedBy: user.uid,
            uploaderName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
            isPublic: true,
            reactionCounts: { heart: 0, laugh: 0, love: 0, sad: 0, star: 0 },
            commentCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          uploadedCount++;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, photoPath);
        }
      }
      await refreshCollection('photos');
      setUploadOpen(false);
      setUploadFiles([]);
      setUploadTitle('');
      setUploadCaption('');
      setUploadLocation('');
      setUploadTags([]);
      addToast('success', `Đã tải lên ${uploadedCount} bức ảnh kỷ niệm vào Album Thanh Xuân!`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Có lỗi xảy ra khi tải ảnh lên.');
    } finally {
      setUploading(false);
    }
  };

  const handleReactPhoto = async (photo: PhotoMemory, key: ReactionKey) => {
    if (photo.isSample) {
      const cur = sampleReactions[photo.id] || photo.reactionCounts;
      setSampleReactions((prev) => ({
        ...prev,
        [photo.id]: { ...cur, [key]: (cur[key] || 0) + 1 },
      }));
      return;
    }
    if (!isMember) {
      setAuthModalOpen(true);
      return;
    }
    const path = `photos/${photo.id}`;
    try {
      await updateDoc(doc(db, 'photos', photo.id), {
        reactionCounts: {
          ...photo.reactionCounts,
          [key]: (photo.reactionCounts?.[key] || 0) + 1,
        },
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('photos');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleAddPhotoComment = async () => {
    if (!activePhoto || !commentText.trim()) return;
    if (activePhoto.isSample) {
      setPhotoComments((prev) => [
        ...prev,
        {
          id: generateSafeId('sc'),
          authorUid: user?.uid || 'guest',
          authorName: user?.displayName || 'Bạn',
          content: commentText.trim(),
          createdDateLabel: 'Xem thử',
          isSample: true,
        },
      ]);
      setCommentText('');
      return;
    }
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    const cId = generateSafeId('pc');
    const path = `photos/${activePhoto.id}/comments/${cId}`;
    try {
      await setDoc(doc(db, 'photos', activePhoto.id, 'comments', cId), {
        authorUid: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        content: commentText.trim().slice(0, 1200),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'photos', activePhoto.id), {
        commentCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setPhotoComments((prev) => [
        ...prev,
        {
          id: cId,
          authorUid: user.uid,
          authorName: user.displayName || 'Thành viên A2K62',
          content: commentText.trim(),
          createdDateLabel: 'Vừa xong',
        },
      ]);
      setCommentText('');
      await refreshCollection('photos');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDownloadPhoto = (photo: PhotoMemory) => {
    const a = document.createElement('a');
    a.href = photo.imageUrl;
    a.download = `${photo.title.replace(/\s+/g, '_')}.jpg`;
    a.click();
    addToast('success', 'Đang tải bức ảnh xuống thiết bị của bạn.');
  };

  const handleDeletePhoto = async () => {
    if (!deleteTarget || deleteTarget.isSample) return;
    const path = `photos/${deleteTarget.id}`;
    try {
      await deleteDoc(doc(db, 'photos', deleteTarget.id));
      await refreshCollection('photos');
      setDeleteTarget(null);
      setLightboxIndex(null);
      addToast('success', 'Đã xóa ảnh khỏi Album Thanh Xuân.');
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
            Chương 04 · Kho lưu giữ hình ảnh 3 năm THPT
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">ALBUM THANH XUÂN</h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Lưu giữ mọi khoảnh khắc từ ngày đầu nhập học đến lễ trưởng thành. Nhấn vào bất kỳ bức ảnh nào để xem toàn màn hình hoặc bật trình chiếu tự động.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {filteredPhotos.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setLightboxIndex(0);
                setSlideshowPlaying(true);
              }}
              className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Trình chiếu tự động
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!isMember) {
                setAuthModalOpen(true);
                return;
              }
              setAlbumModalOpen(true);
            }}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Tạo album mới
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isMember) {
                setAuthModalOpen(true);
                addToast('info', 'Đăng nhập thành viên A2K62 để tải ảnh kỷ niệm lên.');
                return;
              }
              setUploadOpen(true);
            }}
            className="a2-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Tải nhiều ảnh lên
          </button>
        </div>
      </div>

      {/* Category Filter Bar (10 Preset Categories + Custom Albums) */}
      <div className="flex gap-1.5 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
            selectedCategory === 'all' ? 'a2-btn-primary' : 'a2-btn-secondary'
          }`}
        >
          Tất cả ({photos.length})
        </button>
        {allCategoryChoices.map((c) => {
          const count = photos.filter((p) => p.albumCategory === c.key).length;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setSelectedCategory(c.key)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategory === c.key ? 'a2-btn-primary' : 'a2-btn-secondary'
              }`}
            >
              {c.title} ({count})
            </button>
          );
        })}
      </div>

      {/* Search, Year Filter, and Sort Row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Tìm theo chú thích, địa điểm, tên thành viên được gắn thẻ..."
            className="a2-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value as 'all' | '10' | '11' | '12')}
            className="a2-input px-3 py-2 text-xs font-medium"
          >
            <option value="all">Cả 3 năm học</option>
            <option value="10">Năm lớp 10</option>
            <option value="11">Năm lớp 11</option>
            <option value="12">Năm lớp 12</option>
          </select>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'popular')}
            className="a2-input px-3 py-2 text-xs font-medium"
          >
            <option value="newest">Mới nhất trước</option>
            <option value="oldest">Cũ nhất trước</option>
            <option value="popular">Nhiều cảm xúc nhất</option>
          </select>
        </div>
      </div>

      {/* Masonry Photo Grid */}
      {filteredPhotos.length === 0 ? (
        <div className="a2-card p-12 text-center space-y-2">
          <p className="font-display text-lg font-semibold">Chưa có bức ảnh nào trong mục này</p>
          <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            Hãy nhấn "Tải nhiều ảnh lên" để đóng góp khoảnh khắc thanh xuân của lớp mình!
          </p>
        </div>
      ) : (
        <>
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
            {filteredPhotos.slice(0, visibleCount).map((photo, idx) => (
              <figure
                key={photo.id}
                onClick={() => setLightboxIndex(idx)}
                className="a2-card overflow-hidden break-inside-avoid cursor-pointer group hover:-translate-y-0.5"
              >
                <div className="relative overflow-hidden">
                  <SafeImage
                    src={photo.imageUrl}
                    alt={photo.title}
                    className="w-full h-auto object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <figcaption className="p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--a2-text-muted)' }}>
                    <span>Lớp {photo.schoolYear}</span>
                    {photo.takenDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{formatViDate(photo.takenDate)}</span>
                      </>
                    )}
                    {photo.isSample && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Mẫu</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-base font-semibold leading-snug">
                    {photo.title}
                  </h3>
                  {photo.caption && (
                    <p className="text-xs line-clamp-2 leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                      {photo.caption}
                    </p>
                  )}
                  {photo.taggedNames && photo.taggedNames.length > 0 && (
                    <p className="text-[11px] truncate" style={{ color: 'var(--a2-accent)' }}>
                      Cùng với: {photo.taggedNames.join(', ')}
                    </p>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>

          {visibleCount < filteredPhotos.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 12)}
                className="a2-btn-secondary px-6 py-2.5 text-sm font-medium cursor-pointer"
              >
                Tải thêm ảnh ({filteredPhotos.length - visibleCount} còn lại)
              </button>
            </div>
          )}
        </>
      )}

      {/* Fullscreen Lightbox + Slideshow Modal */}
      {activePhoto && lightboxIndex !== null && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col lg:flex-row">
          {/* Image Stage */}
          <div className="relative flex-1 flex items-center justify-center p-4 sm:p-8 min-h-[50vh]">
            <SafeImage
              src={activePhoto.imageUrl}
              alt={activePhoto.title}
              className="max-h-[82vh] max-w-full object-contain rounded-lg shadow-2xl"
            />

            {/* Top Lightbox Controls */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
              <span className="text-xs font-mono-num text-white/80">
                {lightboxIndex + 1} / {filteredPhotos.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSlideshowPlaying((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 text-white hover:bg-white/25 text-xs font-medium cursor-pointer"
                >
                  {slideshowPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {slideshowPlaying ? 'Tạm dừng' : 'Trình chiếu'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPhoto(activePhoto)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 text-white hover:bg-white/25 text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải ảnh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxIndex(null);
                    setSlideshowPlaying(false);
                  }}
                  className="p-2 rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {filteredPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length
                    )
                  }
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/50 text-white hover:bg-black/80 cursor-pointer"
                  aria-label="Ảnh trước"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex((lightboxIndex + 1) % filteredPhotos.length)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/50 text-white hover:bg-black/80 cursor-pointer"
                  aria-label="Ảnh tiếp theo"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Right Sidebar Metadata, Reactions & Comments */}
          <aside
            className="w-full lg:w-[380px] p-5 sm:p-6 overflow-y-auto flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l max-h-[45vh] lg:max-h-screen"
            style={{ backgroundColor: 'var(--a2-surface)', borderColor: 'var(--a2-border)' }}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                    Đăng bởi {activePhoto.uploaderName} · Lớp {activePhoto.schoolYear}
                  </p>
                  <h3 className="font-display text-xl font-semibold mt-0.5">{activePhoto.title}</h3>
                </div>
                {!activePhoto.isSample &&
                  (isAdmin || (user && activePhoto.uploadedBy === user.uid)) && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(activePhoto)}
                      className="p-1.5 text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                      title="Xóa ảnh"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
              </div>

              {activePhoto.caption && (
                <p className="text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
                  {activePhoto.caption}
                </p>
              )}

              <div className="space-y-1.5 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                {activePhoto.takenDate && (
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Ngày chụp: {formatViDate(activePhoto.takenDate)}</span>
                  </p>
                )}
                {activePhoto.location && (
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Địa điểm: {activePhoto.location}</span>
                  </p>
                )}
                {activePhoto.taggedNames && activePhoto.taggedNames.length > 0 && (
                  <p className="flex items-start gap-1.5">
                    <Tag className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Gắn thẻ: {activePhoto.taggedNames.join(', ')}</span>
                  </p>
                )}
              </div>

              <ReactionBar
                counts={sampleReactions[activePhoto.id] || activePhoto.reactionCounts}
                onReact={(k) => handleReactPhoto(activePhoto, k)}
              />

              <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--a2-border)' }}>
                <p className="text-xs font-semibold">Bình luận ({photoComments.length})</p>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {photoComments.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-lg text-xs"
                      style={{ backgroundColor: 'var(--a2-surface-subtle)' }}
                    >
                      <div className="flex justify-between font-semibold mb-0.5">
                        <span>{c.authorName}</span>
                        <span className="font-normal opacity-60">{c.createdDateLabel}</span>
                      </div>
                      <p>{c.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddPhotoComment();
                  }
                }}
                placeholder="Viết bình luận về bức ảnh này..."
                className="a2-input flex-1 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleAddPhotoComment}
                className="a2-btn-primary p-2 cursor-pointer"
                aria-label="Gửi bình luận"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Multi-Photo Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <form
            onSubmit={handleUploadPhotos}
            className="a2-card max-w-xl w-full my-8 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">Tải ảnh kỷ niệm lên Album</h2>
              <button type="button" onClick={() => setUploadOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className="border border-dashed rounded-xl p-5 text-center space-y-2"
              style={{ borderColor: 'var(--a2-border)' }}
            >
              <input
                ref={multiFileRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
                className="hidden"
              />
              <Upload className="w-6 h-6 mx-auto opacity-60" />
              <p className="text-xs font-medium">
                {uploadFiles.length > 0
                  ? `Đã chọn ${uploadFiles.length} ảnh (${uploadFiles.map((f) => f.name).slice(0, 3).join(', ')}${uploadFiles.length > 3 ? '...' : ''})`
                  : 'Chọn một hoặc nhiều ảnh cùng lúc (tối đa 12 ảnh/lần, mỗi ảnh ≤ 10MB)'}
              </p>
              <button
                type="button"
                onClick={() => multiFileRef.current?.click()}
                className="a2-btn-secondary px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Chọn ảnh từ thiết bị
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium">
                <span>Thuộc Album</span>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                >
                  {allCategoryChoices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Năm học</span>
                <select
                  value={uploadYear}
                  onChange={(e) => setUploadYear(e.target.value as '10' | '11' | '12')}
                  className="a2-input w-full px-3 py-2 text-xs"
                >
                  <option value="10">Lớp 10</option>
                  <option value="11">Lớp 11</option>
                  <option value="12">Lớp 12</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs font-medium">
              <span>Tiêu đề ảnh</span>
              <input
                type="text"
                maxLength={160}
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="VD: Giờ ra chơi nắng đẹp tháng Năm"
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Chú thích kỷ niệm</span>
              <textarea
                rows={2}
                maxLength={1000}
                value={uploadCaption}
                onChange={(e) => setUploadCaption(e.target.value)}
                placeholder="Ghi lại câu chuyện phía sau khoảnh khắc này..."
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium">
                <span>Ngày chụp</span>
                <input
                  type="date"
                  value={uploadDate}
                  onChange={(e) => setUploadDate(e.target.value)}
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Địa điểm</span>
                <input
                  type="text"
                  maxLength={160}
                  value={uploadLocation}
                  onChange={(e) => setUploadLocation(e.target.value)}
                  placeholder="Sân trường, Đà Lạt..."
                  className="a2-input w-full px-3 py-2 text-xs"
                />
              </label>
            </div>

            {/* Member Tagging */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium">Gắn thẻ thành viên trong ảnh</span>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg border" style={{ borderColor: 'var(--a2-border)' }}>
                {members.slice(0, 24).map((m) => {
                  const active = uploadTags.includes(m.fullName);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setUploadTags((prev) =>
                          active ? prev.filter((n) => n !== m.fullName) : [...prev, m.fullName]
                        )
                      }
                      className={`px-2.5 py-1 text-[11px] rounded-md cursor-pointer transition-colors ${
                        active ? 'a2-btn-primary' : 'a2-btn-secondary'
                      }`}
                    >
                      {m.fullName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <button type="button" onClick={() => setUploadOpen(false)} className="a2-btn-secondary px-4 py-2 text-xs font-medium cursor-pointer">
                Hủy
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {uploading ? 'Đang tải ảnh lên...' : 'Đăng ảnh vào Album'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Album Modal */}
      {albumModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form onSubmit={handleCreateAlbum} className="a2-card max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Tạo album ảnh mới</h2>
              <button type="button" onClick={() => setAlbumModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1 text-xs font-medium">
              <span>Tên album *</span>
              <input
                required
                type="text"
                maxLength={120}
                value={newAlbumTitle}
                onChange={(e) => setNewAlbumTitle(e.target.value)}
                placeholder="VD: Chuyến đi biển sau kỳ thi tốt nghiệp"
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium">
              <span>Mô tả ngắn</span>
              <textarea
                rows={2}
                maxLength={500}
                value={newAlbumDesc}
                onChange={(e) => setNewAlbumDesc(e.target.value)}
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium">
              <span>Năm học</span>
              <select
                value={newAlbumYear}
                onChange={(e) => setNewAlbumYear(e.target.value as '10' | '11' | '12' | 'all')}
                className="a2-input w-full px-3 py-2 text-xs"
              >
                <option value="all">Tất cả 3 năm</option>
                <option value="10">Lớp 10</option>
                <option value="11">Lớp 11</option>
                <option value="12">Lớp 12</option>
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAlbumModalOpen(false)} className="a2-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Hủy
              </button>
              <button type="submit" disabled={creatingAlbum} className="a2-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer">
                {creatingAlbum ? 'Đang tạo...' : 'Tạo album'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa ảnh kỷ niệm"
        message={`Bạn có chắc muốn xóa ảnh "${deleteTarget?.title}" khỏi Album Thanh Xuân?`}
        onConfirm={handleDeletePhoto}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
