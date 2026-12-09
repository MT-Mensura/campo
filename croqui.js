// Croqui à mão livre (traços guardados em vetor, área 4:3).
import { $, $$, toast } from './util.js';

const ESPESSURAS = [['fino', 0.004], ['médio', 0.008], ['grosso', 0.016]];
let tracos = [], cor = '#111', espI = 0, atual = null, resolver = null, area = null, textoPos = null;

function medir() {
  const cv = $('#crCanvas'), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  let w = r.width, h = w * 0.75; if (h > r.height) { h = r.height; w = h / 0.75; }
  area = { x: (r.width - w) / 2, y: (r.height - h) / 2, w, h, dpr };
  desenhar();
}

export function renderizar(ctx, W, H, lista, ox = 0, oy = 0) {
  ctx.save(); ctx.translate(ox, oy);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#e9edf5'; ctx.lineWidth = Math.max(1, W / 1200);
  for (let i = 1; i < 16; i++) { ctx.beginPath(); ctx.moveTo(W * i / 16, 0); ctx.lineTo(W * i / 16, H); ctx.stroke(); }
  for (let i = 1; i < 12; i++) { ctx.beginPath(); ctx.moveTo(0, H * i / 12); ctx.lineTo(W, H * i / 12); ctx.stroke(); }
  // seta do norte
  const nx = W * 0.93, ny = H * 0.1, s = W * 0.025;
  ctx.fillStyle = '#1F3A93'; ctx.beginPath(); ctx.moveTo(nx, ny - s * 1.6); ctx.lineTo(nx - s * 0.7, ny + s); ctx.lineTo(nx, ny + s * 0.4); ctx.lineTo(nx + s * 0.7, ny + s); ctx.closePath(); ctx.fill();
  ctx.font = `700 ${s * 1.3}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('N', nx, ny - s * 1.7);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const t of lista) {
    if (t.tipo === 'texto') {
      ctx.fillStyle = t.cor; ctx.font = `600 ${W * 0.028}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(t.t, t.x * W, t.y * H); continue;
    }
    ctx.strokeStyle = t.cor; ctx.lineWidth = t.esp * W; ctx.beginPath();
    t.pts.forEach(([x, y], i) => i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H));
    if (t.pts.length === 1) ctx.lineTo(t.pts[0][0] * W + 0.01, t.pts[0][1] * H);
    ctx.stroke();
  }
  ctx.restore();
}

function desenhar() {
  const cv = $('#crCanvas'), c = cv.getContext('2d'), a = area;
  c.setTransform(a.dpr, 0, 0, a.dpr, 0, 0);
  c.fillStyle = '#dfe3ec'; c.fillRect(0, 0, cv.width, cv.height);
  renderizar(c, a.w, a.h, atual ? [...tracos, atual] : tracos, a.x, a.y);
}

function pt(e) {
  const r = $('#crCanvas').getBoundingClientRect();
  return [Math.min(1, Math.max(0, (e.clientX - r.left - area.x) / area.w)), Math.min(1, Math.max(0, (e.clientY - r.top - area.y) / area.h))];
}

export function abrirCroqui(vetor) {
  tracos = Array.isArray(vetor) ? JSON.parse(JSON.stringify(vetor)) : [];
  $('#croqui').hidden = false; medir();
  return new Promise(ok => { resolver = ok; });
}

function fechar(v) { $('#croqui').hidden = true; $('#crTextoBox').hidden = true; const r = resolver; resolver = null; r && r(v); }

export async function croquiParaBlob(vetor, W = 1600) {
  const c = document.createElement('canvas'); c.width = W; c.height = Math.round(W * 0.75);
  renderizar(c.getContext('2d'), c.width, c.height, vetor);
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}

export function prepararCroqui() {
  const cv = $('#crCanvas');
  let modoTexto = false;
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (modoTexto) { textoPos = pt(e); $('#crTextoBox').hidden = false; $('#crTexto').value = ''; $('#crTexto').focus(); return; }
    cv.setPointerCapture(e.pointerId);
    atual = { tipo: 'linha', cor, esp: ESPESSURAS[espI][1], pts: [pt(e)] }; desenhar();
  });
  cv.addEventListener('pointermove', e => { if (!atual) return; e.preventDefault(); atual.pts.push(pt(e)); desenhar(); });
  const fim = () => { if (atual) { tracos.push(atual); atual = null; desenhar(); } };
  cv.addEventListener('pointerup', fim); cv.addEventListener('pointercancel', fim);
  $('#crTextoOk').onclick = () => {
    const t = $('#crTexto').value.trim();
    if (t && textoPos) tracos.push({ tipo: 'texto', cor, x: textoPos[0], y: textoPos[1], t });
    $('#crTextoBox').hidden = true; modoTexto = false; $('[data-cr=texto]').classList.remove('prim'); desenhar();
  };
  $('#crBarra').onclick = e => {
    const b = e.target.closest('[data-cr]'); if (!b) return;
    const a = b.dataset.cr;
    if (a === 'cor') { cor = b.dataset.v; $$('#crBarra .cor').forEach(x => x.classList.toggle('ativo', x === b)); }
    if (a === 'esp') { espI = (espI + 1) % ESPESSURAS.length; $('#crEsp').textContent = ESPESSURAS[espI][0]; }
    if (a === 'texto') { modoTexto = !modoTexto; b.classList.toggle('prim', modoTexto); if (modoTexto) toast('Toque no croqui onde quer o texto'); }
    if (a === 'desfazer') { tracos.pop(); desenhar(); }
    if (a === 'limpar') { if (tracos.length && window.confirm('Apagar todo o croqui?')) { tracos = []; desenhar(); } }
    if (a === 'salvar') fechar(tracos);
    if (a === 'sair') fechar(null);
  };
  window.addEventListener('resize', () => { if (!$('#croqui').hidden) medir(); });
}
