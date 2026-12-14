// Mapa do trabalho (v1.3): imagem de satélite guardada no aparelho, áreas e pontos do trabalho,
// posição em tempo real (GPS do aparelho ou receptor Bluetooth como o Garmin GLO 2) e registros já feitos.
import { db } from './db.js';
import { $, esc, estado, toast, modal } from './util.js';
import { distancia, rumo, cardeal, fmtNum, fmtDist, paraUTM } from './geo.js';
import { azimuteAtual, ativarBussola } from './sensores.js';
import { baixarDoc } from './sync.js';

export async function telaMapa(t, tela, { aoPonto, limpeza, abrirRegistro }) {
  tela.innerHTML = `<div id="mpBox" style="position:relative;height:calc(100vh - 150px);min-height:420px;margin:-6px -14px 0;background:#cfd6e2;overflow:hidden;touch-action:none">
      <canvas id="mpCv" style="position:absolute;inset:0;width:100%;height:100%"></canvas>
      <div id="mpInfo" style="position:absolute;left:8px;top:8px;right:8px;background:rgba(255,255,255,.92);border-radius:10px;padding:6px 10px;font-size:13px;box-shadow:0 1px 4px rgba(0,0,0,.2)">GPS …</div>
      <div style="position:absolute;right:8px;bottom:12px;display:flex;flex-direction:column;gap:8px">
        <button class="bt" id="mpMim" style="padding:10px 12px">◎ Minha posição</button>
        <button class="bt" id="mpSeguir" style="padding:10px 12px">Seguir: não</button>
        <button class="bt" id="mpTudo" style="padding:10px 12px">⤢ Ver tudo</button>
        <button class="bt" id="mpCam" style="padding:10px 12px">Camadas</button>
      </div>
      <div id="mpEsc" style="position:absolute;left:10px;bottom:14px;font-size:12px;background:rgba(255,255,255,.85);padding:2px 6px;border-radius:4px"></div>
    </div>
    <p class="mut peq" style="margin-top:6px">${esc(t.mapa?.credito || '')} Toque num ponto para ver a distância e abrir uma ficha. Arraste para mover e use dois dedos para aproximar.</p>`;
  ativarBussola();
  const cv = $('#mpCv'), box = $('#mpBox'), ctx = cv.getContext('2d');
  // referência local (metros) a partir do centro das camadas
  const todos = [];
  (t.camadas || []).forEach(c => c.coords.forEach(p => todos.push(p)));
  (t.pontos || []).forEach(p => { if (p.lat != null) todos.push([p.lat, p.lon]); });
  if (t.mapa?.bounds) { const [s, w, n, e] = t.mapa.bounds; todos.push([s, w], [n, e]); }
  if (!todos.length) { tela.innerHTML = '<div class="card vazio">Este trabalho não tem áreas nem pontos com coordenadas.</div>'; return; }
  const lat0 = todos.reduce((a, p) => a + p[0], 0) / todos.length, lon0 = todos.reduce((a, p) => a + p[1], 0) / todos.length;
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
  const XY = (lat, lon) => [(lon - lon0) * kx, (lat - lat0) * ky];
  let vis = { img: true, areas: true, pontos: true, registros: true };
  let esc_ = 1, cx = 0, cy = 0, seguir = false, W = 0, H = 0, dpr = window.devicePixelRatio || 1, pronto = false;
  // imagem de fundo
  let img = null, imgB = null;
  if (t.mapa?.imagemId) {
    let loc = await db.get('docs', t.mapa.imagemId);
    if (!loc && estado.cfg.url && navigator.onLine !== false) { try { loc = await baixarDoc({ id: t.mapa.imagemId, nome: 'imagem', versao: t.mapa.versao || '' }); } catch (e) { console.warn(e); } }
    if (loc) {
      img = new Image(); img.src = URL.createObjectURL(loc.blob); img.onload = () => { if (pronto) desenhar(); };
      const [s, w, n, e] = t.mapa.bounds; imgB = [XY(s, w), XY(n, e)];
      limpeza.push(() => URL.revokeObjectURL(img.src));
    }
  }
  // registros, fotos e gravações com coordenadas
  const marc = [];
  const regs = await db.porIndice('registros', 'trabalho', t.id);
  regs.forEach(r => { const c = r.dados?.coord_medida; if (c?.lat != null) marc.push({ tipo: 'ficha', lat: c.lat, lon: c.lon, txt: r.dados.ponto, id: r.id }); });
  (await db.porIndice('fotos', 'trabalho', t.id)).forEach(f => { if (f.tipo === 'foto' && f.meta?.lat != null) marc.push({ tipo: 'foto', lat: f.meta.lat, lon: f.meta.lon, az: f.meta.az }); });
  (await db.porIndice('midias', 'trabalho', t.id)).forEach(m => { if (m.meta?.lat != null) marc.push({ tipo: 'midia', lat: m.meta.lat, lon: m.meta.lon, txt: m.meta.informante }); });

  function medir() { const r = box.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; }
  function verTudo() {
    const xs = todos.map(p => XY(...p));
    const x0 = Math.min(...xs.map(p => p[0])), x1 = Math.max(...xs.map(p => p[0])), y0 = Math.min(...xs.map(p => p[1])), y1 = Math.max(...xs.map(p => p[1]));
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; esc_ = Math.min(W / ((x1 - x0) * 1.1 || 1000), (H - 60) / ((y1 - y0) * 1.1 || 1000));
  }
  function tela_(x, y) { return [W / 2 + (x - cx) * esc_, H / 2 - (y - cy) * esc_ + 20]; }
  function desenhar() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#cfd6e2'; ctx.fillRect(0, 0, W, H);
    if (vis.img && img?.complete && imgB) {
      const [a, b] = [tela_(...imgB[0]), tela_(...imgB[1])];
      ctx.drawImage(img, a[0], b[1], b[0] - a[0], a[1] - b[1]);
    }
    if (vis.areas) for (const c of t.camadas || []) {
      ctx.beginPath(); c.coords.forEach((p, i) => { const q = tela_(...XY(...p)); i ? ctx.lineTo(...q) : ctx.moveTo(...q); });
      if (c.tipo !== 'linha') ctx.closePath();
      ctx.setLineDash(c.tracejado ? [9, 5] : []); ctx.lineWidth = c.largura || 2.5;
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth += 2; ctx.stroke(); ctx.lineWidth -= 2;
      ctx.strokeStyle = c.cor || '#ff0'; ctx.stroke();
      if (c.preench) { ctx.fillStyle = c.preench; ctx.fill(); }
    }
    ctx.setLineDash([]);
    if (vis.registros) for (const m of marc) {
      const [x, y] = tela_(...XY(m.lat, m.lon));
      if (m.tipo === 'foto') { ctx.fillStyle = '#C9A227'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); if (m.az != null) { const a = (m.az - 90) * Math.PI / 180; ctx.strokeStyle = '#C9A227'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 12 * Math.cos(a), y + 12 * Math.sin(a)); ctx.stroke(); } }
      else if (m.tipo === 'midia') { ctx.font = '15px sans-serif'; ctx.fillText('🎙', x - 7, y + 5); }
      else { ctx.fillStyle = '#2e7d32'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.rect(x - 5, y - 5, 10, 10); ctx.fill(); ctx.stroke(); }
    }
    if (vis.pontos) for (const p of t.pontos || []) {
      if (p.lat == null) continue; const [x, y] = tela_(...XY(p.lat, p.lon));
      ctx.fillStyle = /^V[1-7]$/.test(p.nome) ? '#E53935' : '#FFD600'; ctx.strokeStyle = /^V[1-7]$/.test(p.nome) ? '#fff' : '#000'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke();
      const esq = ['V1', 'V5', 'V6', 'S1', 'F1'].includes(p.nome), tx = esq ? x - 10 : x + 10, ty = p.nome === 'V3' ? y + 18 : y - 8; ctx.textAlign = esq ? 'right' : 'left'; ctx.font = '700 14px -apple-system, sans-serif'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#000'; ctx.strokeText(p.nome, tx, ty); ctx.fillStyle = '#fff'; ctx.fillText(p.nome, tx, ty); ctx.textAlign = 'left';
    }
    // posição atual
    const pos = estado.pos;
    if (pos) {
      const [x, y] = tela_(...XY(pos.lat, pos.lon)), r = Math.max(6, (pos.acc || 0) * esc_);
      ctx.fillStyle = 'rgba(29,155,209,.18)'; ctx.strokeStyle = 'rgba(29,155,209,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
      const az = azimuteAtual();
      if (az) { const a = (az.az - 90) * Math.PI / 180; ctx.fillStyle = 'rgba(29,155,209,.85)'; ctx.beginPath(); ctx.moveTo(x + 26 * Math.cos(a), y + 26 * Math.sin(a)); ctx.lineTo(x + 9 * Math.cos(a + 2.4), y + 9 * Math.sin(a + 2.4)); ctx.lineTo(x + 9 * Math.cos(a - 2.4), y + 9 * Math.sin(a - 2.4)); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#1d9bd1'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke();
    }
    // escala
    const alvo = 110 / esc_, pot = 10 ** Math.floor(Math.log10(alvo)), passo = [1, 2, 5, 10].map(k => k * pot).filter(v => v <= alvo).pop() || pot;
    $('#mpEsc').innerHTML = `<span style="display:inline-block;width:${passo * esc_}px;border-bottom:3px solid #222;margin-right:6px"></span>${fmtDist(passo)}`;
    info();
  }
  function info() {
    const p = estado.pos, el = $('#mpInfo'); if (!el) return;
    if (!p) { el.innerHTML = 'Aguardando posição… (ative a localização; com o GLO 2, pareie no Bluetooth do aparelho)'; return; }
    const u = paraUTM(p.lat, p.lon);
    let perto = null;
    for (const q of t.pontos || []) if (q.lat != null) { const dd = distancia(p.lat, p.lon, q.lat, q.lon); if (!perto || dd < perto.d) perto = { q, d: dd }; }
    const idade = Math.round((Date.now() - p.ts) / 1000);
    el.innerHTML = `<b>±${fmtNum(p.acc)} m</b>${p.acc <= 5 ? ' <span style="color:#2e7d32">(boa – GLO 2/GNSS)</span>' : p.acc > 20 ? ' <span style="color:#c62828">(fraca)</span>' : ''} • E ${fmtNum(u.E)} N ${fmtNum(u.N)}${idade > 15 ? ` • <span style="color:#c62828">leitura de ${idade} s</span>` : ''}` +
      (perto ? `<br>Ponto mais próximo: <b>${esc(perto.q.nome)}</b> a ${fmtDist(perto.d)} – rumo ${fmtNum(rumo(p.lat, p.lon, perto.q.lat, perto.q.lon))}° ${cardeal(rumo(p.lat, p.lon, perto.q.lat, perto.q.lon))}` : '');
  }
  medir(); verTudo(); pronto = true; desenhar();
  const ro = new ResizeObserver(() => { if (!$('#mpCv')) return; medir(); desenhar(); }); ro.observe(box);
  const ouv = () => { if (seguir && estado.pos) { const [x, y] = XY(estado.pos.lat, estado.pos.lon); cx = x; cy = y; } desenhar(); };
  estado.ouvintes.add(ouv);
  limpeza.push(() => { estado.ouvintes.delete(ouv); ro.disconnect(); });

  // gestos
  const ptrs = new Map(); let ini = null, moveu = false;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); moveu = false; ini = { cx, cy, esc: esc_, pts: [...ptrs.values()].map(p => [...p]) }; };
  cv.onpointermove = e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    const P = [...ptrs.values()];
    if (P.length === 1 && ini.pts.length === 1) { const dx = P[0][0] - ini.pts[0][0], dy = P[0][1] - ini.pts[0][1]; if (Math.hypot(dx, dy) > 4) { moveu = true; seguir = false; $('#mpSeguir').textContent = 'Seguir: não'; } cx = ini.cx - dx / esc_; cy = ini.cy + dy / esc_; }
    else if (P.length >= 2 && ini.pts.length >= 2) {
      moveu = true;
      const d0 = Math.hypot(ini.pts[0][0] - ini.pts[1][0], ini.pts[0][1] - ini.pts[1][1]), d1 = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]);
      esc_ = Math.max(0.01, Math.min(40, ini.esc * d1 / (d0 || 1)));
    }
    desenhar();
  };
  const solta = e => {
    ptrs.delete(e.pointerId);
    if (!moveu && ptrs.size === 0) tocar(e.offsetX, e.offsetY);
    ini = { cx, cy, esc: esc_, pts: [...ptrs.values()].map(p => [...p]) };
  };
  cv.onpointerup = solta; cv.onpointercancel = e => ptrs.delete(e.pointerId);
  cv.onwheel = e => { e.preventDefault(); esc_ = Math.max(0.01, Math.min(40, esc_ * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); desenhar(); };

  function tocar(x, y) {
    let melhor = null;
    for (const p of t.pontos || []) { if (p.lat == null) continue; const [px, py] = tela_(...XY(p.lat, p.lon)); const dd = Math.hypot(px - x, py - y); if (dd < 28 && (!melhor || dd < melhor.d)) melhor = { tipo: 'p', p, d: dd }; }
    for (const m of marc) { if (m.tipo !== 'ficha') continue; const [px, py] = tela_(...XY(m.lat, m.lon)); const dd = Math.hypot(px - x, py - y); if (dd < 22 && (!melhor || dd < melhor.d)) melhor = { tipo: 'r', m, d: dd }; }
    if (!melhor) return;
    if (melhor.tipo === 'p') aoPonto(melhor.p);
    else modal(`<h3>Ficha ${esc(melhor.m.txt || '')}</h3><p>Abrir a ficha registrada neste local?</p>`, [{ t: 'Fechar', v: false }, { t: 'Abrir', cls: 'prim', v: true }]).then(v => v && abrirRegistro(melhor.m.id));
  }
  $('#mpMim').onclick = () => { if (!estado.pos) { toast('Ainda sem posição do GPS'); return; } const [x, y] = XY(estado.pos.lat, estado.pos.lon); cx = x; cy = y; esc_ = Math.max(esc_, 0.6); desenhar(); };
  $('#mpSeguir').onclick = () => { seguir = !seguir; $('#mpSeguir').textContent = 'Seguir: ' + (seguir ? 'sim' : 'não'); ouv(); };
  $('#mpTudo').onclick = () => { verTudo(); desenhar(); };
  $('#mpCam').onclick = async () => {
    const v = await modal(`<h3>Camadas</h3>${[['img', 'Imagem de satélite'], ['areas', 'Áreas'], ['pontos', 'Pontos de referência'], ['registros', 'Fichas, fotos e gravações feitas']].map(([k, l]) =>
      `<label class="lin" style="gap:10px;padding:8px 0"><input type="checkbox" data-cam="${k}" ${vis[k] ? 'checked' : ''} style="width:22px;height:22px"> ${l}</label>`).join('')}
      ${(t.camadas || []).map(c => `<div class="mut peq"><span style="display:inline-block;width:18px;border-bottom:3px ${c.tracejado ? 'dashed' : 'solid'} ${c.cor};margin-right:6px"></span>${esc(c.nome)}</div>`).join('')}`,
      [{ t: 'OK', cls: 'prim', v: c => { c.querySelectorAll('[data-cam]').forEach(i => { vis[i.dataset.cam] = i.checked; }); return true; } }]);
    if (v) desenhar();
  };
}
