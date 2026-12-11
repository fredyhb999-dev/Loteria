/* ============================================================
   Preparación de la ronda
   Compra de tablas, apuestas, listos y arranque.
   ============================================================ */

const APUESTA = {
  LIBRE: "libre",
  PENDIENTE: "pendiente",
  CERRADA: "cerrada",
  CANCELADA: "cancelada"
};

function tieneTabla(g, rondaN) {
  return Number(g && g.rondaTableros) === Number(rondaN) && (Number(g && g.tablerosRonda) || 0) >= 1;
}

function tablerosDe(genteId, rondaN, tableros) {
  return Object.values(tableros || {})
    .filter((t) => t.dueno === genteId && Number(t.ronda) === Number(rondaN))
    .sort((a, b) => (Number(a.compradaEn) || 0) - (Number(b.compradaEn) || 0));
}

function jugadoresEnRonda(gente) {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .filter((g) => g.entro && !g.fuera)
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
}

function fueraDeRonda(gente) {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .filter((g) => g.entro && g.fuera)
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
}

function elegiblesApuesta(gente, rondaN) {
  return jugadoresEnRonda(gente)
    .filter((g) => !g.listo && tieneTabla(g, rondaN))
    .map((g) => g.id);
}

function topeApuesta(gente, ids) {
  const saldos = (ids || []).map((id) => Number((gente[id] || {}).saldo) || 0);
  return saldos.length ? Math.min(...saldos) : 0;
}

function resumenListos(gente, rondaN) {
  const jugadores = jugadoresEnRonda(gente);
  const conTabla = jugadores.filter((g) => tieneTabla(g, rondaN));
  const listos = conTabla.filter((g) => g.listo);
  return {
    jugadores,
    conTabla,
    listos,
    fuera: fueraDeRonda(gente),
    total: jugadores.length,
    listosN: listos.length
  };
}

function motivoFueraTexto(g) {
  return {
    "no-juego": "Elegiste no jugar esta ronda.",
    rechazo: "Rechazaste la apuesta.",
    "sin-saldo": "No te alcanzaba para una tabla.",
    ausente: "No estabas listo a tiempo.",
    sacado: "El organizador te sacó de la ronda."
  }[(g && g.motivoFuera) || ""] || "Quedaste fuera de esta ronda.";
}

function textoApuesta(apuesta, gente) {
  if (!apuesta || !apuesta.estado || apuesta.estado === APUESTA.LIBRE) return "";
  const nombre = (id) => (gente && gente[id] && gente[id].nombre) || "Alguien";
  const monto = (n) => fmtNum(n) + " SC";
  if (apuesta.estado === APUESTA.PENDIENTE) {
    const base = `${nombre(apuesta.proponente)} apuesta ${monto(apuesta.monto)}.`;
    const subida = apuesta.subidor
      ? ` ${nombre(apuesta.subidor)} subió la apuesta a ${monto(apuesta.montoFinal)}.`
      : "";
    return `${base}${subida} Esperando respuestas.`;
  }
  if (apuesta.estado === APUESTA.CERRADA) {
    const n = (apuesta.aceptados || []).length;
    return `Apuesta cerrada: ${n} ${n === 1 ? "jugador" : "jugadores"}, ${monto(apuesta.totalAlPozo)} al pozo.`;
  }
  return "La apuesta se canceló: solo quedó un jugador.";
}

/* ---------- compra de tablas ---------- */

