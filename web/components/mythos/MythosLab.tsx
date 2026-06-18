'use client';

/**
 * Mythos Design Lab — Orchestrator.
 * Loads a read-only snapshot of current War Room state (client-side only),
 * holds variant + preview-mode state, and renders the active prototype
 * inside the lab shell. Never writes to any store.
 *
 * Phase 3.12D: Neural Brain Map graduated to the production Brain Room
 * (/brain). The lab stays as the prototype archive.
 * TODO: hide the Design Lab behind a dev-mode flag before final release.
 */

import { useState, useEffect } from 'react';
import MythosShell, { type VariantId, type PreviewMode } from './MythosShell';
import { buildMythosSnapshot, type MythosSnapshot } from './mythosData';
import NeuralCorePrototype from './NeuralCorePrototype';
import TacticalHudPrototype from './TacticalHudPrototype';
import CyberBrainPrototype from './CyberBrainPrototype';
import NeuralBrainMapPrototype from './NeuralBrainMapPrototype';

export default function MythosLab() {
  const [mounted, setMounted] = useState(false);
  // Default to the experimental Neural Brain Map (the headline 3.12C concept)
  const [variant, setVariant] = useState<VariantId>('neural-map');
  const [mode, setMode] = useState<PreviewMode>('desktop');
  const [snapshot, setSnapshot] = useState<MythosSnapshot | null>(null);

  useEffect(() => {
    setMounted(true);
    // Default preview mode to phone when the real viewport is small
    try {
      if (window.innerWidth < 1024) setMode('phone');
    } catch { /* ignore */ }
    // Build the read-only snapshot once on mount (localStorage is client-only)
    try {
      setSnapshot(buildMythosSnapshot());
    } catch {
      setSnapshot(null);
    }
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center gap-3 p-8" style={{ background: '#070b12' }}>
        <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-xs font-mono tracking-widest uppercase text-slate-600">Loading design lab…</span>
      </div>
    );
  }

  const compact = mode === 'phone';

  const prototype = !snapshot ? (
    <div className="p-10 text-center">
      <p className="text-sm font-mono text-slate-500">Could not read War Room data. Open the Dashboard first, then return.</p>
    </div>
  ) : variant === 'neural-map' ? (
    <NeuralBrainMapPrototype snapshot={snapshot} compact={compact} />
  ) : variant === 'neural' ? (
    <NeuralCorePrototype snapshot={snapshot} compact={compact} />
  ) : variant === 'tactical' ? (
    <TacticalHudPrototype snapshot={snapshot} compact={compact} />
  ) : (
    <CyberBrainPrototype snapshot={snapshot} compact={compact} />
  );

  return (
    <MythosShell variant={variant} onVariant={setVariant} mode={mode} onMode={setMode}>
      {prototype}
    </MythosShell>
  );
}
