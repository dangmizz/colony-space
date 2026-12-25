// Hộp chép/dán mã lưu bằng DOM (để dùng được bàn phím và bộ nhớ tạm của điện thoại).

export function showCodeModal(title: string, hint: string, value: string, onSubmit: ((s: string) => string | null) | null) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="card"><div class="in">
    <h2></h2><p class="hint"></p>
    <textarea spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
    <p class="err"></p>
    <div class="row"><button class="primary"></button><button class="close">Đóng</button></div></div></div>`;
  (wrap.querySelector('h2') as HTMLElement).textContent = title;
  (wrap.querySelector('.hint') as HTMLElement).textContent = hint;
  const ta = wrap.querySelector('textarea') as HTMLTextAreaElement;
  const err = wrap.querySelector('.err') as HTMLElement;
  const primary = wrap.querySelector('.primary') as HTMLButtonElement;
  ta.value = value;
  if (!onSubmit) ta.readOnly = true;
  primary.textContent = onSubmit ? 'Nạp' : 'Chép';
  const close = () => wrap.remove();
  (wrap.querySelector('.close') as HTMLButtonElement).onclick = close;
  primary.onclick = async () => {
    if (onSubmit) {
      const e = onSubmit(ta.value);
      if (e) err.textContent = e; else close();
    } else {
      ta.select();
      try { await navigator.clipboard.writeText(ta.value); err.textContent = 'Đã chép.'; }
      catch { document.execCommand?.('copy'); err.textContent = 'Đã chọn sẵn, giữ để chép.'; }
    }
  };
  document.body.appendChild(wrap);
  if (!onSubmit) setTimeout(() => ta.select(), 50);
}