async function comprarTabla(store, { guestId, celdas }) {
  if (!Array.isArray(celdas) || celdas.length !== 16 || new Set(celdas).size !== 16) {
    throw new Error("La tabla no es válida.");
  }
  const db = store.db;
  const refGente = db.collection(COL.gente).doc(guestId);
  const refEstado = db.collection(COL.estado).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refApuesta = db.collection(COL.apuestas).doc("principal");

  return db.runTransaction(async (t) => {
    const gSnap = await t.get(refGente);
    const eSnap = await t.get(refEstado);
    const rSnap = await t.get(refRonda);
    const aSnap = await t.get(refApuesta);

    if (!gSnap.exists) throw new Error("No encontramos tu registro.");
    if (!eSnap.exists || !rSnap.exists) throw new Error("La ronda todavía no está lista.");
    const g = gSnap.data();
    const e = eSnap.data();
    const r = rSnap.data();
    const a = aSnap.exists ? aSnap.data() : null;

    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    if (g.fuera) throw new Error("Estás fuera de esta ronda.");
    if (g.listo) throw new Error("Ya marcaste que estás listo.");
    if (a && a.estado === APUESTA.PENDIENTE && Number(a.ronda) === Number(r.n)) {
      throw new Error("Hay una apuesta pendiente; espera a que se cierre.");
    }

    const rondaN = Number(r.n) || 1;
    const precio = Number(r.precioTabla) || Number(AJUSTES_POR_DEFECTO.precioTabla);
    const max = Number(r.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas;
    const cuenta = Number(g.rondaTableros) === rondaN ? (Number(g.tablerosRonda) || 0) : 0;
    if (cuenta >= max) throw new Error(`Ya tienes tus ${max} tablas.`);
    const saldo = Number(g.saldo) || 0;
    if (saldo < precio) throw new Error("No te alcanza para otra tabla.");

    const seq = cuenta + 1;
    const boardId = `${rondaN}-${guestId}-${seq}`;
    t.set(db.collection(COL.tableros).doc(boardId), {
      dueno: guestId,
      ronda: rondaN,
      rondaCompra: rondaN,
      celdas,
      marcas: Array(16).fill(false),
      precio,
      compradaEn: Date.now(),
      congelada: false
    });
    t.set(refGente, { saldo: saldo - precio, tablerosRonda: seq, rondaTableros: rondaN }, { merge: true });
    t.set(refRonda, { pozo: (Number(r.pozo) || 0) + precio }, { merge: true });
    return { boardId, saldo: saldo - precio, tableros: seq, precio };
  });
}

/* ---------- apuestas ---------- */

async function iniciarApuesta(store, { proponente, monto, elegibles }) {
  const ids = [...new Set(elegibles || [])];
  const db = store.db;
  const refAp = db.collection(COL.apuestas).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const aSnap = await t.get(refAp);
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const r = rSnap.data();
    const e = eSnap.data();
    const rondaN = Number(r.n) || 1;

    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    if (!ids.includes(proponente)) throw new Error("Necesitas al menos una tabla para apostar.");
    if (ids.length < 2) throw new Error("Se necesitan al menos dos jugadores con tabla.");
    if (aSnap.exists && Number(aSnap.data().ronda) === rondaN) {
      throw new Error("Ya hubo una apuesta en esta ronda.");
    }

    const docs = [];
    for (const id of ids) {
      const s = await t.get(db.collection(COL.gente).doc(id));
      if (!s.exists) throw new Error("Falta un jugador de la apuesta.");
      const g = s.data();
      if (g.fuera) throw new Error(`${g.nombre || id} está fuera de la ronda.`);
      if (g.listo) throw new Error(`${g.nombre || id} ya está listo para jugar.`);
      if (!tieneTabla(g, rondaN)) throw new Error(`${g.nombre || id} no tiene tabla.`);
      docs.push({ id, g });
    }

    const cap = Math.min(...docs.map((d) => Number(d.g.saldo) || 0));
    const montoN = Math.floor(Number(monto));
    if (!Number.isFinite(montoN) || montoN <= 0) throw new Error("El monto no es válido.");
    if (montoN > cap) throw new Error(`El máximo es ${fmtNum(cap)} SC.`);

    t.set(refAp, {
      ronda: rondaN,
      estado: APUESTA.PENDIENTE,
      proponente,
      monto: montoN,
      montoFinal: montoN,
      subidor: null,
      montoSubida: 0,
      elegibles: ids,
      respuestas: { [proponente]: "aceptar" },
      creada: Date.now(),
      totalAlPozo: 0
    });
    return { cap, monto: montoN };
  });
}

