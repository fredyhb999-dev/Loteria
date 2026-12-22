/* ============================================================
   Preparación de la ronda
   Compra de tablas, apuestas, listos y arranque.
   ============================================================ */

const APUESTA = {
  LIBRE: "libre",
  PREPARANDO: "preparando",
  PENDIENTE: "pendiente",
  CERRADA: "cerrada",
  CANCELADA: "cancelada"
};

function apuestaActiva(a) {
  return !!a && (a.estado === APUESTA.PREPARANDO || a.estado === APUESTA.PENDIENTE);
}

function turnoSiguiente(a, respuestas) {
  const orden = Array.isArray(a.turnos) && a.turnos.length ? a.turnos : (a.elegibles || []);
  return orden.find((id) => !respuestas[id]) || null;
}

function mensajeTeleActivo(estado, ronda) {
  if (ronda && ronda.anuncio && ronda.anuncio.abierto) return "anuncio";
  if (ronda && ronda.anuncio && !ronda.anuncio.abierto && !ronda.anuncio.oculto &&
    ronda.anuncio.resultado && ronda.anuncio.resultado.absoluto) return "anuncio-final";
  if (estado && estado.mostrarRanking) return "ranking";
  return "";
}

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

function presentesEnRonda(gente) {
  return jugadoresEnRonda(gente).filter((g) => !g.listo).map((g) => g.id);
}

function pendientesDeEntrada(gente, rondaN) {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .filter((g) => !g.fuera && (!g.entro || !tieneTabla(g, rondaN)))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
}

function estadoConfirmacionApuesta(ronda, gente, rondaN, adminId) {
  const c = ronda && ronda.apuestaConfirmada;
  if (!c || !Array.isArray(c.ids) || !c.por || c.por !== adminId || Number(c.ronda) !== Number(rondaN)) {
    return { ok: false, motivo: "sin-confirmar", ids: [], nuevos: [] };
  }
  const presentes = new Set(Array.isArray(c.presentes) ? c.presentes : []);
  const idsConf = new Set(c.ids);
  const elegibles = elegiblesApuesta(gente, rondaN);
  const nuevos = [];
  for (const id of presentesEnRonda(gente)) {
    if (!presentes.has(id) && !nuevos.includes(id)) nuevos.push(id);
  }
  for (const id of elegibles) {
    if (!idsConf.has(id) && !nuevos.includes(id)) nuevos.push(id);
  }
  if (nuevos.length) return { ok: false, motivo: "nuevos", ids: c.ids, nuevos };
  return { ok: true, motivo: "ok", ids: c.ids, nuevos: [], confirmadaEn: Number(c.en) || 0 };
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
    turno: "Se pasó tu turno en la apuesta.",
    apuesta: "No respondiste la apuesta.",
    "sin-saldo": "No te alcanzaba para una tabla.",
    "sin-tabla": "No compraste una tabla antes de empezar.",
    ausente: "No estabas listo a tiempo.",
    sacado: "El organizador te sacó de la ronda."
  }[(g && g.motivoFuera) || ""] || "Quedaste fuera de esta ronda.";
}

