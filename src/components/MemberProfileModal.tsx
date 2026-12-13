import React, { useEffect, useState } from 'react';
import { X, Lock, Mail, Phone, MapPin, Calendar, Sparkles, Quote, Heart, Edit2 } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { MemberProfile, MemberPrivateContact } from '../types';
import { useApp } from '../context/AppContext';
import { AvatarDisplay } from './CommonUI';
import { formatViDate } from '../utils/mediaUtils';

export function MemberProfileModal({
  member,
  onClose,
  onEdit,
}: {
  member: MemberProfile | null;
  onClose: () => void;
  onEdit?: (member: MemberProfile, contact: MemberPrivateContact | null) => void;
}) {
  const { user, isAdmin, isMember } = useApp();
  const [contact, setContact] = useState<MemberPrivateContact | null>(null);
  const [contactLoading, setContactLoading] = useState(false);

  useEffect(() => {
    if (!member) return;
    if (member.isSample || !user || (!isMember && !isAdmin)) {
      setContact(null);
      return;
    }
    let cancelled = false;
    setContactLoading(true);
    getDoc(doc(db, 'members', member.id, 'private', 'contact'))
      .then((snap) => {
        if (!cancelled) {
          setContact(snap.exists() ? (snap.data() as MemberPrivateContact) : null);
        }
      })
      .catch(() => {
        if (!cancelled) setContact(null);
      })
      .finally(() => {
        if (!cancelled) setContactLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [member, user, isMember, isAdmin]);

  if (!member) return null;

  const canEdit =
    !member.isSample &&
    Boolean(
      isAdmin ||
        (user && (member.createdBy === user.uid || member.ownerUid === user.uid))
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="a2-card max-w-2xl w-full my-8 overflow-hidden shadow-2xl">
        {/* Header band */}
        <div
          className="p-6 sm:p-8 border-b flex flex-col sm:flex-row sm:items-center gap-5 relative"
          style={{
            backgroundColor: 'var(--a2-surface-subtle)',
            borderColor: 'var(--a2-border)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-lg hover:opacity-75 cursor-pointer"
            aria-label="Đóng hồ sơ"
          >
            <X className="w-5 h-5" />
          </button>

          <AvatarDisplay
            name={member.fullName}
            avatarUrl={member.avatarUrl}
            color={member.avatarColor}
            size="xl"
          />

          <div className="space-y-1.5 pr-8">
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
              <span>Thành viên A2K62</span>
              {member.nickname && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Biệt danh: {member.nickname}</span>
                </>
              )}
              {member.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Dữ liệu mẫu</span>
                </>
              )}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">{member.fullName}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--a2-text-muted)' }}>
              {member.birthDate && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Sinh nhật: {formatViDate(member.birthDate)}
                </span>
              )}
              {member.gender && <span>Giới tính: {member.gender}</span>}
            </div>
          </div>
        </div>

        {/* Body Details */}
        <div className="p-6 sm:p-8 space-y-6 max-h-[65vh] overflow-y-auto">
          {member.favoriteQuote && (
            <div
              className="p-4 rounded-xl border italic font-display text-base leading-relaxed"
              style={{
                backgroundColor: 'var(--a2-accent-soft)',
                borderColor: 'var(--a2-border)',
              }}
            >
              <Quote className="w-4 h-4 mb-1.5 opacity-60" />
              “{member.favoriteQuote}”
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--a2-accent)' }}>
                <Heart className="w-3.5 h-3.5" /> Sở thích
              </p>
              <p className="text-sm leading-relaxed">
                {member.hobbies || 'Chưa cập nhật sở thích.'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--a2-accent)' }}>
                <Sparkles className="w-3.5 h-3.5" /> Ước mơ
              </p>
              <p className="text-sm leading-relaxed">
                {member.dream || 'Chưa cập nhật ước mơ.'}
              </p>
            </div>
          </div>

          {member.memorableStory && (
            <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <p className="text-xs font-semibold" style={{ color: 'var(--a2-text-muted)' }}>
                Kỷ niệm đáng nhớ cùng A2K62
              </p>
              <p className="text-sm leading-relaxed">{member.memorableStory}</p>
            </div>
          )}

          {member.messageToClass && (
            <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--a2-border)' }}>
              <p className="text-xs font-semibold" style={{ color: 'var(--a2-text-muted)' }}>
                Lời nhắn gửi đến tập thể lớp
              </p>
              <p className="text-sm leading-relaxed">{member.messageToClass}</p>
            </div>
          )}

          {/* Privacy-protected contact section */}
          <div
            className="p-4 rounded-xl border space-y-2.5"
            style={{
              backgroundColor: 'var(--a2-surface-subtle)',
              borderColor: 'var(--a2-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" style={{ color: 'var(--a2-accent)' }} />
                Thông tin liên hệ cá nhân
              </p>
              <span className="text-[11px]" style={{ color: 'var(--a2-text-muted)' }}>
                Chỉ hiển thị khi chủ tài khoản cho phép
              </span>
            </div>

            {contactLoading ? (
              <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                Đang kiểm tra quyền riêng tư...
              </p>
            ) : contact && (contact.phone || contact.email || contact.address) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
                {contact.phone && (
                  <p className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 opacity-70" />
                    <span>{contact.phone}</span>
                  </p>
                )}
                {contact.email && (
                  <p className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 opacity-70" />
                    <span className="truncate">{contact.email}</span>
                  </p>
                )}
                {contact.address && (
                  <p className="inline-flex items-center gap-1.5 sm:col-span-2">
                    <MapPin className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    <span>{contact.address}</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
                Thông tin số điện thoại, email và địa chỉ đang được giữ riêng tư hoặc chưa được chia sẻ.
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="px-6 py-4 border-t flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--a2-border)' }}
        >
          {canEdit && onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(member, contact)}
              className="a2-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Chỉnh sửa hồ sơ
            </button>
          ) : (
            <span className="text-xs" style={{ color: 'var(--a2-text-muted)' }}>
              A2K62 – Ba năm thanh xuân
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="a2-btn-primary px-5 py-2 text-xs font-semibold cursor-pointer"
          >
            Đóng lại
          </button>
        </div>
      </div>
    </div>
  );
}
