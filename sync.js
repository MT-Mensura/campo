// Fila de envio ao Google Drive (via Apps Script).
import { db } from './db.js';
import { estado, blobParaB64, hojeISO, limparNome, VERSAO_APP } from './util.js';
import { gerarPDF, valorTxt, coordTxt } from './pdf.js';
import { croquiParaBlob } from './croqui.js';
import { MODELOS, todosCampos } from './forms.js';

export const fila = { rodando: false, pendentes: 0, erro: '', ultimo: null, ouvintes: new Set() };
const avisar = () => fila.ouvintes.forEach(f => f());

export async function contarPendentes() {
  const fotos = (await db.all('fotos')).filter(f => !f.enviado).length;
  const regs = (await db.all('registros')).filter(r => r.status === 'finalizado' && r.pendente).length;
  const mids = (await db.all('midias')).filter(m => !m.enviado).length;
  fila.pendentes = fotos + regs + mids; avisar();
  return fila.pendentes;
}

async function post(corpo, ms = 180000) {
  const { url, token } = estado.cfg;
  if (!url) throw new Error('Endereço de envio não configurado');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ token, versao: VERSAO_APP, aparelho: estado.cfg.aparelho, ...corpo }), redirect: 'follow', signal: ctl.signal });
    const txt = await r.text();
    let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('Resposta inválida do Drive'); }
    if (!j.ok) throw new Error(j.erro || 'Falha no Drive');
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Tempo esgotado (internet lenta?)');
    throw e;
  } finally { clearTimeout(t); }
}

export async function testarConexao() { return post({ acao: 'ping' }, 30000); }
export async function baixarConfig() { return post({ acao: 'config' }, 30000); }

// Destino no Drive. Padrão: Trabalhos/<pasta>/Campo/<data>/<ponto>.
// Com trab.destino (v1.2): Trabalhos/<destino.base>/<subpasta do tipo>/<data>/<ponto>, ex.: …/OS/Foto/2026-12-17/V1
function destino(trab, reg, ts, tipo) {
  const o = { pasta: trab.pastaDrive || trab.nome, data: reg?.dados?.data || hojeISO(new Date(ts || Date.now())), ponto: limparNome(reg?.dados?.ponto || 'SEM_PONTO') };
  const dst = trab.destino;
  if (dst && dst.base) { o.base = dst.base; o.sub = (tipo && dst[tipo]) || ''; }
  return o;
}
export function textoDestino(t) {
  const d = t.destino;
  if (d && d.base) return `Trabalhos / ${d.base.split('/').join(' / ')} / (${[d.fotos, d.fichas, d.midias].filter(Boolean).join(', ')})`;
  return `Trabalhos / ${t.pastaDrive || t.nome} / Campo`;
}

async function enviarFoto(f, trabs, regs) {
  const trab = trabs[f.trabalhoId], reg = regs[f.registroId];
  if (!trab) { f.enviado = true; f.erro = 'trabalho apagado'; await db.put('fotos', f); return; }
  const b64 = await blobParaB64(f.blob);
  const m = f.meta || {};
  const r = await post({ acao: 'foto', ...destino(trab, reg, m.ts, 'fotos'), nome: f.nome, mime: f.blob.type || 'image/jpeg', b64,
    linha: f.tipo === 'croqui' ? null : {
      nome: f.nome, ponto: reg?.dados?.ponto || '', registro: reg ? MODELOS[reg.modelo].nome : '', obs: m.obs || '',
      lat: m.lat ?? '', lon: m.lon ?? '', E: m.E != null ? Math.round(m.E * 100) / 100 : '', N: m.N != null ? Math.round(m.N * 100) / 100 : '', zona: m.zona ? m.zona + (m.hemi || '') : '',
      alt: m.alt != null ? Math.round(m.alt * 10) / 10 : '', precisao: m.acc != null ? Math.round(m.acc * 10) / 10 : '', direcao: m.az != null ? Math.round(m.az) : '', ref_direcao: m.azRef || '',
      data_hora: new Date(m.ts).toISOString(), operador: m.operador || '', aparelho: m.aparelho || '', fonte: m.fonte || '' } });
  f.enviado = true; f.driveUrl = r.url; f.enviadoEm = Date.now(); delete f.erro;
  await db.put('fotos', f);
}

async function enviarRegistro(reg, trab) {
  const fotos = await db.porIndice('fotos', 'registro', reg.id);
  const pdf = await gerarPDF(reg, trab, fotos);
  const base = `Ficha_${limparNome(reg.dados.ponto)}_${limparNome(estado.cfg.aparelho)}${reg.sufixo ? '_' + reg.sufixo : ''}`;
  const campos = todosCampos(reg.modelo).filter(c => c.t !== 'croqui');
  const resumo = {};
  campos.forEach(c => { resumo[c.l] = valorTxt(c, reg.dados[c.k], reg.dados); });
  const json = { app: 'MT Campo', versao: VERSAO_APP, modelo: reg.modelo, trabalho: trab.nome, registro: reg.id, criado: reg.criado, atualizado: reg.atualizado,
    aparelho: estado.cfg.aparelho, dados: reg.dados, fotos: fotos.filter(f => f.tipo === 'foto').map(f => ({ nome: f.nome, meta: f.meta })) };
  const corpo = { acao: 'registro', ...destino(trab, reg, reg.criado, 'fichas'), nome: base, pdf: await blobParaB64(pdf),
    json: JSON.stringify(json, null, 1),
    linha: { ficha: base, modelo: MODELOS[reg.modelo].nome, ponto: reg.dados.ponto || '', data: reg.dados.data || '', coord_medida: coordTxt(reg.dados.coord_medida),
      dano: reg.dados.dano || '', responsavel: reg.dados.responsavel || '', fotos: json.fotos.length, aparelho: estado.cfg.aparelho, atualizado: new Date(reg.atualizado).toISOString(), resumo: JSON.stringify(resumo) } };
  if (reg.dados.croqui && reg.dados.croqui.length) corpo.croqui = await blobParaB64(await croquiParaBlob(reg.dados.croqui, 1600));
  const r = await post(corpo);
  reg.pendente = false; reg.enviadoEm = Date.now(); reg.driveUrl = r.url; delete reg.erro;
  await db.put('registros', reg);
}

