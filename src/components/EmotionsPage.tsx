import React, { useMemo, useRef, useState } from 'react';
import {
  PenLine,
  Pin,
  Trash2,
  Edit2,
  MessageCircle,
  Send,
  Search,
  Image as ImageIcon,
  X,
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
import {
  CommentItem,
  EmotionPost,
  PaperStyle,
  PostCategory,
  ReactionKey,
} from '../types';
import { ConfirmModal, ReactionBar, SafeImage } from './CommonUI';
import { generateSafeId, uploadImageAsset } from '../utils/mediaUtils';

const CATEGORY_LABELS: Record<PostCategory, string> = {
  'tam-su': 'Lời tâm sự',
  'thu-ban-be': 'Thư gửi bạn bè',
  'tri-an-thay-co': 'Tri ân thầy cô',
  'ky-niem': 'Kỷ niệm đáng nhớ',
  'gui-tuong-lai': 'Gửi bản thân tương lai',
};

const PAPER_LABELS: Record<PaperStyle, string> = {
  handwritten: 'Giấy viết tay',
  lined: 'Giấy vở ô ly',
  vintage: 'Giấy vintage',
};

export function EmotionsPage() {
  const {
    posts,
    user,
    isAdmin,
    isMember,
    siteSettings,
    globalSearch,
    refreshCollection,
    setAuthModalOpen,
    addToast,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<'all' | PostCategory>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(8);

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<EmotionPost | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<PostCategory>('tam-su');
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('handwritten');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  // Comments state per expanded post
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommentItem[]>>({});
  const [commentInput, setCommentInput] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  // Local sample reaction state (so clicking sample reactions also gives feedback without pretending to write to server)
  const [sampleReactions, setSampleReactions] = useState<Record<string, EmotionPost['reactionCounts']>>({});

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<EmotionPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!effectiveSearch) return true;
      return (
        p.title.toLowerCase().includes(effectiveSearch) ||
        p.content.toLowerCase().includes(effectiveSearch) ||
        p.authorName.toLowerCase().includes(effectiveSearch)
      );
    });
  }, [posts, categoryFilter, effectiveSearch]);

  const openNewComposer = () => {
    if (!isMember) {
      setAuthModalOpen(true);
      addToast('info', 'Đăng nhập thành viên A2K62 để viết bài chia sẻ trong Góc cảm xúc.');
      return;
    }
    setEditingPost(null);
    setTitle('');
    setContent('');
    setCategory('tam-su');
    setPaperStyle('handwritten');
    setIsAnonymous(false);
    setImageUrl('');
    setComposerOpen(true);
  };

  const openEditComposer = (post: EmotionPost) => {
    setEditingPost(post);
    setTitle(post.title);
    setContent(post.content);
    setCategory(post.category);
    setPaperStyle(post.paperStyle);
    setIsAnonymous(post.isAnonymous);
    setImageUrl(post.imageUrl || '');
    setComposerOpen(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const { url } = await uploadImageAsset(file, 'posts', 130000);
      setImageUrl(url);
      addToast('success', 'Đã đính kèm ảnh vào trang lưu bút.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh.');
    } finally {
      setUploadingImg(false);
      if (imgRef.current) imgRef.current.value = '';
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (!title.trim() || !content.trim()) {
      addToast('error', 'Vui lòng nhập đầy đủ tiêu đề và nội dung.');
      return;
    }

    setSubmitting(true);
    const postId = editingPost ? editingPost.id : generateSafeId('post');
    const path = `posts/${postId}`;

    try {
      if (editingPost) {
        await updateDoc(doc(db, 'posts', postId), {
          title: title.trim().slice(0, 180),
          content: content.trim().slice(0, 5000),
          category,
          paperStyle,
          imageUrl: imageUrl.slice(0, 150000),
          updatedAt: serverTimestamp(),
        });
      } else {
        const allowAnon = siteSettings.allowAnonymousPosts && isAnonymous;
        await setDoc(doc(db, 'posts', postId), {
          authorUid: user.uid,
          authorName: allowAnon
            ? 'Thành viên ẩn danh A2K62'
            : (user.displayName || 'Thành viên A2K62').slice(0, 120),
          isAnonymous: allowAnon,
          category,
          paperStyle,
          title: title.trim().slice(0, 180),
          content: content.trim().slice(0, 5000),
          imageUrl: imageUrl.slice(0, 150000),
          isPinned: false,
          isPublic: true,
          reactionCounts: { heart: 0, laugh: 0, love: 0, sad: 0, star: 0 },
          commentCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await refreshCollection('posts');
      setComposerOpen(false);
      addToast(
        'success',
        editingPost ? 'Đã cập nhật bài viết thành công!' : 'Đã đăng trang lưu bút lên Góc cảm xúc!'
      );
    } catch (err) {
      handleFirestoreError(err, editingPost ? OperationType.UPDATE : OperationType.CREATE, path);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReact = async (post: EmotionPost, key: ReactionKey) => {
    if (post.isSample) {
      const current = sampleReactions[post.id] || post.reactionCounts;
      setSampleReactions((prev) => ({
        ...prev,
        [post.id]: { ...current, [key]: (current[key] || 0) + 1 },
      }));
      return;
    }
    if (!isMember) {
      setAuthModalOpen(true);
      addToast('info', 'Đăng nhập thành viên A2K62 để thả cảm xúc cho bài viết.');
      return;
    }
    const nextCounts = {
      ...post.reactionCounts,
      [key]: (post.reactionCounts?.[key] || 0) + 1,
    };
    const path = `posts/${post.id}`;
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        reactionCounts: nextCounts,
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('posts');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleTogglePin = async (post: EmotionPost) => {
    if (!isAdmin || post.isSample) return;
    const path = `posts/${post.id}`;
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        isPinned: !post.isPinned,
        updatedAt: serverTimestamp(),
      });
      await refreshCollection('posts');
      addToast('success', post.isPinned ? 'Đã bỏ ghim bài viết.' : 'Đã ghim bài viết lên đầu trang.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeletePost = async () => {
    if (!deleteTarget || deleteTarget.isSample) return;
    setDeleting(true);
    const path = `posts/${deleteTarget.id}`;
    try {
      await deleteDoc(doc(db, 'posts', deleteTarget.id));
      await refreshCollection('posts');
      setDeleteTarget(null);
      addToast('success', 'Đã xóa bài viết khỏi Góc cảm xúc.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeleting(false);
    }
  };

  const toggleComments = async (post: EmotionPost) => {
    if (openCommentsPostId === post.id) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(post.id);
    if (post.isSample) {
      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: prev[post.id] || [
          {
            id: 'sc_1',
            authorUid: 'sample',
            authorName: 'Đỗ Quang Minh',
            content: 'Đọc mà nhớ tiếng trống tan trường quá mọi người ơi!',
            createdDateLabel: 'Mẫu',
            isSample: true,
          },
        ],
      }));
      return;
    }
    setLoadingComments(true);
    const path = `posts/${post.id}/comments`;
    try {
      const snap = await getDocs(query(collection(db, 'posts', post.id, 'comments'), limit(40)));
      const list = snap.docs.map((d) => {
        const raw = d.data() as Omit<CommentItem, 'id'> & { createdAt?: { toDate?: () => Date } };
        return {
          id: d.id,
          ...raw,
          createdDateLabel: raw.createdAt?.toDate
            ? raw.createdAt.toDate().toLocaleDateString('vi-VN')
            : 'Vừa xong',
        };
      });
      setCommentsByPost((prev) => ({ ...prev, [post.id]: list }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleSubmitComment = async (post: EmotionPost) => {
    const text = commentInput.trim();
    if (!text) return;
    if (post.isSample) {
      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: [
          ...(prev[post.id] || []),
          {
            id: generateSafeId('sc'),
            authorUid: user?.uid || 'guest',
            authorName: user?.displayName || 'Bạn',
            content: text,
            createdDateLabel: 'Xem thử (bài mẫu)',
            isSample: true,
          },
        ],
      }));
      setCommentInput('');
      return;
    }
    if (!user || !isMember) {
      setAuthModalOpen(true);
      addToast('info', 'Vui lòng đăng nhập thành viên A2K62 để bình luận.');
      return;
    }
    const commentId = generateSafeId('cmt');
    const path = `posts/${post.id}/comments/${commentId}`;
    try {
      await setDoc(doc(db, 'posts', post.id, 'comments', commentId), {
        authorUid: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        content: text.slice(0, 1200),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), {
        commentCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setCommentInput('');
      await toggleComments(post);
      setOpenCommentsPostId(post.id);
      await refreshCollection('posts');
      addToast('success', 'Đã gửi lời bình luận.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  return (
    <div className="space-y-8 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 03 · Trang nhật ký lưu bút
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            GÓC CẢM XÚC – NHỮNG ĐIỀU MUỐN NÓI
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Gửi lại những lời cảm ơn thầy cô, lá thư tay cho người bạn cùng bàn, hay những tâm sự chưa kịp nói trước ngày chia tay.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewComposer}
          className="a2-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer self-start lg:self-auto whitespace-nowrap"
        >
          <PenLine className="w-4 h-4" />
          Viết bài chia sẻ
        </button>
      </div>

      {/* Category Filter Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              categoryFilter === 'all' ? 'a2-btn-primary' : 'a2-btn-secondary'
            }`}
          >
            Tất cả ({posts.length})
          </button>
          {(Object.keys(CATEGORY_LABELS) as PostCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                categoryFilter === cat ? 'a2-btn-primary' : 'a2-btn-secondary'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Tìm kiếm bài viết..."
            className="a2-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Diary Entries Grid */}
      {filteredPosts.length === 0 ? (
        <div className="a2-card p-12 text-center space-y-2">
          <p className="font-display text-lg font-semibold">Chưa có bài viết nào phù hợp</p>
          <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            Hãy là người đầu tiên viết một trang lưu bút cho chủ đề này nhé.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filteredPosts.slice(0, visibleCount).map((post) => {
              const paperClass =
                post.paperStyle === 'vintage'
                  ? 'paper-vintage'
                  : post.paperStyle === 'lined'
                  ? 'paper-lined'
                  : 'paper-handwritten';
              const counts = sampleReactions[post.id] || post.reactionCounts;
              const isOwner = Boolean(user && post.authorUid === user.uid && !post.isSample);
              const commentsOpen = openCommentsPostId === post.id;
              const postComments = commentsByPost[post.id] || [];

              return (
                <article
                  key={post.id}
                  className={`${paperClass} rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-xs`}
                >
                  <div className="space-y-3.5">
                    {/* Unboxed typographic metadata header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs opacity-75">
                        <span className="font-semibold">
                          {post.isAnonymous ? 'Thành viên ẩn danh A2K62' : post.authorName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[post.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{post.createdDateLabel || 'A2K62'}</span>
                        {post.isPinned && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold inline-flex items-center gap-1" style={{ color: 'var(--a2-accent)' }}>
                              <Pin className="w-3 h-3" /> Đã ghim
                            </span>
                          </>
                        )}
                        {post.isSample && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Mẫu</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isAdmin && !post.isSample && (
                          <button
                            type="button"
                            onClick={() => handleTogglePin(post)}
                            className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
                            title={post.isPinned ? 'Bỏ ghim' : 'Ghim bài viết'}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => openEditComposer(post)}
                            className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
                            title="Chỉnh sửa"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(isOwner || (isAdmin && !post.isSample)) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(post)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            title="Xóa bài viết"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h2 className="font-display text-xl sm:text-2xl font-semibold leading-snug">
                      {post.title}
                    </h2>

                    <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-line opacity-90">
                      {post.content}
                    </p>

                    {post.imageUrl && (
                      <div className="rounded-xl overflow-hidden border border-black/10">
                        <SafeImage
                          src={post.imageUrl}
                          alt={post.title}
                          className="w-full max-h-72 object-cover"
                        />
                      </div>
                    )}
                  </div>

                  {/* Reactions & Comments Footer */}
                  <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <ReactionBar counts={counts} onReact={(k) => handleReact(post, k)} />
                      <button
                        type="button"
                        onClick={() => toggleComments(post)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Bình luận ({post.commentCount + (post.isSample ? postComments.length : 0)})</span>
                      </button>
                    </div>

                    {commentsOpen && (
                      <div className="pt-3 border-t border-black/10 dark:border-white/10 space-y-3">
                        {loadingComments ? (
                          <p className="text-xs opacity-60">Đang tải bình luận...</p>
                        ) : postComments.length === 0 ? (
                          <p className="text-xs opacity-60">Chưa có bình luận nào. Hãy gửi lời nhắn đầu tiên!</p>
                        ) : (
                          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                            {postComments.map((c) => (
                              <div key={c.id} className="text-xs p-2.5 rounded-lg bg-black/5 dark:bg-white/5">
                                <div className="flex items-center justify-between gap-2 font-semibold mb-0.5">
                                  <span>{c.authorName}</span>
                                  <span className="opacity-60 font-normal">{c.createdDateLabel}</span>
                                </div>
                                <p className="leading-relaxed">{c.content}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={1200}
                            value={commentInput}
                            onChange={(e) => setCommentInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSubmitComment(post);
                              }
                            }}
                            placeholder="Viết bình luận chia sẻ cảm xúc..."
                            className="a2-input flex-1 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleSubmitComment(post)}
                            className="a2-btn-primary p-2 cursor-pointer"
                            aria-label="Gửi bình luận"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < filteredPosts.length && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 8)}
                className="a2-btn-secondary px-6 py-2.5 text-sm font-medium cursor-pointer"
              >
                Xem thêm bài viết
              </button>
            </div>
          )}
        </>
      )}

      {/* Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <form
            onSubmit={handleSavePost}
            className="a2-card max-w-2xl w-full my-8 p-6 sm:p-8 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">
                {editingPost ? 'Chỉnh sửa trang lưu bút' : 'Viết trang lưu bút mới'}
              </h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-medium">
                <span>Chủ đề bài viết</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PostCategory)}
                  className="a2-input w-full px-3 py-2 text-xs"
                >
                  {(Object.keys(CATEGORY_LABELS) as PostCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1 text-xs font-medium">
                <span>Chọn kiểu trang giấy nhật ký</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(PAPER_LABELS) as PaperStyle[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setPaperStyle(style)}
                      className={`py-2 px-2 text-[11px] font-medium rounded-lg border cursor-pointer transition-colors ${
                        paperStyle === style
                          ? 'ring-2 ring-[var(--a2-accent)] font-semibold'
                          : ''
                      }`}
                      style={{ borderColor: 'var(--a2-border)' }}
                    >
                      {PAPER_LABELS[style]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Paper Preview Input */}
            <div
              className={`rounded-xl p-5 space-y-3 ${
                paperStyle === 'vintage'
                  ? 'paper-vintage'
                  : paperStyle === 'lined'
                  ? 'paper-lined'
                  : 'paper-handwritten'
              }`}
            >
              <input
                required
                type="text"
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Tiêu đề trang lưu bút..."
                className="w-full bg-transparent font-display text-xl font-semibold focus:outline-none placeholder:opacity-50"
              />
              <textarea
                required
                rows={6}
                maxLength={5000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Viết những điều bạn muốn gửi gắm đến bạn bè, thầy cô hoặc chính mình..."
                className="w-full bg-transparent text-sm leading-relaxed focus:outline-none resize-y placeholder:opacity-50"
              />
            </div>

            {/* Image Attachment & Anonymous Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <input
                  ref={imgRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadImage}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => imgRef.current?.click()}
                  className="a2-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  {uploadingImg ? 'Đang tải ảnh...' : imageUrl ? 'Đổi ảnh đính kèm' : 'Đính kèm ảnh'}
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    Gỡ ảnh
                  </button>
                )}
              </div>

              {!editingPost && siteSettings.allowAnonymousPosts && (
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="accent-[var(--a2-accent)]"
                  />
                  <span>Đăng bài ẩn danh</span>
                </label>
              )}
            </div>

            {imageUrl && (
              <div className="rounded-xl overflow-hidden border max-h-48" style={{ borderColor: 'var(--a2-border)' }}>
                <SafeImage src={imageUrl} alt="Ảnh đính kèm" className="w-full h-48 object-cover" />
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="a2-btn-secondary px-4 py-2 text-sm font-medium cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingImg}
                className="a2-btn-primary px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Đang đăng...' : editingPost ? 'Lưu thay đổi' : 'Đăng bài viết'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa bài viết"
        message={`Bạn có chắc muốn xóa bài viết "${deleteTarget?.title}"?`}
        onConfirm={handleDeletePost}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
