// Carimbo, EXIF, nomes e gravação das fotos.
import { db, uid } from './db.js';
import { estado, dataHoraBR, fusoTxt, limparNome, dataURLParaBlob, miniatura, carregarImg } from './util.js';
import { paraUTM, cardeal, fmtNum } from './geo.js';
import { azimuteAtual } from './sensores.js';

let marca = null;
carregarImg('marca.png').then(i => { marca = i; }).catch(() => {});

// Monta os metadados da foto no instante do disparo
export function metaAgora({ trabalho, registro, obs, fonte }) {
  const p = estado.pos, az = azimuteAtual();
  const m = { ts: Date.now(), obs: obs || '', fonte, operador: estado.cfg.operador, aparelho: estado.cfg.aparelho,
    trabalho: trabalho.nome, ponto: registro.dados?.ponto || '' };
  if (p) {
    const u = paraUTM(p.lat, p.lon);
    Object.assign(m, { lat: p.lat, lon: p.lon, E: u.E, N: u.N, zona: u.zona, hemi: u.hemi, alt: p.alt, acc: p.acc, posIdade: Math.round((Date.now() - p.ts) / 1000) });
  }
  if (az) Object.assign(m, { az: az.az, azRef: az.ref, azAcc: az.acc });
  return m;
}

export function linhasCarimbo(m, nome) {
  const L = [];
  L.push([m.trabalho, m.ponto, m.obs].filter(Boolean).join('  •  '));
  if (m.lat != null) {
    L.push(`Lat ${m.lat.toFixed(6)}°   Lon ${m.lon.toFixed(6)}°   ±${fmtNum(m.acc)} m${m.posIdade > 30 ? `  (leitura de ${m.posIdade} s atrás)` : ''}`);
    L.push(`SIRGAS 2000 / UTM ${m.zona}${m.hemi}   E ${fmtNum(m.E)}   N ${fmtNum(m.N)}`);
  } else L.push('SEM POSIÇÃO DE GPS NO MOMENTO DA FOTO');
  const alt = m.alt != null ? `Alt. ${fmtNum(m.alt)} m` : 'Alt. —';
  const dir = m.az != null ? `Direção ${fmtNum(m.az)}° ${cardeal(m.az)} (${m.azRef})` : 'Direção —';
  L.push(`${alt}   •   ${dir}`);
  L.push(`${dataHoraBR(m.ts)} ${fusoTxt(new Date(m.ts))}   •   ${m.operador || ''} (${m.aparelho || ''})${nome ? '   •   ' + nome : ''}`);
  return L;
}

