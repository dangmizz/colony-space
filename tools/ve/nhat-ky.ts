// Chọn chỗ giấu mảnh nhật ký: xa đường, ô tháp, hero, cơ chế và các góc có nút bấm. npx tsx tools/ve/nhat-ky.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeCtx } from '../../src/core/data';
const f = fileURLToPath(new URL('../../src/data/diary.json', import.meta.url)), d = JSON.parse(readFileSync(f, 'utf8'));
d.pages.forEach((p: any, i: number) => {
  if (i < 4) return; // màn 1–4 đã chốt
  const ctx = makeCtx(p.level), L = ctx.level, W = L.world, out: { x: number; y: number; r: number }[] = [];
  const pts = [...ctx.slots, ...ctx.slotAlt.filter(a => !!a), ...ctx.heroStarts, ...(L.lamps ?? []), ...(L.gates?.at ?? []), L.turbine, L.crane, L.alley].filter(q => !!q) as { x: number; y: number }[];
  for (let x = 90; x <= W.width - 90; x += 6) for (let y = 84; y <= W.height - 84; y += 6) {
    if (y > 296 && (x < 340 || x > 610) || y < 116 && (x < 300 || x > 560)) continue; // dưới nút bấm
    const road = Math.min(...ctx.paths.map(q => q.nearest(x, y).dist)) - 8, R = L.rail, rail = R ? Math.abs((x - R.from[0]) * (R.to[1] - R.from[1]) - (y - R.from[1]) * (R.to[0] - R.from[0])) / Math.hypot(R.to[0] - R.from[0], R.to[1] - R.from[1]) - R.half : 99;
    out.push({ x, y, r: Math.min(road, rail, ...pts.map(q => Math.hypot(q.x - x, (q.y - 12) - y) - 12)) });
  }
  out.sort((a, b) => b.r - a.r); const ok = out.filter(o => o.r >= Math.min(34, out[0].r * 0.85)), c = ok[(i * 37 + 11) % ok.length]; p.at = [c.x, c.y]; console.log(p.level, p.at, Math.round(c.r));
});
writeFileSync(f, JSON.stringify(d, null, 1).replace(/\[\n\s+(\d+),\n\s+(\d+)\n\s+\]/g, '[$1, $2]') + '\n');
