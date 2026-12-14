// Gera a ficha em PDF (jsPDF), com croqui e miniaturas das fotos.
import { MODELOS } from './forms.js';
import { fmtNum, cardeal } from './geo.js';
import { dataBR, dataHoraBR, blobParaDataURL, carregarImg, estado, VERSAO_APP } from './util.js';
import { croquiParaBlob } from './croqui.js';

export function coordTxt(c) {
  if (!c || (c.E == null && c.lat == null)) return '';
  const p = [];
  if (c.E != null) p.push(`E ${fmtNum(c.E)}  N ${fmtNum(c.N)} (UTM ${c.zona}${c.hemi || 'S'})`);
  if (c.lat != null) p.push(`${c.lat.toFixed(6)}°, ${c.lon.toFixed(6)}°`);
  if (c.acc != null) p.push(`±${fmtNum(c.acc, c.acc < 10 ? 1 : 0)} m${c.media ? ` (média de ${c.n} leituras)` : ''}`);
  if (c.manual) p.push('digitada');
  if (c.alt != null) p.push(`alt. ${fmtNum(c.alt)} m`);
  return p.join(' • ');
}

export function valorTxt(campo, v, dados) {
  if (campo.t === 'coord') return coordTxt(v);
  if (campo.t === 'data') return v ? dataBR(v) : '';
  if (campo.t === 'croqui') return v && v.length ? '(desenho abaixo)' : '';
  if (campo.t === 'equipe') return (v || []).filter(e => e.presente).map(e => `${e.nome} (${e.funcao || 'equipe'})`).join('; ');
  if (campo.t === 'pessoas') return (v || []).map(p => `${p.nome} – ${p.qualidade}${p.parte ? ' – ' + p.parte : ''}`).join('; ');
  if (campo.t === 'assinaturas') return v ? `${Object.keys(v).length} registro(s)` : '';
  if (campo.t === 'midia') return (v || []).map(x => { const s = Math.round(x.duracao || 0); return `${x.nome} – ${x.informante} (${x.qualidade}${x.assunto ? '; ' + x.assunto : ''}) – ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }).join('\n');
  if (Array.isArray(v)) { const o = dados?.[campo.k + '_outro']; return [...v, ...(o ? [`Outro: ${o}`] : [])].join('; '); }
  if (campo.t === 'radio' && dados?.[campo.k + '_outro'] && v === 'Outro') return `Outro: ${dados[campo.k + '_outro']}`;
  if (campo.t === 'num' && v !== '' && v != null) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? String(v) : fmtNum(n, /[.,]/.test(String(v)) ? 2 : 0); }
  return v == null ? '' : String(v);
}

export function secaoVisivel(sec, dados) { return !sec.se || condicao(sec.se, dados); }
export function condicao(se, dados) {
  const v = dados?.[se.k];
  if (se.tem) return Array.isArray(v) && v.includes(se.tem);
  if (se.igual) return v === se.igual;
  return true;
}

async function imgDados(blob) { const du = await blobParaDataURL(blob); const i = await carregarImg(du); return { du, w: i.naturalWidth, h: i.naturalHeight }; }

export async function gerarPDF(reg, trab, fotos) {
  if (MODELOS[reg.modelo]?.ata) return (await import('./ata.js')).gerarAtaPDF(reg, trab, fotos);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 15, W = 210 - 2 * M, AZ = [31, 58, 147], OURO = [201, 162, 39];
  const modelo = MODELOS[reg.modelo], d = reg.dados || {};
  const _text = doc.text.bind(doc), _split = doc.splitTextToSize.bind(doc);
  const pdfTxt = t => Array.isArray(t) ? t.map(pdfTxt) : String(t).replace(/²/g, '2').replace(/[≈]/g, '~');
  doc.text = (t, ...r) => _text(pdfTxt(t), ...r);
  doc.splitTextToSize = (t, ...r) => _split(pdfTxt(t), ...r);
  let y = 0;
  const logo = await fetch('logo.jpg').then(r => r.blob()).then(imgDados).catch(() => null);

  const cabecalho = () => {
    if (logo) doc.addImage(logo.du, 'JPEG', M, 8, 34, 17);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...AZ);
    doc.text(`FICHA DE CAMPO – ${modelo.nome.toUpperCase()}`, 210 - M, 14, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(60);
    doc.text(`${trab.nome}${trab.municipio ? ' – ' + trab.municipio : ''}  •  Ponto ${d.ponto || '—'}`, 210 - M, 19.5, { align: 'right' });
    if (trab.referencia) doc.text(trab.referencia, 210 - M, 24, { align: 'right' });
    doc.setDrawColor(...OURO); doc.setLineWidth(0.6); doc.line(M, 27, 210 - M, 27);
    y = 32;
  };
  const novaPagina = () => { doc.addPage(); cabecalho(); };
  const garantir = (h) => { if (y + h > 297 - 16) novaPagina(); };
  cabecalho();

  for (const sec of modelo.secoes) {
    if (!secaoVisivel(sec, d)) continue;
    garantir(16);
    doc.setFillColor(...AZ); doc.rect(M, y, W, 7, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(sec.t.toUpperCase(), M + 2, y + 4.8);
    y += 7;
    for (const c of sec.campos) {
      if (c.t === 'croqui') continue;
      if (c.se && !condicao(c.se, d)) continue;
      const txt = valorTxt(c, d[c.k], d) || '—';
      doc.setFontSize(9.5);
      const linhas = doc.splitTextToSize(txt, W * 0.62 - 3);
      const rot = doc.splitTextToSize(c.l, W * 0.38 - 3);
      const h = Math.max(linhas.length, rot.length) * 4.4 + 2.6;
      garantir(h);
      doc.setDrawColor(200); doc.setLineWidth(0.2); doc.rect(M, y, W, h);
      doc.setFillColor(243, 245, 250); doc.rect(M, y, W * 0.38, h, 'FD');
      doc.setTextColor(40); doc.setFont('helvetica', 'bold'); doc.text(rot, M + 1.8, y + 4.3);
      const sim = c.destaque && d[c.k] === 'Sim';
      doc.setFont('helvetica', sim ? 'bold' : 'normal'); doc.setTextColor(...(sim ? [198, 40, 40] : [20, 20, 20]));
      doc.text(linhas, M + W * 0.38 + 2, y + 4.3);
      y += h;
    }
    // croqui da seção
    const cq = sec.campos.find(c => c.t === 'croqui');
    if (cq && d[cq.k] && d[cq.k].length) {
      const b = await croquiParaBlob(d[cq.k], 1400); const im = await imgDados(b);
      const h = W * 0.75 * 0.8; garantir(h + 4);
      doc.addImage(im.du, 'PNG', M + W * 0.1, y + 2, W * 0.8, h); doc.setDrawColor(180); doc.rect(M + W * 0.1, y + 2, W * 0.8, h);
      y += h + 6;
    }
    y += 3;
  }

  // Fotos
  const fs = fotos.filter(f => f.tipo === 'foto').sort((a, b) => a.meta.ts - b.meta.ts);
  if (fs.length) {
    garantir(20);
    doc.setFillColor(...AZ); doc.rect(M, y, W, 7, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(`FOTOS DO PONTO (${fs.length})`, M + 2, y + 4.8);
    y += 9;
    const col = 3, gap = 4, cw = (W - gap * (col - 1)) / col, ch = cw * 0.75;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i], cx = i % col;
      if (cx === 0) garantir(ch + 16);
      const x = M + cx * (cw + gap);
      try { const im = await imgDados(f.mini || f.blob); doc.addImage(im.du, 'JPEG', x, y, cw, ch); } catch (e) { doc.rect(x, y, cw, ch); }
      doc.setTextColor(30); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
      doc.text(f.nome, x, y + ch + 3.5);
      doc.setFont('helvetica', 'normal');
      const m = f.meta, info = [m.obs, m.az != null ? `Dir. ${fmtNum(m.az)}° ${cardeal(m.az)}` : '', m.E != null ? `E ${fmtNum(m.E)} N ${fmtNum(m.N)}` : 'sem GPS', dataHoraBR(m.ts).slice(0, 16)].filter(Boolean).join(' • ');
      doc.text(doc.splitTextToSize(info, cw).slice(0, 2), x, y + ch + 6.8);
      if (cx === col - 1 || i === fs.length - 1) y += ch + 12;
    }
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(120); doc.setFont('helvetica', 'normal');
    doc.text(`MT Campo v${VERSAO_APP} • aparelho ${estado.cfg.aparelho} • gerado em ${dataHoraBR(Date.now())} • SIRGAS 2000`, M, 297 - 8);
    doc.text(`${i}/${n}`, 210 - M, 297 - 8, { align: 'right' });
  }
  return doc.output('blob');
}
