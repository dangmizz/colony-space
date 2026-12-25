// Trang soát hình: mọi món trong danh mục, lấy qua Art (đúng đường game dùng).
// Mở bằng `npm run dev` rồi vào /preview-art.html. Không nằm trong bản cài của game.

import { Application, Container, Graphics, Text } from 'pixi.js';
import { makeCtx } from '../core/data';
import { Art } from './registry';
import type { ActorArt, FxArt, MapArt, TowerArt } from './types';
import { P } from './palette';

const label = (s: string, size = 13, color = 0xb6c2d1) => {
  const t = new Text({ text: s, style: { fontFamily: 'system-ui, sans-serif', fontSize: size, fill: color, fontWeight: '600' } });
  t.resolution = 2; t.anchor.set(0.5, 0);
  return t;
};

async function boot() {
  const app = new Application();
  await app.init({ background: P.ink, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio || 1, 2), resizeTo: window });
  document.getElementById('app')!.appendChild(app.canvas);
  const stage = new Container();
  app.stage.addChild(stage);
  const W = 1600, H = 1000;

  const maps: MapArt[] = [];
  ['level1', 'level2'].forEach((id, i) => {
    const ctx = makeCtx(id);
    const m = Art.map(ctx.level.map, { width: 800, height: 450, paths: ctx.paths, roadWidth: ctx.level.roadWidth, slots: ctx.slots, slotAlt: ctx.slotAlt });
    const holder = new Container();
    const mask = new Graphics().rect(0, 0, 800, 450).fill(0xffffff);
    holder.addChild(m.root, m.over, mask);
    holder.mask = mask;
    holder.scale.set(0.95);
    holder.position.set(10 + i * 790, 10);
    stage.addChild(holder);
    const t = label(ctx.level.name, 15, 0xffffff); t.position.set(10 + i * 790 + 380, 440); stage.addChild(t);
    maps.push(m);
  });

  const towers: TowerArt[] = [];
  ['machinegun', 'cannon', 'barrack', 'frozen'].forEach((type, i) => {
    [1, 2].forEach((lvl, j) => {
      const t = Art.tower(type, lvl);
      t.root.scale.set(2);
      t.root.position.set(70 + i * 200 + j * 95, 600);
      stage.addChild(t.root);
      towers.push(t);
      const l = label(`${type} ${lvl}`); l.position.set(t.root.x, 620); stage.addChild(l);
    });
  });

  const actors: ActorArt[] = [];
  ['hero.an', 'hero.vy', 'soldier', 'para', 'enemy.bogi', 'enemy.chuotmay', 'enemy.xeui'].forEach((id, i) => {
    for (let j = 0; j < 3; j++) {
      const a = Art.actor(id);
      a.root.scale.set(2.2);
      a.root.position.set(60 + i * 190 + j * 55, 790);
      a.moving = j === 1;
      if (j === 2) a.setCold(true);
      stage.addChild(a.root);
      actors.push(a);
    }
    const l = label(`${id}  đứng · đi · lạnh`); l.position.set(60 + i * 190 + 55, 810); stage.addChild(l);
  });

  const icons = ['gold', 'lives', 'star', 'star.empty', 'drop', 'wave', 'lock', 'upgrade', 'sell', 'rally', 'pause', 'check', 'skip'] as const;
  icons.forEach((id, i) => { const ic = Art.icon(id, 34); ic.position.set(40 + i * 50, 880); stage.addChild(ic); });
  ['hero.an', 'hero.vy', 'enemy.bogi', 'enemy.chuotmay', 'enemy.xeui'].forEach((id, i) => {
    const p = Art.portrait(id, 52); p.position.set(720 + i * 70, 880); stage.addChild(p);
  });
  ['machinegun', 'cannon', 'barrack', 'frozen'].forEach((t, i) => { const ic = Art.towerIcon(t, 44); ic.position.set(1100 + i * 60, 880); stage.addChild(ic); });

  const deaths: FxArt[] = [];
  let deathT = 0;

  const fit = () => { const k = Math.min(innerWidth / W, innerHeight / H); stage.scale.set(k); };
  fit(); addEventListener('resize', fit);
  let attackT = 0, clock = 0;
  app.ticker.add(tk => {
    const dt = Math.min(0.05, tk.deltaMS / 1000);
    clock += dt;
    maps.forEach(m => m.update(dt));
    maps[1].setBarge?.(Math.floor(clock / 4) % 2);
    towers.forEach((t, i) => { t.aim = Math.sin(clock * 0.7 + i) * 2; if (Math.random() < 0.04) t.fire(); t.update(dt); });
    attackT -= dt;
    if (attackT <= 0) { attackT = 1; actors.forEach((a, i) => { if (i % 3 === 0) { a.attack(); a.hit(); } }); }
    actors.forEach(a => a.update(dt));
    deathT -= dt;
    if (deathT <= 0) {
      deathT = 1.6;
      ['enemy.bogi', 'enemy.chuotmay', 'enemy.xeui'].forEach((id, i) => {
        const fx = Art.death(id); fx.root.scale.set(2); fx.root.position.set(1450 + (i - 1) * 50, 960); stage.addChild(fx.root);
        deaths.push(fx);
      });
    }
    for (let i = deaths.length - 1; i >= 0; i--) if (!deaths[i].update(dt)) { deaths[i].root.destroy({ children: true }); deaths.splice(i, 1); }
  });
}

boot();
