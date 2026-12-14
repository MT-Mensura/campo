// Ata de vistoria (v1.3): equipe, demais presentes, assinaturas no aparelho e PDF em texto de ata.
import { $, $$, esc, toast, modal, confirmar, dataBR, dataHoraBR, blobParaDataURL, carregarImg, estado, VERSAO_APP } from './util.js';
import { QUALIDADES_ATA, ATIVIDADES_ATA } from './forms.js';
import { uid } from './db.js';
import { fmtNum, cardeal } from './geo.js';

const PART = ['Toda a vistoria', 'Parcial'];

// ---------- dados iniciais ----------
export function prepararAta(r, t) {
  const d = r.dados;
  d.ponto = d.ponto || 'ATA';
  d.equipe = (t.equipe || []).map(e => ({ nome: e.nome, funcao: e.funcao || '', registro: e.registro || '', presente: false, participacao: 'Toda a vistoria', entrada: '', saida: '', etapa: '' }));
  d.pessoas = [];
  d.assinaturas = {};
  if (t.ata?.encontro) d.local_encontro = t.ata.encontro;
  if (t.ata?.local) d.local_vistoria = t.ata.local;
}

const partesOps = t => [...(t.ata?.partes || []), 'Juízo', 'Nenhuma / não informado'];

// Lista de quem assina: equipe presente + demais presentes
export function signatarios(d) {
  const L = [];
  (d.equipe || []).forEach((e, i) => { if (e.presente) L.push({ chave: 'e:' + e.nome, nome: e.nome, qual: e.funcao || 'Equipe técnica' }); });
  (d.pessoas || []).forEach(p => L.push({ chave: 'p:' + p.id, nome: p.nome, qual: [p.qualidade, p.parte && !/^Nenhuma/.test(p.parte) ? p.parte : ''].filter(Boolean).join(' – ') }));
  return L;
}

// ---------- HTML dos campos ----------
export function htmlEquipe(d) {
  if (!d.equipe?.length) return '<div class="mut peq">Nenhum membro de equipe configurado para este trabalho.</div>';
  return d.equipe.map((e, i) => `
    <div class="card" style="padding:10px;margin:8px 0;${e.presente ? 'border-color:#1F3A93' : ''}">
      <button class="op ${e.presente ? 'sel' : ''}" data-eqx="${i}" style="width:100%;text-align:left">${e.presente ? '☒' : '☐'} <b>${esc(e.nome)}</b></button>
      <div ${e.presente ? '' : 'hidden'} style="margin-top:8px">
        <div class="grid2">
          <input type="text" data-eq="${i}" data-ek="funcao" value="${esc(e.funcao)}" placeholder="Função na vistoria (ex.: assistente de voo)">
          <input type="text" data-eq="${i}" data-ek="registro" value="${esc(e.registro)}" placeholder="Conselho e nº (ou CPF/RG)">
        </div>
        <div class="ops" style="margin-top:6px">${PART.map(o => `<button class="op ${e.participacao === o ? 'sel' : ''}" data-eqp="${i}" data-v="${o}">${o}</button>`).join('')}</div>
        <div ${e.participacao === 'Parcial' ? '' : 'hidden'} style="margin-top:6px">
          <div class="grid2"><input type="time" data-eq="${i}" data-ek="entrada" value="${esc(e.entrada)}" title="Chegou às"><input type="time" data-eq="${i}" data-ek="saida" value="${esc(e.saida)}" title="Saiu às"></div>
          <input type="text" data-eq="${i}" data-ek="etapa" value="${esc(e.etapa)}" placeholder="Etapa de que participou (ex.: só reunião inicial)" style="margin-top:6px">
        </div>
      </div>
    </div>`).join('');
}

const linhaPart = p => p.participacao === 'Parcial' ? `parcial${p.entrada ? ' – chegou ' + p.entrada : ''}${p.saida ? ', saiu ' + p.saida : ''}${p.etapa ? ' (' + p.etapa + ')' : ''}` : 'toda a vistoria';

