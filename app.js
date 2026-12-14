// MT Campo – telas e navegação.
import { db, uid } from './db.js';
import { MODELOS, MANUAL, modelosDoTrabalho } from './forms.js';
import { $, $$, esc, estado, toast, modal, confirmar, hojeISO, horaHM, dataBR, dataHoraBR, limparNome, VERSAO_APP } from './util.js';
import { iniciarGPS, ativarBussola, azimuteAtual, mediaGPS, idadePos, lerAgora } from './sensores.js';
import { paraUTM, deUTM, distancia, rumo, cardeal, fmtNum, fmtDist } from './geo.js';
import { abrirCamera, prepararCamera } from './camera.js';
import { abrirCroqui, prepararCroqui, croquiParaBlob } from './croqui.js';
import { gerarPDF, coordTxt, condicao, secaoVisivel } from './pdf.js';
import { fila, contarPendentes, enviarTudo, testarConexao, baixarConfig, baixarDoc, textoDestino } from './sync.js';
import { novaGravacao, htmlListaMidias, verMidia, fmtMB } from './midia.js';
import { prepararAta, htmlEquipe, htmlPessoas, htmlAssinaturas, cliqueAta, inputAta, signatarios } from './ata.js';
import { telaMapa } from './mapa.js';

const tela = $('#tela');
let rotaAtual = '', limpeza = [];

// ---------- inicialização ----------
async function iniciar() {
  const cfg = await db.getKV('cfg'); if (cfg) Object.assign(estado.cfg, cfg);
  // código de configuração no endereço (#cfg=...)
  const m = location.hash.match(/cfg=([^&]+)/);
  if (m) { try { aplicarCodigo(decodeURIComponent(m[1])); await salvarCfg(); toast('Configuração de envio aplicada'); } catch (e) { toast('Código de configuração inválido'); } location.hash = '#/'; }
  prepararCamera(); prepararCroqui();
  iniciarGPS();
  estado.ouvintes.add(atualizarChipGPS);
  fila.ouvintes.add(atualizarChipFila);
  document.addEventListener('click', () => { ativarBussola(); }, { once: true, capture: true });
  $('#stGps').onclick = painelGPS;
  $('#stFila').onclick = painelFila;
  $('#btConfig').onclick = () => ir('#/config');
  $('#btManual').onclick = () => abrirManual(paginaManualAtual());
  prepararManual();
  $('#btVoltar').onclick = voltar;
  window.addEventListener('hashchange', rotear);
  window.addEventListener('online', () => autoEnviar(2000));
  setInterval(() => autoEnviar(0), 120000);
  setInterval(atualizarChipGPS, 5000);
  navigator.storage?.persist?.().catch(() => {});
  avisoInstalacao();
  registrarSW();
  await contarPendentes();
  rotear();
  autoEnviar(4000);
}

let tAuto;
function autoEnviar(ms = 5000) {
  if (!estado.cfg.autoEnviar || !estado.cfg.url) return;
  clearTimeout(tAuto); tAuto = setTimeout(() => { if (navigator.onLine !== false) enviarTudo(); }, ms);
}

async function salvarCfg() { await db.setKV('cfg', { ...estado.cfg }); }
function aplicarCodigo(cod) {
  const j = JSON.parse(atob(cod.trim()));
  if (!j.url) throw new Error('sem url');
  estado.cfg.url = j.url; estado.cfg.token = j.token || '';
}

function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const novo = (w) => w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) mostrarAviso('Nova versão do app disponível.', 'Atualizar', () => { w.postMessage('pular'); }); });
    if (reg.waiting && navigator.serviceWorker.controller) mostrarAviso('Nova versão do app disponível.', 'Atualizar', () => reg.waiting.postMessage('pular'));
    reg.addEventListener('updatefound', () => novo(reg.installing));
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(e => console.warn('SW', e));
  let recarregou = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recarregou) { recarregou = true; location.reload(); } });
}

function mostrarAviso(txt, bt, fn) {
  const a = $('#aviso'); a.hidden = false; a.innerHTML = `${esc(txt)} ${bt ? `<button class="bt" id="avisoBt">${esc(bt)}</button>` : ''} <button class="bt" id="avisoX">✕</button>`;
  if (bt) $('#avisoBt').onclick = fn;
  $('#avisoX').onclick = () => { a.hidden = true; };
}
function avisoInstalacao() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (ios && !instalado) mostrarAviso('Instale o app antes de usar em campo: toque em Compartilhar ⎋ e depois em “Adicionar à Tela de Início”. Os dados ficam no app instalado.');
}

const GLO_AJUDA = `<ol style="padding-left:20px;margin:8px 0">
  <li><b>Primeira vez (só uma vez por aparelho):</b> ligue o GLO 2, vá em <b>Ajustes → Bluetooth</b> do iPad/iPhone e toque em <b>GLO 2</b> para parear. Se aparecer aviso para baixar app da Garmin, pode ignorar.</li>
  <li><b>No campo:</b> ligue o GLO 2 <b>antes</b> de abrir o app e espere a luz do GPS parar de piscar (satélites encontrados). O iPad/iPhone conecta sozinho e passa a usar a posição do GLO em todos os apps, inclusive este.</li>
  <li>Confira o selo <b>GPS</b> no topo: com o GLO a precisão fica em torno de <b>±3 a 5 m</b> (verde). Sem o GLO, no iPad só Wi-Fi, ela fica ruim ou some.</li>
  <li>Deixe o GLO com vista para o céu (bolso de cima, aba do boné ou teto do carro). No sol forte dentro do carro ele esquenta e desliga.</li>
  <li>Se não conectar: desligue e ligue o GLO; em Ajustes → Bluetooth, “Esquecer este dispositivo” e parear de novo.</li></ol>`;

// ---------- barra de status ----------
function atualizarChipGPS() {
  const c = $('#stGps'), p = estado.pos;
  c.classList.remove('ok', 'med', 'ruim');
  if (!p) { c.textContent = estado.gpsErro ? 'GPS ✕' : 'GPS …'; c.classList.add('ruim'); return; }
  const velho = idadePos() > 30;
  c.textContent = `GPS ±${fmtNum(p.acc)} m${velho ? ' ⏱' : ''}`;
  c.classList.add(velho || p.acc > 30 ? 'ruim' : p.acc > 10 ? 'med' : 'ok');
}
function atualizarChipFila() {
  const c = $('#stFila');
  c.classList.toggle('pend', fila.pendentes > 0);
  c.textContent = fila.rodando ? `⇪ enviando ${fila.pendentes}` : fila.pendentes ? `⇪ ${fila.pendentes}` : '⇪ ✓';
}

function painelGPS() {
  const p = estado.pos, az = azimuteAtual();
  let html = '<h3>Posição atual</h3>';
  if (!p) html += `<p>${estado.gpsErro || 'Aguardando o primeiro sinal de GPS…'}</p><p class="mut">No iPad só Wi-Fi a posição vem da rede e pode ser ruim ou inexistente em campo. Com o Garmin GLO 2 pareado, ela passa a vir do receptor.</p>`;
  else {
    const u = paraUTM(p.lat, p.lon);
    html += `<table class="tab">
      <tr><td>Latitude / Longitude</td><td class="mono">${p.lat.toFixed(7)}°<br>${p.lon.toFixed(7)}°</td></tr>
      <tr><td>SIRGAS 2000 / UTM ${u.zona}${u.hemi}</td><td class="mono">E ${fmtNum(u.E, 2)}<br>N ${fmtNum(u.N, 2)}</td></tr>
      <tr><td>Precisão horizontal</td><td>±${fmtNum(p.acc, 1)} m</td></tr>
      <tr><td>Altitude</td><td>${p.alt != null ? fmtNum(p.alt, 1) + ' m' + (p.altAcc ? ` (±${fmtNum(p.altAcc)} m)` : '') : '—'}</td></tr>
      <tr><td>Idade da leitura</td><td>${fmtNum(idadePos())} s</td></tr>
      <tr><td>Direção do aparelho</td><td>${az ? `${fmtNum(az.az)}° ${cardeal(az.az)} (${az.ref})` : 'bússola desligada'}</td></tr></table>`;
    if (p.acc > 30) html += '<p class="mut" style="color:#c62828">Precisão ruim. Afaste-se de construções/árvores, ou use o iPhone (tem GPS) ou o GLO 2.</p>';
  }
  html += `<details style="margin-top:12px"><summary><b>Usar o Garmin GLO 2</b></summary>${GLO_AJUDA}</details>`;
  modal(html, [{ t: 'Ativar bússola', v: () => { ativarBussola().then(ok => ok && toast('Bússola ativada')); return true; } }, { t: 'Fechar', cls: 'prim', v: true }]);
}

