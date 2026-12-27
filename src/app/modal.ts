// Hộp bản lưu bằng DOM (để dùng được bàn phím, bộ nhớ tạm, chọn tệp và bảng chia sẻ của điện thoại).

import { autoCopy, copies, prepareSend, replaceWith, send, topLevel } from '../save/backup';
import { loadMeta, Meta, starsTotal, unpack } from '../save/save';

function box(html: string) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card"><div class="in">${html}</div></div>`;
  document.body.appendChild(wrap);
  const $ = <T extends HTMLElement>(s: string) => wrap.querySelector(s) as T;
  $<HTMLButtonElement>('.close').onclick = () => wrap.remove();
  return { wrap, $ };
}
const sum = (m: Meta) => (topLevel(m) ? `màn ${topLevel(m)} · ${starsTotal(m)} sao` : 'chưa thắng màn nào');

/** Bảng bản lưu: gửi đi, nạp vào, và quay lại bản máy tự chép. Có `onJump` (chế độ kiểm tra) thì thêm nút Nhảy màn. */
export function showBackup(onLoaded: () => void, onJump?: () => void) {
  const { wrap, $ } = box(`<h2>Bản lưu</h2>
    <p class="hint">Game tự lưu, bạn không phải làm gì thêm. Gửi bản lưu khi đổi máy hoặc cho bạn bè.</p>
    <div class="row"><button class="primary" id="gui" disabled>Gửi bản lưu</button><button id="nap-luu">Nạp bản lưu</button></div>
    <p class="err"></p>
    <div class="cu" hidden><p class="hint">Quay lại bản máy tự chép:</p><div class="copies"></div></div>
    <div class="row">${onJump ? '<button id="nhay">Nhảy màn</button>' : ''}<button class="close">Đóng</button></div>`);
  prepareSend().then(o => {
    const b = $<HTMLButtonElement>('#gui'); b.disabled = false;
    b.onclick = async () => { b.disabled = true; $('.err').textContent = await send(o); b.disabled = false; };
  }, () => { $('.err').textContent = 'Máy này không soạn được bản lưu để gửi.'; });
  $('#nap-luu').onclick = () => { wrap.remove(); askLoad(onLoaded); };
  if (onJump) $('#nhay').onclick = () => { wrap.remove(); onJump(); };
  copies().then(list => {
    $('.cu').hidden = !list.length;
    for (const c of list.slice(0, 3)) {
      const b = document.createElement('button'), d = new Date(c.at);
      b.textContent = `${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}:${`${d.getMinutes()}`.padStart(2, '0')} · màn ${c.top}`;
      b.onclick = () => { wrap.remove(); askLoad(onLoaded, c.code); }; $('.copies').appendChild(b);
    }
  });
}

/** Nạp: dán mã hoặc chọn tệp, đọc được là hiện ngay so sánh hai bản; chỉ thay khi người chơi bấm. */
function askLoad(onLoaded: () => void, code = '') {
  const { wrap, $ } = box(`<h2>Nạp bản lưu</h2>
    <div class="nhap"><textarea spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Dán tin nhắn có mã vào đây"></textarea></div>
    <p class="so"></p><p class="err"></p>
    <input type="file" accept=".txt,text/plain" hidden>
    <div class="row"><button id="tep">Chọn tệp</button><button class="primary" id="thay" hidden>Dùng bản này</button><button class="close">Thôi</button></div>`);
  const area = $<HTMLTextAreaElement>('textarea'), go = $<HTMLButtonElement>('#thay'), inp = $<HTMLInputElement>('input');
  let turn = 0;
  const read = async (text: string) => {
    const me = ++turn, b = text.trim() ? await unpack(text) : null;
    if (me !== turn) return;
    go.hidden = !b; $('.so').textContent = ''; $('.err').textContent = b || !text.trim() ? '' : 'Không đọc được: mã bị thiếu hoặc đã bị sửa.';
    if (!b) return;
    const now = loadMeta(), less = topLevel(b.meta) < topLevel(now) || starsTotal(b.meta) < starsTotal(now);
    $('.so').textContent = `Đang có: ${sum(now)}\nBản này: ${sum(b.meta)}`;
    $('.err').textContent = less ? 'Bản này ít tiến trình hơn bản đang có.' : '';
    let sure = false;
    go.onclick = async () => {
      go.disabled = true;
      // luôn chép bản đang có trước, để còn quay lại được
      if (!sure && !await autoCopy()) { sure = true; go.disabled = false; $('.err').textContent = 'Máy không chép được bản đang có, thay là mất hẳn. Bấm lần nữa nếu vẫn muốn thay.'; return; }
      replaceWith(b); wrap.remove(); onLoaded();
    };
  };
  area.oninput = () => { void read(area.value); };
  $('#tep').onclick = () => inp.click();
  inp.onchange = async () => { const f = inp.files?.[0]; if (f) { area.value = ''; await read(await f.text()); inp.value = ''; } };
  if (code) { $('.nhap').hidden = true; $('#tep').hidden = true; void read(code); }
}
