/**
 * main.ts — switches tabs in the Proofing and testing suite (dist/proof-suite.html).
 *
 * Plain-language summary:
 *   The suite holds several developer tools, one per tab (the build in
 *   scripts/build.mjs puts them in). This file:
 *     1. opens the tab named in the web address (for example
 *        proof-suite.html#audio-bench), or the first tab,
 *     2. starts a tool only the first time its tab is opened: each tool is a
 *        whole page held, unstarted, in its frame's data-srcdoc, and is
 *        started by copying it into srcdoc. Tools you never open never run,
 *     3. when you leave a tool's tab, sends it the message "suite-tab-hidden"
 *        (the Audio bench turns its sound off on it). A hidden tool also
 *        stops moving, because browsers pause drawing in hidden frames,
 *     4. keeps the web address in step with the open tab, so a link or a
 *        page reload opens the same tab. Left/Right arrow keys move between
 *        tabs when one is focused.
 *   Nothing here connects to the internet.
 */

/** The tab buttons, in the order shown. */
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-tab]"));
if (tabs.length === 0) throw new Error("The suite has no tabs: the build did not fill SUITE_TABS");

/** The part of the page that belongs to a tab. */
const panelFor = (tab: HTMLButtonElement) => document.getElementById(`panel-${tab.dataset.tab}`) as HTMLElement;
/** The open tab, or null before the first one opens. */
let current: HTMLButtonElement | null = null;

/**
 * Open a tab: hide the old one and tell its tool, show the new one, and start its tool if this is the first
 * time.
 */
function openTab(tab: HTMLButtonElement): void {
  if (tab === current) return;
  if (current) {
    panelFor(current).hidden = true;
    current.setAttribute("aria-selected", "false");
    current.tabIndex = -1;
    panelFor(current).querySelector("iframe")?.contentWindow?.postMessage("suite-tab-hidden", "*");
  }
  current = tab;
  tab.setAttribute("aria-selected", "true");
  tab.tabIndex = 0;
  const panel = panelFor(tab);
  panel.hidden = false;
  // First visit: start the tool by handing its page to the frame.
  const frame = panel.querySelector("iframe");
  if (frame && !frame.srcdoc && frame.dataset.srcdoc) {
    frame.srcdoc = frame.dataset.srcdoc;
    delete frame.dataset.srcdoc;
  }
  // Keep the web address in step with the tab.
  if (location.hash !== `#${tab.dataset.tab}`) history.replaceState(null, "", `#${tab.dataset.tab}`);
}

for (const [i, tab] of tabs.entries()) {
  tab.setAttribute("aria-selected", "false");
  tab.tabIndex = -1;
  tab.addEventListener("click", () => openTab(tab));
  tab.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    openTab(next);
    next.focus();
  });
}

/** The tab named in the web address, if any. */
const fromAddress = () => tabs.find((t) => `#${t.dataset.tab}` === location.hash);
addEventListener("hashchange", () => openTab(fromAddress() ?? tabs[0]));
openTab(fromAddress() ?? tabs[0]);
