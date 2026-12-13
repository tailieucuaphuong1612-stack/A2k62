import React, { useRef, useState } from 'react';
import {
  Mail,
  Lock,
  MailOpen,
  Plus,
  Calendar,
  Image as ImageIcon,
  Trash2,
  X,
} from 'lucide-react';
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { useApp } from '../context/AppContext';
import { FutureLetter, FutureLetterBody } from '../types';
import { ConfirmModal, SafeImage } from './CommonUI';
import { formatViDate, generateSafeId, uploadImageAsset } from '../utils/mediaUtils';

function addYearsDateStr(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function daysUntil(ms: number): number {
  return Math.max(0, Math.ceil((ms - Date.now()) / 86400000));
}

export function FutureLettersPage() {
  const {
    futureLetters,
    members,
    user,
    isAdmin,
    isMember,
    refreshCollection,
    setAuthModalOpen,
    addToast,
  } = useApp();

  // Write modal state
  const [composeOpen, setComposeOpen] = useState(false);
  const [recipientType, setRecipientType] = useState<'self' | 'class' | 'friend'>('self');
  const [recipientName, setRecipientName] = useState('Chính mình trong tương lai');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [openDate, setOpenDate] = useState(() => addYearsDateStr(1));
  const [visibility, setVisibility] = useState<'private' | 'class'>('private');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [sending, setSending] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  // Reading opened letter modal
  const [openedLetter, setOpenedLetter] = useState<{
    meta: FutureLetter;
    body: FutureLetterBody;
  } | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FutureLetter | null>(null);

  const handleUploadImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const { url } = await uploadImageAsset(file, 'future_letters', 130000);
      setImageUrl(url);
      addToast('success', 'Đã đính kèm ảnh vào phong thư tương lai.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSealLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    if (!title.trim() || !content.trim() || !openDate) {
      addToast('error', 'Vui lòng điền đầy đủ tiêu đề, nội dung và ngày mở thư.');
      return;
    }

    setSending(true);
    const letterId = generateSafeId('fl');
    const openAtDate = new Date(`${openDate}T00:00:00`);
    const metaPath = `futureLetters/${letterId}`;
    const bodyPath = `futureLetters/${letterId}/body/content`;

    try {
      // 1. Write sealed envelope metadata
      await setDoc(doc(db, 'futureLetters', letterId), {
        authorUid: user.uid,
        authorName: (user.displayName || 'Thành viên A2K62').slice(0, 120),
        recipientType,
        recipientName:
          recipientType === 'class'
            ? 'Tập thể lớp A2K62'
            : (recipientName.trim() || 'Chính mình trong tương lai').slice(0, 120),
        title: title.trim().slice(0, 180),
        openDate,
        openAt: Timestamp.fromDate(openAtDate),
        visibility,
        hasImage: Boolean(imageUrl),
        createdAt: serverTimestamp(),
      });

      // 2. Write server-time-locked letter body
      try {
        await setDoc(doc(db, 'futureLetters', letterId, 'body', 'content'), {
          authorUid: user.uid,
          content: content.trim().slice(0, 5000),
          imageUrl: imageUrl.slice(0, 150000),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, bodyPath);
      }

      await refreshCollection('futureLetters');
      setComposeOpen(false);
      setTitle('');
      setContent('');
      setImageUrl('');
      addToast(
        'success',
        `Đã niêm phong lá thư! Thư sẽ được mở vào ngày ${formatViDate(openDate)}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, metaPath);
    } finally {
      setSending(false);
    }
  };

  const handleOpenLetter = async (letter: FutureLetter) => {
    const now = Date.now();
    if (letter.openAtMs > now) {
      addToast(
        'info',
        `Lá thư đang được niêm phong! Còn ${daysUntil(letter.openAtMs)} ngày nữa (${formatViDate(
          letter.openDate
        )}) mới có thể mở.`
      );
      return;
    }

    if (letter.isSample) {
      setOpenedLetter({
        meta: letter,
        body: {
          authorUid: 'sample',
          content: letter.sampleContent || '',
          imageUrl: letter.sampleImageUrl,
        },
      });
      return;
    }

    setOpeningId(letter.id);
    const bodyPath = `futureLetters/${letter.id}/body/content`;
    try {
      const snap = await getDoc(doc(db, 'futureLetters', letter.id, 'body', 'content'));
      if (snap.exists()) {
        setOpenedLetter({
          meta: letter,
          body: snap.data() as FutureLetterBody,
        });
      } else {
        addToast('error', 'Không tìm thấy nội dung lá thư.');
      }
    } catch (err) {
      addToast(
        'info',
        'Máy chủ vẫn đang giữ niêm phong lá thư cho tới đúng thời khắc mở thư.'
      );
      console.warn('Sealed letter check:', bodyPath, err);
    } finally {
      setOpeningId(null);
    }
  };

  const handleDeleteLetter = async () => {
    if (!deleteTarget || deleteTarget.isSample) return;
    const path = `futureLetters/${deleteTarget.id}`;
    try {
      try {
        await deleteDoc(doc(db, 'futureLetters', deleteTarget.id, 'body', 'content'));
      } catch {
        // ignore if already removed
      }
      await deleteDoc(doc(db, 'futureLetters', deleteTarget.id));
      await refreshCollection('futureLetters');
      setDeleteTarget(null);
      addToast('success', 'Đã xóa lá thư tương lai.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-8 yearbook-page-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 07 · Hộp thời gian niêm phong
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            GỬI THANH XUÂN CHO TƯƠNG LAI
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Viết một lá thư gửi chính mình sau 1 năm, 3 năm, 5 năm hoặc gửi cả lớp A2K62. Nội dung thư được khóa bảo mật trên máy chủ và chỉ mở ra khi đến đúng ngày hẹn.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isMember) {
              setAuthModalOpen(true);
              addToast('info', 'Đăng nhập thành viên A2K62 để gửi thư vào hộp thời gian.');
              return;
            }
            setComposeOpen(true);
          }}
          className="a2-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold cursor-pointer self-start lg:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Viết thư gửi tương lai
        </button>
      </div>

      {/* Letters Grid */}
      {futureLetters.length === 0 ? (
        <div className="a2-card p-12 text-center space-y-3">
          <Mail className="w-8 h-8 mx-auto opacity-40" />
          <p className="font-display text-lg font-semibold">Hộp thư tương lai đang chờ lá thư đầu tiên</p>
          <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            Đăng nhập thành viên lớp A2K62 để niêm phong lời nhắn gửi cho những năm tháng sau này.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {futureLetters.map((letter) => {
            const isUnlocked = letter.openAtMs <= Date.now();
            const remaining = daysUntil(letter.openAtMs);

            return (
              <article
                key={letter.id}
                className="a2-card p-6 flex flex-col justify-between gap-5 relative overflow-hidden"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                      {isUnlocked ? (
                        <MailOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 shrink-0" style={{ color: 'var(--a2-accent)' }} />
                      )}
                      <span>
                        {letter.visibility === 'private' ? 'Riêng tư' : 'Chia sẻ với lớp'}
                      </span>
                      {letter.isSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Mẫu</span>
                        </>
                      )}
                    </div>

                    {!letter.isSample &&
                      (isAdmin || (user && letter.authorUid === user.uid)) && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(letter)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title="Xóa thư"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                      Từ <strong>{letter.authorName}</strong> → Gửi{' '}
                      <strong>{letter.recipientName}</strong>
                    </p>
                    <h3 className="font-display text-lg font-semibold leading-snug">
                      {letter.title}
                    </h3>
                  </div>

                  <div
                    className="p-3.5 rounded-xl border text-xs space-y-1"
                    style={{
                      backgroundColor: 'var(--a2-surface-subtle)',
                      borderColor: 'var(--a2-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span style={{ color: 'var(--a2-text-muted)' }}>Ngày mở niêm phong</span>
                      <span className="font-mono-num font-semibold">{formatViDate(letter.openDate)}</span>
                    </div>
                    <p
                      className="font-medium"
                      style={{ color: isUnlocked ? '#059669' : 'var(--a2-accent)' }}
                    >
                      {isUnlocked
                        ? 'Đã đến ngày hẹn — Có thể mở đọc ngay'
                        : `Đang niêm phong · Còn ${remaining} ngày nữa`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={openingId === letter.id}
                  onClick={() => handleOpenLetter(letter)}
                  className={`w-full py-2.5 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    isUnlocked ? 'a2-btn-primary' : 'a2-btn-secondary'
                  }`}
                >
                  {isUnlocked ? (
                    <>
                      <MailOpen className="w-3.5 h-3.5" />
                      {openingId === letter.id ? 'Đang mở phong thư...' : 'Mở đọc lá thư'}
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Thư đang được niêm phong
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Opened Letter Reading Modal */}
      {openedLetter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overflow-y-auto">
          <div className="paper-vintage max-w-2xl w-full my-8 rounded-2xl p-6 sm:p-10 space-y-5 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setOpenedLetter(null)}
              className="absolute top-4 right-4 p-2 rounded-lg hover:bg-black/10 cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1 pr-8">
              <p className="text-xs opacity-70">
                Ngày mở hẹn: {formatViDate(openedLetter.meta.openDate)} · Từ {openedLetter.meta.authorName} gửi {openedLetter.meta.recipientName}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">
                {openedLetter.meta.title}
              </h2>
            </div>

            <p className="text-base leading-relaxed whitespace-pre-line">
              {openedLetter.body.content}
            </p>

            {openedLetter.body.imageUrl && (
              <div className="rounded-xl overflow-hidden border border-black/15">
                <SafeImage
                  src={openedLetter.body.imageUrl}
                  alt={openedLetter.meta.title}
                  className="w-full max-h-80 object-cover"
                />
              </div>
            )}

            <div className="pt-4 border-t border-black/10 flex justify-end">
              <button
                type="button"
                onClick={() => setOpenedLetter(null)}
                className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer"
              >
                Gấp lại lá thư
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compose Time-Capsule Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <form onSubmit={handleSealLetter} className="a2-card max-w-xl w-full my-8 p-6 sm:p-7 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">Niêm phong thư gửi tương lai</h2>
              <button type="button" onClick={() => setComposeOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'self' as const, label: 'Gửi chính mình' },
                { key: 'class' as const, label: 'Gửi tập thể lớp' },
                { key: 'friend' as const, label: 'Gửi một người bạn' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setRecipientType(opt.key);
                    if (opt.key === 'self') setRecipientName('Chính mình trong tương lai');
                    if (opt.key === 'class') setRecipientName('Tập thể lớp A2K62');
                    if (opt.key === 'friend') setRecipientName(members[0]?.fullName || '');
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg cursor-pointer ${
                    recipientType === opt.key ? 'a2-btn-primary' : 'a2-btn-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {recipientType === 'friend' && (
              <label className="block space-y-1 text-xs font-medium">
                <span>Tên người bạn nhận thư *</span>
                <input
                  required
                  type="text"
                  list="a2k62-friends-list"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Chọn hoặc nhập tên bạn..."
                  className="a2-input w-full px-3 py-2 text-xs"
                />
                <datalist id="a2k62-friends-list">
                  {members.map((m) => (
                    <option key={m.id} value={m.fullName} />
                  ))}
                </datalist>
              </label>
            )}

            <label className="block space-y-1 text-xs font-medium">
              <span>Tiêu đề lá thư *</span>
              <input
                required
                type="text"
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Gửi tôi của 3 năm sau khi đã tốt nghiệp đại học"
                className="a2-input w-full px-3 py-2 text-xs"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Nội dung lá thư *</span>
              <textarea
                required
                rows={5}
                maxLength={5000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Viết những điều bạn muốn nhắn nhủ với tương lai..."
                className="a2-input w-full px-3 py-2 text-xs leading-relaxed"
              />
            </label>

            {/* Quick preset milestones + custom date */}
            <div className="space-y-2">
              <span className="text-xs font-medium flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Chọn ngày mở thư *
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: 'Sau 1 năm', date: addYearsDateStr(1) },
                  { label: 'Sau 3 năm', date: addYearsDateStr(3) },
                  { label: 'Sau 5 năm', date: addYearsDateStr(5) },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setOpenDate(preset.date)}
                    className={`px-3 py-1.5 text-xs rounded-lg cursor-pointer ${
                      openDate === preset.date ? 'a2-btn-primary' : 'a2-btn-secondary'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <input
                  required
                  type="date"
                  value={openDate}
                  onChange={(e) => setOpenDate(e.target.value)}
                  className="a2-input px-3 py-1.5 text-xs font-mono-num"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <input ref={imgRef} type="file" accept="image/*" onChange={handleUploadImg} className="hidden" />
                <button
                  type="button"
                  disabled={uploadingImg}
                  onClick={() => imgRef.current?.click()}
                  className="a2-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  {uploadingImg ? 'Đang tải...' : imageUrl ? 'Đã đính kèm ảnh' : 'Đính kèm ảnh'}
                </button>
              </div>

              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'private' | 'class')}
                className="a2-input px-3 py-1.5 text-xs"
              >
                <option value="private">Chế độ riêng tư (chỉ mình tôi)</option>
                <option value="class">Chia sẻ với tập thể lớp khi đến ngày mở</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <button type="button" onClick={() => setComposeOpen(false)} className="a2-btn-secondary px-4 py-2 text-xs cursor-pointer">
                Hủy
              </button>
              <button type="submit" disabled={sending || uploadingImg} className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer">
                {sending ? 'Đang niêm phong...' : 'Niêm phong & gửi thư'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa lá thư tương lai"
        message={`Bạn có chắc muốn xóa lá thư "${deleteTarget?.title}"?`}
        onConfirm={handleDeleteLetter}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
