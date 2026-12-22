// ======================================================
// window-ui.js
// Floating satellite window drag/minimize behavior.
// Vertical-only drag on narrow screens (full-width).
// ======================================================

import {
  loadPersistedWinPos,
  saveWinPos,
  loadPersistedWinMin,
  saveWinMin
} from "./state.js";

const win            = document.getElementById("sat-window");
const winHeader      = document.getElementById("win-header");
const winMinimizeBtn = document.getElementById("win-minimize");

let minimized = false;
let initialized = false;
let dragging = false;
let dragStartY = 0;
let winStartY  = 0;

const isMobile = () => window.innerWidth <= 600;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function applyDesktopPos(x, y) {
  const maxX = window.innerWidth  - win.offsetWidth;
  const maxY = window.innerHeight - win.offsetHeight;
  const cx = clamp(x, 0, Math.max(0, maxX));
  const cy = clamp(y, 0, Math.max(0, maxY));
  win.style.left = cx + "px";
  win.style.top  = cy + "px";
  win.style.right = "auto";
  win.style.bottom = "auto";
  win.style.width = "";
}

function applyMobilePos(top) {
  const minTop = 60; // keep header reachable below status bar / search
  const maxTop = window.innerHeight - 80; // leave a bit of window visible
  const t = clamp(top, minTop, Math.max(minTop, maxTop));
  win.style.left = "0";
  win.style.right = "0";
  win.style.top = t + "px";
  win.style.bottom = "auto";
  win.style.width = "100%";
}

function getCurrentTop() {
  const rect = win.getBoundingClientRect();
  return rect.top;
}

export function isWindowMinimized() {
  return minimized;
}

export function minimizeWindow() {
  minimized = true;
  win.classList.add("minimized");
  winMinimizeBtn.querySelector(".material-symbols-rounded").textContent = "open_in_full";
  winMinimizeBtn.title = "Expand";
  saveWinMin(true);
}

export function expandWindow() {
  minimized = false;
  win.classList.remove("minimized");
  winMinimizeBtn.querySelector(".material-symbols-rounded").textContent = "remove";
  winMinimizeBtn.title = "Minimize";
  saveWinMin(false);
}

export function initFloatingWindow() {
  if (initialized) return;
  initialized = true;

  winMinimizeBtn.addEventListener("click", () => {
    if (minimized) expandWindow(); else minimizeWindow();
  });

  winHeader.addEventListener("click", (e) => {
    const clickedTitle = e.target.id === "win-title" ||
      e.target.id === "win-title-text" ||
      e.target.id === "win-title-pill";
    if (minimized && (e.target === winHeader || clickedTitle)) expandWindow();
  });

  if (loadPersistedWinMin()) minimizeWindow();

  function startDrag(clientY) {
    dragging = true;
    dragStartY = clientY;
    winStartY = getCurrentTop();
    win.classList.add("dragging");
  }

  function moveDrag(clientY) {
    if (!dragging) return;
    const dy = clientY - dragStartY;
    if (isMobile()) {
      applyMobilePos(winStartY + dy);
    } else {
      // desktop still free-drags in both axes (handled by original logic below)
    }
  }

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    win.classList.remove("dragging");
    const rect = win.getBoundingClientRect();
    saveWinPos(rect.left, rect.top);
  }

  // Desktop mouse drag (full free)
  winHeader.addEventListener("mousedown", (e) => {
    if (e.target.closest(".icon-btn")) return;
    if (isMobile()) {
      startDrag(e.clientY);
      e.preventDefault();
      return;
    }
    // desktop
    dragging = true;
    dragStartY = e.clientY;
    const rect = win.getBoundingClientRect();
    winStartY = rect.top;
    const startX = e.clientX;
    const startLeft = rect.left;
    win.classList.add("dragging");
    e.preventDefault();

    const onMove = (ev) => {
      if (!dragging) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - dragStartY;
      applyDesktopPos(startLeft + dx, winStartY + dy);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      endDrag();
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });

  // Touch (vertical-only on mobile, free on desktop)
  winHeader.addEventListener("touchstart", (e) => {
    if (e.target.closest(".icon-btn")) return;
    const t = e.touches[0];
    if (isMobile()) {
      startDrag(t.clientY);
      e.preventDefault();
      return;
    }
    // desktop touch free drag
    dragging = true;
    dragStartY = t.clientY;
    const rect = win.getBoundingClientRect();
    winStartY = rect.top;
    const startX = t.clientX;
    const startLeft = rect.left;
    win.classList.add("dragging");
    e.preventDefault();

    const onMove = (ev) => {
      if (!dragging) return;
      const tt = ev.touches[0];
      const dx = tt.clientX - startX;
      const dy = tt.clientY - dragStartY;
      applyDesktopPos(startLeft + dx, winStartY + dy);
    };
    const onEnd = () => {
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      endDrag();
    };
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
  }, { passive: false });

  // Mobile-only continuous move/end (desktop handled in listeners above)
  document.addEventListener("touchmove", (e) => {
    if (!dragging || !isMobile()) return;
    const t = e.touches[0];
    applyMobilePos(winStartY + (t.clientY - dragStartY));
  }, { passive: true });

  document.addEventListener("touchend", () => {
    if (!dragging || !isMobile()) return;
    endDrag();
  });

  document.addEventListener("mousemove", (e) => {
    if (!dragging || !isMobile()) return;
    applyMobilePos(winStartY + (e.clientY - dragStartY));
  });

  document.addEventListener("mouseup", () => {
    if (!dragging || !isMobile()) return;
    endDrag();
  });

  function syncLayout() {
    const saved = loadPersistedWinPos();
    if (isMobile()) {
      // Restore last vertical position if available, else dock near bottom
      const defaultTop = window.innerHeight * 0.45;
      const top = saved ? saved.y : defaultTop;
      applyMobilePos(top);
    } else {
      if (saved) {
        applyDesktopPos(saved.x, saved.y);
      } else {
        const rect = win.getBoundingClientRect();
        applyDesktopPos(window.innerWidth - rect.width - 16, 16);
      }
    }
  }

  syncLayout();

  window.addEventListener("resize", () => {
    syncLayout();
  });

  window.addEventListener("orientationchange", () => {
    setTimeout(syncLayout, 120);
  });
}