async function responderApuesta(store, { guestId, decision }) {
  if (decision !== "aceptar" && decision !== "rechazar") throw new Error("Respuesta no válida.");
  const db = store.db;
  const refAp = db.collection(COL.apuestas).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const aSnap = await t.get(refAp);
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!aSnap.exists) throw new Error("No hay apuesta.");
    const a = aSnap.data();
    if (a.estado !== APUESTA.PENDIENTE) throw new Error("La apuesta ya se cerró.");
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const e = eSnap.data();
    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    const ids = a.elegibles || [];
    if (!ids.includes(guestId)) throw new Error("No estás en esta apuesta.");
    if (a.respuestas && a.respuestas[guestId]) throw new Error("Ya respondiste esta apuesta.");

    const refs = {};
    const docs = {};
    for (const id of ids) {
      const ref = db.collection(COL.gente).doc(id);
      refs[id] = ref;
      const s = await t.get(ref);
      if (!s.exists) throw new Error("Falta un jugador de la apuesta.");
      docs[id] = s.data();
    }
    if (docs[guestId].fuera) throw new Error("Estás fuera de la ronda.");

    const respuestas = { ...(a.respuestas || {}), [guestId]: decision };
    const montoFinal = Number(a.montoFinal) || Number(a.monto) || 0;
    const aceptados = ids.filter((id) => respuestas[id] === "aceptar");
    const rechazados = ids.filter((id) => respuestas[id] === "rechazar");
    const completos = ids.every((id) => respuestas[id]);

    if (decision === "rechazar") {
      t.set(refs[guestId], { fuera: true, listo: true, motivoFuera: "rechazo", fueraEn: Date.now() }, { merge: true });
    }

    if (!completos) {
      t.set(refAp, { respuestas }, { merge: true });
      return { estado: APUESTA.PENDIENTE, aceptados: aceptados.length, rechazados: rechazados.length };
    }

    if (aceptados.length < 2) {
      t.set(refAp, {
        estado: APUESTA.CANCELADA,
        respuestas,
        aceptados,
        rechazados,
        totalAlPozo: 0,
        cerradaEn: Date.now(),
        motivoCierre: "solo"
      }, { merge: true });
      return { estado: APUESTA.CANCELADA, aceptados: aceptados.length, rechazados: rechazados.length };
    }

    for (const id of aceptados) {
      if ((Number(docs[id].saldo) || 0) < montoFinal) throw new Error("Alguien no tiene saldo para cubrir la apuesta.");
    }
    for (const id of aceptados) {
      t.set(refs[id], { saldo: (Number(docs[id].saldo) || 0) - montoFinal }, { merge: true });
    }
    const pozo = (Number(rSnap.data().pozo) || 0) + montoFinal * aceptados.length;
    t.set(refRonda, { pozo }, { merge: true });
    t.set(refAp, {
      estado: APUESTA.CERRADA,
      respuestas,
      aceptados,
      rechazados,
      totalAlPozo: montoFinal * aceptados.length,
      cerradaEn: Date.now(),
      motivoCierre: "completa"
    }, { merge: true });
    return { estado: APUESTA.CERRADA, aceptados: aceptados.length, rechazados: rechazados.length, totalAlPozo: montoFinal * aceptados.length, pozo };
  });
}

