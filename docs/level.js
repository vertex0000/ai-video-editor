// An even voice: how loud the sound of a video has to play at each moment, measured by the desktop tool (polish.py).
// Also takes away the click at a cut, with a fade too short to hear.
const FADE = 0.012;

/** points: [[second in the original video, factor], ...] */
export function levelAt(points, t) {
  if (!points?.length) return 1;
  let lo = 0, hi = points.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (points[mid][0] <= t) lo = mid + 1; else hi = mid; }
  if (!lo) return points[0][1];
  if (lo === points.length) return points[lo - 1][1];
  const [a, x] = points[lo - 1], [b, y] = points[lo];
  return b > a ? x + (y - x) * ((t - a) / (b - a)) : y;
}

/** While playing. node: the GainNode of this video. left: seconds to a cut after which the sound jumps, else Infinity. */
export function follow(node, points, t, left) {
  const ending = left < 0.03;
  node.gain.setTargetAtTime(ending ? 0 : levelAt(points, t), node.context.currentTime, ending ? FADE / 2 : 0.03);
}
/** Just before a video starts to play at t: silent, then up. */
export function rise(node, points, t) {
  const now = node.context.currentTime;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(0, now);
  node.gain.setTargetAtTime(levelAt(points, t), now, FADE);
}
