/**
 * main.ts — runs the Manual on its own page: the "Manual" tab of the
 * Proofing and testing suite, and the standalone Manual file on the front page.
 *
 * Plain-language summary:
 *   Starts the game's own Manual code (src/game/manual-view.ts) on this page,
 *   as a page rather than a pop-up window: there is nothing to open or close,
 *   so the Manual button and Close button are left out. Search, section tabs,
 *   Expand/Collapse and the live pictures all work exactly as in the game.
 */

import { ManualView } from "../game/manual-view.ts";

new ManualView(document, { embedded: true });