function textoApuesta(apuesta, gente) {
  if (!apuesta || !apuesta.estado || apuesta.estado === APUESTA.LIBRE) return "";
  const nombre = (id) => (gente && gente[id] && gente[id].nombre) || "Alguien";
  const monto = (n) => fmtNum(n) + " SC";
  if (apuesta.estado === APUESTA.PREPARANDO) {
    return `${nombre(apuesta.proponente)} está preparando la apuesta.`;
  }
  if (apuesta.estado === APUESTA.PENDIENTE) {
    const base = `${nombre(apuesta.proponente)} apuesta ${monto(apuesta.monto)}.`;
    const subida = apuesta.subidor
      ? ` ${nombre(apuesta.subidor)} subió la apuesta a ${monto(apuesta.montoFinal)}.`
      : "";
    const turno = apuesta.turno ? ` Turno de ${nombre(apuesta.turno)}.` : " Esperando respuestas.";
    return `${base}${subida}${turno}`;
  }
  if (apuesta.estado === APUESTA.CERRADA) {
    const n = (apuesta.aceptados || []).length;
    return `Apuesta cerrada: ${n} ${n === 1 ? "jugador" : "jugadores"}, ${monto(apuesta.totalAlPozo)} al pozo.`;
  }
  if (apuesta.ganadorSolo) {
    return `La apuesta se canceló: solo quedó ${nombre(apuesta.ganadorSolo)} y se llevó el pozo.`;
  }
  if (apuesta.motivoCierre === "preparacion") {
    return "La apuesta se canceló antes de proponer el monto.";
  }
  if (apuesta.motivoCierre === "sin-jugadores") {
    return "La apuesta no se pudo hacer: ya no había otros jugadores.";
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
    if (apuestaActiva(a) && Number(a.ronda) === Number(r.n)) {
      throw new Error("Hay una apuesta en curso; espera a que se cierre.");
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
      adelantos: 0,
      precio,
      compradaEn: Date.now(),
      congelada: false
    });
    t.set(refGente, { saldo: saldo - precio, tablerosRonda: seq, rondaTableros: rondaN }, { merge: true });
    t.set(refRonda, { pozo: (Number(r.pozo) || 0) + precio }, { merge: true });
    return { boardId, saldo: saldo - precio, tableros: seq, precio };
  });
}

async function marcarListo(store, { guestId, ronda }) {
  const db = store.db;
  const refGente = db.collection(COL.gente).doc(guestId);
  const refAp = db.collection(COL.apuestas).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");
  const rondaN = Number(ronda && ronda.n) || 1;

  return db.runTransaction(async (t) => {
    const gSnap = await t.get(refGente);
    const aSnap = await t.get(refAp);
    const eSnap = await t.get(refEstado);
    if (!gSnap.exists) throw new Error("No encontramos tu registro.");
    if (!eSnap.exists) throw new Error("La ronda no está lista.");
    const e = eSnap.data();
    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    const a = aSnap.exists ? aSnap.data() : null;
    if (apuestaActiva(a) && Number(a.ronda) === rondaN) {
      throw new Error("Hay una apuesta en curso; espera a que se cierre.");
    }
    if (gSnap.data().fuera) throw new Error("Estás fuera de esta ronda.");
    t.set(refGente, { listo: true, listoEn: Date.now() }, { merge: true });
    return { listo: true };
  });
}

/* ---------- apuestas ---------- */

async function confirmarApuesta(store, { guestId, ids, presentes }) {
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
    if (r.terminada) throw new Error("La ronda ya terminó.");
    if (!e.adminId || e.adminId !== guestId) throw new Error("Solo el encargado puede confirmar que ya están todos.");

    if (aSnap.exists && Number(aSnap.data().ronda) === rondaN) {
      const previa = aSnap.data();
      const puedeReintentar = previa.estado === APUESTA.CANCELADA && previa.motivoCierre === "preparacion";
      if (!puedeReintentar) throw new Error("La apuesta de esta ronda ya se hizo o está en curso.");
    }

    const validos = [];
    for (const id of [...new Set(ids || [])]) {
      const s = await t.get(db.collection(COL.gente).doc(id));
      if (!s.exists) continue;
      const g = s.data();
      if (g.fuera || g.listo || !tieneTabla(g, rondaN)) continue;
      validos.push(id);
    }
    if (validos.length < 2) throw new Error("Se necesitan al menos dos jugadores con tabla para habilitar la apuesta.");

    const datos = {
      apuestaConfirmada: {
        por: guestId,
        ronda: rondaN,
        en: Date.now(),
        ids: validos,
        presentes: [...new Set(presentes || [])]
      }
    };
    t.set(refRonda, datos, { merge: true });
    return datos.apuestaConfirmada;
  });
}

