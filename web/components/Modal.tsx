'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Z } from '@/lib/zLayers';

interface Props {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}

export default function Modal({ title, onClose, children, wide = false }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  // Prevent body scroll while open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  if (typeof document === 'undefined') return null;

  // Portal to <body> so no ancestor stacking context (sticky sidebar,
  // transforms) can trap the modal below floating layers.
  return createPortal(
    <div className="fixed inset-0 flex items-start justify-center pt-16 px-4 pb-8" style={{ zIndex: Z.modal }}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      {/* Panel */}
      <div
        className={`relative bg-[#0d1320] border border-cyan-900/40 rounded-xl shadow-2xl w-full overflow-hidden flex flex-col max-h-[calc(100vh-8rem)] ${wide ? 'max-w-3xl' : 'max-w-xl'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80 flex-shrink-0">
          <h2 className="text-white font-semibold text-sm tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-white text-xl w-7 h-7 flex items-center justify-center rounded hover:bg-white/5 transition-all"
          >
            ×
          </button>
        </div>
        {/* Body */}
        <div className="overflow-y-auto p-6 flex-1">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
