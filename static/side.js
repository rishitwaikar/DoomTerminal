// Left column: the market picker, Settings, DoomBot, the tabs and the scan controls move into a column that slides away when
// the mouse leaves it and comes back from the left edge (or the ☰ button). Every element keeps its id and its click handler.
(function () {
  "use strict";
  const nav = document.querySelector("nav.tabs"), top = document.querySelector("header.top"), main = document.querySelector("main");
  if (!nav || !top || !document.body.prepend) return;
  const side = document.createElement("aside"); side.id = "side"; side.className = "open"; side.setAttribute("aria-label", "Menu");
  const head = document.createElement("div"); head.className = "side-head";
  const sel = document.querySelector("#marketSel"), gear = nav.querySelector("button.gear"), bot = document.querySelector("#btnBot");
  if (sel) { sel.removeAttribute("style"); head.appendChild(sel); }
  if (gear) { gear.classList.remove("right"); head.appendChild(gear); }
  if (bot) { bot.removeAttribute("style"); bot.className = ""; head.appendChild(bot); }
  side.append(head, nav, top);
  const hot = document.createElement("button"); hot.id = "sideHot"; hot.type = "button"; hot.textContent = "☰"; hot.title = "Menu"; hot.setAttribute("aria-label", "Open the menu");
  document.body.prepend(side, hot);
  document.body.classList.add("has-side");
  let t;
  const busy = () => side.contains(document.activeElement) && document.activeElement.matches("select, input, textarea");       // an open dropdown counts as inside the column
  const show = () => { clearTimeout(t); side.classList.add("open"); hot.setAttribute("aria-expanded", "true"); };
  const hide = () => { clearTimeout(t); t = setTimeout(() => { if (!busy()) { side.classList.remove("open"); hot.setAttribute("aria-expanded", "false"); } }, 250); };
  hot.onmouseenter = hot.onclick = hot.onfocus = show;
  side.onmouseenter = show; side.onmouseleave = hide;
  side.addEventListener("focusin", show);                              // keyboard: tabbing into the column opens it
  side.addEventListener("focusout", () => { if (!side.matches(":hover")) hide(); });
  if (main) main.addEventListener("mouseenter", hide);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && side.classList.contains("open")) { if (side.contains(document.activeElement)) document.activeElement.blur(); hide(); } });
  // Filters: the Screens tab's screen chips, filter boxes, match count and export buttons fold away under one "Filters" arrow,
  // which sits on the page and under the Screens tab in the column. Remembered.
  const scr = document.querySelector("#tab-screens"), first = document.querySelector("#presets");
  if (scr && first && first.before) {
    const KEY = "ui.filters", sub = document.createElement("button"), arrow = document.createElement("button");
    sub.type = arrow.type = "button"; sub.id = "sideFilters"; arrow.className = "filt-arrow"; sub.title = arrow.title = "Show or hide the screens, filters, match count and export buttons";
    const set = (on, save) => {
      document.body.classList.toggle("filt-off", !on); sub.textContent = arrow.textContent = (on ? "▾" : "▸") + " Filters";
      sub.setAttribute("aria-expanded", on); arrow.setAttribute("aria-expanded", on);
      if (save) try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {}
    };
    sub.onclick = arrow.onclick = () => set(document.body.classList.contains("filt-off"), true);
    first.before(arrow);
    const place = () => { const b = nav.querySelector('button.active[data-tab="screens"]'); if (b) { if (b.nextSibling !== sub) b.after(sub); } else sub.remove(); };
    let open = false; try { open = localStorage.getItem(KEY) === "1"; } catch (e) {}
    set(open); place();
    if (window.MutationObserver) new MutationObserver(place).observe(nav, {attributes: true, subtree: true, attributeFilter: ["class"]});
  }
  setTimeout(() => { if (!side.matches(":hover")) hide(); }, 1800);     // shown once on load so it can be found, then out of the way
})();
