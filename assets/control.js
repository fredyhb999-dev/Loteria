/* ============================================================
   Control de la partida
   Sacar jugador, ajustar saldo, cerrar, reiniciar y ranking.
   ============================================================ */

function listaGente(gente, { soloDentro = false } = {}) {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .filter((g) => !soloDentro || (g.entro && !g.fuera))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
}

function elegirJugador({ titulo, texto, opciones, conMonto = false, peligro = false, textoConfirmar = "Confirmar" }) {
  return new Promise((resolve) => {
    const modal = document.createElement("div");
    modal.className = "modal";
    const lista = (opciones || []).map((o) =>
      `<option value="${esc(o.id)}">${esc(o.nombre)}${o.detalle ? " — " + esc(o.detalle) : ""}</option>`
    ).join("");
    modal.innerHTML = `
      <div class="modal-caja" role="dialog" aria-modal="true" aria-labelledby="modalPickTitulo">
        <p class="kicker">Lotería de Año Nuevo</p>
        <h2 id="modalPickTitulo">${esc(titulo)}</h2>
        <p class="micro">${esc(texto || "")}</p>
        <label class="micro" for="modalPickJugador">Jugador</label>
        <div class="form-fila">
          <select id="modalPickJugador">${lista}</select>
        </div>
        ${conMonto ? `
          <label class="micro" for="modalPickMonto">SnowCoins (usa negativo para restar)</label>
          <div class="form-fila">
            <input id="modalPickMonto" type="number" step="1" inputmode="numeric" placeholder="Cantidad">
          </div>` : ""}
        <p class="aviso-panel" id="modalPickError" data-tipo="error" hidden></p>
        <div class="modal-acciones">
          <button id="modalPickCancelar" class="btn fantasma" type="button">Cancelar</button>
          <button id="modalPickOk" class="btn ${peligro ? "peligro" : "oro"}" type="button">${esc(textoConfirmar)}</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const cerrar = (valor) => {
      document.removeEventListener("keydown", tecla);
      modal.remove();
      resolve(valor);
    };
    const error = (msg) => {
      const el = modal.querySelector("#modalPickError");
      if (!el) return;
      el.hidden = false;
      el.textContent = msg;
    };
    const tecla = (e) => { if (e.key === "Escape") cerrar(null); };
    document.addEventListener("keydown", tecla);

    modal.querySelector("#modalPickCancelar").addEventListener("click", () => cerrar(null));
    modal.querySelector("#modalPickOk").addEventListener("click", () => {
      const sel = modal.querySelector("#modalPickJugador");
      const id = sel && sel.value;
      if (!id) { error("Elige un jugador."); return; }
      if (conMonto) {
        const input = modal.querySelector("#modalPickMonto");
        const monto = Math.trunc(Number(input && input.value));
        if (!Number.isFinite(monto) || monto === 0) {
          error("Escribe una cantidad distinta de 0.");
          return;
        }
        cerrar({ id, monto });
        return;
      }
      cerrar({ id, monto: 0 });
    });

    const sel = modal.querySelector("#modalPickJugador");
    if (sel) sel.focus();
  });
}

function rankingDe(gente, soloGanadores = false) {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .filter((g) => !soloGanadores || (Number(g.premios) || 0) > 0)
    .sort((a, b) =>
      (Number(b.premios) || 0) - (Number(a.premios) || 0) ||
      (Number(b.saldo) || 0) - (Number(a.saldo) || 0) ||
      String(a.nombre || "").localeCompare(String(b.nombre || ""), "es")
    );
}

async function sacarJugador(store, { guestId }) {
  const g = await store.getDoc(COL.gente, guestId);
  if (!g) throw new Error("No encontramos al jugador.");
  if (!g.entro) throw new Error("Ese invitado todavía no ha entrado.");
  if (g.fuera) throw new Error("Ya está fuera de la ronda.");
  await store.setGente(guestId, {
    fuera: true,
    listo: true,
    motivoFuera: "sacado",
    fueraEn: Date.now()
  });
  return true;
}

async function ajustarSaldo(store, { guestId, delta, nota = "" }) {
  const monto = Math.trunc(Number(delta));
  if (!Number.isFinite(monto) || monto === 0) throw new Error("El ajuste debe ser distinto de 0.");
  const ap = await store.getDoc(COL.apuestas, "principal");
  if (apuestaActiva(ap)) {
    throw new Error("No se puede ajustar mientras hay una apuesta en curso.");
  }
  const g = await store.getDoc(COL.gente, guestId);
  if (!g) throw new Error("No encontramos al jugador.");
  const saldo = Math.max(0, (Number(g.saldo) || 0) + monto);
  await store.setGente(guestId, { saldo, ajustadoEn: Date.now() });
  await store.addEvento({ tipo: "ajuste", id: guestId, nombre: g.nombre, delta: monto, nota: String(nota || ""), saldo });
  return { saldo };
}

async function terminarRonda(store, { motivo = "manual" } = {}) {
  const db = store.db;
  const r = await store.getDoc(COL.ronda, "principal");
  const e = await store.getDoc(COL.estado, "principal");
  if (!r || !e) throw new Error("La ronda no está lista.");
  if (r.terminada) throw new Error("La ronda ya terminó.");
  if (r.anuncio && r.anuncio.abierto) throw new Error("Cierra el anuncio antes de terminar la ronda.");
  if (![FASES.ESPERA, FASES.PREPARACION, FASES.JUEGO, FASES.CUENTA].includes(e.fase)) {
    throw new Error("La ronda no se puede terminar ahora.");
  }

  const rondaN = Number(r.n) || 1;
  const tabSnap = await db.collection(COL.tableros).get();
  const ap = await store.getDoc(COL.apuestas, "principal");
  const genteSnap = await db.collection(COL.gente).get();

  if (apuestaActiva(ap) && Number(ap.ronda) === rondaN) {
    throw new Error("Cierra la apuesta antes de terminar la ronda.");
  }

  const boards = tabSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((b) => Number(b.ronda) === rondaN);

  const contrib = {};
  let total = 0;
  for (const b of boards) {
    if (Number(b.rondaCompra) !== rondaN) continue;
    const precio = Number(b.precio) || 0;
    contrib[b.dueno] = (contrib[b.dueno] || 0) + precio;
    total += precio;
  }
  if (ap && Number(ap.ronda) === rondaN && ap.estado === APUESTA.CERRADA) {
    const monto = Number(ap.montoFinal) || Number(ap.monto) || 0;
    for (const id of ap.aceptados || []) {
      contrib[id] = (contrib[id] || 0) + monto;
      total += monto;
    }
  }

  const pot = Number(r.pozo) || 0;
  const base = Number(r.pozoBase) || total;
  const pagos = [];
  if (base > 0 && pot > 0) {
    for (const [id, c] of Object.entries(contrib)) {
      const monto = Math.floor(pot * c / base);
      if (monto > 0) pagos.push({ id, monto });
    }
    let sobra = pot - pagos.reduce((s, p) => s + p.monto, 0);
    for (let i = 0; i < pagos.length && sobra > 0; i++) {
      pagos[i].monto += 1;
      sobra -= 1;
    }
  }

  const batch = db.batch();
  const devolucion = [];
  for (const p of pagos) {
    const doc = genteSnap.docs.find((d) => d.id === p.id);
    if (!doc) throw new Error("Falta un invitado para la devolución.");
    const g = doc.data();
    batch.set(doc.ref, { saldo: (Number(g.saldo) || 0) + p.monto }, { merge: true });
    devolucion.push({ id: p.id, nombre: g.nombre || "Invitado", monto: p.monto });
  }
  for (const b of boards) {
    batch.delete(db.collection(COL.tableros).doc(b.id));
  }
  batch.set(db.collection(COL.ronda).doc("principal"), {
    pozo: 0,
    terminada: true,
    terminadaPor: motivo,
    terminadaEn: Date.now(),
    devolucion,
    anuncio: r.anuncio ? { ...r.anuncio, abierto: false } : null
  }, { merge: true });
  batch.set(db.collection(COL.estado).doc("principal"), {
    fase: FASES.TERMINADA,
    terminadaEn: Date.now()
  }, { merge: true });
  await batch.commit();
  return { pagos: devolucion, pot, total };
}

async function terminarJuego(store) {
  const r = await store.getDoc(COL.ronda, "principal");
  if (r && !r.terminada) {
    await terminarRonda(store, { motivo: "terminar-juego" });
  }
  await store.setEstado({ juegoTerminado: true, mostrarRanking: true, fase: FASES.TERMINADA, terminadaEn: Date.now() });
  return true;
}

async function nuevaRonda(store) {
  const db = store.db;
  const r = await store.getDoc(COL.ronda, "principal");
  const e = await store.getDoc(COL.estado, "principal");
  if (!r) throw new Error("La ronda no está lista.");
  if (e && e.juegoTerminado) throw new Error("El juego terminó. Usa Comenzar juego.");
  if (!r.terminada && (!e || e.fase !== FASES.TERMINADA)) {
    throw new Error("Primero termina la ronda.");
  }

  const rondaN = Number(r.n) || 1;
  const nuevo = rondaN + 1;
  const ajustes = await store.getDoc(COL.ajustes, "principal");
  const precio = Number((ajustes && ajustes.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla);
  const pct = (ajustes && ajustes.porcentajes) || AJUSTES_POR_DEFECTO.porcentajes;
  const max = Number((ajustes && ajustes.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas);

  const genteSnap = await db.collection(COL.gente).get();
  const tabSnap = await db.collection(COL.tableros).get();
  const fuera = new Set();
  genteSnap.forEach((d) => { if (d.data().fuera) fuera.add(d.id); });

  const conteo = {};
  const batch = db.batch();
  tabSnap.forEach((d) => {
    const b = d.data();
    if (fuera.has(b.dueno)) {
      batch.set(d.ref, { ronda: nuevo, marcas: Array(16).fill(false), adelantos: 0 }, { merge: true });
      conteo[b.dueno] = (conteo[b.dueno] || 0) + 1;
    } else {
      batch.delete(d.ref);
    }
  });
  genteSnap.forEach((d) => {
    batch.set(d.ref, {
      entro: false,
      listo: false,
      fuera: false,
      tablerosRonda: fuera.has(d.id) ? (conteo[d.id] || 0) : 0,
      rondaTableros: nuevo,
      entradoEn: firebase.firestore.FieldValue.delete(),
      listoEn: firebase.firestore.FieldValue.delete(),
      fueraEn: firebase.firestore.FieldValue.delete(),
      motivoFuera: firebase.firestore.FieldValue.delete()
    }, { merge: true });
  });
  batch.delete(db.collection(COL.apuestas).doc("principal"));
  batch.set(db.collection(COL.ronda).doc("principal"), {
    n: nuevo,
    pozo: 0,
    precioTabla: precio,
    porcentajes: pct,
    maxTablas: max,
    modoCarta: (r && r.modoCarta) || "manual",
    segundosCarta: segundosDeCarta(r),
    proximaCartaEn: 0,
    cartaPausada: false,
    restanteCartaMs: 0,
    modosElegidos: null,
    creada: Date.now()
  });
  batch.set(db.collection(COL.estado).doc("principal"), {
    fase: FASES.ESPERA,
    ronda: nuevo,
    qrVisible: false,
    juegoTerminado: false,
    mostrarRanking: false,
    vitrina: VITRINA_APAGADA,
    cuentaHasta: firebase.firestore.FieldValue.delete(),
    inicioCuenta: firebase.firestore.FieldValue.delete(),
    inicioJuego: firebase.firestore.FieldValue.delete(),
    terminadaEn: firebase.firestore.FieldValue.delete()
  }, { merge: true });
  await batch.commit();
  return { ronda: nuevo };
}

async function comenzarJuego(store) {
  const db = store.db;
  const ajustes = await store.getDoc(COL.ajustes, "principal");
  const saldoInicial = Number((ajustes && ajustes.saldoInicial) || 1000);
  const precio = Number((ajustes && ajustes.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla);
  const pct = (ajustes && ajustes.porcentajes) || AJUSTES_POR_DEFECTO.porcentajes;
  const max = Number((ajustes && ajustes.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas);

  const r = await store.getDoc(COL.ronda, "principal");
  const estadoActual = await store.getDoc(COL.estado, "principal");
  const tabSnap = await db.collection(COL.tableros).get();
  const genteSnap = await db.collection(COL.gente).get();
  const invitados = genteSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const ids = invitados.map((g) => g.id);
  let adminId = estadoActual && estadoActual.adminId && ids.includes(estadoActual.adminId)
    ? estadoActual.adminId
    : null;
  if (!adminId) {
    const fredy = invitados.find((g) => claveNombre(g.nombre) === "fredy");
    const primero = invitados.slice().sort((a, b) =>
      (Number(a.creado) || 0) - (Number(b.creado) || 0) ||
      String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" })
    )[0];
    adminId = (fredy && fredy.id) || (primero && primero.id) || null;
  }
  const batch = db.batch();
  tabSnap.forEach((d) => batch.delete(d.ref));
  batch.delete(db.collection(COL.apuestas).doc("principal"));
  genteSnap.forEach((d) => {
    batch.set(d.ref, {
      saldo: saldoInicial,
      premios: 0,
      listo: false,
      fuera: false,
      tablerosRonda: 0,
      rondaTableros: 0,
      entro: false,
      listoEn: firebase.firestore.FieldValue.delete(),
      fueraEn: firebase.firestore.FieldValue.delete(),
      motivoFuera: firebase.firestore.FieldValue.delete(),
      entradoEn: firebase.firestore.FieldValue.delete()
    }, { merge: true });
  });
  batch.set(db.collection(COL.ronda).doc("principal"), {
    n: 1,
    pozo: 0,
    precioTabla: precio,
    porcentajes: pct,
    maxTablas: max,
    modoCarta: (r && r.modoCarta) || "manual",
    segundosCarta: segundosDeCarta(r),
    proximaCartaEn: 0,
    cartaPausada: false,
    restanteCartaMs: 0,
    modosElegidos: null,
    creada: Date.now()
  });
  batch.set(db.collection(COL.estado).doc("principal"), {
    fase: FASES.ESPERA,
    ronda: 1,
    qrVisible: false,
    juegoTerminado: false,
    mostrarRanking: false,
    vitrina: VITRINA_APAGADA,
    adminId,
    cuentaHasta: firebase.firestore.FieldValue.delete(),
    inicioCuenta: firebase.firestore.FieldValue.delete(),
    inicioJuego: firebase.firestore.FieldValue.delete(),
    terminadaEn: firebase.firestore.FieldValue.delete()
  }, { merge: true });
  await batch.commit();
  return true;
}