export function htmlPessoas(d) {
  const L = d.pessoas || [];
  return (L.length ? L.map(p => `
    <div class="card" style="padding:10px;margin:8px 0"><div class="lin" style="align-items:flex-start;gap:8px">
      <div class="esp"><b>${esc(p.nome)}</b><div class="mut peq">${esc(p.qualidade)}${p.parte ? ' • ' + esc(p.parte) : ''}${p.registro ? ' • ' + esc(p.registro) : ''}</div>
        <div class="mut peq">Participação: ${esc(linhaPart(p))}${p.informou === 'Sim' ? ' • prestou informações' : ''}</div></div>
      <button class="bt" data-pesed="${p.id}" style="padding:4px 10px">Editar</button></div></div>`).join('') : '<div class="mut peq">Ninguém adicionado ainda.</div>') +
    '<button class="bt prim cheio" data-pesadd="1" style="margin-top:8px">+ Adicionar pessoa</button>';
}

export function htmlAssinaturas(d) {
  const S = signatarios(d), A = d.assinaturas || {};
  if (!S.length) return '<div class="mut peq">Marque a equipe e adicione os presentes para colher as assinaturas.</div>';
  return S.map(s => {
    const a = A[s.chave];
    const st = a?.png ? `<img src="${a.png}" style="height:38px;background:#fff;border:1px solid #ddd;border-radius:4px">` : a?.recusou ? '<span class="tag erro">recusou-se a assinar</span>' : '<span class="tag pend">falta assinar</span>';
    return `<div class="lin" style="align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #e5e8ef">
      <div class="esp"><b>${esc(s.nome)}</b><div class="mut peq">${esc(s.qual)}</div></div>${st}
      <button class="bt ${a ? '' : 'ouro'}" data-assinar="${esc(s.chave)}" style="padding:6px 12px">${a ? 'Refazer' : 'Assinar'}</button></div>`;
  }).join('') + '<p class="mut peq" style="margin-top:6px">Reserva: se a assinatura no aparelho falhar, imprima a ata em papel (pasta OS/Ficha de campo).</p>';
}

// ---------- modal de pessoa ----------
async function editarPessoa(t, p) {
  const novo = !p; p = p || { id: uid(), nome: '', qualidade: QUALIDADES_ATA[0], parte: '', registro: '', telefone: '', participacao: 'Toda a vistoria', entrada: '', saida: '', etapa: '', informou: 'Não' };
  const ops = (l, v) => l.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('');
  const v = await modal(`<h3>${novo ? 'Adicionar pessoa' : 'Editar pessoa'}</h3>
    <div class="campo"><label class="obrig">Nome completo</label><input class="inp" id="pNome" value="${esc(p.nome)}"></div>
    <div class="campo"><label>Qualidade</label><select class="inp" id="pQual">${ops(QUALIDADES_ATA, p.qualidade)}</select></div>
    <div class="campo"><label>Parte que acompanha / representa</label><select class="inp" id="pParte"><option value=""></option>${ops(partesOps(t), p.parte)}</select></div>
    <div class="campo"><label>Conselho e nº <span class="dica">(OAB, CREA, CFT…); sem conselho, CPF ou RG</span></label><input class="inp" id="pReg" value="${esc(p.registro)}" placeholder="Ex.: OAB/MT 7.133"></div>
    <div class="campo"><label>Telefone <span class="dica">(opcional, não sai na ata)</span></label><input class="inp" id="pTel" inputmode="tel" value="${esc(p.telefone)}"></div>
    <div class="campo"><label>Participação</label><select class="inp" id="pPart">${ops(PART, p.participacao)}</select></div>
    <div class="grid2"><div class="campo"><label>Chegou às</label><input class="inp" type="time" id="pEnt" value="${esc(p.entrada)}"></div><div class="campo"><label>Saiu às</label><input class="inp" type="time" id="pSai" value="${esc(p.saida)}"></div></div>
    <div class="campo"><label>Etapa de que participou <span class="dica">(se parcial)</span></label><input class="inp" id="pEtapa" value="${esc(p.etapa)}" placeholder="Ex.: só no percurso da divisa leste"></div>
    <div class="campo"><label>Prestou informações no local?</label><select class="inp" id="pInf">${ops(['Não', 'Sim'], p.informou)}</select></div>`,
    [...(novo ? [] : [{ t: 'Remover', cls: 'perigo', v: 'remover' }]), { t: 'Cancelar', v: null }, { t: 'Salvar', cls: 'prim', v: c => {
      const nome = $('#pNome', c).value.trim(); if (!nome) { toast('Informe o nome'); return undefined; }
      return { ...p, nome, qualidade: $('#pQual', c).value, parte: $('#pParte', c).value, registro: $('#pReg', c).value.trim(), telefone: $('#pTel', c).value.trim(),
        participacao: $('#pPart', c).value, entrada: $('#pEnt', c).value, saida: $('#pSai', c).value, etapa: $('#pEtapa', c).value.trim(), informou: $('#pInf', c).value };
    } }]);
  return v;
}