function painelFila() {
  const html = `<h3>Envio ao Drive</h3>
    <p>${fila.pendentes ? `<b>${fila.pendentes}</b> item(ns) aguardando envio (fotos e fichas).` : 'Tudo enviado ✓'}</p>
    ${fila.erro ? `<p style="color:#c62828">Último erro: ${esc(fila.erro)}</p>` : ''}
    ${fila.ultimo ? `<p class="mut">Último envio completo: ${dataHoraBR(fila.ultimo)}</p>` : ''}
    <p class="mut">O envio só acontece com o app aberto e com internet (Starlink, Wi-Fi ou 4G do iPhone). ${estado.cfg.autoEnviar ? 'Envio automático ligado.' : 'Envio automático desligado.'}</p>
    ${estado.cfg.url ? '' : '<p style="color:#c62828">O endereço de envio ainda não foi configurado (⚙︎).</p>'}`;
  modal(html, [{ t: 'Fechar', v: true }, { t: 'Enviar agora', cls: 'prim', v: () => { enviarTudo().then(() => toast(fila.erro ? 'Erro: ' + fila.erro : 'Envio concluído', 3500)); return true; } }]);
}

// ---------- manual de preenchimento ----------
let mnZoom = false;
function prepararManual() {
  $('#mnIndice').innerHTML = MANUAL.indice.map(([t, p]) => `<button data-mp="${p}">${esc(t)}</button>`).join('');
  $('#mnCorpo').innerHTML = `<div class="nota"><b>Como usar:</b> o manual foi feito para a ficha de papel. No app os campos são os mesmos, na mesma ordem: onde o manual diz “marque X”, toque na opção. Use os botões acima para ir direto à seção.</div>` +
    Array.from({ length: MANUAL.paginas }, (_, i) => `<img id="mnPg${i + 1}" loading="lazy" src="manual-${String(i + 1).padStart(2, '0')}.jpg" alt="Página ${i + 1} do manual">`).join('');
  $('#mnFechar').onclick = () => { $('#manual').hidden = true; };
  $('#mnZoom').onclick = () => { mnZoom = !mnZoom; $('#mnCorpo').classList.toggle('zoom', mnZoom); $('#mnZoom').textContent = mnZoom ? '🔍 Reduzir' : '🔍 Ampliar'; };
  $('#mnIndice').onclick = (e) => { const b = e.target.closest('[data-mp]'); if (!b) return; irPagina(+b.dataset.mp, b); };
}
function irPagina(p, botao) {
  $$('#mnIndice button').forEach(x => x.classList.toggle('sel', x === botao));
  const img = $('#mnPg' + p), corpo = $('#mnCorpo');
  if (!img) return;
  const ir_ = () => { corpo.scrollTop = p === 1 ? 0 : img.offsetTop - corpo.offsetTop - 6; };
  if (img.complete) ir_(); else { img.loading = 'eager'; img.addEventListener('load', ir_, { once: true }); ir_(); }
}
export function abrirManual(pag = 1) {
  $('#manual').hidden = false;
  // carrega as imagens anteriores para o salto cair no lugar certo
  for (let i = 1; i <= pag; i++) $('#mnPg' + i).loading = 'eager';
  const b = $$('#mnIndice button').find(x => +x.dataset.mp === pag);
  setTimeout(() => irPagina(pag, b), 60);
}
function paginaManualAtual() {
  // na ficha aberta, vai para a seção que está na tela
  const secs = $$('.sec[data-pag]').filter(s => !s.hidden);
  let pag = 1;
  for (const s of secs) { if (s.getBoundingClientRect().top < window.innerHeight * 0.4) pag = +s.dataset.pag; }
  return pag;
}

// ---------- navegação ----------
function ir(h) { location.hash = h; }
function voltar() {
  const r = location.hash;
  if (r.startsWith('#/r/')) db.get('registros', r.slice(4)).then(x => ir(x ? '#/t/' + x.trabalhoId : '#/'));
  else if (r.startsWith('#/m/')) ir('#/t/' + r.slice(4));
  else ir('#/');
}
async function rotear() {
  limpeza.forEach(f => f()); limpeza = [];
  const h = location.hash || '#/';
  rotaAtual = h;
  $('#btVoltar').hidden = h === '#/' || h === '';
  $('#btManual').hidden = false;
  window.scrollTo(0, 0);
  try {
    if (!estado.cfg.aparelho && h !== '#/config') return ir('#/config');
    if (h.startsWith('#/t/')) return telaTrabalho(h.slice(4));
    if (h.startsWith('#/m/')) { const t = await db.get('trabalhos', h.slice(4)); if (!t) return ir('#/'); titulo('Mapa – ' + t.nome); return telaMapa(t, tela, { aoPonto: (p) => navegarPonto(t, p), limpeza, abrirRegistro: id => ir('#/r/' + id) }); }
    if (h.startsWith('#/r/')) return telaRegistro(h.slice(4));
    if (h === '#/config') return telaConfig();
    return telaInicio();
  } catch (e) { console.error(e); tela.innerHTML = `<div class="card">Erro: ${esc(e.message)}</div>`; }
}
function titulo(t) { $('#titulo').textContent = t; }

// ---------- início ----------
async function telaInicio() {
  titulo('MT Campo');
  const trabs = (await db.all('trabalhos')).sort((a, b) => (b.usado || b.criado) - (a.usado || a.criado));
  const regs = await db.all('registros'), fotos = await db.all('fotos'), midias = await db.all('midias');
  tela.innerHTML = `
    <h2>Trabalhos</h2>
    ${trabs.length ? trabs.map(t => {
      const nr = regs.filter(r => r.trabalhoId === t.id).length, nf = fotos.filter(f => f.trabalhoId === t.id).length;
      const np = fotos.filter(f => f.trabalhoId === t.id && !f.enviado).length + regs.filter(r => r.trabalhoId === t.id && r.status === 'finalizado' && r.pendente).length + midias.filter(m => m.trabalhoId === t.id && !m.enviado).length;
      return `<div class="card clic" data-t="${t.id}"><div class="esp"><h3>${esc(t.nome)}</h3>
        <div class="mut">${esc(t.municipio || '')}${t.pontos?.length ? ` • ${t.pontos.length} ponto(s) de referência` : ''}</div>
        <div class="lin" style="margin-top:6px"><span class="tag">${nr} registro(s)</span><span class="tag">${nf} foto(s)</span>${np ? `<span class="tag pend">${np} a enviar</span>` : ''}${t.origem === 'drive' ? '<span class="tag ok">do Drive</span>' : ''}</div></div>
        <div style="font-size:26px;color:#9aa">›</div></div>`;
    }).join('') : '<div class="card vazio">Nenhum trabalho ainda.<br>Busque os trabalhos no Drive ou crie um novo.</div>'}
    <div class="grade3" style="margin-top:14px">
      <button class="bt prim" id="btNovoTrab">+ Novo trabalho</button>
      ${estado.cfg.url ? '<button class="bt" id="btBuscar">↻ Buscar trabalhos no Drive</button>' : ''}
    </div>
    <p class="mut peq" style="text-align:center;margin-top:24px">Aparelho <b>${esc(estado.cfg.aparelho)}</b> • ${esc(estado.cfg.operador || '')} • v${VERSAO_APP}</p>`;
  $$('[data-t]').forEach(el => el.onclick = () => ir('#/t/' + el.dataset.t));
  $('#btNovoTrab').onclick = () => editarTrabalho();
  if ($('#btBuscar')) $('#btBuscar').onclick = buscarTrabalhos;
}

