// What happens at a cut: blends the last picture of one clip into the next clip.

export const TRANSITIONS = {
  zoom: "Zoom", whip: "Whip", flash: "Flash", fade: "Fade", slide: "Slide", circle: "Circle", glitch: "Glitch",
};

const next = document.createElement("canvas"), nextCtx = next.getContext("2d");
const thin = document.createElement("canvas"), thinCtx = thin.getContext("2d");
const ease = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);

/** ctx already shows the new clip; still is the old clip's last frame; p goes 0..1. */
export function drawTransition(ctx, type, still, p, W, H, color) {
  if (next.width !== W || next.height !== H) { next.width = W; next.height = H; }
  nextCtx.drawImage(ctx.canvas, 0, 0);
  const e = ease(p);
  const scaled = (img, k, a = 1) => {
    ctx.globalAlpha = a;
    ctx.drawImage(img, (W - W * k) / 2, (H - H * k) / 2, W * k, H * k);
  };
  ctx.save();
  if (type === "zoom") { // push into the old picture, land out of the new one
    const old = p < 0.4, img = old ? still : next, k = old ? 1 + (p / 0.4) ** 2 * 0.7 : 1 + 0.6 * (1 - (p - 0.4) / 0.6) ** 3;
    scaled(img, k);
    for (let i = 1; i <= 3; i++) scaled(img, k + (k - 1) * 0.12 * i, 0.3); // streaks towards the edges
  } else if (type === "whip" || type === "slide") {
    const [dx, dy] = type === "whip" ? [W, 0] : [0, H];
    ctx.drawImage(still, -dx * e, -dy * e);
    ctx.drawImage(next, dx * (1 - e), dy * (1 - e));
    if (type === "whip") { // squeeze sideways and stretch back: a cheap motion blur
      const w = Math.max(24, Math.round(W * (1 - 0.96 * Math.sin(Math.PI * p))));
      thin.width = w;
      thin.height = H;
      thinCtx.drawImage(ctx.canvas, 0, 0, w, H);
      ctx.drawImage(thin, 0, 0, W, H);
    }
  } else if (type === "flash") {
    if (p < 0.15) ctx.drawImage(still, 0, 0);
    ctx.globalAlpha = p < 0.15 ? p / 0.15 : (1 - (p - 0.15) / 0.85) ** 1.6;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
  } else if (type === "fade") {
    ctx.globalAlpha = 1 - e;
    ctx.drawImage(still, 0, 0);
  } else if (type === "circle") {
    ctx.drawImage(still, 0, 0);
    const r = Math.hypot(W, H) / 2 * e;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, r, 0, 7);
    ctx.save();
    ctx.clip();
    ctx.drawImage(next, 0, 0);
    ctx.restore();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.min(W, H) * 0.012 * (1 - p);
    ctx.stroke();
  } else if (type === "glitch") {
    const step = Math.floor(p * 9), rand = (n) => { const v = Math.sin((n + step * 31.7) * 127.1) * 43758.5; return v - Math.floor(v); };
    const img = rand(99) > p ? still : next, force = 1 - p;
    ctx.drawImage(img, 0, 0);
    for (let i = 0; i < 9; i++) {
      const y = Math.floor(rand(i) * H), h = Math.min(H - y, Math.ceil((0.02 + rand(i + 20) * 0.1) * H)), dx = (rand(i + 40) - 0.5) * W * 0.3 * force;
      ctx.drawImage(img, 0, y, W, h, dx, y, W, h);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.45 * force;
      ctx.fillStyle = i % 2 ? "#ff003c" : "#00e5ff";
      ctx.fillRect(dx, y, W, h * 0.5);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}
