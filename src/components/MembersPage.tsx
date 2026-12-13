import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  UserPlus,
  Download,
  Upload,
  Trash2,
  Edit2,
  X,
  ArrowUpDown,
  Lock,
} from 'lucide-react';
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { useApp } from '../context/AppContext';
import { MemberProfile, MemberPrivateContact } from '../types';
import { AvatarDisplay, ConfirmModal } from './CommonUI';
import { generateSafeId, uploadImageAsset, formatViDate } from '../utils/mediaUtils';

const AVATAR_COLORS = [
  '#C94E77', '#2563EB', '#7C3AED', '#0D9488', '#D97706',
  '#0284C7', '#E11D48', '#4F46E5', '#9A3F2B', '#059669',
];

interface MemberFormState {
  fullName: string;
  nickname: string;
  birthDate: string;
  gender: string;
  hobbies: string;
  dream: string;
  favoriteQuote: string;
  memorableStory: string;
  messageToClass: string;
  avatarUrl: string;
  avatarColor: string;
  isPublic: boolean;
  // Isolated Private Contact fields
  phone: string;
  email: string;
  address: string;
  shareWithMembers: boolean;
}

const EMPTY_FORM: MemberFormState = {
  fullName: '',
  nickname: '',
  birthDate: '',
  gender: '',
  hobbies: '',
  dream: '',
  favoriteQuote: '',
  memorableStory: '',
  messageToClass: '',
  avatarUrl: '',
  avatarColor: '#C94E77',
  isPublic: true,
  phone: '',
  email: '',
  address: '',
  shareWithMembers: false,
};

