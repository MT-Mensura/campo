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
  fila.pendentes = fotos + regs; avisar();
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

function destino(trab, reg, ts) {
  return { pasta: trab.pastaDrive || trab.nome, data: reg?.dados?.data || hojeISO(new Date(ts || Date.now())), ponto: limparNome(reg?.dados?.ponto || 'SEM_PONTO') };
}

async function enviarFoto(f, trabs, regs) {
  const trab = trabs[f.trabalhoId], reg = regs[f.registroId];
  if (!trab) { f.enviado = true; f.erro = 'trabalho apagado'; await db.put('fotos', f); return; }
  const b64 = await blobParaB64(f.blob);
  const m = f.meta || {};
  const r = await post({ acao: 'foto', ...destino(trab, reg, m.ts), nome: f.nome, mime: f.blob.type || 'image/jpeg', b64,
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
  const json = { app: 'MT-Mensura Campo', versao: VERSAO_APP, modelo: reg.modelo, trabalho: trab.nome, registro: reg.id, criado: reg.criado, atualizado: reg.atualizado,
    aparelho: estado.cfg.aparelho, dados: reg.dados, fotos: fotos.filter(f => f.tipo === 'foto').map(f => ({ nome: f.nome, meta: f.meta })) };
  const corpo = { acao: 'registro', ...destino(trab, reg, reg.criado), nome: base, pdf: await blobParaB64(pdf),
    json: JSON.stringify(json, null, 1),
    linha: { ficha: base, modelo: MODELOS[reg.modelo].nome, ponto: reg.dados.ponto || '', data: reg.dados.data || '', coord_medida: coordTxt(reg.dados.coord_medida),
      dano: reg.dados.dano || '', responsavel: reg.dados.responsavel || '', fotos: json.fotos.length, aparelho: estado.cfg.aparelho, atualizado: new Date(reg.atualizado).toISOString(), resumo: JSON.stringify(resumo) } };
  if (reg.dados.croqui && reg.dados.croqui.length) corpo.croqui = await blobParaB64(await croquiParaBlob(reg.dados.croqui, 1600));
  const r = await post(corpo);
  reg.pendente = false; reg.enviadoEm = Date.now(); reg.driveUrl = r.url; delete reg.erro;
  await db.put('registros', reg);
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
    for (const reg of Object.values(regs).filter(r => r.status === 'finalizado' && r.pendente)) {
      if (trabs[reg.trabalhoId]) await enviarRegistro(reg, trabs[reg.trabalhoId]);
      await contarPendentes();
    }
    fila.ultimo = Date.now();
  } catch (e) {
    console.warn('envio', e); fila.erro = e.message || String(e);
  } finally { fila.rodando = false; await contarPendentes(); avisar(); }
}
