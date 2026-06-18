/**
 * Global z-index layering tokens — Phase 3.12G.
 *
 * Deliberate stacking hierarchy so no overlay wins by DOM-order luck:
 *
 *   content (base)
 *     < floating decorations (Jarvis orb, floating mic)
 *     < nav backdrop / drawer panels
 *     < bottom sheets / detail panels (Brain Room node sheet)
 *     < true modals (BrainUpdateModal, Import Preview, shared Modal, …)
 *
 * Apply via inline style={{ zIndex: Z.modal }} so the value is explicit and
 * never depends on Tailwind class generation or render order.
 */

export const Z = {
  /** Normal page flow — never set explicitly, listed for documentation. */
  content: 0,
  /** Decorative floating layer: Jarvis orb, floating mic. Below all panels and modals. */
  floating: 25,
  /** Map overlays inside Brain Room (local decoration above page chrome). */
  mapOverlay: 20,
  /** Side panels / nav drawer backdrop (AppShell mobile backdrop sits at 30). */
  panelBackdrop: 30,
  /** Side panels / nav drawer (AppShell mobile drawer sits at 40). */
  panel: 40,
  /** Bottom-sheet backdrop (Brain Room node detail). */
  sheetBackdrop: 44,
  /** Bottom sheets / detail panels — below true modals. */
  sheet: 45,
  /** True modals: backdrop + content wrapper. Highest interactive layer. */
  modal: 60,
} as const;

// Legacy modals (QuickAdd, ExpertCheck, SaveToKnowledge, KnowledgeImprove,
// GenerateKnowledge, UpdateMetrics, ClientDetail) still use Tailwind z-50.
// That keeps them inside the modal band — above sheets (45), panels (40) and
// the floating orb (25) — while BrainUpdateModal, DataControls Import Preview
// and the shared Modal sit at Z.modal (60) so they always win the screen.

export type ZLayer = keyof typeof Z;
