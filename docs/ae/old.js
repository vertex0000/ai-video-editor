// After Effects 2024 shows panels in a browser from 2021. This fills in what the editor's code uses and that browser lacks.
/* eslint-disable no-extend-native */
(() => {
  const add = (on, name, value) => { if (!(name in on)) Object.defineProperty(on, name, { value, writable: true, configurable: true }); };
  function at(i) { const n = Math.trunc(i) || 0; return this[n < 0 ? this.length + n : n]; }
  add(Array.prototype, "at", at);
  add(String.prototype, "at", at);
  add(Object, "hasOwn", (o, k) => Object.prototype.hasOwnProperty.call(o, k));
  add(AbortSignal, "timeout", (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; });
  if (window.crypto) add(Crypto.prototype, "randomUUID", () => URL.createObjectURL(new Blob()).slice(-36)); // the address of a blob ends in one
  const C = CanvasRenderingContext2D.prototype;
  add(C, "roundRect", function (x, y, w, h, r = 0) {
    let q = Array.isArray(r) ? r : [r];
    q = q.length === 1 ? [q[0], q[0], q[0], q[0]] : q.length === 2 ? [q[0], q[1], q[0], q[1]] : q;
    const k = Math.min(1, w / Math.max(1e-9, q[0] + q[1], q[2] + q[3]), h / Math.max(1e-9, q[0] + q[3], q[1] + q[2])), [a, b, c, d] = q.map((v) => Math.max(0, v * k));
    this.moveTo(x + a, y);
    this.arcTo(x + w, y, x + w, y + h, b);
    this.arcTo(x + w, y + h, x, y + h, c);
    this.arcTo(x, y + h, x, y, d);
    this.arcTo(x, y, x + w, y, a);
    this.closePath();
  });
  // color-mix() came in 2023; the editor only uses it for the ends of a gradient
  const stop = CanvasGradient.prototype.addColorStop, hex = (c) => (c === "white" ? "#ffffff" : c === "black" ? "#000000" : c);
  CanvasGradient.prototype.addColorStop = function (p, css) {
    const m = /^color-mix\(in srgb, (\S+) (\d+)%, (\S+)\)$/.exec(css);
    if (m) css = `rgb(${[1, 3, 5].map((i) => Math.round((parseInt(hex(m[1]).slice(i, i + 2), 16) * m[2] + parseInt(hex(m[3]).slice(i, i + 2), 16) * (100 - m[2])) / 100)).join(",")})`;
    return stop.call(this, p, css);
  };
})();