async function prepararApuesta(store, { proponente, elegibles }) {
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

    const conf = r.apuestaConfirmada;
    if (!conf || !Array.isArray(conf.ids) || !e.adminId || conf.por !== e.adminId || Number(conf.ronda) !== rondaN) {
      throw new Error("El encargado debe confirmar primero que ya están todos.");
    }
    const confirmados = new Set(conf.ids);
    if (!ids.every((id) => confirmados.has(id))) {
      throw new Error("Llegó alguien nuevo; el encargado debe confirmar de nuevo que ya están todos.");
    }

    if (aSnap.exists && Number(aSnap.data().ronda) === rondaN) {
      const previa = aSnap.data();
      const puedeReintentar = previa.estado === APUESTA.CANCELADA && previa.motivoCierre === "preparacion";
      if (!puedeReintentar) throw new Error("Ya hubo una apuesta en esta ronda.");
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
    t.set(refAp, {
      ronda: rondaN,
      estado: APUESTA.PREPARANDO,
      proponente,
      monto: 0,
      montoFinal: 0,
      subidor: null,
      montoSubida: 0,
      elegibles: ids,
      respuestas: {},
      turnos: [],
      turno: null,
      preparadaEn: Date.now(),
      creada: Date.now(),
      totalAlPozo: 0
    });
    return { cap };
  });
}

async function iniciarApuesta(store, { proponente, monto }) {
  const db = store.db;
  const refAp = db.collection(COL.apuestas).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const aSnap = await t.get(refAp);
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!aSnap.exists) throw new Error("Primero oprime «Apostar».");
    const a = aSnap.data();
    if (a.estado !== APUESTA.PREPARANDO) throw new Error("La apuesta ya no se está preparando.");
    if (a.proponente !== proponente) throw new Error("Solo quien inició la apuesta puede poner el monto.");
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const r = rSnap.data();
    const e = eSnap.data();
    const rondaN = Number(r.n) || 1;

    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    if (Number(a.ronda) !== rondaN) throw new Error("La ronda cambió; vuelve a apostar.");

    const ids = [...new Set(a.elegibles || [])];
    const activos = [];
    const saldos = {};
    for (const id of ids) {
      const s = await t.get(db.collection(COL.gente).doc(id));
      if (!s.exists) continue;
      const g = s.data();
      if (!g.fuera && !g.listo && tieneTabla(g, rondaN)) {
        activos.push(id);
        saldos[id] = Number(g.saldo) || 0;
      }
    }
    if (!activos.includes(proponente)) throw new Error("Ya no puedes apostar en esta ronda.");
    if (activos.length < 2) {
      t.set(refAp, {
        estado: APUESTA.CANCELADA,
        respuestas: {},
        aceptados: [],
        rechazados: [],
        turno: null,
        totalAlPozo: 0,
        cerradaEn: Date.now(),
        motivoCierre: "sin-jugadores"
      }, { merge: true });
      return { estado: APUESTA.CANCELADA, motivo: "sin-jugadores" };
    }

    const cap = Math.min(...activos.map((id) => saldos[id] || 0));
    const montoN = Math.floor(Number(monto));
    if (!Number.isFinite(montoN) || montoN <= 0) throw new Error("El monto no es válido.");
    if (montoN > cap) throw new Error(`El máximo es ${fmtNum(cap)} SC.`);

    const orden = barajar(activos.filter((id) => id !== proponente));
    t.set(refAp, {
      estado: APUESTA.PENDIENTE,
      monto: montoN,
      montoFinal: montoN,
      subidor: null,
      montoSubida: 0,
      elegibles: activos,
      respuestas: { [proponente]: "aceptar" },
      turnos: orden,
      turno: orden[0] || null,
      creada: Date.now(),
      totalAlPozo: 0
    }, { merge: true });
    return { cap, monto: montoN, turno: orden[0] || null };
  });
}

async function cancelarPreparacion(store, { guestId }) {
  const db = store.db;
  const refAp = db.collection(COL.apuestas).doc("principal");

  return db.runTransaction(async (t) => {
    const aSnap = await t.get(refAp);
    if (!aSnap.exists) return { estado: "sin-apuesta" };
    const a = aSnap.data();
    if (a.estado !== APUESTA.PREPARANDO) throw new Error("La apuesta ya no se está preparando.");
    if (a.proponente !== guestId) throw new Error("Solo quien la inició puede cancelarla.");
    t.set(refAp, {
      estado: APUESTA.CANCELADA,
      turno: null,
      totalAlPozo: 0,
      cerradaEn: Date.now(),
      motivoCierre: "preparacion"
    }, { merge: true });
    return { estado: APUESTA.CANCELADA };
  });
}

