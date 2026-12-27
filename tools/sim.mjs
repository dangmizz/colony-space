// npm run sim: các bộ kiểm tra lõi chạy song song, in gọn theo thứ tự.
import { spawn } from 'node:child_process';
const run = f => new Promise(done => { let out = ''; const p = spawn(process.execPath, ['--import', 'tsx', f], { stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', code => done({ out, code })); });
const r = await Promise.all(['tools/simulate.ts', 'tools/simulate-3.ts', 'tools/simulate-4.ts', 'tools/simulate-5.ts', 'tools/simulate-6.ts', 'tools/simulate-7.ts', 'tools/simulate-8.ts', 'tools/simulate-9.ts'].map(run));
for (const x of r) process.stdout.write(x.out);
const bad = r.some(x => x.code) || /KHÔNG ĐẠT/.test(r.map(x => x.out).join(''));
console.log(bad ? '\nCÓ BÀI KHÔNG ĐẠT' : '\nMọi bài đều đạt.'); process.exitCode = bad ? 1 : 0;
