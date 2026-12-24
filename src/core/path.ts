// Đường đi: polyline có bo góc, tra vị trí theo quãng đường ("bước").

export interface Vec { x: number; y: number }
export interface PathPoint { x: number; y: number; nx: number; ny: number; dx: number; dy: number }

export class Path {
  readonly pts: Vec[] = [];
  readonly cum: number[] = [];
  readonly length: number;

  constructor(control: [number, number][], radius: number) {
    const c = control.map(([x, y]) => ({ x, y }));
    this.pts.push(c[0]);
    for (let i = 1; i < c.length - 1; i++) {
      const a = c[i - 1], b = c[i], n = c[i + 1];
      const d1 = norm(b.x - a.x, b.y - a.y), d2 = norm(n.x - b.x, n.y - b.y);
      const r = Math.min(radius, d1.len / 2, d2.len / 2);
      const p1 = { x: b.x - d1.x * r, y: b.y - d1.y * r };
      const p2 = { x: b.x + d2.x * r, y: b.y + d2.y * r };
      // Cung bậc hai từ p1 qua góc b tới p2, chia 10 đoạn.
      const seg = 10;
      for (let k = 0; k <= seg; k++) {
        const t = k / seg, u = 1 - t;
        this.pts.push({
          x: u * u * p1.x + 2 * u * t * b.x + t * t * p2.x,
          y: u * u * p1.y + 2 * u * t * b.y + t * t * p2.y,
        });
      }
    }
    this.pts.push(c[c.length - 1]);
    let total = 0;
    this.cum.push(0);
    for (let i = 1; i < this.pts.length; i++) {
      total += Math.hypot(this.pts[i].x - this.pts[i - 1].x, this.pts[i].y - this.pts[i - 1].y);
      this.cum.push(total);
    }
    this.length = total;
  }

  at(dist: number): PathPoint {
    const d = Math.max(0, Math.min(this.length, dist));
    let lo = 0, hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= d) lo = mid; else hi = mid;
    }
    const a = this.pts[lo], b = this.pts[hi];
    const segLen = this.cum[hi] - this.cum[lo] || 1;
    const t = (d - this.cum[lo]) / segLen;
    const dir = norm(b.x - a.x, b.y - a.y);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: dir.x, dy: dir.y, nx: -dir.y, ny: dir.x };
  }

  /** Khoảng cách ngắn nhất từ điểm tới tim đường, và quãng đường tương ứng. */
  nearest(x: number, y: number): { dist: number; along: number } {
    let best = Infinity, along = 0;
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i];
      const vx = b.x - a.x, vy = b.y - a.y;
      const l2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / l2));
      const px = a.x + vx * t, py = a.y + vy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < best) { best = d; along = this.cum[i - 1] + Math.sqrt(l2) * t; }
    }
    return { dist: best, along };
  }
}

function norm(x: number, y: number) {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len, len };
}