async function buscarTrabalhos() {
  toast('Buscando trabalhos no Drive…', 8000);
  try {
    const r = await baixarConfig();
    let n = 0;
    for (const t of r.trabalhos || []) {
      const atual = await db.get('trabalhos', t.id);
      await db.put('trabalhos', { ...(atual || { criado: Date.now() }), ...t, pontos: (t.pontos || []).map(completarPonto), origem: 'drive' }); n++;
    }
    toast(`${n} trabalho(s) atualizado(s)`);
    // documentos do trabalho (OS, resumo, mapa) para usar sem internet
    let nd = 0;
    for (const t of r.trabalhos || []) for (const doc of t.docs || []) {
      const ja = await db.get('docs', doc.id);
      if (ja && ja.versao === (doc.versao || '')) continue;
      try { await baixarDoc(doc); nd++; } catch (e) { console.warn('doc', doc.nome, e); }
    }
    if (nd) toast(`${n} trabalho(s) e ${nd} documento(s) atualizados`, 3500);
    rotear();
  } catch (e) { toast('Erro ao buscar: ' + e.message, 4000); }
}

function completarPonto(p) {
  const q = { ...p };
  if (q.E != null && q.lat == null) Object.assign(q, deUTM(+q.E, +q.N, +(q.zona || 21), q.hemi || 'S'));
  if (q.lat != null && q.E == null) { const u = paraUTM(+q.lat, +q.lon); Object.assign(q, { E: u.E, N: u.N, zona: u.zona, hemi: u.hemi }); }
  return q;
}

// ---------- trabalho ----------
async function editarTrabalho(t) {
  const novo = !t; t = t || { id: uid(), nome: '', municipio: '', pastaDrive: '', referencia: '', pontos: [], origem: 'local', criado: Date.now() };
  const pts = (t.pontos || []).map(p => `${p.nome};${fmtNum(p.E, 2).replace(/\./g, '')};${fmtNum(p.N, 2).replace(/\./g, '')};${p.zona || 21};${p.nota || ''}`).join('\n');
  const v = await modal(`<h3>${novo ? 'Novo trabalho' : 'Editar trabalho'}</h3>
    <div class="campo"><label class="obrig">Nome (fazenda / serviço)</label><input class="inp" id="tNome" value="${esc(t.nome)}" placeholder="Ex.: Faz Reunidas"></div>
    <div class="campo"><label>Município / UF</label><input class="inp" id="tMun" value="${esc(t.municipio)}" placeholder="Ex.: Sorriso/MT"></div>
    <div class="campo"><label>Pasta no Drive <span class="dica">(nome exato da pasta em Trabalhos)</span></label><input class="inp" id="tPasta" value="${esc(t.pastaDrive)}" placeholder="Igual ao nome, se vazio"></div>
    <div class="campo"><label>Referência <span class="dica">(sai no cabeçalho da ficha)</span></label><input class="inp" id="tRef" value="${esc(t.referencia || '')}" placeholder="Ex.: Notificação SEMA nº …"></div>
    <div class="campo"><label>Pontos de referência <span class="dica">(um por linha: Nome;E;N;fuso;nota)</span></label>
      <textarea class="inp" id="tPts" rows="5" placeholder="P1;641810,42;8575561,66;21;Reservatório no CAR">${esc(pts)}</textarea>
      <button class="bt" id="tImp" style="margin-top:8px">Importar CSV</button></div>`,
    [...(novo ? [] : [{ t: 'Apagar trabalho', cls: 'perigo', v: 'apagar' }]), { t: 'Cancelar', v: null }, { t: 'Salvar', cls: 'prim', v: (c) => {
      const nome = $('#tNome', c).value.trim(); if (!nome) { toast('Informe o nome'); return undefined; }
      try { return { nome, municipio: $('#tMun', c).value.trim(), pastaDrive: $('#tPasta', c).value.trim(), referencia: $('#tRef', c).value.trim(), pontos: lerPontos($('#tPts', c).value) }; }
      catch (e) { toast(e.message, 4000); return undefined; }
    } }],
    (c) => { $('#tImp', c).onclick = () => importarCSV(txt => { $('#tPts', c).value = csvParaLinhas(txt); }); });
  if (v === 'apagar') {
    const regs = (await db.porIndice('registros', 'trabalho', t.id)).length, fot = await db.porIndice('fotos', 'trabalho', t.id);
    const pend = fot.filter(f => !f.enviado).length;
    if (!await confirmar(`Apagar <b>${esc(t.nome)}</b> deste aparelho? (${regs} registro(s), ${fot.length} foto(s)${pend ? `, <b style="color:#c62828">${pend} AINDA NÃO ENVIADA(S)</b>` : ''}). O que já está no Drive não é apagado.`, 'Apagar', 'perigo')) return;
    for (const f of fot) await db.del('fotos', f.id);
    for (const r of await db.porIndice('registros', 'trabalho', t.id)) await db.del('registros', r.id);
    await db.del('trabalhos', t.id); await contarPendentes(); return ir('#/');
  }
  if (!v) return;
  Object.assign(t, v); if (!t.pastaDrive) t.pastaDrive = t.nome;
  await db.put('trabalhos', t);
  if (novo) ir('#/t/' + t.id); else rotear();
}

function lerPontos(txt) {
  return txt.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => {
    const [nome, E, N, zona, ...nota] = l.split(';');
    const num = s => parseFloat(String(s || '').replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    const e = num(E), n = num(N);
    if (!nome || isNaN(e) || isNaN(n)) throw new Error(`Linha ${i + 1} inválida: use Nome;E;N;fuso;nota`);
    return completarPonto({ nome: nome.trim(), E: e, N: n, zona: parseInt(zona) || 21, hemi: 'S', nota: nota.join(';').trim() });
  });
}
function csvParaLinhas(txt) {
  const L = txt.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
  const cab = L[0].split(/[;,\t]/).map(s => s.trim().toLowerCase());
  const iN = cab.findIndex(c => /^(nome|ponto|name)$/.test(c)), iE = cab.findIndex(c => /^e(_m)?$|^este|^x$/.test(c)), iNN = cab.findIndex(c => /^n(_m)?$|^norte|^y$/.test(c));
  const iT = cab.findIndex(c => /tipo|nota|obs/.test(c));
  if (iN < 0 || iE < 0 || iNN < 0) { toast('CSV precisa das colunas Nome, E e N'); return ''; }
  return L.slice(1).map(l => { const c = l.split(';').length > 2 ? l.split(';') : l.split(','); return `${c[iN]};${c[iE]};${c[iNN]};21;${iT >= 0 ? c[iT] : ''}`; }).join('\n');
}
function importarCSV(fn) {
  const inp = $('#inArquivo'); inp.accept = '.csv,.txt,text/csv,text/plain';
  inp.onchange = async () => { const f = inp.files[0]; inp.value = ''; if (f) fn(await f.text()); };
  inp.click();
}

