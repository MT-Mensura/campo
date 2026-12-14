// Gravações de áudio e vídeo das informações prestadas no local (v1.2).
// Áudio: gravado dentro do app (MediaRecorder). Vídeo: câmera do sistema (melhor qualidade no iPad/iPhone).
// Cada arquivo fica guardado no aparelho (IndexedDB) até ser enviado ao Drive em partes.
import { db, uid } from './db.js';
import { $, esc, estado, toast, modal, hojeISO, limparNome } from './util.js';
import { paraUTM, fmtNum } from './geo.js';
import { QUALIDADES } from './forms.js';

const fmtDur = s => { s = Math.round(s || 0); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
export { fmtDur };
export const fmtMB = b => `${fmtNum((b || 0) / 1048576, 1)} MB`;

function extDe(mime, nome) {
  const m = /\.([A-Za-z0-9]{2,4})$/.exec(nome || ''); if (m) return m[1].toLowerCase();
  if (/mp4/.test(mime)) return mime.startsWith('audio') ? 'm4a' : 'mp4';
  if (/quicktime/.test(mime)) return 'mov';
  if (/webm/.test(mime)) return 'webm';
  if (/mpeg/.test(mime)) return 'mp3';
  if (/wav/.test(mime)) return 'wav';
  return mime.startsWith('audio') ? 'm4a' : 'mp4';
}

function duracaoDe(blob, tipo) {
  return new Promise(ok => {
    const el = document.createElement(tipo === 'video' ? 'video' : 'audio');
    el.preload = 'metadata';
    const u = URL.createObjectURL(blob);
    const fim = v => { URL.revokeObjectURL(u); ok(isFinite(v) ? v : null); };
    el.onloadedmetadata = () => {
      if (el.duration === Infinity) { el.currentTime = 1e7; el.ontimeupdate = () => { el.ontimeupdate = null; fim(el.duration); }; }
      else fim(el.duration);
    };
    el.onerror = () => fim(null);
    setTimeout(() => fim(null), 8000);
    el.src = u;
  });
}

// Pergunta quem é o informante antes de gravar.
async function dadosInformante(tipo, d) {
  const ultimo = d.__ultimoInformante || {};
  return modal(`<h3>${tipo === 'audio' ? '🎙 Gravar áudio' : tipo === 'video' ? '🎥 Gravar vídeo' : '📁 Anexar gravação'}</h3>
    <p class="mut peq">Um arquivo por informante. No início da gravação, diga a data, o local e peça ao informante que diga o nome, a qualidade e que autoriza a gravação.</p>
    <div class="campo"><label class="obrig">Nome do informante</label><input class="inp" id="iNome" value="${esc(ultimo.nome || '')}" placeholder="Ex.: João da Silva"></div>
    <div class="campo"><label>Qualidade</label><select class="inp" id="iQual">${QUALIDADES.map(q => `<option ${q === ultimo.qualidade ? 'selected' : ''}>${esc(q)}</option>`).join('')}</select></div>
    <div class="campo"><label>Assunto <span class="dica">(opcional)</span></label><input class="inp" id="iAss" placeholder="Ex.: indicação da divisa V3–V4"></div>`,
    [{ t: 'Cancelar', v: null }, { t: tipo === 'arquivo' ? 'Escolher arquivo' : 'Começar', cls: 'prim', v: c => {
      const nome = $('#iNome', c).value.trim(); if (!nome) { toast('Informe o nome do informante'); return undefined; }
      return { nome, qualidade: $('#iQual', c).value, assunto: $('#iAss', c).value.trim() };
    } }]);
}

// Gravador de áudio em tela cheia (modal) com cronômetro.
function gravarAudio() {
  return new Promise(async ok => {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { toast('Microfone indisponível: ' + (e.message || e.name), 4000); return ok(null); }
    const tipos = ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'];
    const mime = tipos.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported?.(t)) || '';
    let rec;
    try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 96000 } : undefined); }
    catch (e) { stream.getTracks().forEach(t => t.stop()); toast('Gravação de áudio não suportada neste aparelho', 4000); return ok(null); }
    const partes = []; let t0 = Date.now(), pausado = 0, tp = 0, wake = null;
    try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {}
    rec.ondataavailable = e => { if (e.data && e.data.size) partes.push(e.data); };
    rec.start(1000);
    const tick = setInterval(() => { const el = $('#recTempo'); if (el) el.textContent = fmtDur((Date.now() - t0 - pausado - (tp ? Date.now() - tp : 0)) / 1000); }, 500);
    const parar = () => new Promise(r => { rec.onstop = r; try { rec.state !== 'inactive' ? rec.stop() : r(); } catch (e) { r(); } });
    const fim = async (salvar) => {
      clearInterval(tick); await parar(); stream.getTracks().forEach(t => t.stop()); try { wake?.release(); } catch (e) {}
      if (!salvar) return ok(null);
      const blob = new Blob(partes, { type: rec.mimeType || mime || 'audio/mp4' });
      ok(blob.size ? blob : null);
    };
    modal(`<h3>🎙 Gravando…</h3>
      <div style="text-align:center;padding:16px 0"><div style="font-size:54px;font-weight:800;color:#c62828" id="recTempo">0:00</div>
      <div class="mut" id="recEstado">● gravando – deixe o aparelho perto de quem fala</div></div>
      <button class="bt cheio" id="recPausa">⏸ Pausar</button>`,
      [{ t: 'Descartar', cls: 'perigo', v: 'descartar' }, { t: '■ Parar e salvar', cls: 'prim', v: 'salvar' }],
      c => {
        $('#recPausa', c).onclick = () => {
          if (rec.state === 'recording') { rec.pause(); tp = Date.now(); $('#recPausa', c).textContent = '▶ Continuar'; $('#recEstado', c).textContent = 'pausado'; }
          else if (rec.state === 'paused') { rec.resume(); pausado += Date.now() - tp; tp = 0; $('#recPausa', c).textContent = '⏸ Pausar'; $('#recEstado', c).textContent = '● gravando'; }
        };
      }).then(async v => {
        if (v === 'descartar' && !confirm('Descartar esta gravação?')) { return fim(true); }
        fim(v === 'salvar' || v === null);
      });
  });
}

