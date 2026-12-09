// GPS (watchPosition) e bússola (DeviceOrientation).
import { estado, avisarSensores, toast } from './util.js';

let watchId = null;
export function iniciarGPS() {
  if (!('geolocation' in navigator)) { toast('Este aparelho não tem localização disponível'); return; }
  if (watchId != null) return;
  watchId = navigator.geolocation.watchPosition(p => {
    const c = p.coords;
    estado.pos = { lat: c.latitude, lon: c.longitude, alt: c.altitude, acc: c.accuracy, altAcc: c.altitudeAccuracy, ts: p.timestamp || Date.now() };
    avisarSensores();
  }, e => {
    estado.gpsErro = e.code === 1 ? 'Localização negada' : 'Sem sinal de GPS';
    avisarSensores();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}

// Leitura nova (espera até 'seg' segundos)
export function lerAgora(seg = 20) {
  return new Promise((ok, erro) => navigator.geolocation.getCurrentPosition(p => {
    const c = p.coords;
    estado.pos = { lat: c.latitude, lon: c.longitude, alt: c.altitude, acc: c.accuracy, altAcc: c.altitudeAccuracy, ts: Date.now() };
    avisarSensores(); ok(estado.pos);
  }, e => erro(new Error(e.code === 1 ? 'Localização negada' : 'Sem sinal de GPS')), { enableHighAccuracy: true, maximumAge: 0, timeout: seg * 1000 }));
}

// Idade da leitura em segundos
export function idadePos() { return estado.pos ? (Date.now() - estado.pos.ts) / 1000 : Infinity; }

// Média de leituras por N segundos (só leituras com precisão aceitável)
export function mediaGPS(segundos = 30, aoProgresso) {
  return new Promise((ok, erro) => {
    const lidas = [];
    const id = navigator.geolocation.watchPosition(p => {
      const c = p.coords; lidas.push(c);
      aoProgresso && aoProgresso(lidas.length, c.accuracy);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    setTimeout(() => {
      navigator.geolocation.clearWatch(id);
      if (!lidas.length) return erro(new Error('Nenhuma leitura de GPS'));
      const melhor = Math.min(...lidas.map(c => c.accuracy));
      const boas = lidas.filter(c => c.accuracy <= Math.max(melhor * 1.5, 5));
      const w = boas.map(c => 1 / Math.max(c.accuracy, 1) ** 2), sw = w.reduce((a, b) => a + b, 0);
      const media = k => boas.reduce((s, c, i) => s + c[k] * w[i], 0) / sw;
      const alts = boas.filter(c => c.altitude != null);
      ok({ lat: media('latitude'), lon: media('longitude'), alt: alts.length ? alts.reduce((s, c) => s + c.altitude, 0) / alts.length : null,
        acc: Math.round(Math.min(...boas.map(c => c.accuracy)) * 10) / 10, n: boas.length, ts: Date.now(), media: true });
    }, segundos * 1000);
  });
}

// Bússola
let bussolaAtiva = false, pedido = null, avisou = false;
// No iPhone/iPad o pedido de permissão precisa sair direto de um toque (sem await antes).
export function ativarBussola() {
  if (bussolaAtiva) return Promise.resolve(true);
  if (!pedido) pedido = pedirBussola().finally(() => { pedido = null; });
  return pedido;
}
async function pedirBussola() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') { if (!avisou) toast('Bússola não autorizada: a direção não sairá nas fotos'); avisou = true; return false; }
    }
  } catch (e) { console.warn(e); return false; }
  const tratar = (e) => {
    let az = null;
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) az = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') az = (360 - e.alpha) % 360;
    if (az == null) return;
    estado.rumo = { az, acc: e.webkitCompassAccuracy ?? null, ts: Date.now(), inclinacao: e.beta };
    avisarSensores();
  };
  window.addEventListener('deviceorientation', tratar, true);
  window.addEventListener('deviceorientationabsolute', tratar, true);
  bussolaAtiva = true;
  return true;
}
export const bussolaLigada = () => bussolaAtiva;

// Azimute com declinação (se configurada) → {az, ref}
export function azimuteAtual() {
  if (!estado.rumo || Date.now() - estado.rumo.ts > 10000) return null;
  const dec = Number(estado.cfg.declinacao) || 0;
  return { az: ((estado.rumo.az + dec) % 360 + 360) % 360, ref: dec ? 'verdadeiro' : 'magnético', acc: estado.rumo.acc };
}
