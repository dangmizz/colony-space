// Kiểm bộ theo dõi nhịp vẽ (src/app/frame-watch.ts). Chạy qua `npm run sim`.
import { FrameWatch } from '../src/app/frame-watch';

let bad = false; const check = (name: string, pass: boolean) => { console.log(`${name}: ${pass ? 'đạt' : 'KHÔNG ĐẠT'}`); bad ||= !pass; };
/** Chạy `sec` giây ở `fps`, trả về các lần đòi đổi mức. */
const run = (w: FrameWatch, sec: number, fps: number, on = true, eco = false) => { const out: number[] = []; for (let t = 0; t < sec * 1000; t += 1000 / fps) { const g = w.feed(1000 / fps, on, eco); if (g) out.push(g); if (g > 0) w.didRaise(); } return out; };

{ const w = new FrameWatch(); run(w, 5, 60); check('Tạm dừng một phút ở 32 khung/giây không hạ mức', !run(w, 60, 32, false).length && !run(w, 5, 60).length); }
check('Tiết kiệm pin ở 32 khung/giây không hạ mức', !run(new FrameWatch(), 60, 32, true, true).length);
check('Tiết kiệm pin mà chỉ được 18 khung/giây thì hạ', run(new FrameWatch(), 8, 18, true, true)[0] === -1);
check('Đang đánh mà 30 khung/giây thì hạ trong 6 giây', run(new FrameWatch(), 6, 30)[0] === -1);
check('Giật một giây không hạ mức', (() => { const w = new FrameWatch(); run(w, 5, 60); return !run(w, 1, 30).length && !run(w, 5, 60).includes(-1); })());
{ const w = new FrameWatch(); run(w, 6, 30); check('Chạy êm lại thì nâng', run(w, 25, 60)[0] === 1); run(w, 6, 30); check('Nâng rồi lại yếu thì lần sau chờ lâu hơn', !run(w, 50, 60).length && run(w, 15, 60)[0] === 1); }
process.exitCode = bad ? 1 : 0;
