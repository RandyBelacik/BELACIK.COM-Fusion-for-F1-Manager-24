"use client";

import { useEffect } from "react";

const still = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The names at the head of the pages. */
const TITLE = ":is(.stage-title, .person-name)";
const plainText = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The name that was pressed becomes the title of the page it opens: it flies from its place in the table, the menu or a picture to the
 * head of the page. Only when both say the same; nothing waits for it, and a page that takes longer than three seconds opens without.
 */
export function Flight() {
  useEffect(() => {
    let end = () => {};
    const press = (e: MouseEvent) => {
      if (e.defaultPrevented && !(e.target as Element).closest?.("a") || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || still()) return;
      const link = (e.target as Element).closest?.("a[href^='/']");
      if (!link || link.closest(TITLE)) return;
      end();
      // Every text of the link and where it stands: a row may hold a number and a badge beside the name.
      const from = new Map<string, DOMRect>();
      for (const el of [link, ...link.querySelectorAll("*")]) { const [t, r] = [plainText(el), el.getBoundingClientRect()]; if (t && r.width > 4) from.set(t, r); }
      const old = document.querySelector(TITLE);
      const look = new MutationObserver(() => {
        const title = document.querySelector<HTMLElement>(TITLE);
        if (!title || title === old) return;
        end();
        const start = from.get(plainText(title));
        if (start) fly(title, start);
      });
      const late = setTimeout(() => end(), 3000);
      end = () => { look.disconnect(); clearTimeout(late); end = () => {}; };
      look.observe(document.body, { childList: true, subtree: true });
    };
    document.addEventListener("click", press, true);
    return () => { document.removeEventListener("click", press, true); end(); };
  }, []);
  return null;
}

function fly(title: HTMLElement, a: DOMRect) {
  // Where the title comes to rest: its own opening animation is on its way already and would be measured with it.
  const parts = [...title.children] as HTMLElement[];
  for (const x of parts) x.style.animation = "none";
  const rects = parts.map((x) => x.getBoundingClientRect());
  const [left, top, right, bottom] = [Math.min(...rects.map((r) => r.left)), Math.min(...rects.map((r) => r.top)), Math.max(...rects.map((r) => r.right)), Math.max(...rects.map((r) => r.bottom))];
  if (!parts.length || top < 0 || top > innerHeight || right - left < 10) { for (const x of parts) x.style.animation = ""; return; }
  const ghost = document.createElement("span");
  ghost.setAttribute("aria-hidden", "true");
  ghost.className = "flight";
  Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
  parts.forEach((x, i) => {
    const [s, r, copy] = [getComputedStyle(x), rects[i], document.createElement("span")];
    copy.textContent = x.textContent;
    Object.assign(copy.style, { position: "absolute", left: `${r.left - left}px`, top: `${r.top - top}px`, width: `${r.width + 2}px`, font: s.font, fontStretch: s.fontStretch, letterSpacing: s.letterSpacing, lineHeight: s.lineHeight, color: s.color });
    ghost.append(copy);
  });
  (title.closest("[data-shell]") ?? document.body).append(ghost);
  title.style.visibility = "hidden";
  const k = Math.max(0.05, a.width / (right - left));
  const run = ghost.animate(
    [{ transform: `translate(${a.left - left}px, ${a.top + a.height / 2 - top - ((bottom - top) * k) / 2}px) scale(${k})`, opacity: 0.85 }, { transform: "none", opacity: 1 }],
    { duration: 620, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" },
  );
  const land = () => { title.style.visibility = ""; ghost.remove(); };
  run.onfinish = land;
  run.oncancel = land;
}
