// Mở trình duyệt chạy ngầm với hồ sơ tạm và luôn xoá hồ sơ đó khi xong, kể cả lúc quá giờ, báo lỗi hay bấm Ctrl+C.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ngu = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Edge vừa tắt còn giữ tệp thêm chốc lát. Tự thử lại, vì maxRetries của rmSync không thử lại với lỗi EPERM trên Windows (đo ở Node 24). */
const xoa = (p, lan) => { for (let i = 0; ; i++) { try { rmSync(p, { recursive: true, force: true }); return true; } catch { if (i >= lan) return false; ngu(250); } } };

/** Dọn hồ sơ của những lần chạy bị tắt ngang. Chỉ đụng thư mục đúng mẫu tên và cũ hơn 6 giờ, để không phá bài đang chạy song song. */
function donCu() {
  for (const t of readdirSync(tmpdir())) {
    if (!/^db84-[A-Za-z0-9]{6}$/.test(t)) continue;
    const p = join(tmpdir(), t);
    try { if (Date.now() - statSync(p).mtimeMs > 6 * 3600e3) xoa(p, 0); } catch { /* vừa bị xoá */ }
  }
}

/** Trả về { br, dong }. Gọi dong() khi xong; quên gọi thì lúc tiến trình thoát vẫn tự dọn. */
export function moTrinhDuyet(exe, args) {
  donCu();
  const prof = mkdtempSync(join(tmpdir(), 'db84-'));
  const br = spawn(exe, [`--user-data-dir=${prof}`, ...args], { stdio: 'ignore' });
  let xong = false;
  const dong = () => {
    if (xong) return; xong = true;
    // Edge có nhiều tiến trình con cùng giữ tệp trong hồ sơ, nên phải tắt cả cây rồi mới xoá được.
    if (process.platform === 'win32' && br.pid) spawnSync('taskkill', ['/PID', String(br.pid), '/T', '/F'], { stdio: 'ignore' });
    else br.kill('SIGKILL');
    if (!xoa(prof, 40)) console.warn('Chưa xoá được hồ sơ tạm:', prof);
  };
  process.once('exit', dong);
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1));
  return { br, dong };
}
