// Câmera dentro do app, com prévia do carimbo e bússola ao vivo.
import { $, esc, estado, toast, modal } from './util.js';
import { ativarBussola, azimuteAtual } from './sensores.js';
import { metaAgora, linhasCarimbo, salvarFoto, arquivoParaCanvas } from './fotos.js';
import { cardeal, fmtNum } from './geo.js';

let ctx = null, stream = null, preset = '', wake = null, ouvinte = null, ocupado = false;

export async function abrirCamera(contexto) {
  ctx = contexto; preset = '';
  await ativarBussola(); // precisa vir de um toque do usuário (iOS)
  const sec = $('#camera'); sec.hidden = false;
  $('#camInfo').textContent = `${contexto.trabalho.nome} • ${contexto.registro.dados?.ponto || 'sem ponto'}`;
  $('#camObs').value = '';
  $('#camPresets').innerHTML = contexto.presets.map(p => `<button data-p="${esc(p)}">${esc(p)}</button>`).join('');
  $('#camUltima').style.backgroundImage = ''; $('#camUltima').textContent = '';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4032 }, height: { ideal: 3024 } } });
    const v = $('#camVideo'); v.srcObject = stream; await v.play().catch(() => {});
  } catch (e) {
    console.warn(e);
    const c = ctx; fechar(); ctx = c;
    modal('<h3>Câmera do app indisponível</h3><p>Não consegui abrir a câmera aqui dentro (permissão negada ou câmera ocupada). Use a câmera do sistema: a posição e a direção são gravadas quando a foto volta para o app.</p>',
      [{ t: 'Cancelar', v: false }, { t: 'Abrir câmera do sistema', cls: 'prim', v: () => { $('#inFotoSistema').click(); return true; } }]);
    return;
  }
  try { wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* opcional */ }
  ouvinte = atualizarPrevia; estado.ouvintes.add(ouvinte); atualizarPrevia();
}

function fechar() {
  $('#camera').hidden = true;
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (ouvinte) { estado.ouvintes.delete(ouvinte); ouvinte = null; }
  try { wake?.release(); } catch (e) {} wake = null;
  ctx?.aoFechar && ctx.aoFechar();
}

function obsAtual() { return [preset, $('#camObs').value.trim()].filter(Boolean).join(' – '); }

function atualizarPrevia() {
  if (!ctx) return;
  const m = metaAgora({ trabalho: ctx.trabalho, registro: ctx.registro, obs: obsAtual(), fonte: 'app' });
  $('#camPreview').textContent = linhasCarimbo(m, '').join('\n');
  const az = azimuteAtual();
  $('#camAz').textContent = az ? `${fmtNum(az.az)}° ${cardeal(az.az)}` : '—';
  $('#camAgulha').style.transform = az ? `rotate(${-az.az}deg)` : '';
}

async function disparar() {
  if (ocupado) return; ocupado = true;
  try {
    const v = $('#camVideo');
    if (!v.videoWidth) { toast('Câmera ainda abrindo…'); return; }
    const meta = metaAgora({ trabalho: ctx.trabalho, registro: ctx.registro, obs: obsAtual(), fonte: 'app' });
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    const f = $('#camFlash'); f.style.opacity = .8; setTimeout(() => f.style.opacity = 0, 120);
    const foto = await salvarFoto({ canvas: c, meta, trabalho: ctx.trabalho, registro: ctx.registro });
    const u = URL.createObjectURL(foto.mini);
    $('#camUltima').style.backgroundImage = `url(${u})`;
    ctx.n = (ctx.n || 0) + 1; $('#camUltima').textContent = ctx.n;
    $('#camObs').value = '';
    toast(`Foto ${foto.nome} salva${meta.lat == null ? ' (sem GPS!)' : ''}`, 1800);
    ctx.aoSalvar && ctx.aoSalvar(foto);
  } catch (e) { console.error(e); toast('Erro ao salvar a foto: ' + e.message, 4000); }
  finally { ocupado = false; }
}

// Câmera do sistema (resolução máxima). A posição e a direção são lidas na volta.
export function prepararCameraSistema(obterContexto) {
  $('#inFotoSistema').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    const c0 = obterContexto(); if (!file || !c0) return;
    try {
      const obs = c0.obs ?? obsAtual();
      const meta = metaAgora({ trabalho: c0.trabalho, registro: c0.registro, obs, fonte: 'sistema' });
      const canvas = await arquivoParaCanvas(file);
      const foto = await salvarFoto({ canvas, meta, trabalho: c0.trabalho, registro: c0.registro });
      toast(`Foto ${foto.nome} salva`);
      c0.aoSalvar && c0.aoSalvar(foto);
    } catch (err) { console.error(err); toast('Erro ao salvar a foto: ' + err.message, 4000); }
  });
}

export function prepararCamera() {
  $('#camFechar').onclick = fechar;
  $('#camDisparo').onclick = disparar;
  $('#camSistema').onclick = () => { const c = ctx; c.obs = obsAtual(); fechar(); ctx = c; $('#inFotoSistema').click(); };
  $('#camPresets').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    preset = preset === b.dataset.p ? '' : b.dataset.p;
    [...$('#camPresets').children].forEach(x => x.classList.toggle('sel', x.dataset.p === preset));
    atualizarPrevia();
  };
  $('#camObs').oninput = atualizarPrevia;
  prepararCameraSistema(() => ctx);
}