async function telaTrabalho(id) {
  const t = await db.get('trabalhos', id); if (!t) return ir('#/');
  t.usado = Date.now(); db.put('trabalhos', t);
  titulo(t.nome);
  const regs = (await db.porIndice('registros', 'trabalho', id)).sort((a, b) => b.atualizado - a.atualizado);
  const fotos = await db.porIndice('fotos', 'trabalho', id);
  const midiasT = await db.porIndice('midias', 'trabalho', id);
  const mods = modelosDoTrabalho(t), temManual = mods.some(k => MODELOS[k].manual);
  const docsLocais = Object.fromEntries((await db.all('docs')).map(x => [x.id, x]));
  $('#btManual').hidden = !temManual;
  tela.innerHTML = `
    ${temManual ? `<button class="cardManual" id="btCardManual"><span class="ico">📖</span><span><b>Manual de preenchimento da ficha</b><br><span class="mut peq">Leia antes de começar. Durante a ficha, toque em 📖 no topo ou em “? Manual” em cada seção.</span></span></button>` : ''}
    ${t.referencia ? `<div class="card" style="padding:10px 14px"><div class="mut peq">${esc(t.referencia)}</div></div>` : ''}
    ${t.camadas?.length || t.mapa ? `<button class="cardManual" id="btMapa"><span class="ico">🗺️</span><span><b>Mapa do trabalho</b><br><span class="mut peq">Áreas, pontos e sua posição em tempo real (GPS do aparelho ou Garmin GLO 2), sem internet</span></span></button>` : ''}
    ${t.docs?.filter(x => !x.oculto).length ? `<h2>Documentos do trabalho</h2><div class="card">${t.docs.filter(x => !x.oculto).map(x => `
      <div class="lin" style="align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #e5e8ef">
        <div style="font-size:22px">📄</div><div class="esp"><b>${esc(x.nome)}</b><div class="mut peq">${esc(x.desc || '')}${docsLocais[x.id] ? ` • no aparelho (${fmtMB(docsLocais[x.id].blob.size)})` : ' • ainda não baixado'}</div></div>
        <button class="bt" data-doc="${esc(x.id)}">${docsLocais[x.id] ? 'Abrir' : 'Baixar'}</button></div>`).join('')}
      <p class="mut peq" style="margin-top:6px">“Abrir” mostra as opções do aparelho: use <b>Avenza Maps</b> para o mapa e <b>Arquivos/Livros</b> para os PDFs.</p></div>` : ''}
    ${t.pontos?.length ? `<h2>Pontos de referência</h2><div class="card" id="listaPts">${t.pontos.map((p, i) => `
      <div class="pontoLin" data-p="${i}"><div class="seta"><i>↑</i></div>
        <div class="esp"><b>${esc(p.nome)}</b> <span class="mut peq">E ${fmtNum(p.E)} • N ${fmtNum(p.N)}</span><div class="mut peq">${esc(p.nota || '')}</div></div>
        <div style="text-align:right"><b class="dist">—</b><div class="mut peq rumo"></div></div></div>`).join('')}</div>` : ''}
    <h2>Novo registro</h2>
    <div class="grade3">${mods.map(k => [k, MODELOS[k]]).map(([k, m]) => `<button class="novo" data-m="${k}"><b>+ ${esc(m.nome)}</b><span>${esc(m.descricao)}</span></button>`).join('')}</div>
    <h2>Registros deste aparelho</h2>
    ${regs.length ? regs.map(r => {
      const nf = fotos.filter(f => f.registroId === r.id).length, pend = fotos.filter(f => f.registroId === r.id && !f.enviado).length + midiasT.filter(m => m.registroId === r.id && !m.enviado).length;
      const ng = midiasT.filter(m => m.registroId === r.id).length;
      const st = r.status === 'finalizado' ? (r.pendente || pend ? '<span class="tag pend">finalizada • a enviar</span>' : '<span class="tag ok">enviada ✓</span>') : `<span class="tag rasc">rascunho${r.enviadoEm ? ' (editada)' : ''}</span>`;
      return `<div class="card clic" data-r="${r.id}"><div class="esp"><h3>${esc(r.dados.ponto || 'Sem ponto')} – ${esc(MODELOS[r.modelo].nome)}</h3>
        <div class="mut peq">${dataBR(r.dados.data)} • ${nf} foto(s)${ng ? ` • ${ng} gravação(ões)` : ''}${pend ? ` (${pend} a enviar)` : ''}</div><div class="lin" style="margin-top:6px">${st}${r.dados.dano === 'Sim' ? '<span class="tag erro">indício de dano</span>' : ''}</div></div><div style="font-size:26px;color:#9aa">›</div></div>`;
    }).join('') : '<div class="card vazio">Nenhum registro ainda.</div>'}
    <div class="grade3" style="margin-top:18px">
      <button class="bt" id="btEditT">Editar trabalho / pontos</button>
      <button class="bt" id="btBackup">Exportar backup (ZIP)</button>
    </div>
    <p class="mut peq" style="margin-top:12px">Pasta no Drive: ${esc(textoDestino(t))}</p>`;
  $$('[data-m]').forEach(b => b.onclick = () => novoRegistro(t, b.dataset.m));
  $$('[data-r]').forEach(b => b.onclick = () => ir('#/r/' + b.dataset.r));
  $$('[data-p]').forEach(b => b.onclick = () => navegarPonto(t, t.pontos[+b.dataset.p]));
  $('#btEditT').onclick = () => editarTrabalho(t);
  if ($('#btCardManual')) $('#btCardManual').onclick = () => abrirManual(1);
  if ($('#btMapa')) $('#btMapa').onclick = () => ir('#/m/' + t.id);
  $('#btBackup').onclick = () => exportarBackup(t);
  $$('[data-doc]').forEach(b => b.onclick = async () => {
    const doc = t.docs.find(x => x.id === b.dataset.doc);
    let loc = await db.get('docs', doc.id);
    if (!loc) {
      if (!estado.cfg.url) { toast('Envio ao Drive não configurado'); return; }
      b.disabled = true; b.textContent = 'Baixando…';
      try { loc = await baixarDoc(doc); } catch (e) { toast('Não consegui baixar: ' + e.message, 4000); }
      b.disabled = false; if (!loc) { b.textContent = 'Baixar'; return; }
      return rotear();
    }
    compartilharArquivo(new File([loc.blob], loc.nome, { type: loc.mime || 'application/pdf' }));
  });
  const atualizar = () => {
    const p = estado.pos, az = azimuteAtual();
    $$('#listaPts .pontoLin').forEach(el => {
      const q = t.pontos[+el.dataset.p];
      if (!p || q.lat == null) return;
      const d = distancia(p.lat, p.lon, q.lat, q.lon), b = rumo(p.lat, p.lon, q.lat, q.lon);
      $('.dist', el).textContent = fmtDist(d);
      $('.rumo', el).textContent = `${fmtNum(b)}° ${cardeal(b)}`;
      $('.seta i', el).style.transform = `rotate(${az ? b - az.az : b}deg)`;
    });
  };
  estado.ouvintes.add(atualizar); limpeza.push(() => estado.ouvintes.delete(atualizar)); atualizar();
}

function navegarPonto(t, q) {
  modal(`<h3>Ir até ${esc(q.nome)}</h3>
    <div style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px 0">
      <div id="navSeta" style="font-size:120px;line-height:1;color:#1F3A93;transition:transform .3s">↑</div>
      <div id="navDist" style="font-size:34px;font-weight:800">—</div>
      <div id="navInfo" class="mut" style="text-align:center"></div></div>
    <p class="mut peq">A seta aponta para o ponto quando a bússola está ativa; sem bússola, ela mostra o rumo a partir do norte. ${esc(q.nota || '')}</p>`,
    [{ t: 'Fechar', v: false }, { t: `Nova ficha em ${q.nome}`, cls: 'prim', v: true }],
    () => {
      ativarBussola();
      const f = () => {
        const p = estado.pos, az = azimuteAtual(); if (!p || !$('#navDist')) return;
        const d = distancia(p.lat, p.lon, q.lat, q.lon), b = rumo(p.lat, p.lon, q.lat, q.lon);
        $('#navDist').textContent = fmtDist(d);
        $('#navInfo').innerHTML = `Rumo ${fmtNum(b)}° ${cardeal(b)} • precisão do GPS ±${fmtNum(p.acc)} m${d < Math.max(10, p.acc) ? '<br><b style="color:#2e7d32">Você está no ponto</b>' : ''}`;
        $('#navSeta').style.transform = `rotate(${az ? b - az.az : b}deg)`;
      };
      estado.ouvintes.add(f); f();
      const obs = new MutationObserver(() => { if ($('#modal').hidden) { estado.ouvintes.delete(f); obs.disconnect(); } });
      obs.observe($('#modal'), { attributes: true });
    }).then(v => { if (v) novoRegistro(t, modelosDoTrabalho(t).find(k => !MODELOS[k].ata) || 'vistoria', q); });
}

async function novoRegistro(t, modelo, ponto) {
  const r = { id: uid(), trabalhoId: t.id, modelo, status: 'rascunho', pendente: false, criado: Date.now(), atualizado: Date.now(),
    dados: { data: hojeISO(), hora_inicio: horaHM(), equipe: estado.cfg.equipe || '', responsavel: estado.cfg.operador || '' } };
  if (ponto) aplicarPonto(r, ponto);
  if (MODELOS[modelo].ata) prepararAta(r, t);
  await db.put('registros', r);
  ir('#/r/' + r.id);
  if (MODELOS[modelo].manual && !(await db.getKV('manualVisto'))) {
    await db.setKV('manualVisto', true);
    const v = await modal('<h3>📖 Manual de preenchimento</h3><p>Primeira ficha neste aparelho. Quer ver o manual antes de começar? Ele explica cada seção com figuras de exemplo.</p><p class="mut peq">Ele fica sempre disponível no botão 📖 do topo e no “? Manual” de cada seção.</p>',
      [{ t: 'Agora não', v: false }, { t: 'Abrir o manual', cls: 'prim', v: true }]);
    if (v) abrirManual(1);
  }
}
function aplicarPonto(r, p) {
  r.dados.ponto = p.nome;
  r.dados.coord_notificada = `E ${fmtNum(p.E, 2)}  N ${fmtNum(p.N, 2)} (UTM ${p.zona}${p.hemi || 'S'})`;
  if (!r.dados.situacao_car && p.nota) r.dados.situacao_car = p.nota;
}

