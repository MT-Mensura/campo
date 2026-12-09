// Utilidades, estado global e componentes de interface.
export const VERSAO_APP = '1.0.1';
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const estado = {
  cfg: { aparelho: '', operador: '', equipe: '', url: '', token: '', autoEnviar: true, declinacao: 0 },
  pos: null,          // {lat, lon, alt, acc, altAcc, ts}
  rumo: null,         // {az, acc, ts} azimute magnético do aparelho
  ouvintes: new Set() // funções chamadas quando GPS/bússola mudam
};
export function avisarSensores() { estado.ouvintes.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }

export function hojeISO(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function horaHM(d = new Date()) { const p = n => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; }
export function fusoTxt(d = new Date()) {
  const m = -d.getTimezoneOffset(), s = m >= 0 ? '+' : '-', a = Math.abs(m);
  return `UTC${s}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
export function dataHoraBR(ts) {
  const d = new Date(ts), p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
export function dataBR(iso) { if (!iso) return '—'; const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; }
export function limparNome(s) {
  return String(s || 'SEM_PONTO').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'SEM_PONTO';
}

let tToast;
export function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(tToast); tToast = setTimeout(() => { t.hidden = true; }, ms);
}

// Modal simples: html + botões [{t, cls, v}] → Promise com o valor do botão (ou null)
export function modal(html, botoes = [{ t: 'OK', cls: 'prim', v: true }], aoAbrir) {
  return new Promise(ok => {
    const m = $('#modal'), c = $('#modalCaixa');
    c.innerHTML = html + `<div class="acoes">${botoes.map((b, i) => `<button class="bt ${b.cls || ''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div>`;
    m.hidden = false;
    const fechar = (v) => { m.hidden = true; c.innerHTML = ''; m.onclick = null; ok(v); };
    c.querySelectorAll('.acoes button').forEach(b => b.onclick = () => {
      const bt = botoes[+b.dataset.i];
      const v = typeof bt.v === 'function' ? bt.v(c) : bt.v;
      if (v === undefined) return; // validação falhou: mantém aberto
      fechar(v);
    });
    m.onclick = (e) => { if (e.target === m) fechar(null); };
    if (aoAbrir) aoAbrir(c);
  });
}
export const confirmar = (msg, sim = 'Sim', cls = 'prim') => modal(`<p>${msg}</p>`, [{ t: 'Cancelar', v: false }, { t: sim, cls, v: true }]);

export function blobParaB64(blob) {
  return new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => erro(r.error); r.readAsDataURL(blob); });
}
export function blobParaDataURL(blob) {
  return new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => erro(r.error); r.readAsDataURL(blob); });
}
export function dataURLParaBlob(du) {
  const [cab, b64] = du.split(','); const mime = cab.match(/:(.*?);/)[1];
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: mime });
}
export function carregarImg(src) {
  return new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });
}
export async function miniatura(blob, lado = 360) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await carregarImg(url);
    const s = Math.min(1, lado / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.75));
  } finally { URL.revokeObjectURL(url); }
}
