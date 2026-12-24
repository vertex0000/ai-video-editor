// A drawn picture for previews, so that nothing has to be downloaded.
/** The picture behind every preview of a look: hills and a lake with a moon, or the same place with the evening sun. It is never part of a video. */
export function place(night, W, H) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), shore = H * 0.7, x = W * 0.34, y = H * (night ? 0.24 : 0.5), r = W * 0.13;
  c.width = W;
  c.height = H;
  const wash = (from, to, ...stops) => { const f = g.createLinearGradient(0, from, 0, to); stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s)); return f; };
  g.fillStyle = night ? wash(0, shore, "#0b1233", "#253a78", "#6a6fb0") : wash(0, shore, "#5b3f8c", "#e0685f", "#ffc37a");
  g.fillRect(0, 0, W, H);
  if (night) for (let i = 0; i < 70; i++) { // the same stars every time
    g.fillStyle = `rgba(255,255,255,${0.25 + ((i * 37) % 60) / 100})`;
    g.fillRect((i * 97.3) % W, (i * 61.7) % (shore * 0.75), i % 7 ? 1.4 : 2.4, i % 7 ? 1.4 : 2.4);
  }
  const halo = g.createRadialGradient(x, y, r * 0.6, x, y, r * 3.4);
  halo.addColorStop(0, night ? "rgba(214,224,255,0.5)" : "rgba(255,236,170,0.75)");
  halo.addColorStop(1, night ? "rgba(214,224,255,0)" : "rgba(255,236,170,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  g.fillStyle = night ? "#f3f1e4" : "#fff0b8";
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  if (night) {
    g.fillStyle = "rgba(160,165,190,0.45)";
    for (const [a, b, s] of [[-0.35, -0.2, 0.22], [0.3, 0.25, 0.28], [0.1, -0.5, 0.13], [-0.25, 0.45, 0.15]]) { g.beginPath(); g.arc(x + a * r, y + b * r, s * r, 0, 7); g.fill(); }
  }
  const hills = (color, base, high, step) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, shore);
    for (let i = 0; i <= W; i += 3) g.lineTo(i, H * base - H * high * (0.6 * Math.sin(i / step + base * 40) + 0.4 * Math.sin(i / (step * 0.43) + base * 90)));
    g.lineTo(W, shore);
    g.fill();
  };
  hills(night ? "#2b3768" : "#a04a68", 0.6, 0.05, 46);
  hills(night ? "#161f45" : "#5f2f56", 0.66, 0.035, 30);
  g.fillStyle = night ? wash(shore, H, "#33457f", "#0a1030") : wash(shore, H, "#e58a66", "#4b2f63");
  g.fillRect(0, shore, W, H - shore);
  g.fillStyle = night ? "rgba(235,238,255,0.5)" : "rgba(255,238,180,0.6)";
  for (let i = 0; i < 12; i++) { const w = r * (1.7 - i * 0.09) * (0.6 + ((i * 53) % 40) / 100); g.fillRect(x - w / 2 + Math.sin(i * 2.3) * 5, shore + 6 + i * 11, w, 2.4); }
  return c;
}