// ---------- registro (formulário) ----------
async function telaRegistro(id) {
  const r = await db.get('registros', id); if (!r) return ir('#/');
  const t = await db.get('trabalhos', r.trabalhoId); if (!t) return ir('#/');
  const M = MODELOS[r.modelo];
  titulo(`${r.dados.ponto || 'Novo'} – ${M.curto}`);
  $('#btManual').hidden = !M.manual;
  let fotos = (await db.porIndice('fotos', 'registro', id)).filter(f => f.tipo === 'foto').sort((a, b) => a.criado - b.criado);
  const d = r.dados;
  let tSalvar = null;
  const gravar = async () => { tSalvar = null; r.atualizado = Date.now(); if (r.status === 'finalizado') { r.status = 'rascunho'; toast('Ficha alterada: finalize de novo para reenviar'); renderBarra(); } await db.put('registros', r); };
  const salvar = (imediato) => { clearTimeout(tSalvar); if (imediato) return gravar(); tSalvar = setTimeout(gravar, 500); };
  const descarregar = async () => { if (tSalvar) { clearTimeout(tSalvar); await gravar(); } };
  const ac = new AbortController();
  limpeza.push(() => { if (tSalvar) { clearTimeout(tSalvar); gravar(); } ac.abort(); });

  const campoHTML = (c) => {
    const v = d[c.k], oculto = c.se && !condicao(c.se, d);
    const rot = `<div class="rot ${c.obrig ? 'obrig' : ''}">${esc(c.l)}${c.dica ? ` <span class="dica">– ${esc(c.dica)}</span>` : ''}</div>`;
    let corpo = '';
    switch (c.t) {
      case 'ponto': {
        const ops = (t.pontos || []).map(p => p.nome);
        corpo = `<div class="ops">${ops.map(o => `<button class="op ${v === o ? 'sel' : ''}" data-ponto="${esc(o)}">${esc(o)}</button>`).join('')}</div>
          <input type="text" data-k="ponto" value="${esc(v || '')}" placeholder="${ops.length ? 'Ou digite (ex.: EXTRA1)' : 'Ex.: P1, EXTRA1'}" style="margin-top:8px" autocapitalize="characters">`;
        break;
      }
      case 'texto': corpo = `<input type="text" data-k="${c.k}" value="${esc(v || '')}" ${c.soLeitura ? 'readonly style="background:#eef1f6"' : ''}>`; break;
      case 'area': corpo = `<textarea data-k="${c.k}" ${c.grande ? 'style="min-height:220px"' : ''} ${c.max ? `maxlength="${c.max}"` : ''}>${esc(v || '')}</textarea>${c.max ? `<div class="mut peq" style="text-align:right" id="cont_${c.k}">${(v || '').length}/${c.max}</div>` : ''}`; break;
      case 'num': corpo = `<input type="text" inputmode="decimal" data-k="${c.k}" value="${esc(v ?? '')}" placeholder="0,0">`; break;
      case 'data': corpo = `<input type="date" data-k="${c.k}" value="${esc(v || '')}">`; break;
      case 'hora': corpo = `<div class="horaBox"><input type="time" data-k="${c.k}" value="${esc(v || '')}"><button class="bt" data-agora="${c.k}">Agora</button></div>`; break;
      case 'radio': case 'sn': case 'multi': {
        const ops = c.t === 'sn' ? ['Sim', 'Não'] : [...c.op, ...(c.outro ? ['Outro'] : [])];
        const sel = o => c.t === 'multi' ? (v || []).includes(o) : v === o;
        corpo = `<div class="ops">${ops.map(o => `<button class="op ${sel(o) ? 'sel' : ''} ${c.destaque && o === 'Sim' ? 'sim' : ''}" data-op="${esc(o)}" data-c="${c.k}" data-tipo="${c.t}">${esc(o)}</button>`).join('')}</div>
          ${c.outro ? `<input type="text" data-k="${c.k}_outro" value="${esc(d[c.k + '_outro'] || '')}" placeholder="Descreva o outro" style="margin-top:8px" ${sel('Outro') ? '' : 'hidden'}>` : ''}`;
        break;
      }
      case 'coord': {
        corpo = `<div class="coordBox"><div class="vals" id="cv_${c.k}">${esc(coordTxt(v) || 'Ainda não capturada')}</div><div class="mut peq" id="cd_${c.k}"></div>
          <div class="grid2"><button class="bt prim" data-gps="${c.k}">Capturar agora</button><button class="bt" data-media="${c.k}">Média 30 s</button></div>
          <button class="bt cheio" data-manual="${c.k}" style="margin-top:8px">Digitar (GNSS / outro aparelho)</button></div>`;
        break;
      }
      case 'croqui': corpo = `<div id="cq_${c.k}"></div><button class="bt" data-croqui="${c.k}">${v && v.length ? 'Editar croqui' : 'Desenhar croqui'}</button>`; break;
      case 'equipe': corpo = `<div id="ata_equipe">${htmlEquipe(d)}</div>`; break;
      case 'pessoas': corpo = `<div id="ata_pessoas">${htmlPessoas(d)}</div>`; break;
      case 'assinaturas': corpo = `<div id="ata_assin">${htmlAssinaturas(d)}</div>`; break;
      case 'midia': corpo = `<div id="md_${c.k}"></div>
        <div class="grade3" style="margin-top:8px"><button class="bt ouro" data-gravar="audio" data-gk="${c.k}">🎙 Gravar áudio</button>
        <button class="bt ouro" data-gravar="video" data-gk="${c.k}">🎥 Gravar vídeo</button>
        <button class="bt" data-gravar="arquivo" data-gk="${c.k}">📁 Anexar arquivo</button></div>`; break;
    }
    return `<div class="campo ${c.destaque ? 'destaque' : ''}" data-campo="${c.k}" ${oculto ? 'hidden' : ''}>${rot}${corpo}</div>`;
  };

  tela.innerHTML = `
    <div class="card" style="padding:10px 14px"><div class="lin"><span class="tag">${esc(M.nome)}</span><span class="mut peq">${esc(t.nome)}${t.municipio ? ' – ' + esc(t.municipio) : ''}</span></div></div>
    ${M.secoes.map((s, i) => `<div class="sec" data-sec="${i}" ${s.pag ? `data-pag="${s.pag}"` : ''} ${secaoVisivel(s, d) ? '' : 'hidden'}><h3>${esc(s.t)}${s.pag ? `<button class="secManual" data-manualpag="${s.pag}">? Manual</button>` : ''}</h3><div class="corpo">${s.campos.map(campoHTML).join('')}</div></div>`).join('')}
    <div class="sec"><h3 id="tituloFotos">Fotos (${fotos.length})</h3><div class="corpo"><div class="fotos" id="gradeFotos"></div>
      <p class="mut peq" id="dicaNome"></p></div></div>
    <button class="bt perigo cheio" id="btApagarReg" style="margin-top:6px">Apagar este registro</button>
    <div class="barraAcoes" id="barra"></div>`;

  const renderBarra = () => {
    $('#barra').innerHTML = `<button class="bt ouro" id="btFoto">📷 Fotografar</button>
      <button class="bt prim" id="btFinal">${r.status === 'finalizado' ? (r.pendente ? '✓ Finalizada (a enviar)' : '✓ Enviada – ver PDF') : '✓ Finalizar ficha'}</button>`;
    $('#btFoto').onclick = fotografar; $('#btFinal').onclick = finalizar;
  };
  const renderFotos = async () => {
    fotos = (await db.porIndice('fotos', 'registro', id)).filter(f => f.tipo === 'foto').sort((a, b) => a.criado - b.criado);
    if (!$('#tituloFotos')) return;
    $('#tituloFotos').textContent = `Fotos (${fotos.length})`;
    $('#gradeFotos').innerHTML = fotos.map(f => `<button class="foto" data-f="${f.id}"><img src="${URL.createObjectURL(f.mini)}" alt=""><span class="st">${f.enviado ? '✓' : '⇪'}</span><span class="leg">${esc(f.nome.replace('.jpg', ''))}${f.meta.obs ? ' • ' + esc(f.meta.obs) : ''}</span></button>`).join('') || '<div class="mut">Nenhuma foto ainda.</div>';
    $$('[data-f]').forEach(b => b.onclick = () => verFoto(fotos.find(x => x.id === b.dataset.f)));
  };
  const renderCroqui = async (k) => {
    const el = $('#cq_' + k); if (!el) return;
    if (d[k] && d[k].length) { const b = await croquiParaBlob(d[k], 700); el.innerHTML = `<img class="croquiMini" src="${URL.createObjectURL(b)}">`; } else el.innerHTML = '';
  };
  const renderMidias = async (k) => {
    const el = $('#md_' + k); if (!el) return;
    const loc = Object.fromEntries((await db.porIndice('midias', 'registro', id)).map(m => [m.id, m]));
    el.innerHTML = htmlListaMidias(d[k] || [], loc);
  };
  const renderAta = () => {
    if ($('#ata_equipe')) $('#ata_equipe').innerHTML = htmlEquipe(d);
    if ($('#ata_pessoas')) $('#ata_pessoas').innerHTML = htmlPessoas(d);
    if ($('#ata_assin')) $('#ata_assin').innerHTML = htmlAssinaturas(d);
  };
  const atualizarVisibilidade = () => {
    M.secoes.forEach((s, i) => { $(`[data-sec="${i}"]`).hidden = !secaoVisivel(s, d); s.campos.forEach(c => { if (c.se) $(`[data-campo="${c.k}"]`).hidden = !condicao(c.se, d); }); });
  };
  const mostrarCoord = (k) => {
    $('#cv_' + k).textContent = coordTxt(d[k]) || 'Ainda não capturada';
    const ref = (t.pontos || []).find(p => p.nome === d.ponto);
    $('#cd_' + k).textContent = d[k]?.lat != null && ref?.lat != null ? `Distância até a coordenada de referência de ${ref.nome}: ${fmtDist(distancia(d[k].lat, d[k].lon, ref.lat, ref.lon))}` : '';
  };

  const dicaNome = () => { $('#dicaNome').textContent = d.ponto ? `As fotos recebem o nome ${limparNome(d.ponto)}_${estado.cfg.aparelho}_001… e vão para a pasta ${limparNome(d.ponto)} no Drive.` : 'Escolha o ponto antes de fotografar: o nome das fotos começa pelo ponto.'; };
  renderBarra(); renderFotos(); dicaNome();
  M.secoes.forEach(s => s.campos.forEach(c => { if (c.t === 'croqui') renderCroqui(c.k); if (c.t === 'coord') mostrarCoord(c.k); if (c.t === 'midia') renderMidias(c.k); }));
  const ouvMid = () => M.secoes.forEach(s => s.campos.forEach(c => { if (c.t === 'midia') renderMidias(c.k); }));
  fila.ouvintes.add(ouvMid); limpeza.push(() => fila.ouvintes.delete(ouvMid));

  // eventos
  tela.addEventListener('input', e => {
    if (inputAta(e.target, d)) { salvar(); if (e.target.dataset.ek === 'funcao' && $('#ata_assin')) $('#ata_assin').innerHTML = htmlAssinaturas(d); return; }
    const k = e.target.dataset.k; if (!k) return;
    d[k] = e.target.value;
    const ct = $('#cont_' + k); if (ct) ct.textContent = `${d[k].length}/${e.target.maxLength}`;
    if (k === 'ponto') { d.ponto = e.target.value.toUpperCase().trim(); $$('[data-ponto]').forEach(b => b.classList.toggle('sel', b.dataset.ponto === d.ponto)); titulo(`${d.ponto || 'Novo'} – ${M.curto}`); dicaNome(); }
    salvar();
  }, { signal: ac.signal });
  tela.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.manualpag) { abrirManual(+b.dataset.manualpag); return; }
    if (b.dataset.ponto) {
      if (fotos.length && d.ponto && d.ponto !== b.dataset.ponto && !await confirmar('Já existem fotos com o nome do ponto anterior. Os nomes das fotos já tiradas não mudam. Trocar o ponto mesmo assim?')) return;
      const p = t.pontos.find(x => x.nome === b.dataset.ponto); aplicarPonto(r, p);
      $$('[data-ponto]').forEach(x => x.classList.toggle('sel', x === b));
      $('[data-k="ponto"]').value = d.ponto;
      const cn = $('[data-k="coord_notificada"]'); if (cn) cn.value = d.coord_notificada;
      const sc = $('[data-k="situacao_car"]'); if (sc) sc.value = d.situacao_car || '';
      titulo(`${d.ponto} – ${M.curto}`); dicaNome(); salvar(true); return;
    }
    if (b.dataset.op) {
      const k = b.dataset.c, o = b.dataset.op;
      if (b.dataset.tipo === 'multi') { const a = new Set(d[k] || []); a.has(o) ? a.delete(o) : a.add(o); d[k] = [...a]; b.classList.toggle('sel'); }
      else { d[k] = d[k] === o ? '' : o; $$(`[data-c="${k}"]`).forEach(x => x.classList.toggle('sel', x.dataset.op === d[k])); }
      const out = $(`[data-k="${k}_outro"]`); if (out) out.hidden = !(Array.isArray(d[k]) ? d[k].includes('Outro') : d[k] === 'Outro');
      atualizarVisibilidade(); salvar(); return;
    }
    if (b.dataset.agora) { d[b.dataset.agora] = horaHM(); $(`[data-k="${b.dataset.agora}"]`).value = d[b.dataset.agora]; salvar(); return; }
    if (b.dataset.gps) {
      const k = b.dataset.gps; let p = estado.pos;
      if (!p || idadePos() > 10) {
        b.disabled = true; b.textContent = 'Lendo GPS…';
        try { p = await lerAgora(20); } catch (err) { toast(err.message + '. Tente de novo ou use “Digitar”.', 3500); }
        b.disabled = false; b.textContent = 'Capturar agora';
        if (!p || idadePos() > 10) return;
      }
      if (p.acc > 30 && !await confirmar(`A precisão agora é de ±${fmtNum(p.acc)} m (ruim). Gravar mesmo assim?`, 'Gravar')) return;
      const u = paraUTM(p.lat, p.lon);
      d[k] = { lat: p.lat, lon: p.lon, E: u.E, N: u.N, zona: u.zona, hemi: u.hemi, alt: p.alt, acc: p.acc, ts: Date.now() };
      mostrarCoord(k); salvar(); toast('Coordenada gravada'); return;
    }
    if (b.dataset.media) {
      const k = b.dataset.media; b.disabled = true;
      try {
        const m = await mediaGPS(30, (n, acc) => { b.textContent = `Lendo… ${n} (±${fmtNum(acc)} m)`; });
        const u = paraUTM(m.lat, m.lon); d[k] = { ...m, E: u.E, N: u.N, zona: u.zona, hemi: u.hemi };
        mostrarCoord(k); salvar(); toast(`Média de ${m.n} leituras gravada`);
      } catch (err) { toast(err.message); }
      b.disabled = false; b.textContent = 'Média 30 s'; return;
    }
    if (b.dataset.manual) {
      const k = b.dataset.manual, a = d[k] || {};
      const v = await modal(`<h3>Digitar coordenada</h3><p class="mut">SIRGAS 2000 / UTM (do GNSS, do GLO 2 ou de outro aparelho).</p>
        <div class="campo"><label>E (m)</label><input class="inp" id="mE" inputmode="decimal" value="${a.E != null ? String(Math.round(a.E * 100) / 100).replace('.', ',') : ''}"></div>
        <div class="campo"><label>N (m)</label><input class="inp" id="mN" inputmode="decimal" value="${a.N != null ? String(Math.round(a.N * 100) / 100).replace('.', ',') : ''}"></div>
        <div class="campo"><label>Fuso</label><input class="inp" id="mZ" inputmode="numeric" value="${a.zona || (estado.pos ? paraUTM(estado.pos.lat, estado.pos.lon).zona : 21)}"></div>
        <div class="campo"><label>Altitude (m, opcional)</label><input class="inp" id="mA" inputmode="decimal" value="${a.alt != null ? String(a.alt).replace('.', ',') : ''}"></div>`,
        [{ t: 'Cancelar', v: null }, { t: 'Gravar', cls: 'prim', v: c => {
          const n = s => parseFloat(s.replace(/\s/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.'));
          const E = n($('#mE', c).value), N = n($('#mN', c).value), z = parseInt($('#mZ', c).value) || 21, al = n($('#mA', c).value);
          if (isNaN(E) || isNaN(N) || E < 100000 || E > 900000 || N < 1000000 || N > 10000000) { toast('Confira E e N (em metros, UTM)'); return undefined; }
          return { E, N, zona: z, hemi: 'S', alt: isNaN(al) ? null : al, manual: true, ...deUTM(E, N, z, 'S'), ts: Date.now() };
        } }]);
      if (v) { d[k] = v; mostrarCoord(k); salvar(); }
      return;
    }
    if (M.ata && await cliqueAta(b, { r, t, salvar, render: renderAta })) return;
    if (b.dataset.gravar) {
      const k = b.dataset.gk;
      await descarregar();
      const x = await novaGravacao(b.dataset.gravar, { trabalho: t, registro: r });
      if (x) { d[k] = [...(d[k] || []), x]; await salvar(true); renderMidias(k); await contarPendentes(); autoEnviar(8000); }
      return;
    }
    if (b.dataset.vermidia) {
      await verMidia(b.dataset.vermidia, async (mid) => {
        M.secoes.forEach(s => s.campos.forEach(c => { if (c.t === 'midia' && d[c.k]) d[c.k] = d[c.k].filter(x => x.id !== mid); }));
        await salvar(true); await contarPendentes(); ouvMid();
      });
      return;
    }
    if (b.dataset.croqui) {
      const k = b.dataset.croqui, v = await abrirCroqui(d[k]);
      if (v) { d[k] = v; b.textContent = v.length ? 'Editar croqui' : 'Desenhar croqui'; renderCroqui(k); salvar(true); }
      return;
    }
  }, { signal: ac.signal });
  $('#btApagarReg').onclick = async () => {
    const mids = await db.porIndice('midias', 'registro', id);
    const pend = fotos.filter(f => !f.enviado).length + mids.filter(m => !m.enviado).length;
    if (!await confirmar(`Apagar este registro, suas ${fotos.length} foto(s)${mids.length ? ` e ${mids.length} gravação(ões)` : ''} deste aparelho?${pend ? ` <b style="color:#c62828">${pend} arquivo(s) ainda não foram enviados.</b>` : ''} O que já está no Drive continua lá.`, 'Apagar', 'perigo')) return;
    for (const f of await db.porIndice('fotos', 'registro', id)) await db.del('fotos', f.id);
    for (const m of mids) await db.del('midias', m.id);
    await db.del('registros', id); await contarPendentes(); ir('#/t/' + t.id);
  };

  async function fotografar() {
    ativarBussola();
    if (!d.ponto) { toast('Escolha o ponto antes de fotografar'); $('[data-campo="ponto"]').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    await descarregar();
    abrirCamera({ trabalho: t, registro: r, presets: M.fotosSugeridas,
      aoSalvar: async () => { await contarPendentes(); autoEnviar(8000); },
      aoFechar: () => { if (rotaAtual === '#/r/' + id) renderFotos(); } });
  }

  async function finalizar() {
    if (r.status === 'finalizado') {
      const pdf = await gerarPDF(r, t, await db.porIndice('fotos', 'registro', id));
      return compartilharArquivo(new File([pdf], `Ficha_${limparNome(d.ponto)}_${limparNome(estado.cfg.aparelho)}.pdf`, { type: 'application/pdf' }));
    }
    const faltam = M.secoes.flatMap(s => s.campos).filter(c => c.obrig && !d[c.k]).map(c => c.l);
    if (faltam.length) { toast('Preencha: ' + faltam.join(', '), 4000); return; }
    const avisos = [];
    if (M.secoes.some(s => s.campos.some(c => c.k === 'coord_medida')) && !d.coord_medida) avisos.push('a coordenada medida não foi capturada');
    if (!fotos.length && !['vistoria', 'pericia_info'].includes(r.modelo)) avisos.push('não há fotos');
    if (M.ata) {
      if (!fotos.some(f => /^Grupo – início/.test(f.meta.obs || ''))) avisos.push('falta a foto do grupo no início');
      if (!fotos.some(f => /^Grupo – término/.test(f.meta.obs || ''))) avisos.push('falta a foto do grupo no término');
      const falt = signatarios(d).filter(s => !d.assinaturas?.[s.chave]).length;
      if (falt) avisos.push(`${falt} pessoa(s) ainda não assinaram`);
    }
    if (avisos.length && !await confirmar(`Atenção: ${avisos.join(' e ')}. Finalizar mesmo assim?`, 'Finalizar')) return;
    if (!d.hora_fim && M.secoes.some(s => s.campos.some(c => c.k === 'hora_fim'))) d.hora_fim = horaHM();
    // sufixo se já houver outra ficha do mesmo ponto neste aparelho
    if (r.sufixo == null) {
      const outras = (await db.porIndice('registros', 'trabalho', t.id)).filter(x => x.id !== r.id && x.modelo === r.modelo && x.dados.ponto === d.ponto && x.sufixo != null);
      const iguais = (await db.porIndice('registros', 'trabalho', t.id)).filter(x => x.id !== r.id && x.modelo === r.modelo && x.dados.ponto === d.ponto);
      r.sufixo = iguais.length ? String(Math.max(1, ...outras.map(x => +x.sufixo || 1)) + 1) : '';
    }
    r.status = 'finalizado'; r.pendente = true; r.atualizado = Date.now(); r.finalizadoEm = Date.now();
    await db.put('registros', r); await contarPendentes();
    toast(estado.cfg.url ? 'Ficha finalizada. Será enviada ao Drive quando houver internet.' : 'Ficha finalizada (envio ainda não configurado).', 3500);
    autoEnviar(1500);
    ir('#/t/' + t.id);
  }

  function verFoto(f) {
    const m = f.meta;
    modal(`<img class="grande" src="${URL.createObjectURL(f.blob)}"><p class="mono" style="margin-top:8px">${esc(f.nome)}</p>
      <table class="tab"><tr><td>Observação</td><td>${esc(m.obs || '—')}</td></tr>
      <tr><td>Coordenada</td><td>${m.E != null ? `E ${fmtNum(m.E)} N ${fmtNum(m.N)} (±${fmtNum(m.acc)} m)` : 'sem GPS'}</td></tr>
      <tr><td>Altitude / direção</td><td>${m.alt != null ? fmtNum(m.alt) + ' m' : '—'} / ${m.az != null ? `${fmtNum(m.az)}° ${cardeal(m.az)}` : '—'}</td></tr>
      <tr><td>Data e hora</td><td>${dataHoraBR(m.ts)}</td></tr><tr><td>Envio</td><td>${f.enviado ? 'enviada ✓' : 'aguardando'}</td></tr></table>
      <p class="mut peq">As informações já estão gravadas na imagem; não dá para alterá-las depois.</p>`,
      [{ t: 'Apagar foto', cls: 'perigo', v: 'apagar' }, { t: 'Compartilhar', v: 'share' }, { t: 'Fechar', cls: 'prim', v: null }]).then(async v => {
      if (v === 'share') compartilharArquivo(new File([f.blob], f.nome, { type: 'image/jpeg' }));
      if (v === 'apagar' && await confirmar(`Apagar ${f.nome}?${f.enviado ? ' (a cópia no Drive continua lá)' : ' Ela ainda não foi enviada.'}`, 'Apagar', 'perigo')) {
        await db.del('fotos', f.id); await contarPendentes(); renderFotos();
      }
    });
  }
}