function cerrarApuestaTx(t, { refAp, refRonda, refs, docs, a, respuestas, pozo, motivoCierre }) {
  const ids = a.elegibles || [];
  const aceptados = ids.filter((id) => respuestas[id] === "aceptar");
  const rechazados = ids.filter((id) => respuestas[id] === "rechazar");
  const montoFinal = Number(a.montoFinal) || Number(a.monto) || 0;

  if (aceptados.length < 2) {
    t.set(refAp, {
      estado: APUESTA.CANCELADA,
      respuestas,
      aceptados,
      rechazados,
      turno: null,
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
  const totalAlPozo = montoFinal * aceptados.length;
  const pozoNuevo = (Number(pozo) || 0) + totalAlPozo;
  t.set(refRonda, { pozo: pozoNuevo }, { merge: true });
  t.set(refAp, {
    estado: APUESTA.CERRADA,
    respuestas,
    aceptados,
    rechazados,
    turno: null,
    totalAlPozo,
    cerradaEn: Date.now(),
    motivoCierre
  }, { merge: true });
  return { estado: APUESTA.CERRADA, aceptados: aceptados.length, rechazados: rechazados.length, totalAlPozo, pozo: pozoNuevo };
}

function pagarSoloTx(t, { refAp, refRonda, refEstado, refs, docs, a, respuestas, pozo, ganadorId }) {
  const ids = a.elegibles || [];
  const respuestasN = { ...respuestas };
  if (!respuestasN[ganadorId]) respuestasN[ganadorId] = "aceptar";
  const rechazados = ids.filter((id) => respuestasN[id] === "rechazar");
  const g = docs[ganadorId] || {};
  const pot = Math.max(0, Number(pozo) || 0);
  const ahora = Date.now();
  const premio = {
    id: ganadorId,
    nombre: g.nombre || "Invitado",
    total: pot,
    modos: ["absoluto"],
    absoluto: true
  };
  const resultado = {
    absoluto: true,
    motivo: "solo",
    base: pot,
    pozo: pot,
    pozoFinal: 0,
    ganadores: [premio],
    detalle: [],
    anulados: [],
    modosNuevos: {},
    abierto: false,
    cerradaEn: ahora
  };
  const anuncio = {
    id: "an-" + ahora.toString(36) + "-" + Math.random().toString(36).slice(2, 6),
    abierto: false,
    carta: null,
    creada: ahora,
    absoluto: true,
    reclamos: [],
    pozoBase: pot,
    resultado
  };

  t.set(refAp, {
    estado: APUESTA.CANCELADA,
    respuestas: respuestasN,
    aceptados: [ganadorId],
    rechazados,
    turno: null,
    totalAlPozo: 0,
    cerradaEn: ahora,
    motivoCierre: "solo",
    ganadorSolo: ganadorId
  }, { merge: true });

  t.set(refs[ganadorId], {
    saldo: (Number(g.saldo) || 0) + pot,
    premios: (Number(g.premios) || 0) + pot
  }, { merge: true });

  t.set(refRonda, {
    pozo: 0,
    terminada: true,
    terminadaPor: "solo",
    terminadaEn: ahora,
    ganadorAbsoluto: [premio],
    anuncio
  }, { merge: true });

  t.set(refEstado, { fase: FASES.TERMINADA, terminadaEn: ahora }, { merge: true });

  return { estado: "solo", ganador: ganadorId, pot };
}

async function responderApuesta(store, { guestId, decision, motivoFuera = "rechazo" }) {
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
    if (a.turno !== guestId) throw new Error("Todavía no es tu turno.");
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
    if (decision === "rechazar" && !docs[guestId].fuera) {
      t.set(refs[guestId], { fuera: true, listo: true, motivoFuera, fueraEn: Date.now() }, { merge: true });
    }

    const activos = ids.filter((id) => respuestas[id] !== "rechazar");
    const aceptadosNow = ids.filter((id) => respuestas[id] === "aceptar");
    const rechazadosNow = ids.filter((id) => respuestas[id] === "rechazar");

    if (activos.length < 2) {
      if (activos.length === 1) {
        return pagarSoloTx(t, {
          refAp, refRonda, refEstado, refs, docs, a, respuestas,
          pozo: Number(rSnap.data().pozo) || 0,
          ganadorId: activos[0]
        });
      }
      t.set(refAp, {
        estado: APUESTA.CANCELADA,
        respuestas,
        aceptados: aceptadosNow,
        rechazados: rechazadosNow,
        turno: null,
        totalAlPozo: 0,
        cerradaEn: Date.now(),
        motivoCierre: "solo"
      }, { merge: true });
      return { estado: APUESTA.CANCELADA, aceptados: aceptadosNow.length, rechazados: rechazadosNow.length };
    }

    const siguiente = turnoSiguiente(a, respuestas);
    if (!siguiente) {
      return cerrarApuestaTx(t, {
        refAp, refRonda, refs, docs, a, respuestas,
        pozo: Number(rSnap.data().pozo) || 0,
        motivoCierre: "completa"
      });
    }

    t.set(refAp, { respuestas, turno: siguiente }, { merge: true });
    return {
      estado: APUESTA.PENDIENTE,
      aceptados: aceptadosNow.length,
      rechazados: rechazadosNow.length,
      turno: siguiente
    };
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
    if (a.turno !== guestId) throw new Error("Todavía no es tu turno.");
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const e = eSnap.data();
    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) throw new Error("La ronda ya comenzó.");
    const ids = a.elegibles || [];
    if (!ids.includes(guestId)) throw new Error("No estás en esta apuesta.");
    const respuestas = a.respuestas || {};
    if (respuestas[guestId] === "rechazar") throw new Error("Ya rechazaste esta apuesta.");
    if (respuestas[guestId]) throw new Error("Ya respondiste esta apuesta.");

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

    const orden = barajar(still.filter((id) => id !== guestId));
    t.set(refAp, {
      montoFinal,
      subidor: guestId,
      montoSubida: extraN,
      elegibles: still,
      respuestas: { [guestId]: "aceptar" },
      turnos: orden,
      turno: orden[0] || null,
      subidaEn: Date.now()
    }, { merge: true });
    return { montoFinal, subidor: guestId, extra: extraN, elegibles: still, turno: orden[0] || null };
  });
}