// ---------- assinatura ----------
function telaAssinatura(nome, qual) {
  return new Promise(ok => {
    const ov = document.createElement('div');
    ov.style = 'position:fixed;inset:0;z-index:9999;background:#eef1f6;display:flex;flex-direction:column;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
    ov.innerHTML = `<div style="padding:10px 14px;background:#1F3A93;color:#fff"><b>Assinatura</b> – ${esc(nome)}<div style="font-size:12px;opacity:.85">${esc(qual)}</div></div>
      <div style="flex:1;position:relative;margin:12px;background:#fff;border:2px dashed #9aa6c4;border-radius:10px;touch-action:none"><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas>
      <div style="position:absolute;left:8%;right:8%;bottom:28%;border-bottom:1.5px solid #555;pointer-events:none"></div><div style="position:absolute;left:8%;bottom:22%;font-size:12px;color:#777;pointer-events:none">assine acima da linha</div></div>
      <div style="display:flex;gap:8px;padding:0 12px 12px;flex-wrap:wrap"><button class="bt" data-a="cancelar">Cancelar</button><button class="bt perigo" data-a="recusou">Recusou-se a assinar</button>
      <button class="bt" data-a="limpar">Limpar</button><button class="bt prim" data-a="salvar" style="flex:1">Salvar assinatura</button></div>`;
    document.body.appendChild(ov);
    const cv = $('canvas', ov), box = cv.parentElement, dpr = window.devicePixelRatio || 1;
    const r = box.getBoundingClientRect(); cv.width = r.width * dpr; cv.height = r.height * dpr;
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1f66'; ctx.lineWidth = 2.6;
    let des = false, ult = null, tem = false, bx = [1e9, 1e9, -1e9, -1e9];
    const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    cv.onpointerdown = e => { des = true; ult = pt(e); cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => { if (!des) return; const p = pt(e); ctx.lineWidth = e.pressure && e.pointerType === 'pen' ? 1.4 + e.pressure * 2.8 : 2.6; ctx.beginPath(); ctx.moveTo(...ult); ctx.lineTo(...p); ctx.stroke(); ult = p; tem = true; bx = [Math.min(bx[0], p[0]), Math.min(bx[1], p[1]), Math.max(bx[2], p[0]), Math.max(bx[3], p[1])]; };
    cv.onpointerup = cv.onpointercancel = () => { des = false; };
    const fim = v => { ov.remove(); ok(v); };
    ov.addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'cancelar') fim(null);
      if (a === 'limpar') { ctx.clearRect(0, 0, cv.width, cv.height); tem = false; bx = [1e9, 1e9, -1e9, -1e9]; }
      if (a === 'recusou') { if (confirm(`Registrar que ${nome} se recusou a assinar?`)) fim({ recusou: true, ts: Date.now() }); }
      if (a === 'salvar') {
        if (!tem) { toast('Assine no quadro antes de salvar'); return; }
        // recorta a área assinada e reduz o tamanho
        const m = 12, sx = Math.max(0, bx[0] - m) * dpr, sy = Math.max(0, bx[1] - m) * dpr, sw = Math.min(cv.width - sx, (bx[2] - bx[0] + 2 * m) * dpr), sh = Math.min(cv.height - sy, (bx[3] - bx[1] + 2 * m) * dpr);
        const w = Math.min(600, Math.round(sw)), h = Math.max(1, Math.round(w * sh / sw));
        const out = document.createElement('canvas'); out.width = w; out.height = h; const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, w, h); o.drawImage(cv, sx, sy, sw, sh, 0, 0, w, h);
        fim({ png: out.toDataURL('image/png'), ts: Date.now() });
      }
    });
  });
}

