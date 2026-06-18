'use client';

import React from 'react';

interface Props {
  children: React.ReactNode;
  section?: string;
  storageKey?: string;
}

interface State {
  hasError: boolean;
  error: string;
  confirmed: boolean;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: '', confirmed: false };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error: error.message ?? 'Unknown render error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[ErrorBoundary: ${this.props.section ?? 'unknown'}]`, error, info);
  }

  handleClearSection = () => {
    if (!this.state.confirmed) {
      this.setState({ confirmed: true });
      setTimeout(() => this.setState({ confirmed: false }), 4000);
      return;
    }
    if (this.props.storageKey) {
      try { localStorage.removeItem(this.props.storageKey); } catch {}
    }
    window.location.reload();
  };

  handleReload = () => window.location.reload();

  render() {
    if (!this.state.hasError) return this.props.children;

    const { section, storageKey } = this.props;
    const { error, confirmed } = this.state;

    return (
      <div
        className="rounded-xl p-5 my-4"
        style={{ background: '#0f0a0a', border: '1px solid rgba(239,68,68,0.3)' }}
      >
        {/* Header */}
        <div className="flex items-center gap-2 mb-3">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0" />
          <span className="text-[10px] font-mono text-red-500/80 uppercase tracking-widest">
            Section Failure{section ? ` — ${section}` : ''}
          </span>
        </div>

        <p className="text-sm text-slate-400 mb-1">This section crashed and could not render.</p>
        <p className="text-[11px] font-mono text-red-400/70 bg-red-950/20 rounded px-3 py-2 mb-4 break-all">
          {error}
        </p>

        {/* Likely cause */}
        <p className="text-xs text-slate-600 mb-4">
          Likely cause: corrupted or unexpected localStorage data shape.
          {storageKey && ` Affected key: `}
          {storageKey && <span className="font-mono text-slate-500">{storageKey}</span>}
        </p>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={this.handleReload}
            className="btn-ghost btn-sm text-slate-500"
          >
            ↺ Reload page
          </button>

          {storageKey && (
            <button
              onClick={this.handleClearSection}
              className={`btn-sm transition-all ${
                confirmed
                  ? 'text-red-400 border border-red-800 bg-red-950/20 rounded px-2.5 py-1'
                  : 'btn-danger'
              }`}
            >
              {confirmed ? 'Click again to confirm clear' : `Clear ${section ?? 'section'} data`}
            </button>
          )}
        </div>

        {storageKey && (
          <p className="text-[10px] text-slate-700 mt-3 font-mono">
            Clearing only affects: {storageKey}. Other sections are unaffected.
          </p>
        )}
      </div>
    );
  }
}
