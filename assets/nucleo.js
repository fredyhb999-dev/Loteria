/* ============================================================
   Lotería de Año Nuevo · conexión con Firestore
   Mismo proyecto que Navidad, colecciones con prefijo lot_.
   ============================================================ */

const FBCFG = {
  apiKey: "AIzaSyCwPf-Z_IU_JVB7ahSfwymXQVFEYzUAGs0",
  authDomain: "navidad-mision.firebaseapp.com",
  projectId: "navidad-mision",
  storageBucket: "navidad-mision.firebasestorage.app",
  messagingSenderId: "322870126271",
  appId: "1:322870126271:web:ec8f743c8a843d4827080a"
};

const COL = {
  estado: "lot_estado",
  ajustes: "lot_ajustes",
  gente: "lot_gente",
  ronda: "lot_ronda",
  tableros: "lot_tableros",
  apuestas: "lot_apuestas",
  eventos: "lot_eventos"
};

function crearStoreFire() {
  if (!window.firebase) throw new Error("Firebase no cargó");
  if (!firebase.apps.length) firebase.initializeApp(FBCFG);
  const db = firebase.firestore();
  const inc = firebase.firestore.FieldValue.increment;

  const ref = (nombre, id) => db.collection(nombre).doc(id);

  const leerDoc = (nombre, id) => (cb) =>
    ref(nombre, id).onSnapshot(
      (d) => cb(d.exists ? { id: d.id, ...d.data() } : null),
      (e) => console.warn("Sin permiso para leer " + nombre + "/" + id, e.code)
    );

  const leerCol = (nombre) => (cb) =>
    db.collection(nombre).onSnapshot(
      (snap) => {
        const datos = {};
        snap.forEach((d) => { datos[d.id] = { id: d.id, ...d.data() }; });
        cb(datos);
      },
      (e) => console.warn("Sin permiso para leer " + nombre, e.code)
    );

  return {
    modo: "firestore",
    db,

    async probar() {
      await ref(COL.estado, "principal").get();
      return true;
    },

    estado: leerDoc(COL.estado, "principal"),
    ajustes: leerDoc(COL.ajustes, "principal"),
    ronda: leerDoc(COL.ronda, "principal"),
    apuestas: leerDoc(COL.apuestas, "principal"),
    gente: leerCol(COL.gente),
    tableros: leerCol(COL.tableros),
    eventos: leerCol(COL.eventos),

    presencias(cb) {
      return db.collection(COL.eventos)
        .where("tipo", "==", "presencia")
        .onSnapshot(
          (snap) => {
            const datos = {};
            snap.forEach((d) => {
              const x = d.data() || {};
              if (x.id) datos[x.id] = Number(x.vistoEn) || 0;
            });
            cb(datos);
          },
          (e) => console.warn("Sin permiso para leer presencia", e.code)
        );
    },

    setPresencia(id, vistoEn = Date.now()) {
      return this.setDoc(COL.eventos, "presencia_" + id, { tipo: "presencia", id, vistoEn });
    },

    async getDoc(nombre, id) {
      const d = await ref(nombre, id).get();
      return d.exists ? { id: d.id, ...d.data() } : null;
    },

    setDoc(nombre, id, datos) {
      return ref(nombre, id).set(datos, { merge: true });
    },

    setEstado(datos) { return this.setDoc(COL.estado, "principal", datos); },
    setAjustes(datos) { return this.setDoc(COL.ajustes, "principal", datos); },
    setRonda(datos) { return this.setDoc(COL.ronda, "principal", datos); },
    setApuesta(datos) { return this.setDoc(COL.apuestas, "principal", datos); },
    setGente(id, datos) { return this.setDoc(COL.gente, id, datos); },
    setTablero(id, datos) { return this.setDoc(COL.tableros, id, datos); },

    borrarDoc(nombre, id) {
      return ref(nombre, id).delete();
    },

    async txDoc(nombre, id, fn, crearSiFalta = false) {
      const doc = ref(nombre, id);
      return db.runTransaction(async (t) => {
        const snap = await t.get(doc);
        const actual = snap.exists ? snap.data() : {};
        if (!snap.exists && !crearSiFalta) return null;
        const salida = fn({ ...actual });
        if (salida === null || salida === undefined) return null;
        t.set(doc, salida, { merge: true });
        return { ...actual, ...salida };
      });
    },

    txRonda(fn) { return this.txDoc(COL.ronda, "principal", fn, true); },
    txApuesta(fn) { return this.txDoc(COL.apuestas, "principal", fn, true); },

    sumarSaldo(id, delta) {
      return ref(COL.gente, id).set({ saldo: inc(delta) }, { merge: true });
    },

    sumarPremio(id, delta) {
      return ref(COL.gente, id).set({ premios: inc(delta) }, { merge: true });
    },

    addEvento(ev) {
      return db.collection(COL.eventos).add({ ...ev, at: Date.now() });
    }
  };
}

async function abrirStore() {
  let store;
  try {
    store = crearStoreFire();
  } catch (e) {
    return { error: "sin-firebase", detalle: e.message };
  }

  try {
    await Promise.race([
      store.probar(),
      new Promise((_, mal) => setTimeout(() => mal(new Error("tiempo de espera")), 8000))
    ]);
    return store;
  } catch (e) {
    return { error: "sin-permiso", detalle: e.message || "La base de datos no acepta la conexión." };
  }
}

function pintarErrorBase(detalle) {
  const previo = document.querySelector(".aviso-base");
  if (previo) previo.remove();
  const caja = document.createElement("div");
  caja.className = "aviso-base";
  caja.innerHTML =
    "<strong>No hay conexión con la base.</strong> " +
    "<span>" + esc(detalle || "Revisa los permisos de Firestore.") + "</span>";
  const app = document.getElementById("app");
  if (app) app.prepend(caja);
  else document.body.prepend(caja);
}