// ---------- eventos (chamados pela tela do registro) ----------
export async function cliqueAta(b, { r, t, salvar, render }) {
  const d = r.dados;
  if (b.dataset.eqx != null) { const e = d.equipe[+b.dataset.eqx]; e.presente = !e.presente; await salvar(true); render(); return true; }
  if (b.dataset.eqp != null) { d.equipe[+b.dataset.eqp].participacao = b.dataset.v; await salvar(true); render(); return true; }
  if (b.dataset.pesadd) { const p = await editarPessoa(t); if (p) { d.pessoas = [...(d.pessoas || []), p]; await salvar(true); render(); } return true; }
  if (b.dataset.pesed) {
    const i = d.pessoas.findIndex(x => x.id === b.dataset.pesed); const p = await editarPessoa(t, d.pessoas[i]);
    if (p === 'remover') { if (await confirmar(`Remover ${d.pessoas[i].nome} da ata?`, 'Remover', 'perigo')) { delete d.assinaturas?.['p:' + d.pessoas[i].id]; d.pessoas.splice(i, 1); } }
    else if (p) d.pessoas[i] = p;
    await salvar(true); render(); return true;
  }
  if (b.dataset.assinar) {
    const s = signatarios(d).find(x => x.chave === b.dataset.assinar); if (!s) return true;
    const a = await telaAssinatura(s.nome, s.qual);
    if (a) { d.assinaturas = { ...(d.assinaturas || {}), [s.chave]: a }; await salvar(true); render(); }
    return true;
  }
  return false;
}

export function inputAta(el, d) {
  if (el.dataset.eq == null) return false;
  d.equipe[+el.dataset.eq][el.dataset.ek] = el.value;
  return true;
}

// ---------- PDF ----------
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const EXT = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte', 'vinte e um', 'vinte e dois', 'vinte e três', 'vinte e quatro', 'vinte e cinco', 'vinte e seis', 'vinte e sete', 'vinte e oito', 'vinte e nove', 'trinta', 'trinta e um'];
const horaTxt = h => { if (!h) return '____h____'; const [a, b] = h.split(':'); return `${+a}h${b}`; };

async function imgDados(src) { const du = typeof src === 'string' ? src : await blobParaDataURL(src); const i = await carregarImg(du); return { du, w: i.naturalWidth, h: i.naturalHeight }; }

