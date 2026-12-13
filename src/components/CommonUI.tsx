import React, { useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, Image as ImageIcon } from 'lucide-react';
import { ReactionCounts, ReactionKey, ToastMessage } from '../types';
import { getInitials } from '../utils/mediaUtils';

export const REACTION_LIST: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: 'heart', emoji: '❤️', label: 'Yêu thích' },
  { key: 'laugh', emoji: '😂', label: 'Vui vẻ' },
  { key: 'love', emoji: '🥰', label: 'Thương nhớ' },
  { key: 'sad', emoji: '😢', label: 'Xúc động' },
  { key: 'star', emoji: '🌟', label: 'Tuyệt vời' },
];

export function SafeImage({
  src,
  alt,
  className = '',
  style,
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center text-center p-4 select-none ${className}`}
        style={{
          backgroundColor: 'var(--a2-surface-subtle)',
          color: 'var(--a2-text-muted)',
          ...style,
        }}
      >
        <ImageIcon className="w-7 h-7 opacity-40 mb-1.5" />
        <span className="text-xs font-medium line-clamp-2 max-w-[180px]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      style={style}
      loading="lazy"
    />
  );
}

export function AvatarDisplay({
  name,
  avatarUrl,
  color = '#C94E77',
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass = {
    xs: 'w-7 h-7 text-[11px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-20 h-20 text-xl',
    xl: 'w-24 h-24 text-2xl',
  }[size];

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border`}
        style={{ borderColor: 'var(--a2-border)' }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-semibold text-white select-none`}
      style={{ backgroundColor: color || 'var(--a2-accent)' }}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}

export function ReactionBar({
  counts,
  onReact,
  disabled,
}: {
  counts: ReactionCounts;
  onReact: (key: ReactionKey) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {REACTION_LIST.map((r) => {
        const val = counts?.[r.key] ?? 0;
        return (
          <button
            key={r.key}
            type="button"
            disabled={disabled}
            onClick={() => onReact(r.key)}
            title={r.label}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border transition-transform active:scale-95 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--a2-surface-subtle)',
              borderColor: 'var(--a2-border)',
              color: 'var(--a2-text)',
            }}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="font-mono-num">{val}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Xác nhận xóa',
  onConfirm,
  onCancel,
  loading,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="a2-card max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <h3 className="font-display text-lg font-semibold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--a2-text-muted)' }}>
          {message}
        </p>
        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="a2-btn-secondary px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="a2-card px-4 py-3 shadow-lg flex items-start gap-2.5 text-sm"
          role="status"
        >
          {t.type === 'success' && (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          )}
          {t.type === 'error' && (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          )}
          {t.type === 'info' && (
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="opacity-60 hover:opacity-100 cursor-pointer p-0.5"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