async function pasarTurnoApuesta(store) {
  const a = await store.getDoc(COL.apuestas, "principal");
  if (!a || a.estado !== APUESTA.PENDIENTE || !a.turno) {
    throw new Error("No hay un turno pendiente.");
  }
  return responderApuesta(store, { guestId: a.turno, decision: "rechazar", motivoFuera: "turno" });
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
    if (a.estado === APUESTA.PREPARANDO) {
      t.set(refAp, {
        estado: APUESTA.CANCELADA,
        turno: null,
        totalAlPozo: 0,
        cerradaEn: Date.now(),
        motivoCierre: "preparacion"
      }, { merge: true });
      return { estado: APUESTA.CANCELADA };
    }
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
    const rechazados = ids.filter((id) => respuestas[id] === "rechazar");
    for (const id of rechazados) {
      if (!docs[id].fuera) {
        t.set(refs[id], { fuera: true, listo: true, motivoFuera: "apuesta", fueraEn: Date.now() }, { merge: true });
      }
    }

    const aceptados = ids.filter((id) => respuestas[id] === "aceptar");
    if (aceptados.length === 1) {
      return pagarSoloTx(t, {
        refAp, refRonda, refEstado, refs, docs, a, respuestas,
        pozo: Number(rSnap.data().pozo) || 0,
        ganadorId: aceptados[0]
      });
    }

    return cerrarApuestaTx(t, {
      refAp, refRonda, refs, docs, a, respuestas,
      pozo: Number(rSnap.data().pozo) || 0,
      motivoCierre: "forzada"
    });
  });
}

/* ---------- modos de la ronda ---------- */