// Câmera de vídeo do sistema ou escolha de arquivo.
function escolherArquivo(accept, capture) {
  return new Promise(ok => {
    const inp = $('#inArquivo');
    inp.accept = accept;
    if (capture) inp.setAttribute('capture', 'environment'); else inp.removeAttribute('capture');
    let feito = false;
    inp.onchange = () => { feito = true; const f = inp.files[0]; inp.value = ''; inp.removeAttribute('capture'); ok(f || null); };
    window.addEventListener('focus', () => setTimeout(() => { if (!feito) ok(null); }, 1500), { once: true });
    inp.click();
  });
}

// Fluxo completo: pergunta o informante, grava/escolhe, guarda no aparelho. Retorna o resumo para a ficha.
export async function novaGravacao(tipo, { trabalho, registro }) {
  const d = registro.dados;
  if (!d.ponto) { toast('Escolha o ponto antes de gravar'); return null; }
  const inf = await dadosInformante(tipo, d); if (!inf) return null;
  d.__ultimoInformante = { nome: inf.nome, qualidade: inf.qualidade };
  const pos = estado.pos ? { ...estado.pos } : null;
  const ts = Date.now();
  let blob = null, nomeOrig = '';
  if (tipo === 'audio') blob = await gravarAudio();
  else if (tipo === 'video') { const f = await escolherArquivo('video/*', true); blob = f; nomeOrig = f?.name || ''; }
  else { const f = await escolherArquivo('audio/*,video/*', false); blob = f; nomeOrig = f?.name || ''; }
  if (!blob) return null;
  const mime = blob.type || (tipo === 'audio' ? 'audio/mp4' : 'video/quicktime');
  const tipoReal = mime.startsWith('video') ? 'video' : 'audio';
  // numeração sequencial por trabalho e aparelho: INF_01, INF_02…
  const todas = await db.porIndice('midias', 'trabalho', trabalho.id);
  const n = todas.reduce((m, x) => Math.max(m, x.seq || 0), 0) + 1;
  const dataTxt = (d.data || hojeISO()).replace(/-/g, '');
  const nome = `INF_${String(n).padStart(2, '0')}_${limparNome(inf.nome).slice(0, 24)}_${dataTxt}_${limparNome(estado.cfg.aparelho)}.${extDe(mime, nomeOrig)}`;
  toast('Guardando a gravação no aparelho…', 4000);
  const dur = await duracaoDe(blob, tipoReal);
  const u = pos ? paraUTM(pos.lat, pos.lon) : null;
  const m = {
    id: uid(), trabalhoId: trabalho.id, registroId: registro.id, seq: n, nome, tipo: tipoReal, mime, tamanho: blob.size, blob,
    criado: ts, enviado: false, offset: 0, sessao: '',
    meta: { informante: inf.nome, qualidade: inf.qualidade, assunto: inf.assunto, duracao: dur, ts, ponto: d.ponto,
      lat: pos?.lat ?? null, lon: pos?.lon ?? null, E: u?.E ?? null, N: u?.N ?? null, zona: u ? u.zona + u.hemi : '', acc: pos?.acc ?? null,
      operador: estado.cfg.operador || '', aparelho: estado.cfg.aparelho || '', origem: tipo === 'arquivo' ? 'arquivo anexado' : (tipo === 'audio' ? 'gravador do app' : 'câmera do sistema') },
  };
  try { await db.put('midias', m); }
  catch (e) { toast('Sem espaço para guardar a gravação: ' + e.message, 6000); return null; }
  toast(`Gravação salva: ${nome} (${fmtDur(dur)}, ${fmtMB(blob.size)})`, 4000);
  return resumoMidia(m);
}

