// Thử ca trực trong trình duyệt ngầm: mở bảng từ bản đồ, vào ca hôm nay và hai ca cũ hơn, chụp giữa trận, xong ca, về lại bảng. node tools/thu-ca.mjs <thư mục ảnh> [địa chỉ]
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, sleep } from './trinh-duyet.mjs';
const out = process.argv[2], url = process.argv[3] ?? 'http://localhost:4173/', S = '__db84.screen.scene'; mkdirSync(out, { recursive: true });
let bad = 0; const check = (n, ok) => { console.log(`${n}: ${ok ? 'đạt' : 'KHÔNG ĐẠT'}`); if (!ok) bad++; };
const won = `(()=>{const m=__db84.loadMeta();for(let i=1;i<21;i++)m.levels['level'+i]={stars:3,bestLives:20,wins:1,diff:1};m.seenIntro=true;m.seen.push('map.pan');m.team=['an','vy'];m.ca={};m.caWon={};__db84.saveMeta(m)})()`;
const until = async (b, e) => { for (let i = 0; i < 80; i++) { if (await b.ev(e)) return true; await sleep(150); } return false; };
const today = Math.floor((Date.now() + 7 * 3600000) / 86400000), label = d => { const q = new Date(d * 86400000); return `${q.getUTCDate()}/${q.getUTCMonth() + 1}`; };
// lần 1: hôm nay; lần 2: hôm qua, máy nhỏ; lần 3: sáu ngày trước, thua
await Promise.all([1, 2, 3].map(async n => {
  const day = today - [0, 1, 6][n - 1];
  const small = n === 2, b = await open(9570 + n, { scale: 1.5, ...(small ? { width: 667, height: 375 } : {}) }), shot = async s => { const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); writeFileSync(`${out}/ca${n}_${s}.jpg`, Buffer.from(r.result.data, 'base64')); };
  try {
    await b.go(url); await b.ev(won); await b.ev('__db84.toMap()'); await until(b, `!!${S}.openCa`); await sleep(700); await b.ev(`${S}.overlay.close()`); await b.ev(`${S}.goTo(0)`); await sleep(1800); if (n < 3) await shot('0_ban_do');
    await b.ev(`${S}.openCa()`); await sleep(900);
    // chạm thật vào thẻ Ca n rồi nút Vào ca
    const tap = async label => { const p = await b.ev(`(()=>{const f=c=>{for(const q of c.children??[]){if(q.text===${JSON.stringify(label)}&&q.worldVisible!==false){const g=q.getGlobalPosition();return {x:g.x,y:g.y}}const r=f(q);if(r)return r}};return f(__db84.app.stage)})()`); if (!p) return false; for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(700); return true; };
    check(`ca${n}: chạm được ngày ${label(day)}`, await tap(label(day))); await sleep(500); await shot('1_bang');
    check(`ca${n}: chạm Vào ca`, await tap('Vào ca')); check(`ca${n}: vào đúng ca`, await until(b, `!!${S}.world&&${S}.world.mode==='ca'`)); const id = await b.ev(`${S}.world.levelId`);
    await sleep(2300); await shot('2_vao');
    await b.ev(`(()=>{const s=${S},w=s.world,L=s.ctx.level;s.overlay.close();s.intro=false;s.paused=false;w.gold=1e6;s.ctx.slots.forEach((_,i)=>{s.cmd({c:'unlock',slot:i});s.cmd({c:'build',slot:i,type:L.towers[i%5]});for(let q=0;q<(i%3)+1;q++)s.cmd({c:'upgrade',slot:i,form:i%2?'a':'b'})});w.wave.started=2;s.cmd({c:'callWave'});for(let i=0;i<420;i++){w.lives=10;s.paused=false;s.freeze=0;s.update(33);if(i===200)s.cmd({c:'callWave'})}s.sel={k:'none'}})()`); await sleep(500); await shot('3_tran');
    check(`ca${n}: đúng hero, tháp, hero cấp 10`, await b.ev(`(()=>{const s=${S},w=s.world;return w.heroes.map(h=>h.type).join()===s.ctx.level.ca.heroes.join()&&w.heroes.every(h=>w.builds[h.type].lv===10)&&!w.items.length})()`));
    // rời trận rồi tiếp tục
    await b.ev(`(()=>{const s=${S};s.keep();s.deps.toMap()})()`); await until(b, `!!${S}.openCa`); await sleep(500); await b.ev(`${S}.openCa()`); await sleep(800); await tap(label(day)); if (n === 1) await shot('4_dang_do');
    check(`ca${n}: tiếp tục ca đang dở`, await b.ev(`(()=>{const w=__db84.save.loadBattle().world;return w.mode==='ca'&&w.levelId==='${id}'})()`)); await b.ev(`__db84.startBattle('${id}',true,'ca')`); await until(b, `!!${S}.world`); await sleep(500);
    const lose = n === 3; await b.ev(`(()=>{const s=${S};s.overlay.close();s.paused=false;s.world.wave.started=${lose ? 6 : 8};s.world.lives=${lose ? 0 : 7};s.world.stats.early=45;s.finish('${lose ? 'lose' : 'win'}')})()`); await sleep(2600); await shot('5_ket_qua');
    const best = lose ? 545 : 1125, medal = lose ? 1 : 2; check(`ca${n}: lưu điểm ${best}, thưởng ${medal} Lõi, không đụng sao màn thường`, await b.ev(`(()=>{const m=__db84.loadMeta();return m.ca[${day}]===${best}&&m.caWon[${day}]===${medal}&&!m.levels['${id}']&&${S}.cores===${medal}&&Object.keys(m.levels).length===20})()`));
    await b.ev(`(()=>{const s=${S};s.deps.toMap(s.result)})()`); await until(b, `!!${S}.openCa`); await sleep(1500); if (await b.ev(`${S}.overlay.active`)) { await b.ev(`${S}.overlay.close()`); await sleep(500); } check(`ca${n}: về bản đồ thì mở lại bảng ca`, await b.ev(`!!${S}.sheet`)); await shot('6_ve_bang');
    check(`ca${n}: không lỗi trong trang`, !b.errs.length); if (b.errs.length) console.log([...new Set(b.errs)].slice(0, 4));
  } catch (e) { bad++; console.log(`ca${n}: LỖI`, String(e).slice(0, 300)); } finally { await b.close(); }
}));
process.exitCode = bad ? 1 : 0;