export async function gerarAtaPDF(reg, trab, fotos) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 18, W = 210 - 2 * M, AZ = [31, 58, 147], OURO = [201, 162, 39], d = reg.dados || {}, A = trab.ata || {};
  const _text = doc.text.bind(doc), _split = doc.splitTextToSize.bind(doc);
  const pdfTxt = t => Array.isArray(t) ? t.map(pdfTxt) : String(t).replace(/²/g, '2').replace(/[≈]/g, '~').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/–/g, '-');
  doc.text = (t, ...r) => _text(pdfTxt(t), ...r);
  doc.splitTextToSize = (t, ...r) => _split(pdfTxt(t), ...r);
  const logo = await fetch('logo.jpg').then(r => r.blob()).then(imgDados).catch(() => null);
  let y = 0;
  const cab = () => {
    if (logo) doc.addImage(logo.du, 'JPEG', M, 8, 30, 15);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.setTextColor(...AZ);
    doc.text('ATA DE VISTORIA PERICIAL', 210 - M, 13.5, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(70);
    doc.text(A.processo ? `Processo n.º ${A.processo}` : trab.nome, 210 - M, 18.5, { align: 'right' });
    if (A.vara) doc.text(A.vara, 210 - M, 22.5, { align: 'right' });
    doc.setDrawColor(...OURO); doc.setLineWidth(0.6); doc.line(M, 26, 210 - M, 26);
    y = 32;
  };
  const garantir = h => { if (y + h > 297 - 18) { doc.addPage(); cab(); } };
  const titulo = t => { garantir(14); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...AZ); doc.text(t, M, y); doc.setDrawColor(...OURO); doc.setLineWidth(0.3); doc.line(M, y + 1.5, 210 - M, y + 1.5); y += 6.5; };
  const par = (t, size = 10.5, ind = 10) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(25);
    // primeira linha com recuo; demais na largura toda; justificado exceto a última linha
    const prim = doc.splitTextToSize(t, W - ind)[0] || '';
    const resto = t.slice(prim.length).trim();
    const L = [prim, ...(resto ? doc.splitTextToSize(resto, W) : [])];
    L.forEach((l, i) => {
      garantir(5.4);
      const x = M + (i === 0 ? ind : 0), w = i === 0 ? W - ind : W;
      if (i < L.length - 1) doc.text(l, x, y, { align: 'justify', maxWidth: w }); else doc.text(l, x, y);
      y += 5.4;
    });
    y += 2.2;
  };
  cab();

  // identificação do processo
  const ident = [['Processo', A.processo], ['Juízo', A.vara], ['Ação', A.natureza], ['Partes', (A.partes || []).join('\n')], ['Objeto da perícia', A.objeto], ['Perito judicial', A.perito]].filter(x => x[1]);
  doc.setFontSize(9);
  for (const [k, v] of ident) {
    const L = doc.splitTextToSize(v, W * 0.74 - 3), h = L.length * 4.2 + 2.6; garantir(h);
    doc.setDrawColor(200); doc.setLineWidth(0.2); doc.setFillColor(243, 245, 250); doc.rect(M, y, W * 0.26, h, 'FD'); doc.rect(M + W * 0.26, y, W * 0.74, h);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(40); doc.text(k, M + 1.8, y + 4.2);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(20); doc.text(L, M + W * 0.26 + 1.8, y + 4.2); y += h;
  }
  y += 5;

  // abertura
  const [aa, mm, dd] = (d.data || '').split('-').map(Number);
  const dataExt = d.data ? `Aos ${dd} (${EXT[dd]}) dias do mês de ${MESES[mm - 1]} de ${aa}` : 'Aos ____ dias do mês de __________ de ______';
  titulo('1. ABERTURA');
  par(`${dataExt}, às ${horaTxt(d.hora_inicio)}${d.local_encontro ? `, ${d.local_encontro}` : ''}, teve início a vistoria pericial determinada nos autos acima identificados${d.local_vistoria ? `, realizada no imóvel ${d.local_vistoria}` : ''}${d.coord_medida?.E != null ? ` (coordenada de início: E ${fmtNum(d.coord_medida.E)} m, N ${fmtNum(d.coord_medida.N)} m, SIRGAS 2000 / UTM ${d.coord_medida.zona}${d.coord_medida.hemi || 'S'})` : ''}, conduzida pelo perito judicial${A.perito ? ` ${A.perito}` : ''}, com a presença das pessoas relacionadas a seguir.`);

  // presentes
  titulo('2. PRESENTES');
  const linhas = [];
  (d.equipe || []).filter(e => e.presente).forEach(e => linhas.push([e.nome, e.funcao || 'Equipe técnica', 'Equipe da perícia', e.registro || '—', linhaPart(e)]));
  (d.pessoas || []).forEach(p => linhas.push([p.nome, p.qualidade + (p.informou === 'Sim' ? ' (prestou informações)' : ''), p.parte || '—', p.registro || '—', linhaPart(p)]));
  const cw = [W * 0.27, W * 0.21, W * 0.19, W * 0.15, W * 0.18], hd = ['Nome', 'Qualidade / função', 'Parte', 'Conselho ou documento', 'Participação'];
  const linhaTab = (cols, head) => {
    doc.setFontSize(head ? 8.3 : 8.3); doc.setFont('helvetica', head ? 'bold' : 'normal');
    const sp = cols.map((c, i) => doc.splitTextToSize(String(c), cw[i] - 2.4));
    const h = Math.max(...sp.map(s => s.length)) * 3.7 + 2.4; garantir(h);
    let x = M;
    sp.forEach((s, i) => { doc.setDrawColor(190); doc.setLineWidth(0.2); if (head) { doc.setFillColor(...AZ); doc.rect(x, y, cw[i], h, 'FD'); doc.setTextColor(255); } else { doc.rect(x, y, cw[i], h); doc.setTextColor(25); } doc.text(s, x + 1.2, y + 3.7); x += cw[i]; });
    y += h;
  };
  linhaTab(hd, true); linhas.forEach(l => linhaTab(l)); if (!linhas.length) linhaTab(['—', '', '', '', '']);
  y += 6;
  if (d.ausentes) par(`Intimados que não compareceram: ${d.ausentes}`, 9.5, 0);

  // atividades
  titulo('3. ATIVIDADES REALIZADAS');
  const at = (d.atividades || []).filter(x => x !== 'Outro');
  const letras = 'abcdefghijklmnopqrstuvwxyz';
  if (at.length) par('Durante a vistoria foram realizadas as seguintes atividades: ' + at.map((x, i) => `${letras[i]}) ${x.charAt(0).toLowerCase() + x.slice(1)}`).join('; ') + '.');
  if (d.complemento) par(d.complemento);
  if (d.ocorrencias) { par(`Ocorrências: ${d.ocorrencias}`); }
  if (d.documentos) { par(`Documentos apresentados ou recebidos: ${d.documentos}`); }

  // fotos
  const fs = fotos.filter(f => f.tipo === 'foto').sort((a, b) => {
    const k = f => /^Grupo – início/.test(f.meta.obs || '') ? 0 : /^Grupo – término/.test(f.meta.obs || '') ? 2 : 1;
    return k(a) - k(b) || a.meta.ts - b.meta.ts;
  });
  if (fs.length) {
    titulo('4. REGISTRO FOTOGRÁFICO');
    const col = 2, gap = 5, cwf = (W - gap) / col, chf = cwf * 0.75;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i], cx = i % col; if (cx === 0) garantir(chf + 12);
      const x = M + cx * (cwf + gap);
      try { const im = await imgDados(f.blob && !f.liberada ? f.blob : f.mini); doc.addImage(im.du, 'JPEG', x, y, cwf, chf); } catch (e) { doc.rect(x, y, cwf, chf); }
      const m = f.meta; doc.setFontSize(7.6); doc.setTextColor(40); doc.setFont('helvetica', 'bold');
      doc.text(`Foto ${i + 1} – ${m.obs || f.nome}`, x, y + chf + 3.6, { maxWidth: cwf });
      doc.setFont('helvetica', 'normal');
      doc.text(`${dataHoraBR(m.ts).slice(0, 16)}${m.E != null ? ` • E ${fmtNum(m.E)} N ${fmtNum(m.N)}` : ''}${m.az != null ? ` • dir. ${fmtNum(m.az)}° ${cardeal(m.az)}` : ''} • ${f.nome}`, x, y + chf + 7, { maxWidth: cwf });
      if (cx === col - 1 || i === fs.length - 1) y += chf + 11;
    }
  }

  // encerramento
  titulo(fs.length ? '5. ENCERRAMENTO' : '4. ENCERRAMENTO');
  par(`Nada mais havendo a registrar, os trabalhos de vistoria foram encerrados às ${horaTxt(d.hora_fim)}${d.continuacao ? `, ficando registrado que: ${d.continuacao}` : ''}. As informações prestadas pelos presentes, as medições e as fotografias integrarão o laudo pericial. Para constar, foi lavrada a presente ata${d.responsavel ? ` por ${d.responsavel}` : ''}, que vai assinada pelos presentes.`);

  // assinaturas
  const S = signatarios(d), AS = d.assinaturas || {};
  if (S.length) {
    y += 2; garantir(50); titulo('ASSINATURAS'); y += 2;
    const col = 2, gap = 10, cwa = (W - gap) / col, ha = 30;
    for (let i = 0; i < S.length; i++) {
      const s = S[i], cx = i % col; if (cx === 0) garantir(ha + 4);
      const x = M + cx * (cwa + gap), a = AS[s.chave];
      if (a?.png) { try { const im = await imgDados(a.png); const hh = 16, ww = Math.min(cwa, hh * im.w / im.h); doc.addImage(im.du, 'PNG', x + (cwa - ww) / 2, y + 2, ww, hh); } catch (e) {} }
      if (a?.recusou) { doc.setFontSize(8.5); doc.setTextColor(198, 40, 40); doc.text('(recusou-se a assinar)', x + cwa / 2, y + 14, { align: 'center' }); }
      doc.setDrawColor(60); doc.setLineWidth(0.3); doc.line(x + 4, y + 19, x + cwa - 4, y + 19);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(25); doc.text(s.nome, x + cwa / 2, y + 23, { align: 'center', maxWidth: cwa });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor(70); doc.text(s.qual || '', x + cwa / 2, y + 26.6, { align: 'center', maxWidth: cwa });
      if (cx === col - 1 || i === S.length - 1) y += ha + 2;
    }
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFontSize(7.3); doc.setTextColor(120); doc.setFont('helvetica', 'normal');
    doc.text(`Ata gerada no MT Campo v${VERSAO_APP} • aparelho ${estado.cfg.aparelho} • ${dataHoraBR(Date.now())} • MT-Mensura`, M, 297 - 9);
    doc.text(`Página ${i} de ${n}`, 210 - M, 297 - 9, { align: 'right' });
  }
  return doc.output('blob');
}
