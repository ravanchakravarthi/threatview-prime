
(() => {
  "use strict";

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (document.getElementById("tv-matrix-canvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "tv-matrix-canvas";

  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    pointerEvents: "none",
    zIndex: "0",
    opacity: "0.48"
  });

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  document.body.prepend(canvas);

  let width = 0;
  let height = 0;
  let drops = [];

  const size = 16;
  const chars =
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZアイウエオカキクケコサシスセソ";

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drops = Array.from(
      { length: Math.ceil(width / size) },
      () => Math.random() * -50
    );
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.font = size + "px monospace";

    drops.forEach((drop, i) => {
      const char = chars[Math.floor(Math.random() * chars.length)];

      const x = i * size;
      const y = drop * size;

      ctx.fillStyle = "rgba(53, 230, 139, 0.85)";
      ctx.fillText(char, x, y);

      drops[i] += 0.38;

      if (y > height && Math.random() > 0.98) {
        drops[i] = 0;
      }
    });

    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      resize();
    }
  });

  resize();
  draw();
})();