async function subirApuesta(store, { guestId, extra }) {
  const db = store.db;
  const refAp = db.collection(COL.apuestas).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const aSnap = await t.get(refAp);
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!aSnap.exists) throw new Error("No hay apuesta.");
    const a = aSnap.data();
    if (a.estado !== APUESTA.PENDIENTE) throw new Error("La apuesta ya se cerró.");
    if (a.subidor) throw new Error("Ya se subió esta apuesta.");
    if (a.proponente === guestId) throw new Error("La subida debe hacerla otra persona.");
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const e = eSnap.data();
    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    const ids = a.elegibles || [];
    if (!ids.includes(guestId)) throw new Error("No estás en esta apuesta.");
    const respuestas = a.respuestas || {};
    if (respuestas[guestId] === "rechazar") throw new Error("Ya rechazaste esta apuesta.");

    const still = ids.filter((id) => respuestas[id] !== "rechazar");
    if (still.length < 2) throw new Error("No queda con quién subir la apuesta.");

    const refs = {};
    const docs = {};
    for (const id of still) {
      const ref = db.collection(COL.gente).doc(id);
      refs[id] = ref;
      const s = await t.get(ref);
      if (!s.exists) throw new Error("Falta un jugador de la apuesta.");
      const g = s.data();
      if (g.fuera) throw new Error(`${g.nombre || id} está fuera de la ronda.`);
      docs[id] = g;
    }

    const extraN = Math.floor(Number(extra));
    if (!Number.isFinite(extraN) || extraN <= 0) throw new Error("La subida no es válida.");
    const montoFinal = (Number(a.montoFinal) || Number(a.monto) || 0) + extraN;
    const cap = Math.min(...still.map((id) => Number(docs[id].saldo) || 0));
    if (montoFinal > cap) throw new Error(`Con la subida, el máximo es ${fmtNum(cap)} SC.`);
    if ((Number(docs[guestId].saldo) || 0) < montoFinal) throw new Error("No te alcanza para la subida.");

    t.set(refAp, {
      montoFinal,
      subidor: guestId,
      montoSubida: extraN,
      elegibles: still,
      respuestas: { [guestId]: "aceptar" },
      subidaEn: Date.now()
    }, { merge: true });
    return { montoFinal, subidor: guestId, extra: extraN, elegibles: still };
  });
}

async function cerrarApuestaForzada(store) {
  const db = store.db;
  const refAp = db.collection(COL.apuestas).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const aSnap = await t.get(refAp);
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!aSnap.exists) return { estado: "sin-apuesta" };
    const a = aSnap.data();
    if (a.estado !== APUESTA.PENDIENTE) return { estado: a.estado };
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");

    const ids = a.elegibles || [];
    const refs = {};
    const docs = {};
    for (const id of ids) {
      const ref = db.collection(COL.gente).doc(id);
      refs[id] = ref;
      const s = await t.get(ref);
      if (!s.exists) throw new Error("Falta un jugador de la apuesta.");
      docs[id] = s.data();
    }

    const respuestas = { ...(a.respuestas || {}) };
    for (const id of ids) {
      if (!respuestas[id]) respuestas[id] = "rechazar";
    }
    const aceptados = ids.filter((id) => respuestas[id] === "aceptar");
    const rechazados = ids.filter((id) => respuestas[id] === "rechazar");
    for (const id of rechazados) {
      if (!docs[id].fuera) {
        t.set(refs[id], { fuera: true, listo: true, motivoFuera: "ausente", fueraEn: Date.now() }, { merge: true });
      }
    }

    const montoFinal = Number(a.montoFinal) || Number(a.monto) || 0;
    if (aceptados.length < 2) {
      t.set(refAp, {
        estado: APUESTA.CANCELADA,
        respuestas,
        aceptados,
        rechazados,
        totalAlPozo: 0,
        cerradaEn: Date.now(),
        motivoCierre: "solo"
      }, { merge: true });
      return { estado: APUESTA.CANCELADA, aceptados: aceptados.length, rechazados: rechazados.length };
    }

    for (const id of aceptados) {
      if ((Number(docs[id].saldo) || 0) < montoFinal) throw new Error("Alguien no tiene saldo para cubrir la apuesta.");
    }
    for (const id of aceptados) {
      t.set(refs[id], { saldo: (Number(docs[id].saldo) || 0) - montoFinal }, { merge: true });
    }
    const pozo = (Number(rSnap.data().pozo) || 0) + montoFinal * aceptados.length;
    t.set(refRonda, { pozo }, { merge: true });
    t.set(refAp, {
      estado: APUESTA.CERRADA,
      respuestas,
      aceptados,
      rechazados,
      totalAlPozo: montoFinal * aceptados.length,
      cerradaEn: Date.now(),
      motivoCierre: "forzada"
    }, { merge: true });
    return { estado: APUESTA.CERRADA, aceptados: aceptados.length, rechazados: rechazados.length, totalAlPozo: montoFinal * aceptados.length };
  });
}

