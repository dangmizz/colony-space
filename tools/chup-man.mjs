// Chụp giữa trận từng màn để soát bằng mắt: node tools/chup-man.mjs <thư mục ra> [màn,...] [hero,hero] (cần preview ở cổng 4173, chạy lúc máy rảnh)
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, sleep } from './trinh-duyet.mjs';
const out = process.argv[2], levels = (process.argv[3] || Array.from({ length: 16 }, (_, i) => i + 5).join()).split(',').map(Number), team = (process.argv[4] || '').split(',').filter(Boolean), S = '__db84.screen.scene';
mkdirSync(out, { recursive: true }); const half = Math.ceil(levels.length / 2);
await Promise.all([levels.slice(0, half), levels.slice(half)].map(async (list, k) => {
  if (!list.length) return;
  const b = await open(9551 + k, { scale: 1.5 }), shot = async n => { const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(`${out}/${n}.jpg`, Buffer.from(r.result.data, 'base64')); };
  try {
    await b.go('http://localhost:4173/'); await b.ev("__db84.startBattle('level1',false)");
    await b.ev(`(()=>{const s=${S};for(let i=1;i<21;i++)s.meta.levels['level'+i]={stars:3,bestLives:20,wins:1,diff:1};${team.length ? `s.meta.team=${JSON.stringify(team)};` : ''}s.markSeen('x')})()`);
    for (const n of list) {
      await b.ev(`__db84.startBattle('level${n}',false)`);
      await b.ev(`(()=>{const s=${S},w=s.world,L=s.ctx.level,ty=w.kit??L.towers;s.overlay.close();s.intro=false;s.paused=false;w.gold=1e6;
        s.ctx.slots.forEach((_,i)=>{if(i%4===3)return;s.cmd({c:'unlock',slot:i});s.cmd({c:'build',slot:i,type:ty[i%ty.length]});for(let q=0;q<(i%3)+1;q++)s.cmd({c:'upgrade',slot:i,form:i%2?'a':'b'})});
        w.wave.started=Math.min(L.waves.length-2,8);s.cmd({c:'callWave'});for(let i=0;i<520;i++){w.lives=20;w.gold=900;if(s.overlay.active)s.overlay.close();s.paused=false;s.freeze=0;s.update(33);if(i===200)s.cmd({c:'callWave'})}
        for(const h of w.heroes){const e=w.enemies[0];if(e)s.cmd({c:'ult',hero:h.id,x:e.x,y:e.y})}for(let i=0;i<8;i++)s.update(33);s.sel={k:'none'};s.paused=true;s.pendingCards.length=0;if(s.overlay.active)s.overlay.close()})()`);
      await sleep(450); await shot('man' + n);
    }
    if (b.errs.length) console.log('LỖI trong trang:', [...new Set(b.errs)].slice(0, 5));
  } finally { await b.close(); }
}));
