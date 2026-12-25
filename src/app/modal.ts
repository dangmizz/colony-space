// Hộp sao lưu bằng DOM (để dùng được bàn phím, bộ nhớ tạm, chọn tệp và bảng chia sẻ của điện thoại).

import { copies, restore, saveFile } from '../save/backup';
import { exportFull, loadBattle, loadMeta } from '../save/save';

function box(html: string) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card"><div class="in">${html}</div></div>`;
  document.body.appendChild(wrap);
  const $ = <T extends HTMLElement>(s: string) => wrap.querySelector(s) as T;
  $<HTMLButtonElement>('.close').onclick = () => wrap.remove();
  return { wrap, $ };
}

/** Bảng sao lưu: lưu ra tệp, nạp tệp, chép mã, dán mã, lấy lại bản máy tự chép. */
export function showBackup(onLoaded: () => void) {
  const { wrap, $ } = box(`<h2>Sao lưu</h2>
    <p class="hint">Máy tự chép sau mỗi trận. Lưu thêm ra tệp để đổi máy hay cài lại vẫn còn.</p>
    <div class="row"><button class="primary" id="luu">Lưu ra tệp</button><button id="nap-tep">Nạp từ tệp</button></div>
    <div class="row"><button id="chep">Chép mã</button><button id="dan">Dán mã</button></div>
    <div class="copies"></div><p class="err"></p>
    <input type="file" accept=".txt,text/plain" hidden>
    <div class="row"><button class="close">Đóng</button></div>`);
  const say = (s: string) => { $('.err').textContent = s; };
  const take = (code: string) => { if (!restore(code)) { say('Không đọc được: tệp hoặc mã đã bị sửa.'); return; } wrap.remove(); onLoaded(); };
  $('#luu').onclick = async () => say(await saveFile());
  const inp = $<HTMLInputElement>('input');
  $('#nap-tep').onclick = () => inp.click();
  inp.onchange = async () => { const f = inp.files?.[0]; if (f) take(await f.text()); };
  $('#chep').onclick = async () => {
    try { await navigator.clipboard.writeText(exportFull(loadMeta(), loadBattle())); say('Đã chép mã.'); } catch { say('Máy chặn chép. Hãy dùng Lưu ra tệp.'); }
  };
  $('#dan').onclick = () => {
    wrap.remove();
    const p = box(`<h2>Dán mã</h2><textarea spellcheck="false" autocapitalize="off" autocomplete="off"></textarea><p class="err"></p>
      <div class="row"><button class="primary">Nạp</button><button class="close">Đóng</button></div>`);
    p.$('.primary').onclick = () => { if (restore(p.$<HTMLTextAreaElement>('textarea').value)) { p.wrap.remove(); onLoaded(); } else p.$('.err').textContent = 'Mã không hợp lệ'; };
  };
  copies().then(list => {
    for (const c of list.slice(0, 3)) {
      const b = document.createElement('button'), d = new Date(c.at);
      b.textContent = `Bản chép ${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}:${`${d.getMinutes()}`.padStart(2, '0')} · màn ${c.top}`;
      b.onclick = () => take(c.code); $('.copies').appendChild(b);
    }
  });
}
