// Banco local (IndexedDB): trabalhos, registros, fotos e configurações.
const NOME = 'mtm-campo', VERSAO = 2;
let _db;

function abrir() {
  if (_db) return Promise.resolve(_db);
  return new Promise((ok, erro) => {
    const req = indexedDB.open(NOME, VERSAO);
    req.onupgradeneeded = (ev) => {
      const db = req.result, de = ev.oldVersion || 0;
      if (de < 1) {
        db.createObjectStore('trabalhos', { keyPath: 'id' });
        const r = db.createObjectStore('registros', { keyPath: 'id' });
        r.createIndex('trabalho', 'trabalhoId');
        const f = db.createObjectStore('fotos', { keyPath: 'id' });
        f.createIndex('registro', 'registroId');
        f.createIndex('trabalho', 'trabalhoId');
        db.createObjectStore('kv');
      }
      if (de < 2) {
        // v1.2: gravações de áudio/vídeo e documentos do trabalho guardados para uso sem internet
        const m = db.createObjectStore('midias', { keyPath: 'id' });
        m.createIndex('registro', 'registroId');
        m.createIndex('trabalho', 'trabalhoId');
        db.createObjectStore('docs', { keyPath: 'id' });
      }
    };
    req.onblocked = () => console.warn('banco bloqueado: feche outras abas do app');
    req.onsuccess = () => { _db = req.result; ok(_db); };
    req.onerror = () => erro(req.error);
  });
}

function tx(store, modo, fn) {
  return abrir().then(db => new Promise((ok, erro) => {
    const t = db.transaction(store, modo);
    const s = t.objectStore(store);
    let res;
    Promise.resolve(fn(s)).then(r => { res = r; });
    t.oncomplete = () => ok(res);
    t.onerror = () => erro(t.error);
    t.onabort = () => erro(t.error || new Error('transação abortada'));
  }));
}
const pr = (req) => new Promise((ok, erro) => { req.onsuccess = () => ok(req.result); req.onerror = () => erro(req.error); });

export const db = {
  put: (store, obj) => tx(store, 'readwrite', s => pr(s.put(obj))),
  get: (store, id) => tx(store, 'readonly', s => pr(s.get(id))),
  del: (store, id) => tx(store, 'readwrite', s => pr(s.delete(id))),
  all: (store) => tx(store, 'readonly', s => pr(s.getAll())),
  porIndice: (store, indice, valor) => tx(store, 'readonly', s => pr(s.index(indice).getAll(valor))),
  getKV: (k) => tx('kv', 'readonly', s => pr(s.get(k))),
  setKV: (k, v) => tx('kv', 'readwrite', s => pr(s.put(v, k))),
};

export function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
}
