/**
 * Brain Kernel Lifecycle Contract — canonical BrainSignal types.
 * Phase 3.12J-Core, Sub-phase 3A.
 *
 * Types only — no runtime code, no side effects, no imports from other lib files.
 * This file defines the contract that future scanner adapters will conform to.
 *
 * BrainUpdateProposal and LearningOpportunity are NOT replaced in 3A.
 * They already carry signalFingerprint + sourceSnapshotHash from Sub-phase 2.
 * BrainSignal is the target shape for future unified adapter layers.
 *
 * See: docs/superpowers/specs/2026-06-12-brain-kernel-lifecycle-design.md
 */

// ─── Brain mode ────────────────────────────────────────────────────────────────

/**
 * Inferred from the Daily Log primary mission. Never a disconnected toggle.
 * If manually switched, the Daily Log or context record must reflect the change.
 */
export type BrainMode =
  | 'personal'         // TEAS, nursing applications, health, gym
  | 'client-operator'  // Meta ads, CRM, client communication
  | 'study'            // TEAS prep, nursing coursework, certification
  | 'creative'         // Stranded brand, content editing, AE/Blender
  | 'balanced';        // mixed day — no single dominant lane

// ─── Signal classification ─────────────────────────────────────────────────────

/**
 * Source-specific confidence tier assigned at scan time, not assumed.
 *
 * high    — structured data, verified source, clear condition
 * medium  — partial data, inferred condition, or mixed sources
 * low     — subjective source, missing fields, or ambiguous condition
 * unknown — source could not be evaluated; requires context question
 */
export type SignalConfidenceTier = 'high' | 'medium' | 'low' | 'unknown';

// ─── Routing ───────────────────────────────────────────────────────────────────

/**
 * Where a resolved signal should land.
 * 'calendar-item' is defined here for future use but must not be wired in 3A.
 */
export type SignalDestination =
  | 'task'
  | 'knowledge-rule'
  | 'knowledge-fact'
  | 'knowledge-decision'
  | 'knowledge-preference'
  | 'knowledge-playbook'
  | 'client-field'
  | 'ads-insight'
  | 'crm-follow-up'
  | 'reviewed'
  | 'rejected'
  | 'calendar-item'; // deferred — do not wire Calendar writes in 3A

/**
 * Who owns the next step in the decision lifecycle.
 * 'agent' is defined here for future architecture but not active in 3A.
 */
export type DelegationOwner =
  | 'roland'   // Roland decides and acts
  | 'ai'       // AI can act with Roland's approval
  | 'system'   // system writes automatically after approval
  | 'agent';   // future autonomous agent — not active in 3A

// ─── Knowledge sub-types ───────────────────────────────────────────────────────

/**
 * Internal sub-type for knowledge entries — useful for Jarvis reasoning and
 * destination routing. Does not require visible UI changes to the Knowledge page.
 */
export type KnowledgeSubType =
  | 'rule'       // a constraint or operating principle
  | 'fact'       // a verified fact about a client, campaign, or context
  | 'decision'   // a logged choice Roland made and why
  | 'preference' // a style, tone, or workflow preference
  | 'playbook';  // a repeatable process or checklist

// ─── Canonical BrainSignal shape ───────────────────────────────────────────────

/**
 * The canonical contract for a brain kernel signal.
 *
 * Lifecycle:
 *   Raw stores → scan → BrainSignal → classification → destination proposal
 *   → user decision → approved write → resolveSignal() → ledger → suppression
 *
 * Every signal must have either a suggestedDestination or a nextQuestion.
 * A signal with neither is a product defect.
 *
 * resolutionState is read from the ledger at scan time — never written during scan.
 */
export interface BrainSignal {
  // Identity
  signalFingerprint: string;     // {sourceType}:{sourceId}:{conditionKey}
  sourceType: string;            // 'client' | 'task' | 'teas' | 'knowledge' | etc.
  sourceId: string;              // ID of the originating record
  sourceSnapshotHash: string;    // djb2 hash of condition-relevant source fields

  // Classification
  system: string;                // 'clients' | 'tasks' | 'teas' | 'knowledge' | etc.
  category: string;              // human-readable category label
  confidenceTier: SignalConfidenceTier;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'informational';

  // Content
  reason: string;                // why this signal was generated (internal)
  humanReadableSummary: string;  // what to show Roland
  evidence?: string[];           // source excerpts or data points that triggered it

  // Routing
  suggestedDestinations: SignalDestination[];
  availableDecisions: Array<'apply' | 'reject' | 'review' | 'snooze' | 'ask-question'>;
  delegationOwner: DelegationOwner;
  nextQuestion?: string;         // clarifying question when context is missing

  // Resolution state — populated from ledger at scan time, never written during scan
  resolutionState?: {
    status: string;              // mirrors ResolutionStatus from signalLedger.ts
    resolvedAt: string;
    suppressUntil?: string;
  };
}
