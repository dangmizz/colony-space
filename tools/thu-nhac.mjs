// Thử nhạc nền trong bản đã build: chín bản giải nén được, chỗ lặp liền, đổi cảnh thì đổi đúng bản, không phát chồng.
// Cần `npm run preview` đang chạy. node tools/thu-nhac.mjs [url]
import { open, sleep } from './trinh-duyet.mjs';
const b = await open(9580); let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'đạt ' : 'HỎNG'}  ${m}`); if (!c) bad++; };
try {
  await b.go(process.argv[2] || 'http://localhost:4173/');
  await b.ev(`(()=>{ const a=__db84.audio; window.__phat=0; const s=AudioBufferSourceNode.prototype, st=s.start; s.start=function(...x){ if(this.loop) __phat++; return st.apply(this,x); }; a.unlock(); return 1 })()`);
  const now = () => b.ev(`__db84.audio.player.now?.name ?? null`);
  const til = async n => { for (let i = 0; i < 200; i++) { if (await now() === n) return true; await sleep(100); } return false; };
  const A = x => b.ev(`(()=>{const a=__db84.audio; ${x}; return 1})()`);
  ok(await til('menu'), 'màn mở máy phát nhạc chính');
  await A(`a.setMusic(false)`); ok(await til(null), 'tắt nhạc thì im');
  await A(`a.setMusic(true)`); ok(await til('menu'), 'bật lại thì có nhạc');
  await A(`__db84.toMap()`); ok(await til('bando'), 'bản đồ');
  await A(`__db84.startBattle('level1',false)`); ok(await til('muoi'), 'vào trận màn 1');
  for (const [i, n] of ['muoi', 'nam', 'cat', 'bang', 'ngap'].entries()) { await A(`a.setRegion(${i + 1})`); ok(await til(n), `vùng ${i + 1}: ${n}`); }
  await A(`a.setBoss(true)`); ok(await til('boss'), 'boss ra');
  await A(`a.setBoss(false)`); ok(await til('ngap'), 'hạ boss thì về nhạc vùng');
  const p0 = await b.ev('__phat'); await A(`a.music('off'); a.music('battle'); a.music('off'); a.music('battle')`); await til('ngap'); await sleep(1500);
  ok(await now() === 'ngap' && await b.ev('__phat') - p0 === 1, 'bật tắt dồn dập không phát chồng');
  await A(`a.music('ending')`); ok(await til('ket'), 'cảnh kết');
  ok(await b.ev(`__db84.audio.player.bufs.size`) === 1, 'chỉ giữ một bản trong bộ nhớ');
  for (const n of ['menu', 'bando', 'muoi', 'nam', 'cat', 'bang', 'ngap', 'boss', 'ket']) {
    const r = await b.ev(`(async()=>{ const p=__db84.audio.player, ctx=p.ctx; const x=await ctx.decodeAudioData(await (await fetch('nhac/${n}.m4a')).arrayBuffer());
      p.want=null; p.now=null; await p.play('${n}'); const s=p.now.src, L=s.loopStart, E=s.loopEnd, d=x.getChannelData(0), R=x.sampleRate, i=Math.round(L*R), j=Math.round(E*R), N=Math.round(.2*R);
      let ab=0,aa=0,bb=0,pk=0; for(let k=0;k<N;k++){const u=d[i+k],v=d[j+k]; ab+=u*v; aa+=u*u; bb+=v*v;} for(let k=0;k<d.length;k++) pk=Math.max(pk,Math.abs(d[k])); s.stop();
      return {L,E,dur:x.duration,c:aa<1e-6&&bb<1e-6?1:ab/Math.sqrt(aa*bb),pk} })()`);
    ok(r.dur > r.E && r.c > 0.9 && r.pk <= 1.05, `${n}: dài ${r.dur.toFixed(1)}s, lặp ${r.L}–${r.E}, khớp chỗ nối ${r.c.toFixed(3)}, đỉnh ${r.pk.toFixed(2)}`);
  }
  ok(!b.errs.length, 'không lỗi ' + b.errs.join(' | '));
} catch (e) { ok(false, String(e)); }
await b.close(); process.exit(bad ? 1 : 0);