async function guardarModosRonda(store, { guestId, modos }) {
  const db = store.db;
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");
  const refGente = db.collection(COL.gente).doc(guestId);

  return db.runTransaction(async (t) => {
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    const gSnap = await t.get(refGente);
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    if (!gSnap.exists) throw new Error("No encontramos tu registro.");
    const e = eSnap.data();
    const r = rSnap.data();
    if (e.adminId !== guestId) throw new Error("Solo el encargado puede elegir los modos de la ronda.");
    if (e.fase !== FASES.ESPERA && e.fase !== FASES.PREPARACION) {
      throw new Error("Los modos ya quedaron bloqueados para esta ronda.");
    }
    if (r.terminada) throw new Error("La ronda ya terminó.");

    const datos = {
      modosElegidos: normalizarModos(modos),
      modosElegidosPor: guestId,
      modosElegidosEn: Date.now()
    };
    t.set(refRonda, datos, { merge: true });
    return datos;
  });
}

/* ---------- salir, iniciar y avanzar ---------- */

async function salirDeRonda(store, { guestId, motivo = "no-juego" }) {
  const a = await store.getDoc(COL.apuestas, "principal");
  const r = await store.getDoc(COL.ronda, "principal");
  if (apuestaActiva(a) && Number(a.ronda) === (Number(r && r.n) || 1)) {
    throw new Error("Hay una apuesta en curso; espera a que se cierre.");
  }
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
  if (!estado.adminId || !gente || !gente[estado.adminId]) {
    return { iniciado: false, motivo: "sin-encargado" };
  }
  if (!modosListos(ronda)) {
    return { iniciado: false, motivo: "sin-modos" };
  }
  const rondaN = Number(ronda.n) || 1;
  const apuesta = await store.getDoc(COL.apuestas, "principal");
  if (apuestaActiva(apuesta) && Number(apuesta.ronda) === rondaN) {
    return { iniciado: false, motivo: "apuesta" };
  }

  const jugadores = jugadoresEnRonda(gente);
  if (!jugadores.length) return { iniciado: false, motivo: "sin-jugadores" };

  const precio = Number(ronda.precioTabla) || Number(AJUSTES_POR_DEFECTO.precioTabla);
  const conTabla = jugadores.filter((g) => tieneTabla(g, rondaN));
  const sinTabla = jugadores.filter((g) => !tieneTabla(g, rondaN));

  if (!conTabla.length) return { iniciado: false, motivo: "sin-tablas" };
  if (!conTabla.every((g) => g.listo)) return { iniciado: false, motivo: "faltan-listos" };

  for (const g of sinTabla) {
    const motivo = (Number(g.saldo) || 0) < precio ? "sin-saldo" : "sin-tabla";
    await store.setGente(g.id, { fuera: true, listo: true, motivoFuera: motivo, fueraEn: Date.now() });
  }

  const cuentaHasta = Date.now() + 5000;
  const res = await store.txDoc(COL.estado, "principal", (actual) => {
    if (actual.fase !== FASES.ESPERA && actual.fase !== FASES.PREPARACION) return null;
    return { fase: FASES.CUENTA, cuentaHasta, inicioCuenta: Date.now(), ronda: rondaN };
  }, true);
  return { iniciado: !!res, cuentaHasta, fuera: sinTabla.map((g) => g.nombre) };
}