export function MembersPage() {
  const {
    members,
    user,
    isAdmin,
    isMember,
    globalSearch,
    refreshCollection,
    setSelectedMemberForModal,
    setAuthModalOpen,
    addToast,
  } = useApp();

  const [localSearch, setLocalSearch] = useState('');
  const [sortMode, setSortMode] = useState<'order' | 'name-asc' | 'name-desc'>('order');
  const [visibleCount, setVisibleCount] = useState(12);

  // Add/Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberProfile | null>(null);
  const [form, setForm] = useState<MemberFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<MemberProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Excel import ref
  const excelInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  const effectiveQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredMembers = useMemo(() => {
    const list = members.filter((m) => {
      if (!effectiveQuery) return true;
      return (
        m.fullName.toLowerCase().includes(effectiveQuery) ||
        (m.nickname || '').toLowerCase().includes(effectiveQuery) ||
        (m.dream || '').toLowerCase().includes(effectiveQuery) ||
        (m.hobbies || '').toLowerCase().includes(effectiveQuery)
      );
    });

    const sorted = [...list];
    if (sortMode === 'name-asc') {
      sorted.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
    } else if (sortMode === 'name-desc') {
      sorted.sort((a, b) => b.fullName.localeCompare(a.fullName, 'vi'));
    } else {
      sorted.sort((a, b) => {
        if (Boolean(a.isSample) !== Boolean(b.isSample)) return a.isSample ? 1 : -1;
        return (a.orderIndex ?? 999) - (b.orderIndex ?? 999);
      });
    }
    return sorted;
  }, [members, effectiveQuery, sortMode]);

  const openAddForm = () => {
    if (!isMember) {
      setAuthModalOpen(true);
      addToast('info', 'Vui lòng đăng nhập và nhập mã lớp A2K62 để thêm thành viên mới.');
      return;
    }
    setEditingMember(null);
    setForm({
      ...EMPTY_FORM,
      avatarColor: AVATAR_COLORS[members.length % AVATAR_COLORS.length],
    });
    setFormOpen(true);
  };

  const openEditForm = async (member: MemberProfile) => {
    if (member.isSample) {
      addToast('info', 'Đây là hồ sơ mẫu minh họa. Bạn hãy bấm "Thêm thành viên" để lưu hồ sơ thật lên máy chủ.');
      return;
    }
    setEditingMember(member);
    let privateData: MemberPrivateContact | null = null;
    try {
      const snap = await getDoc(doc(db, 'members', member.id, 'private', 'contact'));
      if (snap.exists()) privateData = snap.data() as MemberPrivateContact;
    } catch {
      privateData = null;
    }
    setForm({
      fullName: member.fullName || '',
      nickname: member.nickname || '',
      birthDate: member.birthDate || '',
      gender: member.gender || '',
      hobbies: member.hobbies || '',
      dream: member.dream || '',
      favoriteQuote: member.favoriteQuote || '',
      memorableStory: member.memorableStory || '',
      messageToClass: member.messageToClass || '',
      avatarUrl: member.avatarUrl || '',
      avatarColor: member.avatarColor || '#C94E77',
      isPublic: member.isPublic,
      phone: privateData?.phone || '',
      email: privateData?.email || '',
      address: privateData?.address || '',
      shareWithMembers: Boolean(privateData?.shareWithMembers ?? member.shareContactWithMembers),
    });
    setFormOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const { url } = await uploadImageAsset(file, 'avatars', 95000);
      setForm((prev) => ({ ...prev, avatarUrl: url }));
      addToast('success', 'Đã tải ảnh đại diện lên thành công.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Không thể tải ảnh đại diện.');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isMember) {
      setAuthModalOpen(true);
      return;
    }
    const trimmedName = form.fullName.trim();
    if (!trimmedName) {
      addToast('error', 'Vui lòng nhập họ và tên thành viên.');
      return;
    }

    setSaving(true);
    const memberId = editingMember ? editingMember.id : generateSafeId('mem');
    const memberPath = `members/${memberId}`;

    try {
      if (editingMember) {
        await updateDoc(doc(db, 'members', memberId), {
          fullName: trimmedName.slice(0, 120),
          nickname: form.nickname.trim().slice(0, 80),
          birthDate: form.birthDate.trim().slice(0, 32),
          gender: form.gender.trim().slice(0, 32),
          hobbies: form.hobbies.trim().slice(0, 400),
          dream: form.dream.trim().slice(0, 400),
          favoriteQuote: form.favoriteQuote.trim().slice(0, 500),
          memorableStory: form.memorableStory.trim().slice(0, 1500),
          messageToClass: form.messageToClass.trim().slice(0, 1500),
          avatarUrl: form.avatarUrl.slice(0, 120000),
          avatarColor: form.avatarColor.slice(0, 32),
          shareContactWithMembers: form.shareWithMembers,
          isPublic: form.isPublic,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'members', memberId), {
          fullName: trimmedName.slice(0, 120),
          nickname: form.nickname.trim().slice(0, 80),
          birthDate: form.birthDate.trim().slice(0, 32),
          gender: form.gender.trim().slice(0, 32),
          hobbies: form.hobbies.trim().slice(0, 400),
          dream: form.dream.trim().slice(0, 400),
          favoriteQuote: form.favoriteQuote.trim().slice(0, 500),
          memorableStory: form.memorableStory.trim().slice(0, 1500),
          messageToClass: form.messageToClass.trim().slice(0, 1500),
          avatarUrl: form.avatarUrl.slice(0, 120000),
          avatarColor: form.avatarColor.slice(0, 32),
          ownerUid: user.uid,
          shareContactWithMembers: form.shareWithMembers,
          isPublic: form.isPublic,
          orderIndex: members.length + 1,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Save isolated PII contact subcollection if any contact field exists or editing
      const contactPath = `members/${memberId}/private/contact`;
      if (form.phone.trim() || form.email.trim() || form.address.trim() || editingMember) {
        try {
          await setDoc(doc(db, 'members', memberId, 'private', 'contact'), {
            ownerUid: editingMember?.ownerUid || user.uid,
            phone: form.phone.trim().slice(0, 40),
            email: form.email.trim().slice(0, 160),
            address: form.address.trim().slice(0, 300),
            shareWithMembers: form.shareWithMembers,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, contactPath);
        }
      }

      await refreshCollection('members');
      setFormOpen(false);
      addToast(
        'success',
        editingMember ? 'Đã cập nhật hồ sơ thành viên thành công.' : 'Đã thêm thành viên mới vào danh sách A2K62!'
      );
    } catch (err) {
      handleFirestoreError(err, editingMember ? OperationType.UPDATE : OperationType.CREATE, memberPath);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !isAdmin) return;
    setDeleting(true);
    const path = `members/${deleteTarget.id}`;
    try {
      try {
        await deleteDoc(doc(db, 'members', deleteTarget.id, 'private', 'contact'));
      } catch {
        // private contact may not exist
      }
      await deleteDoc(doc(db, 'members', deleteTarget.id));
      await refreshCollection('members');
      addToast('success', `Đã xóa thành viên ${deleteTarget.fullName} khỏi danh sách.`);
      setDeleteTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeleting(false);
    }
  };

  // Export members to Excel (.xlsx) — never leaks private contact PII!
  const handleExportExcel = () => {
    const rows = filteredMembers.map((m, idx) => ({
      STT: idx + 1,
      'Họ và tên': m.fullName,
      'Biệt danh': m.nickname || '',
      'Ngày sinh': m.birthDate || '',
      'Giới tính': m.gender || '',
      'Sở thích': m.hobbies || '',
      'Ước mơ': m.dream || '',
      'Câu nói yêu thích': m.favoriteQuote || '',
      'Kỷ niệm đáng nhớ': m.memorableStory || '',
      'Lời nhắn gửi lớp': m.messageToClass || '',
      'Nguồn dữ liệu': m.isSample ? 'Mẫu minh họa' : 'Lưu trên máy chủ',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ThanhVien_A2K62');
    XLSX.writeFile(wb, `DanhSach_ThanhVien_A2K62_${new Date().toISOString().slice(0, 10)}.xlsx`);
    addToast('success', `Đã xuất ${rows.length} thành viên ra tệp Excel (.xlsx).`);
  };

  // Import members from Excel (.xlsx / .xls / .csv)
  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user || !isMember) {
      setAuthModalOpen(true);
      addToast('info', 'Vui lòng đăng nhập thành viên A2K62 để nhập danh sách từ Excel.');
      return;
    }

    setImportingExcel(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      if (rows.length === 0) {
        addToast('error', 'Tệp Excel không có dữ liệu nào để nhập.');
        return;
      }

      const maxBatch = Math.min(rows.length, 50);
      let importedCount = 0;

      for (let i = 0; i < maxBatch; i++) {
        const r = rows[i];
        const fullName = String(
          r['Họ và tên'] || r['Ho va ten'] || r['FullName'] || r['Name'] || r['Tên'] || ''
        ).trim();
        if (!fullName) continue;

        const memberId = generateSafeId('imp');
        await setDoc(doc(db, 'members', memberId), {
          fullName: fullName.slice(0, 120),
          nickname: String(r['Biệt danh'] || r['Nickname'] || '').trim().slice(0, 80),
          birthDate: String(r['Ngày sinh'] || r['BirthDate'] || '').trim().slice(0, 32),
          gender: String(r['Giới tính'] || r['Gender'] || '').trim().slice(0, 32),
          hobbies: String(r['Sở thích'] || r['Hobbies'] || '').trim().slice(0, 400),
          dream: String(r['Ước mơ'] || r['Dream'] || '').trim().slice(0, 400),
          favoriteQuote: String(r['Câu nói yêu thích'] || r['Quote'] || '').trim().slice(0, 500),
          memorableStory: String(r['Kỷ niệm đáng nhớ'] || '').trim().slice(0, 1500),
          messageToClass: String(r['Lời nhắn gửi lớp'] || '').trim().slice(0, 1500),
          avatarUrl: '',
          avatarColor: AVATAR_COLORS[(members.length + importedCount) % AVATAR_COLORS.length],
          ownerUid: user.uid,
          shareContactWithMembers: false,
          isPublic: true,
          orderIndex: members.length + importedCount + 1,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        importedCount++;
      }

      await refreshCollection('members');
      addToast('success', `Đã nhập thành công ${importedCount} thành viên từ Excel vào Firestore.`);
    } catch (err) {
      addToast('error', 'Không thể đọc tệp Excel. Vui lòng kiểm tra cột "Họ và tên" và định dạng .xlsx/.csv.');
      console.error(err);
    } finally {
      setImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-8 yearbook-page-enter">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium" style={{ color: 'var(--a2-accent)' }}>
            Chương 01 · Hồ sơ kỷ yếu tập thể
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">THÀNH VIÊN A2K62</h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--a2-text-muted)' }}>
            Mỗi người một cá tính, một ước mơ — cùng ghép lại thành thanh xuân rực rỡ của A2K62. Thông tin liên hệ cá nhân luôn được bảo vệ theo quyền riêng tư.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportExcel}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingExcel}
            onClick={() => excelInputRef.current?.click()}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {importingExcel ? 'Đang nhập...' : 'Nhập từ Excel'}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="a2-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất Excel
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="a2-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Thêm thành viên
          </button>
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Tìm thành viên theo tên, biệt danh, sở thích..."
            className="a2-input w-full pl-10 pr-4 py-2.5 text-sm"
          />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-mono-num" style={{ color: 'var(--a2-text-muted)' }}>
            {filteredMembers.length} thành viên
          </span>
          <div className="inline-flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as 'order' | 'name-asc' | 'name-desc')}
              className="a2-input px-3 py-2 text-xs font-medium cursor-pointer"
            >
              <option value="order">Theo danh sách lớp</option>
              <option value="name-asc">Tên A → Z</option>
              <option value="name-desc">Tên Z → A</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3-Column Member Cards Grid */}
      {filteredMembers.length === 0 ? (
        <div className="a2-card p-12 text-center space-y-3">
          <p className="font-display text-lg font-semibold">Không tìm thấy thành viên nào</p>
          <p className="text-sm" style={{ color: 'var(--a2-text-muted)' }}>
            Thử từ khóa khác hoặc thêm thành viên mới vào sổ kỷ yếu lớp A2K62.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMembers.slice(0, visibleCount).map((m) => {
              const canEdit =
                !m.isSample &&
                Boolean(isAdmin || (user && (m.createdBy === user.uid || m.ownerUid === user.uid)));

              return (
                <article
                  key={m.id}
                  onClick={() => setSelectedMemberForModal(m)}
                  className="a2-card p-6 cursor-pointer group hover:-translate-y-0.5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <AvatarDisplay
                      name={m.fullName}
                      avatarUrl={m.avatarUrl}
                      color={m.avatarColor}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                        <span className="truncate">{m.nickname || 'Thành viên A2K62'}</span>
                        {m.isSample && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Mẫu</span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold leading-snug truncate group-hover:underline underline-offset-4">
                        {m.fullName}
                      </h3>
                      {m.birthDate && (
                        <p className="text-xs font-mono-num" style={{ color: 'var(--a2-text-muted)' }}>
                          {formatViDate(m.birthDate)}
                        </p>
                      )}
                    </div>
                  </div>

                  {m.favoriteQuote && (
                    <p
                      className="text-xs sm:text-sm italic line-clamp-2 leading-relaxed"
                      style={{ color: 'var(--a2-text-muted)' }}
                    >
                      “{m.favoriteQuote}”
                    </p>
                  )}

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-2 text-xs"
                    style={{ borderColor: 'var(--a2-border)' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedMemberForModal(m)}
                      className="font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--a2-accent)' }}
                    >
                      Xem hồ sơ
                    </button>
                    <div className="flex items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEditForm(m)}
                          className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          title="Chỉnh sửa"
                          aria-label="Chỉnh sửa"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isAdmin && !m.isSample && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Xóa thành viên"
                          aria-label="Xóa thành viên"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < filteredMembers.length && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 12)}
                className="a2-btn-secondary px-6 py-2.5 text-sm font-medium cursor-pointer"
              >
                Tải thêm thành viên ({filteredMembers.length - visibleCount} còn lại)
              </button>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Member Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <form
            onSubmit={handleSaveMember}
            className="a2-card max-w-2xl w-full my-8 p-6 sm:p-8 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--a2-border)' }}>
              <h2 className="font-display text-xl font-semibold">
                {editingMember ? 'Chỉnh sửa hồ sơ thành viên' : 'Thêm thành viên A2K62 mới'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Avatar Upload */}
            <div className="flex flex-wrap items-center gap-4">
              <AvatarDisplay
                name={form.fullName || 'A2'}
                avatarUrl={form.avatarUrl}
                color={form.avatarColor}
                size="lg"
              />
              <div className="space-y-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="a2-btn-secondary px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    {uploadingAvatar ? 'Đang tải...' : 'Tải ảnh đại diện'}
                  </button>
                  {form.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, avatarUrl: '' }))}
                      className="text-xs text-rose-600 hover:underline cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {AVATAR_COLORS.slice(0, 7).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, avatarColor: c }))}
                      className={`w-5 h-5 rounded-full cursor-pointer ${
                        form.avatarColor === c ? 'ring-2 ring-offset-2 ring-[var(--a2-accent)]' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Màu đại diện ${c}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-medium">
                <span>Họ và tên *</span>
                <input
                  required
                  type="text"
                  maxLength={120}
                  value={form.fullName}
                  onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                  placeholder="Nguyễn Minh Anh"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Biệt danh</span>
                <input
                  type="text"
                  maxLength={80}
                  value={form.nickname}
                  onChange={(e) => setForm((p) => ({ ...p, nickname: e.target.value }))}
                  className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                  placeholder="Mây Nhỏ..."
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Ngày sinh</span>
                <input
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => setForm((p) => ({ ...p, birthDate: e.target.value }))}
                  className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Giới tính (không bắt buộc)</span>
                <select
                  value={form.gender}
                  onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}
                  className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                >
                  <option value="">Không công khai</option>
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Khác">Khác</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-medium">
                <span>Sở thích</span>
                <input
                  type="text"
                  maxLength={400}
                  value={form.hobbies}
                  onChange={(e) => setForm((p) => ({ ...p, hobbies: e.target.value }))}
                  className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                  placeholder="Nhiếp ảnh, đàn guitar, đọc sách..."
                />
              </label>
              <label className="space-y-1 text-xs font-medium">
                <span>Ước mơ</span>
                <input
                  type="text"
                  maxLength={400}
                  value={form.dream}
                  onChange={(e) => setForm((p) => ({ ...p, dream: e.target.value }))}
                  className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                  placeholder="Kiến trúc sư, kỹ sư phần mềm..."
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs font-medium">
              <span>Câu nói yêu thích</span>
              <input
                type="text"
                maxLength={500}
                value={form.favoriteQuote}
                onChange={(e) => setForm((p) => ({ ...p, favoriteQuote: e.target.value }))}
                className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                placeholder="Ba năm thanh xuân – Một đời thương nhớ"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Những kỷ niệm đáng nhớ</span>
              <textarea
                rows={2}
                maxLength={1500}
                value={form.memorableStory}
                onChange={(e) => setForm((p) => ({ ...p, memorableStory: e.target.value }))}
                className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                placeholder="Chia sẻ một kỷ niệm khó quên cùng bạn bè A2K62..."
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              <span>Lời nhắn gửi đến tập thể lớp</span>
              <textarea
                rows={2}
                maxLength={1500}
                value={form.messageToClass}
                onChange={(e) => setForm((p) => ({ ...p, messageToClass: e.target.value }))}
                className="a2-input w-full px-3.5 py-2 text-sm font-normal"
                placeholder="Nhắn nhủ điều bạn muốn lưu giữ lại cho cả lớp..."
              />
            </label>

            {/* Private Contact Information (Isolated Subcollection) */}
            <div className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: 'var(--a2-surface-subtle)', borderColor: 'var(--a2-border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" style={{ color: 'var(--a2-accent)' }} />
                  Liên hệ cá nhân (Bảo mật riêng tư)
                </span>
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.shareWithMembers}
                    onChange={(e) => setForm((p) => ({ ...p, shareWithMembers: e.target.checked }))}
                    className="accent-[var(--a2-accent)]"
                  />
                  <span>Cho phép thành viên A2K62 xem</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="tel"
                  maxLength={40}
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="Số điện thoại (tùy chọn)"
                  className="a2-input px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  maxLength={160}
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="Email (tùy chọn)"
                  className="a2-input px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  maxLength={300}
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Quê quán / Địa chỉ"
                  className="a2-input px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPublic}
                  onChange={(e) => setForm((p) => ({ ...p, isPublic: e.target.checked }))}
                  className="accent-[var(--a2-accent)]"
                />
                <span>Công khai hồ sơ kỷ yếu (khách xem được thông tin công khai)</span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="a2-btn-secondary px-4 py-2 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingAvatar}
                  className="a2-btn-primary px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : editingMember ? 'Lưu thay đổi' : 'Thêm vào lớp'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa thành viên"
        message={`Bạn có chắc muốn xóa hồ sơ của "${deleteTarget?.fullName}" khỏi danh sách lớp A2K62? Hành động này không thể hoàn tác.`}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
