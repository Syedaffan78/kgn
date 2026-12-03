(() => {
  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas ? canvas.getContext("2d", { alpha: false, desynchronized: true }) : null;
  const story = document.getElementById("scroll-story");
  const panels = Array.from(document.querySelectorAll(".scene-panel"));
  const dots = Array.from(document.querySelectorAll(".scene-dot"));
  const navButtons = Array.from(document.querySelectorAll("[data-scene-target]"));
  const scrollHint = document.getElementById("scroll-hint");
  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");

  const TOTAL_FRAMES = 140;
  const FRAME_DIR = "/wp-content/themes/kgn/assets/frames/frame_";

  const SCENES = [
    { start: 0.0, end: 0.21 },  // 01: KGN Truck - Logistics & Intro
    { start: 0.21, end: 0.40 }, // 02: Buildings & Crane - Civil Construction
    { start: 0.40, end: 0.54 }, // 03: Domed Govt Building - Government Projects
    { start: 0.54, end: 0.68 }, // 04: Train - Railway Projects
    { start: 0.68, end: 0.84 }, // 05: Port & Cargo Ship - Import & Export
    { start: 0.84, end: 1.0 }   // 06: Bridge & City - Quality & Contact
  ];

  const frames = new Array(TOTAL_FRAMES);
  let targetProgress = 0;
  let currentFrameFloat = 0;
  let lastDrawnFrame = -1;
  let activeIndex = -1;
  let rafId = 0;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function frameUrl(index) {
    const num = String(index + 1).padStart(3, "0");
    return `${FRAME_DIR}${num}.jpg`;
  }

  function resizeCanvas() {
    if (!canvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      lastDrawnFrame = -1;
      drawFrame(Math.round(currentFrameFloat));
    }
  }

  function isReadyFrame(item) {
    if (!item) return false;
    if (typeof ImageBitmap !== "undefined" && item instanceof ImageBitmap) return true;
    return Boolean(item.complete && item.naturalWidth);
  }

  function drawFrame(index) {
    if (!ctx || !canvas) return;
    let src = frames[index];
    if (!isReadyFrame(src)) {
      for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
        if (isReadyFrame(frames[index - offset])) {
          src = frames[index - offset];
          break;
        }
        if (isReadyFrame(frames[index + offset])) {
          src = frames[index + offset];
          break;
        }
      }
    }
    if (!isReadyFrame(src)) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const iw = src.width || src.naturalWidth;
    const ih = src.height || src.naturalHeight;
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.5;

    ctx.drawImage(src, dx, dy, dw, dh);
    lastDrawnFrame = index;
  }

  async function loadFrame(index) {
    const url = frameUrl(index);
    if (typeof createImageBitmap === "function") {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const blob = await res.blob();
        frames[index] = await createImageBitmap(blob);
        if (index === 0 && lastDrawnFrame === -1) {
          drawFrame(0);
        }
        return;
      } catch (_) {}
    }
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    frames[index] = img;
    if (index === 0) {
      img.onload = () => drawFrame(0);
    }
  }

  function preloadFrames() {
    // Load first frame immediately, then decode remaining frames 4 at a time
    loadFrame(0);
    let nextIndex = 1;
    const WORKERS = 4;

    async function worker() {
      while (nextIndex < TOTAL_FRAMES) {
        const idx = nextIndex++;
        await loadFrame(idx);
      }
    }

    for (let w = 0; w < WORKERS; w++) {
      worker();
    }
  }

  function setActiveScene(index) {
    if (index === activeIndex) return;
    activeIndex = index;

    panels.forEach((panel, i) => {
      panel.classList.toggle("is-active", i === index);
    });
    dots.forEach((dot, i) => dot.classList.toggle("is-active", i === index));
    navButtons.forEach((btn) => {
      const target = Number(btn.getAttribute("data-scene-target"));
      btn.classList.toggle("is-active", target === index);
    });
  }

  function getScrollProgress() {
    if (!story) return 0;
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(1, story.offsetHeight - window.innerHeight);
    return Math.max(0, Math.min(1, scrollTop / maxScroll));
  }

  function tick() {
    const desiredFrame = targetProgress * (TOTAL_FRAMES - 1);
    const diff = desiredFrame - currentFrameFloat;
    if (Math.abs(diff) < 0.05 || prefersReducedMotion) {
      currentFrameFloat = desiredFrame;
      rafId = 0;
    } else {
      currentFrameFloat += diff * 0.25;
      rafId = requestAnimationFrame(tick);
    }

    const frameIndex = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(currentFrameFloat)));
    if (frameIndex !== lastDrawnFrame) {
      drawFrame(frameIndex);
    }
  }

  function syncFromScroll() {
    targetProgress = getScrollProgress();
    if (scrollHint) {
      scrollHint.classList.toggle("is-hidden", targetProgress > 0.04);
    }

    let matched = SCENES.length - 1;
    for (let i = 0; i < SCENES.length; i++) {
      const s = SCENES[i];
      if (targetProgress >= s.start && (targetProgress < s.end || i === SCENES.length - 1)) {
        matched = i;
        break;
      }
    }
    setActiveScene(matched);

    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function scrollToScene(index) {
    if (!story || index < 0 || index >= SCENES.length) return;
    const s = SCENES[index];
    const midProgress = index === 0 ? 0.02 : index === SCENES.length - 1 ? 0.96 : (s.start + s.end) * 0.5;
    const maxScroll = Math.max(1, story.offsetHeight - window.innerHeight);
    const targetY = story.offsetTop + maxScroll * midProgress;

    window.scrollTo({
      top: targetY,
      behavior: prefersReducedMotion ? "auto" : "smooth"
    });

    if (mobileDrawer) mobileDrawer.classList.remove("is-open");
  }

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-scene-target"));
      scrollToScene(idx);
    });
  });

  dots.forEach((dot, idx) => {
    dot.addEventListener("click", () => scrollToScene(idx));
  });

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener("click", () => {
      mobileDrawer.classList.toggle("is-open");
    });
  }

  window.addEventListener("resize", resizeCanvas, { passive: true });
  window.addEventListener("scroll", syncFromScroll, { passive: true });

  resizeCanvas();
  preloadFrames();
  syncFromScroll();
})();