/* ---------- salir, iniciar y avanzar ---------- */

async function salirDeRonda(store, { guestId, motivo = "no-juego" }) {
  await store.setGente(guestId, {
    fuera: true,
    listo: true,
    motivoFuera: motivo,
    fueraEn: Date.now()
  });
}

async function verificarInicio(store, { gente, ronda }) {
  if (!ronda) return { iniciado: false };
  const estado = await store.getDoc(COL.estado, "principal");
  if (!estado || (estado.fase !== FASES.ESPERA && estado.fase !== FASES.PREPARACION)) {
    return { iniciado: false };
  }
  const rondaN = Number(ronda.n) || 1;
  const apuesta = await store.getDoc(COL.apuestas, "principal");
  if (apuesta && apuesta.estado === APUESTA.PENDIENTE && Number(apuesta.ronda) === rondaN) {
    return { iniciado: false, motivo: "apuesta" };
  }

  const jugadores = jugadoresEnRonda(gente);
  if (!jugadores.length) return { iniciado: false, motivo: "sin-jugadores" };

  const precio = Number(ronda.precioTabla) || Number(AJUSTES_POR_DEFECTO.precioTabla);
  const conTabla = jugadores.filter((g) => tieneTabla(g, rondaN));
  const sinTabla = jugadores.filter((g) => !tieneTabla(g, rondaN));
  const sinSaldo = sinTabla.filter((g) => (Number(g.saldo) || 0) < precio);
  const puedenComprar = sinTabla.filter((g) => (Number(g.saldo) || 0) >= precio);

  if (puedenComprar.length) return { iniciado: false, motivo: "faltan-tablas" };
  if (!conTabla.length) return { iniciado: false, motivo: "sin-tablas" };
  if (!conTabla.every((g) => g.listo)) return { iniciado: false, motivo: "faltan-listos" };

  for (const g of sinSaldo) {
    await store.setGente(g.id, { fuera: true, listo: true, motivoFuera: "sin-saldo", fueraEn: Date.now() });
  }

  const cuentaHasta = Date.now() + 5000;
  const res = await store.txDoc(COL.estado, "principal", (actual) => {
    if (actual.fase !== FASES.ESPERA && actual.fase !== FASES.PREPARACION) return null;
    return { fase: FASES.CUENTA, cuentaHasta, inicioCuenta: Date.now(), ronda: rondaN };
  }, true);
  return { iniciado: !!res, cuentaHasta, fuera: sinSaldo.map((g) => g.nombre) };
}

