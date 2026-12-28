// Thử phần truyện trong trình duyệt ngầm: node tools/thu-truyen.mjs <thư mục ảnh> (cần npm run build rồi npm run preview ở cổng 4173)
// Ba trình duyệt chạy song song: mở đầu và màn 1; chuyển chương; trận cuối và hai cái kết.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, sleep } from './trinh-duyet.mjs';
const out = process.argv[2] || 'thu-truyen', S = '__db84.screen.scene', URL = 'http://localhost:4173/'; mkdirSync(out, { recursive: true });
let bad = 0; const check = (n, ok, d = '') => { if (!ok) bad++; console.log(`${n}${d ? ` (${d})` : ''}: ${ok ? 'đạt' : 'KHÔNG ĐẠT'}`); };
async function run(port, job, size) {
  const b = await open(port, size), ev = b.ev, shot = async n => { const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); writeFileSync(`${out}/${n}.jpg`, Buffer.from(r.result.data, 'base64')); };
  const until = async (e, ms = 9000) => { for (let t = 0; t < ms; t += 100) { if (await ev(`!!(${e})`)) return true; await sleep(100); } return false; };
  const kind = () => ev(`(()=>{const p=${S}.overlay?.spec;return p?p.k==='card'?'card:'+p.card.title:'thoai:'+p.lines[0].text:''})()`);
  const skip = () => ev(`(()=>{const o=${S}.overlay,p=o.spec;if(!p)return;if(p.k==='card')p.card.buttons[0].onTap();else{const d=p.onDone;o.close();d()}})()`);
  const quiet = async () => { for (let i = 0; i < 12 && await kind(); i++) { await skip(); await sleep(120); } };
  const battle = async id => { await ev(`__db84.startBattle('${id}',false)`); return until(`${S}.ctx?.level.id==='${id}'&&!${S}.ended`); };
  const win = async () => { await ev(`${S}.world.lives=20,${S}.finish('win')`); await until(`${S}.resultSpec`); await ev(`(()=>{const r=${S}.resultSpec;r.shown=r.stars;${S}.layoutResult()})()`); };
  try { await b.go(URL); await job({ b, ev, shot, until, kind, skip, quiet, battle, win }); check(`Cổng ${port} không có lỗi trong trang`, !b.errs.length, [...new Set(b.errs)].slice(0, 3).join(' | ')); }
  catch (e) { check(`Cổng ${port} chạy hết`, false, String(e).slice(0, 300)); } finally { await b.close(); }
}
const comic = `${S}.panels`, stars = n => `(()=>{const m=__db84.loadMeta();for(let i=1;i<=20;i++)m.levels['level'+i]={stars:${n},bestLives:20,wins:${n ? 1 : 0},diff:1};m.seenIntro=true;__db84.saveMeta(m)})()`;
const flip = async (c, name) => { const n = await c.ev(`${comic}.length`); for (let i = 0; i < n; i++) { await sleep(500); await c.ev(`${S}.typeT=99`); await sleep(120); const w = await c.ev(`(()=>{const s=${S};return s.lineT.width/(s.boxW*s.screen.ui)})()`); if (w > 1) check(`${name} khung ${i + 1} vừa khung lời`, false, w); if (i === n - 1) await c.shot(name); await c.ev(`${S}.tapEmpty()`); } return n; };
await Promise.all([
  run(9561, async c => {
    const { ev, until, kind, skip, quiet, battle, win, shot } = c;
    await ev(`void ${S}.go.start()`); check('Truyện mở đầu 4 khung', await until(comic, 5000) && await flip(c, '1_mo_dau') === 4); await until(`${S}.markL`);
    await battle('level1'); await until(`${S}.overlay.active`); check('Màn 1 có thoại mở màn', (await kind()).startsWith('thoai:Có ai nghe')); await shot('2_thoai');
    await quiet(); await until(`!${S}.intro`); await ev(`${S}.cmd({c:'callWave'})`); await sleep(400); await quiet();
    check('Lời đợt 1 hiện sau chữ lớn', await until(`${S}.radio.root.visible`)); await sleep(700); await shot('3_bo_dam');
    await ev(`${S}.finish('lose')`); await until(`${S}.resultSpec`); await sleep(200); await shot('4_thua'); await ev(`${S}.resultTap(0)`);
    await until(`${S}.ctx?.level.id==='level1'&&!${S}.ended`); await sleep(1300); check('Chơi lại không lặp thoại mở màn', !(await kind()).startsWith('thoai')); await quiet(); await until(`!${S}.intro`);
    await ev(`${S}.cmd({c:'callWave'})`); await until(`${S}.radio.root.visible`); check('Chơi lại có câu nhắc', await ev(`${S}.radio.root.children.at(-1).text`) === 'Lại là đội 84. Tôi tưởng các anh chị phải biết ngượng rồi chứ. Tôi cho máy tới cắt điện đây.');
    await win(); await ev(`${S}.resultTap(1)`); await sleep(300); check('Thắng rồi bấm Chơi lại vẫn có thoại sau trận', (await kind()).startsWith('thoai:Sếp Rây ơi, em thấy đèn')); await skip(); await until(`${S}.overlay.active`);
    check('và thẻ mở khoá', (await kind()).startsWith('card:Mở khoá')); await sleep(300); await shot('5_phieu_kho'); await quiet(); check('rồi vào trận mới', await until(`${S}.ctx?.level.id==='level1'&&!${S}.ended`));
  }),
  run(9562, async c => {
    const { ev, until, quiet, battle, win, shot } = c; await ev(stars(0));
    for (const n of [4, 8, 12, 16]) { await battle('level' + n); await until(`${S}.overlay.active`); await quiet(); await win(); await ev(`${S}.resultTap(0)`); for (let i = 0; i < 90 && !await ev(`!!(${comic})`); i++) { await quiet(); await sleep(150); } check(`Hạ boss màn ${n} thì có truyện chuyển chương`, await ev(`!!(${comic})`)); await flip(c, 'chuong_' + n); check('rồi về bản đồ', await until(`${S}.markL`)); await quiet(); if (n === 4) { await sleep(400); await shot('ban_do'); } }
    await battle('level4'); await sleep(1100); await quiet(); await win(); await ev(`${S}.resultTap(0)`); await until(`${S}.markL`, 5000); check('Thắng lại thì không chiếu lại', await ev(`!!${S}.markL`));
  }),
  run(9563, async c => {
    const { ev, until, kind, skip, quiet, battle, win, shot } = c;
    for (const [n, name] of [[1, 'thuong'], [3, 'day_du']]) {
      await ev(stars(n)); await battle('level20'); await sleep(1100); if (n === 1) { check('Màn 20 có thoại mở màn', (await kind()).startsWith('thoai:Tôi điểm danh')); }
      await quiet(); await until(`!${S}.intro`);
      if (n === 1) {
        await ev(`(()=>{const s=${S},w=s.world;w.lives=999;w.wave.started=19;const show=s.radio.show.bind(s.radio);s.daNoi=[];s.radio.show=l=>{s.daNoi.push(l.text);show(l)};s.cmd({c:'callWave'})})()`); let got = [], chup = false;
        for (let i = 0; i < 600 && !got.some(g => g.includes('nấm tràn')); i++) { got = await ev(`${S}.daNoi`); if (!chup && got.some(g => g.includes('Bản ghi này chị Tiến'))) { chup = true; await ev(`${S}.radio.root.alpha=1`); await shot('6_ban_ghi'); } if (await kind()) await skip(); await ev(`(()=>{const s=${S},w=s.world;w.lives=999;for(let i=0;i<20;i++)if(!s.overlay.active)s.update(33);const b=w.enemies.find(e=>e.type==='tongquan');if(b){b.shield=0;const p=b.boss.phase??0;if(${got.some(g => g.includes('máy móc của tôi hết')) || 'false'})b.hp=Math.min(b.hp,b.maxHp*(p?0.2:0.6))}})()`); await sleep(40); }
        for (const [a, t] of [['Boss xuất hiện', 'máy móc của tôi hết'], ['Giai đoạn KHIÊN', 'Bản ghi này chị Tiến'], ['Giai đoạn DỊ THỂ', 'nấm tràn']]) check(`${a} có lời bộ đàm`, got.some(g => g.includes(t)));
      }
      await win(); await ev(`${S}.resultTap(0)`); for (let i = 0; i < 40 && !await ev(`!!(${comic})`); i++) { await quiet(); await sleep(150); }
      check(`Kết ${name} 4 khung`, await flip(c, 'ket_' + name) === 4); await until(`${S}.markL`); await sleep(400);
      if (n === 1) { for (let i = 0; i < 6 && (await kind()).startsWith('card'); i++) { await skip(); await sleep(300); } check('Hậu truyện điểm danh', (await kind()).startsWith('thoai:Mọi người ơi, tối nay tôi điểm danh')); await shot('7_hau_truyen'); await skip(); await sleep(300); check('Nhắc còn một cái kết', (await kind()) === 'card:Còn một cái kết'); await quiet(); }
    }
  }),
  // màn 12: người tốt giấu tên bị lột mặt nạ
  run(9565, async c => {
    const { ev, until, quiet, battle, win, shot } = c, lines = () => ev(`${S}.overlay.spec?.k==='card'?[]:(${S}.overlay.spec?.lines??[]).map(l=>l.text)`);
    const chup = async (moc, ten) => { await ev(`(()=>{const o=${S}.overlay,l=o.spec.lines.find(l=>l.text.includes('${moc}'));o.dialogue([l],()=>{});o.typeText.text=l.text})()`); await sleep(400); await shot(ten); };
    await battle('level12'); await until(`${S}.overlay.active`); await chup('Ôi, đội 84', '9_nguoi_tot');
    await quiet(); await until(`!${S}.intro`); await win(); await ev(`${S}.resultTap(0)`); await until(`${S}.overlay.active`); const seen = await lines();
    check('Màn 12 có cảnh bóc mẽ Lươn', ['Khoan, khoan', 'cục đá to nhất', 'giọng của gió', 'Tôi không đánh anh nữa'].every(t => seen.some(k => k.includes(t))), seen.length + ' câu'); await chup('Đá đó là tôi nhặt', '10_luon');
  }),
  // màn hình hẹp và chữ lớn: không câu nào tràn khung
  run(9564, async c => {
    const { ev } = c; await ev(`(()=>{const m=__db84.loadMeta();m.settings.big=true;m.seenIntro=true;__db84.saveMeta(m)})()`); await c.b.go(URL); await c.battle('level1'); await sleep(1100); await c.quiet();
    const over = await ev(`(async()=>{const st=await __db84.story(),s=${S},Q=s.deps.screen,o=s.overlay,bad=[];s.paused=true;const W=Q.LW-Q.safe.l-Q.safe.r;for(const [id,L] of Object.entries(st.levels)){for(const l of [...(L.before??[]),...(L.after??[]),...(L.join??[]),...(L.bossStory??[]),...(L.phases??[]).flat()]){o.dialogue([l],()=>{});const h=(o.typeText.text=l.text,o.box.height*o.boxK);if(h>Q.LH-Q.safe.t-Q.safe.b-70*Q.ui||o.typeText.height+30>o.box.height+2)bad.push(id+' '+Math.round(h)+' '+l.text)}o.close();for(const l of [...Object.values(L.radio).flat(),...L.replay]){s.radio.show(l);if(s.radio.root.width>W)bad.push(id+' rộng '+Math.round(s.radio.root.width)+'/'+Math.round(W)+' '+l.text)}}return bad})()`);
    const tall = await ev(`(async()=>{const st=await __db84.story(),s=${S},Q=s.deps.screen,bad=[],A=__db84.art;await A.need(A.sheetsOf(Object.values(st.unlocks).flatMap(u=>u.towers.map(t=>'tower.'+t))));for(const [id,u] of Object.entries(st.unlocks)){if(!u.note)continue;s.unlockCards({...u,towers:u.towers.slice(0,1),heroes:[]},()=>{});s.overlay.update(1);if(s.overlay.box.height>Q.LH)bad.push(id+' '+Math.round(s.overlay.box.height)+'/'+Q.LH);s.overlay.close()}for(const [id,L] of Object.entries(st.levels)){s.ctx.level.id=id;s.world.result='lose';s.loseTip=undefined;s.resultSpec={won:false,stars:0,t:0,shown:0,btns:[],root:s.resultSpec?.root??s.root.addChild(new s.root.constructor()),starViews:[],reclaim:0};s.layoutResult();const c=s.resultSpec.root.children[1].children,line=c.find(t=>t.text===(st.speakers[L.lose[0].who].name+': '+L.lose[0].text)),i=c.indexOf(line),a=line.y+line.height/2,b=c[i+1].y-c[i+1].height/2,e=c[i+1].y+c[i+1].height/2,btn=c.at(-1).y-20;if(a>b+2||e>btn+2)bad.push('thua '+id+' '+[a,b,e,btn].map(Math.round))}return bad})()`);
    check('Phiếu kho và bảng thua vừa khung', !tall.length, tall.join(' | ')); await c.shot('8_bang_thua');
    check('Chữ lớn trên máy 667×375: thoại và bộ đàm vừa khung', !over.length, over.slice(0, 6).join(' | '));
  }, { width: 667, height: 375 }),
]);
console.log(bad ? `${bad} bài KHÔNG ĐẠT` : 'Phần truyện: mọi bài đều đạt.'); process.exitCode = bad ? 1 : 0;