// Desenha a faixa com as informações na parte de baixo da imagem
export function carimbar(canvas, m, nome) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const fs = Math.max(14, Math.round(Math.min(W, H) / 38));
  const L = linhasCarimbo(m, nome), lh = Math.round(fs * 1.32), pad = Math.round(fs * 0.7);
  const marcaLado = marca ? lh * L.length : 0;
  const bh = lh * L.length + pad * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.58)'; ctx.fillRect(0, H - bh, W, bh);
  ctx.fillStyle = '#C9A227'; ctx.fillRect(0, H - bh, W, Math.max(3, Math.round(fs / 6)));
  if (marca) { ctx.fillStyle = '#fff'; ctx.fillRect(pad, H - bh + pad, marcaLado, marcaLado); ctx.drawImage(marca, pad, H - bh + pad, marcaLado, marcaLado); }
  ctx.textBaseline = 'top';
  const x0 = pad + (marca ? marcaLado + pad : 0);
  L.forEach((t, i) => {
    ctx.font = `${i === 0 ? '700 ' : '500 '}${fs}px -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = i === 0 ? '#FFE08A' : '#fff';
    let txt = t; while (ctx.measureText(txt).width > W - x0 - pad && txt.length > 8) txt = txt.slice(0, -2);
    ctx.fillText(txt === t ? t : txt + '…', x0, H - bh + pad + i * lh);
  });
}

const ascii = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7E]/g, '');
function exifData(m, nome) {
  const P = window.piexif; if (!P) return null;
  const d = new Date(m.ts), p = n => String(n).padStart(2, '0');
  const dt = `${d.getFullYear()}:${p(d.getMonth() + 1)}:${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  const z = {}, ex = {}, gps = {};
  z[P.ImageIFD.ImageDescription] = ascii([m.trabalho, m.ponto, m.obs, nome].filter(Boolean).join(' | '));
  z[P.ImageIFD.Artist] = ascii(`${m.operador} (${m.aparelho})`);
  z[P.ImageIFD.Software] = 'MT-Mensura Campo';
  z[P.ImageIFD.Make] = 'MT-Mensura';
  ex[P.ExifIFD.DateTimeOriginal] = dt; ex[P.ExifIFD.DateTimeDigitized] = dt;
  if (m.lat != null) {
    gps[P.GPSIFD.GPSVersionID] = [2, 3, 0, 0];
    gps[P.GPSIFD.GPSLatitudeRef] = m.lat < 0 ? 'S' : 'N';
    gps[P.GPSIFD.GPSLatitude] = P.GPSHelper.degToDmsRational(Math.abs(m.lat));
    gps[P.GPSIFD.GPSLongitudeRef] = m.lon < 0 ? 'W' : 'E';
    gps[P.GPSIFD.GPSLongitude] = P.GPSHelper.degToDmsRational(Math.abs(m.lon));
    if (m.alt != null) { gps[P.GPSIFD.GPSAltitudeRef] = m.alt < 0 ? 1 : 0; gps[P.GPSIFD.GPSAltitude] = [Math.round(Math.abs(m.alt) * 100), 100]; }
    gps[P.GPSIFD.GPSMapDatum] = 'SIRGAS 2000';
    const u = new Date(m.ts);
    gps[P.GPSIFD.GPSDateStamp] = `${u.getUTCFullYear()}:${p(u.getUTCMonth() + 1)}:${p(u.getUTCDate())}`;
    gps[P.GPSIFD.GPSTimeStamp] = [[u.getUTCHours(), 1], [u.getUTCMinutes(), 1], [u.getUTCSeconds(), 1]];
  }
  if (m.az != null) { gps[P.GPSIFD.GPSImgDirectionRef] = m.azRef === 'verdadeiro' ? 'T' : 'M'; gps[P.GPSIFD.GPSImgDirection] = [Math.round(m.az * 100), 100]; }
  try { return P.dump({ '0th': z, Exif: ex, GPS: gps }); } catch (e) { console.warn('EXIF', e); return null; }
}

async function proximoNome(trabalhoId, ponto) {
  const chave = `seq|${trabalhoId}|${ponto}|${estado.cfg.aparelho}`;
  const n = ((await db.getKV(chave)) || 0) + 1;
  await db.setKV(chave, n);
  return `${limparNome(ponto)}_${limparNome(estado.cfg.aparelho)}_${String(n).padStart(3, '0')}.jpg`;
}

// Recebe uma imagem (canvas já com a foto), carimba, grava EXIF e salva no banco
export async function salvarFoto({ canvas, meta, trabalho, registro }) {
  const nome = await proximoNome(trabalho.id, registro.dados?.ponto || 'SEM_PONTO');
  carimbar(canvas, meta, nome);
  let du = canvas.toDataURL('image/jpeg', 0.9);
  const ex = exifData(meta, nome);
  if (ex) { try { du = window.piexif.insert(ex, du); } catch (e) { console.warn(e); } }
  const blob = dataURLParaBlob(du);
  const mini = await miniatura(blob);
  const foto = { id: uid(), tipo: 'foto', trabalhoId: trabalho.id, registroId: registro.id, nome, blob, mini, meta, enviado: false, criado: Date.now() };
  await db.put('fotos', foto);
  return foto;
}

// Desenha um arquivo de imagem (câmera do sistema) num canvas, limitado a 4032 px
export async function arquivoParaCanvas(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await carregarImg(url);
    const s = Math.min(1, 4032 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