async function compartilharArquivo(file) {
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: file.name }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
}

async function exportarBackup(t) {
  if (!window.JSZip) { toast('Aguarde o app carregar e tente de novo'); return; }
  toast('Gerando o backup…', 20000);
  const z = new window.JSZip(), base = limparNome(t.nome);
  const regs = await db.porIndice('registros', 'trabalho', t.id), fotos = await db.porIndice('fotos', 'trabalho', t.id);
  z.file(`${base}/trabalho.json`, JSON.stringify(t, null, 1));
  for (const r of regs) {
    const pasta = `${base}/${r.dados.data || 'sem_data'}/${limparNome(r.dados.ponto)}`;
    z.file(`${pasta}/Ficha_${limparNome(r.dados.ponto)}_${limparNome(estado.cfg.aparelho)}${r.sufixo ? '_' + r.sufixo : ''}.json`, JSON.stringify(r, null, 1));
    try { z.file(`${pasta}/Ficha_${limparNome(r.dados.ponto)}_${limparNome(estado.cfg.aparelho)}${r.sufixo ? '_' + r.sufixo : ''}.pdf`, await gerarPDF(r, t, fotos.filter(f => f.registroId === r.id))); } catch (e) { console.warn(e); }
  }
  for (const f of fotos) {
    const r = regs.find(x => x.id === f.registroId);
    z.file(`${base}/${r?.dados.data || 'sem_data'}/${limparNome(r?.dados.ponto)}/${f.nome}`, f.blob);
  }
  for (const m of await db.porIndice('midias', 'trabalho', t.id)) {
    const r = regs.find(x => x.id === m.registroId);
    z.file(`${base}/${r?.dados.data || 'sem_data'}/${limparNome(r?.dados.ponto)}/Gravacoes/${m.nome}`, m.blob);
    z.file(`${base}/${r?.dados.data || 'sem_data'}/${limparNome(r?.dados.ponto)}/Gravacoes/${m.nome}.json`, JSON.stringify(m.meta, null, 1));
  }
  const blob = await z.generateAsync({ type: 'blob' });
  $('#toast').hidden = true;
  compartilharArquivo(new File([blob], `Backup_${base}_${estado.cfg.aparelho}_${hojeISO()}.zip`, { type: 'application/zip' }));
}

