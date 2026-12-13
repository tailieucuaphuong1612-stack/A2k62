import React from 'react';
import { DecorativeEffect } from '../types';

export function DecorativeOverlay({ effect }: { effect: DecorativeEffect }) {
  if (effect === 'none') return null;

  const items = [
    { top: '12%', left: '8%', delay: '0s', size: 18 },
    { top: '28%', right: '7%', delay: '1.5s', size: 16 },
    { top: '58%', left: '5%', delay: '2.6s', size: 15 },
    { top: '76%', right: '10%', delay: '0.8s', size: 20 },
  ];

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
      {items.map((pos, idx) => (
        <div
          key={idx}
          className="absolute ambient-float opacity-35"
          style={{
            top: pos.top,
            left: pos.left,
            right: pos.right,
            animationDelay: pos.delay,
            color: 'var(--a2-accent)',
          }}
        >
          {effect === 'petals' && (
            <svg width={pos.size} height={pos.size} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C9 6 5 10 5 15a7 7 0 0 0 14 0c0-5-4-9-7-13Z" />
            </svg>
          )}
          {effect === 'sparkles' && (
            <svg width={pos.size} height={pos.size} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z" />
            </svg>
          )}
          {effect === 'clouds' && (
            <svg width={pos.size * 2} height={pos.size} viewBox="0 0 48 24" fill="currentColor">
              <path d="M14 20h22a7 7 0 0 0 1-13.9A9 9 0 0 0 19.8 5 7 7 0 0 0 14 20Z" />
            </svg>
          )}
          {effect === 'paper' && (
            <svg width={pos.size} height={pos.size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M22 2L11 13" />
              <path d="M22 2L15 22l-4-9-9-4 20-7Z" />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
