// lib/signalSnapshot.ts — canonical source-state identity for signal conditions.
// Pure functions only. One fingerprint → one canonical snapshot → one hash,
// regardless of which scanner (Brain Update or Learning Loop) computes it.
import { hashState } from './signalLedger';

/**
 * Canonical snapshot hash for single-field signal conditions.
 * Shape matches scanBrain()'s historical hash inputs ({ currentValue, fieldName })
 * exactly — hashState's stable stringify sorts keys, so this is byte-identical to
 * every hash scanBrain has ever produced. All existing 3A/3B ledger entries remain
 * valid by construction.
 */
export function canonicalFieldSnapshotHash(
  fieldName: string,
  currentValue: string | null | undefined,
): string {
  return hashState({ currentValue: currentValue ?? '', fieldName });
}

/**
 * Canonical state string for the knowledge needs-review condition.
 * Single template for both scanners — Brain Update uses this as the proposal's
 * currentValue; Learning Loop uses it to compute the canonical sourceSnapshotHash.
 * A title edit alone does not change this string, so a reviewed signal is not
 * resurfaced by a title rename.
 */
export function knowledgeReviewStateString(item: {
  confidence?: string;
  verifiedStatus?: string;
  lastReviewed?: string | null;
}): string {
  return `Confidence: ${item.confidence} | Status: ${item.verifiedStatus} | Reviewed: ${item.lastReviewed ?? 'never'}`;
}