// ---------- configurações ----------
async function telaConfig() {
  titulo('Configurações');
  const c = estado.cfg, primeira = !c.aparelho;
  let uso = '';
  try { const e = await navigator.storage.estimate(); uso = `${fmtNum(e.usage / 1048576)} MB usados de ~${fmtNum(e.quota / 1048576)} MB disponíveis`; } catch (e) {}
  tela.innerHTML = `
    ${primeira ? '<div class="card" style="border-color:#C9A227;background:#fffbea"><b>Bem-vindo!</b> Antes de começar, identifique este aparelho. A sigla vai no nome de todas as fotos (ex.: P1_AN_001.jpg), para não misturar fotos de aparelhos diferentes.</div>' : ''}
    <div class="sec"><h3>Este aparelho</h3><div class="corpo">
      <div class="campo"><label class="obrig">Sigla do aparelho <span class="dica">(2 a 4 letras, ex.: AN, DS, MA, IPAD)</span></label><input type="text" id="cAp" value="${esc(c.aparelho)}" maxlength="6" autocapitalize="characters"></div>
      <div class="campo"><label>Nome de quem usa</label><input type="text" id="cOp" value="${esc(c.operador)}" placeholder="Ex.: Alycia Nery"></div>
      <div class="campo"><label>Equipe padrão das fichas</label><input type="text" id="cEq" value="${esc(c.equipe)}" placeholder="Ex.: Domingos Sávio e Alycia Nery"></div>
    </div></div>
    <div class="sec"><h3>Envio ao Google Drive</h3><div class="corpo">
      <div class="campo"><label>Código de configuração <span class="dica">(cole o código que o Marcelo enviou)</span></label><textarea id="cCod" style="min-height:70px" placeholder="Cole aqui"></textarea></div>
      <div class="campo"><label>Endereço de envio (preenchido pelo código)</label><input type="text" id="cUrl" value="${esc(c.url)}" placeholder="https://script.google.com/macros/s/…/exec"></div>
      <div class="campo lin"><div class="esp"><b>Envio automático</b><div class="mut peq">Envia sozinho quando houver internet e o app estiver aberto</div></div><label class="sw"><input type="checkbox" id="cAuto" ${c.autoEnviar ? 'checked' : ''}><span></span></label></div>
      <button class="bt" id="cTestar">Testar conexão</button>
    </div></div>
    <div class="sec"><h3>Bússola</h3><div class="corpo">
      <div class="campo"><label>Declinação magnética (graus) <span class="dica">– 0 grava a direção magnética; oeste é negativo</span></label><input type="text" inputmode="decimal" id="cDec" value="${esc(String(c.declinacao).replace('.', ','))}"></div>
      <button class="bt" id="cBus">Ativar bússola</button>
      <p class="mut peq">Calibre antes de começar: longe do carro e de cercas, faça um “8” no ar com o aparelho.</p>
    </div></div>
    <div class="sec"><h3>Receptor GPS Garmin GLO 2</h3><div class="corpo">${GLO_AJUDA}
      <p class="mut peq">Não precisa configurar nada no app: com o GLO pareado, o iPad/iPhone entrega a posição dele automaticamente.</p></div></div>
    <div class="sec"><h3>Manual de preenchimento</h3><div class="corpo"><button class="bt" id="cManual">📖 Abrir o manual</button></div></div>
    <div class="sec"><h3>Armazenamento</h3><div class="corpo">
      <p class="mut">${uso || '—'}</p>
      <button class="bt" id="cLimpar">Liberar espaço (apagar fotos já enviadas)</button>
    </div></div>
    <p class="mut peq" style="text-align:center">MT Campo v${VERSAO_APP}</p>
    <div class="barraAcoes"><button class="bt prim" id="cSalvar">Salvar</button></div>`;
  const ler = () => {
    const cod = $('#cCod').value.trim();
    if (cod) { try { aplicarCodigo(cod); } catch (e) { toast('Código de configuração inválido'); return false; } }
    else c.url = $('#cUrl').value.trim();
    c.aparelho = limparNome($('#cAp').value.toUpperCase()).slice(0, 6).replace(/_/g, '');
    c.operador = $('#cOp').value.trim(); c.equipe = $('#cEq').value.trim();
    c.autoEnviar = $('#cAuto').checked; c.declinacao = parseFloat($('#cDec').value.replace(',', '.')) || 0;
    if (!c.aparelho || c.aparelho.length < 2) { toast('Informe a sigla do aparelho (2 a 4 letras)'); return false; }
    return true;
  };
  $('#cSalvar').onclick = async () => { if (!ler()) return; await salvarCfg(); toast('Configurações salvas'); ir('#/'); };
  $('#cTestar').onclick = async () => {
    if (!ler()) return; await salvarCfg(); $('#cUrl').value = c.url; $('#cCod').value = '';
    toast('Testando…', 8000);
    try { const r = await testarConexao(); toast(`Conexão OK ✓ ${r.conta ? '(' + r.conta + ')' : ''}`, 3500); } catch (e) { toast('Falhou: ' + e.message, 4500); }
  };
  $('#cManual').onclick = () => abrirManual(1);
  $('#cBus').onclick = async () => { if (await ativarBussola()) toast('Bússola ativada'); };
  $('#cLimpar').onclick = async () => {
    const env = (await db.all('fotos')).filter(f => f.enviado && !f.liberada);
    const envM = (await db.all('midias')).filter(m => m.enviado && !m.liberada);
    if (!env.length && !envM.length) { toast('Nenhum arquivo enviado para apagar'); return; }
    if (!await confirmar(`Apagar deste aparelho ${env.length} foto(s)${envM.length ? ` e ${envM.length} gravação(ões)` : ''} que já estão no Drive? As fichas continuam aqui.`, 'Apagar', 'perigo')) return;
    for (const f of env) { f.blob = f.mini; f.liberada = true; await db.put('fotos', f); }
    for (const m of (await db.all('midias')).filter(x => x.enviado && x.blob)) { m.blob = new Blob([], { type: m.mime }); m.liberada = true; await db.put('midias', m); }
    toast('Espaço liberado (ficaram as miniaturas)'); rotear();
  };
}

iniciar();