// Gravações: envio em partes de 8 MB (o Apps Script aceita ~50 MB por pedido). O envio continua de onde parou.
const PARTE = 8 * 1024 * 1024; // múltiplo de 256 KB, exigido pelo upload retomável do Drive
async function enviarMidia(m, trabs, regs) {
  const trab = trabs[m.trabalhoId], reg = regs[m.registroId];
  if (!trab) { m.enviado = true; m.erro = 'trabalho apagado'; await db.put('midias', m); return; }
  const dst = destino(trab, reg, m.criado, 'midias');
  if (!m.sessao) {
    const r = await post({ acao: 'midia_ini', ...dst, nome: m.nome, mime: m.mime, tamanho: m.tamanho }, 60000);
    if (r.existe) { m.offset = m.tamanho; m.driveId = r.id; m.driveUrl = r.url; }
    else { m.sessao = r.sessao; m.offset = 0; }
    await db.put('midias', m);
  }
  while (m.offset < m.tamanho) {
    const fim = Math.min(m.offset + PARTE, m.tamanho);
    const b64 = await blobParaB64(m.blob.slice(m.offset, fim));
    let r;
    try { r = await post({ acao: 'midia_parte', sessao: m.sessao, inicio: m.offset, total: m.tamanho, mime: m.mime, b64 }, 300000); }
    catch (e) {
      if (/sessao_expirada/.test(e.message)) { m.sessao = ''; m.offset = 0; await db.put('midias', m); throw new Error('Envio da gravação reiniciado (sessão expirou)'); }
      throw e;
    }
    m.offset = r.recebido; if (r.id) { m.driveId = r.id; m.driveUrl = r.url; }
    await db.put('midias', m); avisar();
  }
  const x = m.meta || {};
  const r = await post({ acao: 'midia_fim', ...dst, id: m.driveId, nome: m.nome, linha: {
    nome: m.nome, tipo: m.tipo === 'video' ? 'Vídeo' : 'Áudio', ponto: reg?.dados?.ponto || x.ponto || '', registro: reg ? MODELOS[reg.modelo].nome : '',
    informante: x.informante || '', qualidade: x.qualidade || '', assunto: x.assunto || '', duracao: x.duracao != null ? Math.round(x.duracao) : '',
    tamanho_mb: Math.round(m.tamanho / 104857.6) / 10, data_hora: new Date(x.ts || m.criado).toISOString(), lat: x.lat ?? '', lon: x.lon ?? '',
    E: x.E != null ? Math.round(x.E * 100) / 100 : '', N: x.N != null ? Math.round(x.N * 100) / 100 : '', zona: x.zona || '', origem: x.origem || '',
    operador: x.operador || '', aparelho: x.aparelho || '' } });
  m.enviado = true; m.enviadoEm = Date.now(); m.driveUrl = r.url || m.driveUrl; delete m.erro; m.sessao = '';
  await db.put('midias', m);
}

// Documentos do trabalho (OS, resumo, mapa Avenza) guardados no aparelho para uso sem internet.
export async function baixarDoc(doc) {
  const r = await post({ acao: 'doc', id: doc.id }, 180000);
  const bin = atob(r.b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const reg = { id: doc.id, nome: r.nome || doc.nome, mime: r.mime || 'application/pdf', versao: doc.versao || '', blob: new Blob([u8], { type: r.mime || 'application/pdf' }), baixado: Date.now() };
  await db.put('docs', reg);
  return reg;
}

export async function enviarTudo() {
  if (fila.rodando) return;
  if (!estado.cfg.url) { fila.erro = 'Envio não configurado'; avisar(); return; }
  fila.rodando = true; fila.erro = ''; avisar();
  try {
    const trabs = Object.fromEntries((await db.all('trabalhos')).map(t => [t.id, t]));
    const regs = Object.fromEntries((await db.all('registros')).map(r => [r.id, r]));
    const fotos = (await db.all('fotos')).filter(f => !f.enviado).sort((a, b) => a.criado - b.criado);
    for (const f of fotos) { await enviarFoto(f, trabs, regs); await contarPendentes(); }
    // fichas antes das gravações (são leves); gravações por último
    for (const reg of Object.values(regs).filter(r => r.status === 'finalizado' && r.pendente)) {
      if (trabs[reg.trabalhoId]) await enviarRegistro(reg, trabs[reg.trabalhoId]);
      await contarPendentes();
    }
    const mids = (await db.all('midias')).filter(m => !m.enviado).sort((a, b) => a.criado - b.criado);
    for (const m of mids) { await enviarMidia(m, trabs, regs); await contarPendentes(); }
    fila.ultimo = Date.now();
  } catch (e) {
    console.warn('envio', e); fila.erro = e.message || String(e);
  } finally { fila.rodando = false; await contarPendentes(); avisar(); }
}