export function resumoMidia(m) {
  return { id: m.id, nome: m.nome, tipo: m.tipo, informante: m.meta.informante, qualidade: m.meta.qualidade, assunto: m.meta.assunto || '', duracao: m.meta.duracao, tamanho: m.tamanho };
}

export function htmlListaMidias(lista, midiasDB) {
  if (!lista || !lista.length) return '<div class="mut peq">Nenhuma gravação ainda.</div>';
  return lista.map(x => {
    const m = midiasDB[x.id];
    const st = !m ? '<span class="tag">removida do aparelho</span>' : m.enviado ? '<span class="tag ok">enviada ✓</span>' :
      `<span class="tag pend">a enviar${m.offset ? ' ' + Math.round(100 * m.offset / m.tamanho) + '%' : ''}</span>`;
    return `<div class="midiaLin lin" style="align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #e5e8ef">
      <div style="font-size:24px">${x.tipo === 'video' ? '🎥' : '🎙'}</div>
      <div class="esp"><b>${esc(x.informante)}</b> <span class="mut peq">– ${esc(x.qualidade)}${x.assunto ? ' – ' + esc(x.assunto) : ''}</span>
        <div class="mut peq mono">${esc(x.nome)} • ${fmtDur(x.duracao)} • ${fmtMB(x.tamanho)}</div></div>
      <div style="text-align:right">${st}<br><button class="bt" data-vermidia="${x.id}" style="margin-top:4px;padding:4px 10px">Ouvir / ver</button></div></div>`;
  }).join('');
}

export async function verMidia(id, aoApagar) {
  const m = await db.get('midias', id);
  if (!m) { toast('Arquivo não está mais no aparelho'); return; }
  const u = URL.createObjectURL(m.blob);
  const v = await modal(`<h3>${esc(m.meta.informante)}</h3><p class="mut peq">${esc(m.meta.qualidade)} • ${esc(m.nome)}</p>
    ${m.tipo === 'video' ? `<video src="${u}" controls playsinline style="width:100%;max-height:55vh;background:#000"></video>` : `<audio src="${u}" controls style="width:100%"></audio>`}
    <p class="mut peq">${m.enviado ? 'Já está no Drive ✓' : 'Ainda não enviada'}</p>`,
    [{ t: 'Apagar', cls: 'perigo', v: 'apagar' }, { t: 'Compartilhar', v: 'share' }, { t: 'Fechar', cls: 'prim', v: null }]);
  URL.revokeObjectURL(u);
  if (v === 'share') {
    const f = new File([m.blob], m.nome, { type: m.mime });
    try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: m.nome }); } catch (e) {}
  }
  if (v === 'apagar') {
    if (!confirm(`Apagar ${m.nome} deste aparelho?${m.enviado ? ' (a cópia no Drive continua lá)' : ' ELA AINDA NÃO FOI ENVIADA.'}`)) return;
    await db.del('midias', id); aoApagar && aoApagar(id);
  }
}