async function forzarInicio(store, { gente, ronda }) {
  if (!ronda) throw new Error("La ronda no está lista.");
  const estado = await store.getDoc(COL.estado, "principal");
  if (!estado || (estado.fase !== FASES.ESPERA && estado.fase !== FASES.PREPARACION)) {
    throw new Error("La ronda ya comenzó.");
  }
  if (!estado.adminId || !gente || !gente[estado.adminId]) {
    throw new Error("Asigna un encargado antes de iniciar la ronda.");
  }
  if (!modosListos(ronda)) {
    throw new Error("El encargado todavía no ha confirmado los modos de la ronda.");
  }
  const rondaN = Number(ronda.n) || 1;
  const apuesta = await store.getDoc(COL.apuestas, "principal");
  if (apuestaActiva(apuesta) && Number(apuesta.ronda) === rondaN) {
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
  const db = store.db;
  const refEstado = db.collection(COL.estado).doc("principal");
  const refRonda = db.collection(COL.ronda).doc("principal");
  return db.runTransaction(async (t) => {
    const eSnap = await t.get(refEstado);
    if (!eSnap.exists) return false;
    const e = eSnap.data();
    if (e.fase !== FASES.CUENTA) return false;
    if (Date.now() < (Number(e.cuentaHasta) || 0)) return false;
    const rSnap = await t.get(refRonda);
    const r = rSnap.exists ? rSnap.data() : {};
    const pozo = Number(r.pozo) || 0;
    t.set(refEstado, { fase: FASES.JUEGO, inicioJuego: Date.now(), vitrina: VITRINA_APAGADA }, { merge: true });
    if (!(Number(r.pozoBase) > 0) && pozo > 0) {
      t.set(refRonda, { pozoBase: pozo }, { merge: true });
    }
    return true;
  });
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

function siguienteCartaTx(r, { porTiempo = false, ahora = Date.now() } = {}) {
  const baraja = Array.isArray(r.baraja) ? r.baraja : [];
  if (baraja.length !== 40) return null;
  const indice = Number(r.indice) || 0;
  const vista = r.vista != null ? Number(r.vista) : -1;
  const segundos = segundosDeCarta(r);
  const proxima = porTiempo ? ahora + segundos * 1000 : 0;

  if (vista < indice - 1) {
    return { vista: vista + 1, cartaEn: ahora, proximaCartaEn: proxima };
  }
  if (indice >= baraja.length) return null;

  const n = baraja[indice];
  const cantadas = Array.isArray(r.cantadas) ? r.cantadas.slice() : [];
  if (!cantadas.includes(n)) cantadas.push(n);
  return { indice: indice + 1, vista: indice, cantadas, cartaEn: ahora, proximaCartaEn: proxima };
}

async function siguienteCarta(store) {
  return store.txRonda((r) => {
    if (r.modoCarta === "tiempo") return null;
    return siguienteCartaTx(r, { porTiempo: false });
  });
}

async function anteriorCarta(store) {
  return store.txRonda((r) => {
    if (r.modoCarta === "tiempo") return null;
    const vista = r.vista != null ? Number(r.vista) : -1;
    if (vista <= 0) return null;
    return { vista: vista - 1, cartaEn: Date.now(), proximaCartaEn: 0 };
  });
}

/* ---------- vitrina ---------- */

const VITRINA_APAGADA = { orden: [], pos: -1, cartaEn: 0, cerrada: false };

async function iniciarVitrina(store) {
  return store.txDoc(COL.estado, "principal", () => ({
    vitrina: { orden: barajar(CARTAS.map((c) => c.n)), pos: 0, cartaEn: Date.now(), cerrada: false }
  }), true);
}

async function moverVitrina(store, paso) {
  return store.txDoc(COL.estado, "principal", (actual) => {
    const v = actual.vitrina;
    if (!v || !Array.isArray(v.orden) || Number(v.pos) < 0) return null;
    const pos = Number(v.pos) + Number(paso);
    if (pos < 0 || pos >= v.orden.length) return null;
    return { vitrina: { ...v, pos, cartaEn: Date.now() } };
  }, true);
}

function avanzarVitrina(store) {
  return moverVitrina(store, 1);
}

async function cerrarVitrina(store) {
  return store.setEstado({ vitrina: { ...VITRINA_APAGADA, cerrada: true } });
}

async function volverABarajear(store) {
  return store.txRonda((r) => {
    const baraja = Array.isArray(r.baraja) ? r.baraja : [];
    const indice = Number(r.indice) || 0;
    if (baraja.length !== 40 || indice < baraja.length) return null;
    const ahora = Date.now();
    return {
      baraja: barajar(CARTAS.map((c) => c.n)),
      indice: 0,
      vista: -1,
      ciclo: (Number(r.ciclo) || 1) + 1,
      cartaEn: ahora,
      proximaCartaEn: r.modoCarta === "tiempo" ? ahora : 0,
      cartaPausada: false,
      restanteCartaMs: 0
    };
  });
}

async function guardarModoCarta(store, { modo, segundos }) {
  const db = store.db;
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const e = eSnap.data();

    const modoN = modo === "tiempo" ? "tiempo" : "manual";
    const segundosN = Math.trunc(Number(segundos));
    const valido = Number.isFinite(segundosN) &&
      segundosN >= SEGUNDOS_CARTA_MIN && segundosN <= SEGUNDOS_CARTA_MAX;
    if (modoN === "tiempo" && !valido) {
      throw new Error("Elige de 10 a 180 segundos.");
    }
    const guardados = valido ? segundosN : SEGUNDOS_CARTA_POR_DEFECTO;

    const r = rSnap.data();
    const enJuego = e.fase === FASES.JUEGO;
    const vista = r.vista != null ? Number(r.vista) : -1;
    let proximaCartaEn = 0;
    if (modoN === "tiempo" && enJuego) {
      proximaCartaEn = vista >= 0 ? Date.now() + guardados * 1000 : Date.now();
    }

    t.set(refRonda, {
      modoCarta: modoN,
      segundosCarta: guardados,
      minutosCarta: firebase.firestore.FieldValue.delete(),
      proximaCartaEn,
      cartaPausada: false,
      restanteCartaMs: 0
    }, { merge: true });
    return { modo: modoN, segundos: guardados, proximaCartaEn };
  });
}