async function forzarInicio(store, { gente, ronda }) {
  if (!ronda) throw new Error("La ronda no está lista.");
  const estado = await store.getDoc(COL.estado, "principal");
  if (!estado || (estado.fase !== FASES.ESPERA && estado.fase !== FASES.PREPARACION)) {
    throw new Error("La ronda ya comenzó.");
  }
  const rondaN = Number(ronda.n) || 1;
  const apuesta = await store.getDoc(COL.apuestas, "principal");
  if (apuesta && apuesta.estado === APUESTA.PENDIENTE && Number(apuesta.ronda) === rondaN) {
    throw new Error("Cierra la apuesta antes de iniciar.");
  }

  const jugadores = jugadoresEnRonda(gente);
  if (!jugadores.length) throw new Error("No hay jugadores en la ronda.");
  const conTabla = jugadores.filter((g) => tieneTabla(g, rondaN));
  if (!conTabla.length) throw new Error("Nadie tiene una tabla para jugar.");

  for (const g of jugadores) {
    if (!g.listo) {
      await store.setGente(g.id, { fuera: true, listo: true, motivoFuera: "ausente", fueraEn: Date.now() });
    }
  }

  const listosConTabla = conTabla.filter((g) => g.listo);
  if (!listosConTabla.length) throw new Error("No hay jugadores listos con tabla.");

  const cuentaHasta = Date.now() + 5000;
  await store.setEstado({ fase: FASES.CUENTA, cuentaHasta, inicioCuenta: Date.now(), ronda: rondaN });
  return { cuentaHasta, fuera: jugadores.filter((g) => !g.listo).map((g) => g.nombre) };
}

async function avanzarCuenta(store) {
  const estado = await store.getDoc(COL.estado, "principal");
  if (!estado || estado.fase !== FASES.CUENTA) return false;
  if (Date.now() < (Number(estado.cuentaHasta) || 0)) return false;
  const res = await store.txDoc(COL.estado, "principal", (actual) => {
    if (actual.fase !== FASES.CUENTA) return null;
    return { fase: FASES.JUEGO, inicioJuego: Date.now() };
  }, true);
  return !!res;
}

/* ---------- baraja ---------- */

function cartaDeRonda(ronda) {
  if (!ronda || !Array.isArray(ronda.baraja)) return null;
  const vista = Number(ronda.vista);
  if (!Number.isFinite(vista) || vista < 0 || vista >= ronda.baraja.length) return null;
  return ronda.baraja[vista];
}

async function asegurarBaraja(store) {
  const r = await store.getDoc(COL.ronda, "principal");
  if (r && Array.isArray(r.baraja) && r.baraja.length === 40) return r;
  return store.txRonda((actual) => {
    if (Array.isArray(actual.baraja) && actual.baraja.length === 40) return null;
    return {
      baraja: barajar(CARTAS.map((c) => c.n)),
      indice: 0,
      vista: -1,
      cantadas: [],
      ciclo: 1,
      cartaEn: 0,
      inicioJuego: Date.now()
    };
  });
}

async function siguienteCarta(store) {
  return store.txRonda((r) => {
    const baraja = Array.isArray(r.baraja) ? r.baraja : [];
    if (baraja.length !== 40) return null;
    const indice = Number(r.indice) || 0;
    const vista = r.vista != null ? Number(r.vista) : -1;

    if (vista < indice - 1) {
      return { vista: vista + 1, cartaEn: Date.now() };
    }
    if (indice >= baraja.length) return null;

    const n = baraja[indice];
    const cantadas = Array.isArray(r.cantadas) ? r.cantadas.slice() : [];
    if (!cantadas.includes(n)) cantadas.push(n);
    return { indice: indice + 1, vista: indice, cantadas, cartaEn: Date.now() };
  });
}

async function anteriorCarta(store) {
  return store.txRonda((r) => {
    const vista = r.vista != null ? Number(r.vista) : -1;
    if (vista <= 0) return null;
    return { vista: vista - 1, cartaEn: Date.now() };
  });
}

async function volverABarajear(store) {
  return store.txRonda((r) => {
    const baraja = Array.isArray(r.baraja) ? r.baraja : [];
    const indice = Number(r.indice) || 0;
    if (baraja.length !== 40 || indice < baraja.length) return null;
    return {
      baraja: barajar(CARTAS.map((c) => c.n)),
      indice: 0,
      vista: -1,
      ciclo: (Number(r.ciclo) || 1) + 1,
      cartaEn: Date.now()
    };
  });
}