async function avanzarPorTiempo(store) {
  const db = store.db;
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!rSnap.exists || !eSnap.exists) return null;
    const r = rSnap.data();
    const e = eSnap.data();
    if (e.fase !== FASES.JUEGO) return null;
    if (r.modoCarta !== "tiempo") return null;
    if (r.terminada) return null;
    if (r.anuncio && r.anuncio.abierto) return null;
    if (r.cartaPausada) return null;

    const segundos = segundosDeCarta(r);
    const ahora = Date.now();
    const proxima = Number(r.proximaCartaEn) || 0;
    const baraja = Array.isArray(r.baraja) ? r.baraja : [];
    const indice = Number(r.indice) || 0;
    const vista = r.vista != null ? Number(r.vista) : -1;
    const agotada = vista >= 0 && indice >= baraja.length && vista >= indice - 1;

    if (!proxima) {
      if (agotada) return null;
      if (vista < 0) {
        const salida = siguienteCartaTx(r, { porTiempo: true, ahora });
        if (!salida) return null;
        t.set(refRonda, salida, { merge: true });
        return salida;
      }
      const nueva = ahora + segundos * 1000;
      t.set(refRonda, { proximaCartaEn: nueva }, { merge: true });
      return { proximaCartaEn: nueva };
    }

    if (ahora < proxima) return null;
    const salida = siguienteCartaTx(r, { porTiempo: true, ahora });
    if (!salida) {
      t.set(refRonda, { proximaCartaEn: 0 }, { merge: true });
      return null;
    }
    t.set(refRonda, salida, { merge: true });
    return salida;
  });
}

async function pausarCarta(store, { pausado }) {
  const db = store.db;
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refEstado = db.collection(COL.estado).doc("principal");

  return db.runTransaction(async (t) => {
    const rSnap = await t.get(refRonda);
    const eSnap = await t.get(refEstado);
    if (!rSnap.exists || !eSnap.exists) throw new Error("La ronda no está lista.");
    const r = rSnap.data();
    const e = eSnap.data();
    if (e.fase !== FASES.JUEGO) throw new Error("La partida no está en juego.");
    if (r.modoCarta !== "tiempo") throw new Error("El paso por tiempo no está activo.");
    if (r.terminada) throw new Error("La ronda ya terminó.");

    const ahora = Date.now();
    if (pausado) {
      if (r.cartaPausada) return { pausada: true, restanteMs: Number(r.restanteCartaMs) || 0 };
      if (r.anuncio && r.anuncio.abierto) throw new Error("Hay un reclamo abierto; espera a cerrarlo.");
      const restanteMs = Math.max(0, (Number(r.proximaCartaEn) || 0) - ahora);
      t.set(refRonda, { cartaPausada: true, restanteCartaMs: restanteMs }, { merge: true });
      return { pausada: true, restanteMs };
    }

    if (!r.cartaPausada) return { pausada: false, restanteMs: 0 };
    const restanteMs = Math.max(0, Number(r.restanteCartaMs) || 0);
    const proximaCartaEn = ahora + restanteMs;
    t.set(refRonda, {
      cartaPausada: false,
      restanteCartaMs: 0,
      proximaCartaEn
    }, { merge: true });
    return { pausada: false, restanteMs, proximaCartaEn };
  });
}
