/* ============================================================
   Jugador · Etapa 2
   Compra de tablas, apuestas y espera del inicio de ronda.
   ============================================================ */

const app = document.getElementById("app");

let store = null;
let gente = {};
let tableros = {};
let ronda = null;
let estado = null;
let apuesta = null;
let genteListo = false;
let tablerosListo = false;
let rondaListo = false;
let yo = localStorage.getItem("lot_yo") || null;
let cuentaTimer = null;
let cartaTimerJuego = null;
let avanzandoCartaJuego = false;
let latidoTimer = null;
let ultimoLatido = 0;
let modalModosAbierto = false;
let modalModosGuardando = false;
let modalModosError = "";

const ui = { monto: "", subida: "", ocupado: false, error: "" };
let preparandoLocal = false;

let autoMarca = localStorage.getItem("lot_auto_marca") === "1";
let autoOcupado = false;
let autoPendiente = false;
let toquesNombre = 0;
let toquesNombreTimer = null;

let tableroIdx = 0;
let zoomNivel = 0;
const ZOOM_PCT = [100, 150, 225, 325];
let enJuegoActual = false;
let anuncioAbierto = false;
let ignorarClick = false;
let suprimirClick = false;
let pressTimer = null;
let swipeStart = null;
let overlayAbiertaEn = 0;

function rondaN() {
  return Number(ronda && ronda.n) || 1;
}

function latirPresencia(forzar = false) {
  if (!store || !yo || !genteListo || !gente || !gente[yo]) return;
  if (document.visibilityState === "hidden") return;
  const ahora = Date.now();
  if (!forzar && ahora - ultimoLatido < LATIDO_PRESENCIA_MS) return;
  ultimoLatido = ahora;
  store.setPresencia(yo).catch(() => {});
}

function textoFase(fase, g) {
  if (g && g.fuera) return "Fuera de la ronda.";
  if (g && g.listo && (fase === FASES.ESPERA || fase === FASES.PREPARACION)) {
    return "Estás listo. Esperando a los demás.";
  }
  return {
    [FASES.ESPERA]: "Preparando la ronda.",
    [FASES.PREPARACION]: "Preparando la ronda.",
    [FASES.CUENTA]: "La partida está por comenzar.",
    [FASES.JUEGO]: "La partida está en curso.",
    [FASES.GANADOR]: "Hay un ganador.",
    [FASES.TERMINADA]: "La ronda terminó."
  }[fase] || "Preparando la ronda.";
}

function esEncargado() {
  return !!(estado && estado.adminId && estado.adminId === yo && gente && gente[yo]);
}

function modoPendienteTexto() {
  return esEncargado()
    ? "Elige los modos de esta ronda."
    : "Los modos de esta ronda están por definirse.";
}

function prepararModalModos(sel) {
  const kicker = document.getElementById("modosKicker");
  if (kicker) kicker.textContent = `Ronda ${rondaN()}`;
  const opciones = document.getElementById("modosOpciones");
  if (!opciones) return;
  const elegidos = normalizarModos(sel);
  opciones.innerHTML = MODOS.map((m) => `
    <label class="modo-opcion">
      <input type="checkbox" value="${esc(m.id)}" ${elegidos.includes(m.id) ? "checked" : ""}>
      <span class="modo-opcion-texto">
        <b>${esc(m.nombre)}</b>
        <small>${esc(m.detalle)}</small>
      </span>
    </label>`).join("");
}

function leerSeleccionModal() {
  return Array.from(document.querySelectorAll("#modosOpciones input[type=checkbox]:checked"))
    .map((el) => el.value);
}

function pintarEstadoModalModos() {
  const btn = document.getElementById("modosConfirmar");
  if (btn) {
    btn.disabled = modalModosGuardando;
    btn.textContent = modalModosGuardando
      ? "Guardando…"
      : (modosListos(ronda) ? "Guardar cambios" : "Confirmar modos");
  }
  const err = document.getElementById("modosError");
  if (err) {
    err.hidden = !modalModosError;
    err.textContent = modalModosError || "";
  }
}

function pintarResumenModalModos() {
  const caja = document.getElementById("modosResumen");
  if (!caja || !ronda) return;
  const sel = leerSeleccionModal();
  const base = ronda.porcentajes || AJUSTES_POR_DEFECTO.porcentajes;
  const filas = montosDeModos(base, sel, Number(ronda.pozo) || 0);
  caja.innerHTML = filas.map(filaModoHtml).join("");
  const ayuda = document.getElementById("modosAyuda");
  if (ayuda) {
    ayuda.textContent = sel.length
      ? "La Llena siempre se juega y absorbe el redondeo. Puedes cambiar la selección hasta que empiece la cuenta regresiva."
      : "No marcaste ningún modo: esta ronda se juega solo por la Llena. Puedes cambiar la selección hasta que empiece la cuenta regresiva.";
  }
}

function abrirModalModos(manual = false) {
  const modal = document.getElementById("modalModos");
  if (!modal || !ronda) return;
  if (!esEncargado()) return;
  const fase = (estado && estado.fase) || "";
  if (fase !== FASES.ESPERA && fase !== FASES.PREPARACION) return;
  if (ronda.terminada) return;
  if (modalModosAbierto && !manual) {
    pintarResumenModalModos();
    return;
  }
  modalModosAbierto = true;
  modalModosGuardando = false;
  modalModosError = "";
  prepararModalModos(seleccionModos(ronda) || []);
  modal.hidden = false;
  pintarEstadoModalModos();
  pintarResumenModalModos();
}

function cerrarModalModos() {
  const modal = document.getElementById("modalModos");
  if (modal) modal.hidden = true;
  modalModosAbierto = false;
  modalModosGuardando = false;
  modalModosError = "";
}

function actualizarModalModos() {
  const esAdmin = esEncargado();
  const fase = (estado && estado.fase) || "";
  const enPrep = fase === FASES.ESPERA || fase === FASES.PREPARACION;
  const bloqueado = !ronda || !!ronda.terminada || !enPrep;
  if (modalModosAbierto && (!esAdmin || bloqueado)) {
    cerrarModalModos();
    return;
  }
  if (esAdmin && !bloqueado && !modosListos(ronda) && !modalModosAbierto) {
    abrirModalModos();
    return;
  }
  if (modalModosAbierto) {
    const kicker = document.getElementById("modosKicker");
    if (kicker) kicker.textContent = `Ronda ${rondaN()}`;
    pintarResumenModalModos();
    pintarEstadoModalModos();
  }
}

async function confirmarModos() {
  if (!store || !yo || !ronda || modalModosGuardando) return;
  const sel = leerSeleccionModal();
  modalModosGuardando = true;
  modalModosError = "";
  pintarEstadoModalModos();
  try {
    const datos = await guardarModosRonda(store, { guestId: yo, modos: sel });
    ronda = { ...ronda, ...datos };
  } catch (e) {
    modalModosGuardando = false;
    modalModosError = e.message || "No se pudieron guardar los modos.";
    pintarEstadoModalModos();
    return;
  }
  modalModosGuardando = false;
  cerrarModalModos();
  ui.error = "";
  pintar();
  try {
    const genteActual = { ...gente, [yo]: { ...(gente[yo] || {}) } };
    await verificarInicio(store, { gente: genteActual, ronda });
  } catch (e) {
    ui.error = e.message || "No se pudo verificar el inicio de la ronda.";
    pintar();
  }
}

function tablerosHtml(misTableros) {
  if (!misTableros.length) {
    return `<div class="placeholder">Todavía no tienes tablas. Compra la primera.</div>`;
  }
  return `<div class="tableros">${misTableros.map((t, i) => `
    <article class="tablero">
      <div class="tablero-cab"><span>Tabla ${i + 1}</span><small>${(t.celdas || []).length} cartas</small></div>
      <div class="tablero-grid">
        ${(t.celdas || []).map((n) => `<div class="celda"><img src="${archivoCarta(n)}" alt="" loading="lazy"></div>`).join("")}
      </div>
    </article>`).join("")}</div>`;
}

function juegoTableroHtml(misTableros, rn, fueraHtml) {
  if (!misTableros.length) {
    return `
      <section class="panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>Sin tablas</h1>
        <p class="micro">No tienes tablas en esta ronda.</p>
        ${fueraHtml}
      </section>`;
  }
  if (tableroIdx >= misTableros.length) tableroIdx = 0;
  if (tableroIdx < 0) tableroIdx = misTableros.length - 1;

  const t = misTableros[tableroIdx];
  const marcas = Array.isArray(t.marcas) ? t.marcas : [];
  const pct = ZOOM_PCT[zoomNivel];
  const celdas = (t.celdas || []).map((n, i) => `
    <div class="celda ${marcas[i] ? "marcada" : ""}" data-celda="${i}">
      <img src="${archivoCarta(n)}" alt="" loading="lazy">
      <span class="marca" aria-hidden="true">✓</span>
    </div>`).join("");
  const puntos = misTableros.map((_, i) => `
    <button class="punto ${i === tableroIdx ? "on" : ""}" type="button" data-accion="tablero" data-idx="${i}" aria-label="Tabla ${i + 1}"></button>`).join("");

  const a = ronda && ronda.anuncio;
  const abierto = !!(a && a.abierto);
  const yaReclamo = abierto && (a.reclamos || []).some((x) => x.boardId === t.id);
  const modosRonda = (ronda && ronda.modos) || {};
  const activosRonda = modosActivosDe(ronda);
  const ganados = Object.keys(modosRonda).filter((k) => modosRonda[k] && activosRonda.includes(k));
  const ganadosHtml = ganados.length
    ? `<p class="micro">Ya ganados: ${ganados.map(etiquetaModo).join(", ")}.</p>`
    : "";
  const banner = abierto
    ? `<div class="aviso-panel" data-tipo="ok">Hay un reclamo de Lotería. Puedes seguir marcando y reclamar con otra tabla; el mando cerrará el reclamo para pagar.</div>`
    : "";
  const boton = yaReclamo
    ? `<button class="btn fantasma btn-ancho" type="button" disabled>Reclamo registrado con esta tabla</button>`
    : `<button class="btn oro btn-ancho" type="button" data-accion="loteria">Lotería</button>`;
  const pista = abierto
    ? "Sigue marcando si lo necesitas. El mando cerrará el reclamo cuando terminen de reclamar."
    : "Mantén una carta 3 segundos para verla completa. Con el zoom al 100 %, desliza para cambiar de tabla.";

  return `
    <section class="panel juego-panel">
      <div class="juego-cab">
        <div>
          <p class="kicker">Ronda ${rn}</p>
          <h1>Tabla ${tableroIdx + 1} <em>de ${misTableros.length}</em></h1>
        </div>
        <button class="btn fantasma btn-chico" type="button" data-accion="zoom">Zoom ${pct}%</button>
      </div>
      ${banner}
      <div class="zoom-marco">
        <div class="zoom-lienzo" style="width:${pct}%">
          <div class="tablero-grid juego-grid">${celdas}</div>
        </div>
      </div>
      <div class="juego-pie">
        <button class="btn btn-chico" type="button" data-accion="tablero-prev" ${misTableros.length < 2 ? "disabled" : ""}>←</button>
        <div class="puntos">${puntos}</div>
        <button class="btn btn-chico" type="button" data-accion="tablero-next" ${misTableros.length < 2 ? "disabled" : ""}>→</button>
      </div>
      <p class="micro">${pista}</p>
      ${boton}
      ${ganadosHtml}
      ${fueraHtml}
    </section>`;
}

function cambiarTablero(delta) {
  const lista = tablerosDe(yo, rondaN(), tableros);
  if (lista.length < 2) return;
  tableroIdx = (tableroIdx + delta + lista.length) % lista.length;
  zoomNivel = 0;
  pintar();
}

let avisoJuegoTimer = null;
function avisoJuego(texto) {
  const el = document.getElementById("avisoJuego");
  if (!el) return;
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(avisoJuegoTimer);
  avisoJuegoTimer = setTimeout(() => { el.hidden = true; }, 3000);
}

function aplicarMarca({ idx, celdas, marcas, cantadas, adelantosPropios, adelantosOtras, max = 3 }) {
  const marcando = !marcas[idx];
  const sinSalir = marcando && !cantadas.has(Number(celdas[idx]));
  if (sinSalir && adelantosPropios + adelantosOtras >= max) {
    return { bloqueada: true, marcas, adelantos: adelantosPropios };
  }
  const nuevas = marcas.slice();
  nuevas[idx] = !nuevas[idx];
  return {
    bloqueada: false,
    marcas: nuevas,
    adelantos: adelantosPropios + (sinSalir ? 1 : 0)
  };
}

async function toggleMarca(celda) {
  if (!enJuegoActual) return;
  const idx = Number(celda.dataset.celda);
  const lista = tablerosDe(yo, rondaN(), tableros);
  const t = lista[tableroIdx];
  if (!t) return;
  const db = store.db;
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refs = lista.map((tab) => db.collection(COL.tableros).doc(tab.id));
  const pos = lista.findIndex((tab) => tab.id === t.id);
  let bloqueada = false;
  try {
    await db.runTransaction(async (tx) => {
      bloqueada = false;
      const rSnap = await tx.get(refRonda);
      const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
      if (!snaps[pos] || !snaps[pos].exists) throw new Error("No encontramos tu tabla.");
      const r = rSnap.exists ? rSnap.data() : {};
      const b = snaps[pos].data();
      const celdas = Array.isArray(b.celdas) ? b.celdas : [];
      const marcas = Array.isArray(b.marcas) ? b.marcas.slice() : Array(celdas.length).fill(false);
      const cantadas = new Set((Array.isArray(r.cantadas) ? r.cantadas : []).map(Number));
      let otras = 0;
      for (let i = 0; i < snaps.length; i++) {
        if (i !== pos && snaps[i] && snaps[i].exists) otras += Number(snaps[i].data().adelantos) || 0;
      }
      const res = aplicarMarca({
        idx, celdas, marcas, cantadas,
        adelantosPropios: Number(b.adelantos) || 0,
        adelantosOtras: otras
      });
      if (res.bloqueada) {
        bloqueada = true;
        return;
      }
      tx.set(refs[pos], { marcas: res.marcas, adelantos: res.adelantos }, { merge: true });
    });
    if (bloqueada) avisoJuego("Esa carta no ha salido.");
  } catch (e) {
    ui.error = e.message || "No se pudo marcar la carta.";
    pintar();
  }
}

function esFredy() {
  const g = gente && gente[yo];
  return !!g && String(g.nombre || "").trim().toLowerCase() === "fredy";
}

function tocarNombre() {
  if (!esFredy()) return;
  toquesNombre += 1;
  clearTimeout(toquesNombreTimer);
  toquesNombreTimer = setTimeout(() => { toquesNombre = 0; }, 2000);
  if (toquesNombre >= 5) {
    toquesNombre = 0;
    clearTimeout(toquesNombreTimer);
    alternarAutoMarca();
  }
}

function alternarAutoMarca() {
  autoMarca = !autoMarca;
  localStorage.setItem("lot_auto_marca", autoMarca ? "1" : "0");
  avisoJuego(autoMarca ? "Activado" : "Desactivado");
  if (autoMarca) autoIntentar();
}

function tablasEfectivas() {
  const cantadas = new Set((Array.isArray(ronda && ronda.cantadas) ? ronda.cantadas : []).map(Number));
  return tablerosDe(yo, rondaN(), tableros).map((t) => {
    const celdas = Array.isArray(t.celdas) ? t.celdas : [];
    const marcas = Array.isArray(t.marcas) ? t.marcas.slice() : Array(celdas.length).fill(false);
    for (let i = 0; i < celdas.length; i++) {
      if (cantadas.has(Number(celdas[i]))) marcas[i] = true;
    }
    return { ...t, marcas };
  });
}

async function autoMarcarTablas() {
  if (!store || !ronda) return;
  const lista = tablerosDe(yo, rondaN(), tableros);
  if (!lista.length) return;
  const db = store.db;
  const refRonda = db.collection(COL.ronda).doc("principal");
  const refs = lista.map((t) => db.collection(COL.tableros).doc(t.id));
  await db.runTransaction(async (tx) => {
    const rSnap = await tx.get(refRonda);
    const snaps = await Promise.all(refs.map((r) => tx.get(r)));
    if (!rSnap.exists) return;
    const r = rSnap.data();
    const cantadas = new Set((Array.isArray(r.cantadas) ? r.cantadas : []).map(Number));
    snaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const b = snap.data();
      if (Number(b.ronda) !== Number(r.n)) return;
      const celdas = Array.isArray(b.celdas) ? b.celdas : [];
      const marcas = Array.isArray(b.marcas) ? b.marcas.slice() : Array(celdas.length).fill(false);
      let cambio = false;
      for (let j = 0; j < celdas.length; j++) {
        if (!marcas[j] && cantadas.has(Number(celdas[j]))) {
          marcas[j] = true;
          cambio = true;
        }
      }
      if (cambio) tx.set(refs[i], { marcas }, { merge: true });
    });
  });
}

async function autoReclamar() {
  if (!ronda || !estado || estado.fase !== FASES.JUEGO || ronda.terminada) return;
  const lista = tablasEfectivas();
  if (!lista.length) return;
  const anuncio = ronda.anuncio;
  const abierto = !!(anuncio && anuncio.abierto);
  const modosGanados = ronda.modos || {};
  const activos = modosActivosDe(ronda);
  let primero = null;
  for (const t of lista) {
    const previo = abierto ? (anuncio.reclamos || []).find((x) => x.boardId === t.id) : null;
    if (previo && previo.absoluto) continue;
    const analisis = analizarTablero(t, ronda.cantadas);
    if (abierto && anuncio.absoluto && !analisis.absoluto) continue;
    const yaReclamados = previo ? (previo.modos || []) : [];
    const disponibles = analisis.modos.filter((m) => activos.includes(m) && !modosGanados[m] && !yaReclamados.includes(m));
    if (!analisis.absoluto && !disponibles.length) continue;
    try {
      const res = await reclamarLoteria(store, { guestId: yo, boardId: t.id });
      if (res && res.claim && !primero) primero = res.claim;
    } catch (e) {
      /* Si el reclamo no procede, se reintenta con la siguiente carta. */
    }
  }
  if (primero) mostrarReclamo(primero);
}

function autoIntentar() {
  if (!autoMarca || !esFredy() || !store || !ronda || !estado) return;
  if (estado.fase !== FASES.JUEGO || ronda.terminada) return;
  if (autoOcupado) {
    autoPendiente = true;
    return;
  }
  autoOcupado = true;
  autoPendiente = false;
  (async () => {
    try {
      await autoMarcarTablas();
      await autoReclamar();
    } catch (e) {
      /* El automático no interrumpe la partida si algo falla. */
    } finally {
      autoOcupado = false;
      if (autoPendiente) autoIntentar();
    }
  })();
}

function abrirCartaCompleta(src) {
  const overlay = document.getElementById("cartaCompleta");
  const img = document.getElementById("cartaCompletaImg");
  if (!overlay || !img) return;
  img.src = src;
  overlay.hidden = false;
  overlayAbiertaEn = Date.now();
}

async function reclamar() {
  if (!enJuegoActual) return;
  const lista = tablerosDe(yo, rondaN(), tableros);
  const t = lista[tableroIdx];
  if (!t) return;
  let res = null;
  await accion(async () => {
    res = await reclamarLoteria(store, { guestId: yo, boardId: t.id });
  });
  if (res && res.claim) mostrarReclamo(res.claim);
  else if (ui.error) avisoJuego(ui.error);
}

function mostrarReclamo(claim) {
  const modal = document.getElementById("modalGane");
  const titulo = document.getElementById("ganeTitulo");
  const texto = document.getElementById("ganeTexto");
  if (!modal || !titulo || !texto) return;
  const modos = (claim.modos || []).map(etiquetaModo).join(" + ");
  titulo.textContent = claim.absoluto ? "¡Llena!" : "¡Lotería!";
  texto.textContent = claim.absoluto
    ? "Completaste la Llena. Esperando el cierre del mando para el monto."
    : `${modos ? modos + ". " : ""}Reclamo válido. Esperando el cierre del mando para el monto.`;
  modal.hidden = false;
  const ok = document.getElementById("ganeOk");
  if (ok) ok.onclick = () => { modal.hidden = true; };
}

function mostrarGaneSiToca() {
  const a = ronda && ronda.anuncio;
  if (!a || a.abierto || !a.resultado) return;
  const clave = `${a.id}:${a.resultado.cerradaEn || ""}`;
  if (localStorage.getItem("lot_gane") === clave) return;
  const ganador = (a.resultado.ganadores || []).find((x) => x.id === yo);
  const anulado = (a.resultado.anulados || []).find((x) => x.id === yo);
  if (!ganador && !anulado) return;
  const modal = document.getElementById("modalGane");
  const titulo = document.getElementById("ganeTitulo");
  const texto = document.getElementById("ganeTexto");
  if (!modal || !titulo || !texto) return;

  if (ganador) {
    const modos = (ganador.modos || []).map(etiquetaModo).join(" + ");
    const solo = a.resultado.motivo === "solo";
    titulo.textContent = solo
      ? "¡Ganaste el pozo!"
      : ganador.absoluto ? "¡Ganaste la Llena!" : "¡Ganaste!";
    texto.textContent = solo
      ? `No quedaron más jugadores en la apuesta. Recibiste ${fmtNum(ganador.total)} SC. La ronda terminó.`
      : `${modos ? modos + ". " : ""}Recibiste ${fmtNum(ganador.total)} SC.${ganador.absoluto ? " La ronda terminó." : " Tu tabla sigue en juego."}`;
  } else {
    const modos = (anulado.modos || []).map(etiquetaModo).join(" + ");
    titulo.textContent = "La Llena se impuso";
    texto.textContent = `${modos ? "Tu reclamo de " + modos + " no se pagó. " : ""}Alguien completó la Llena en esa carta.`;
  }

  modal.hidden = false;
  const ok = document.getElementById("ganeOk");
  if (ok) {
    ok.onclick = () => {
      localStorage.setItem("lot_gane", clave);
      modal.hidden = true;
    };
  }
}

function confirmar(titulo, texto, onOk) {
  const modal = document.getElementById("modal");
  if (!modal) return;
  document.getElementById("modalTitulo").textContent = titulo;
  document.getElementById("modalTexto").textContent = texto;
  modal.hidden = false;
  const ok = document.getElementById("modalOk");
  const cancel = document.getElementById("modalCancelar");
  const cerrar = () => {
    modal.hidden = true;
    ok.onclick = null;
    cancel.onclick = null;
  };
  ok.onclick = () => { cerrar(); onOk(); };
  cancel.onclick = cerrar;
}

async function accion(fn) {
  if (ui.ocupado) return;
  ui.ocupado = true;
  ui.error = "";
  pintar();
  try {
    await fn();
  } catch (e) {
    ui.error = e.message || "No se pudo completar la acción.";
  }
  ui.ocupado = false;
  pintar();
}

async function comprar() {
  await accion(() => comprarTabla(store, { guestId: yo, celdas: repartirTabla() }));
}

function pedirNoJuego() {
  confirmar(
    "No jugar esta ronda",
    "No jugarás esta ronda y no se te devuelve el dinero de tus tablas. Tus tablas quedan guardadas para la siguiente ronda.",
    () => accion(() => salirDeRonda(store, { guestId: yo }))
  );
}

function pedirJugar() {
  confirmar(
    "¿Listo para jugar?",
    "Ya no podrás comprar más tablas.",
    () => accion(async () => {
      await marcarListo(store, { guestId: yo, ronda });
      const genteActual = { ...gente, [yo]: { ...gente[yo], listo: true } };
      await verificarInicio(store, { gente: genteActual, ronda });
    })
  );
}

function pedirRechazo() {
  confirmar(
    "Rechazar la apuesta",
    "Si rechazas, no juegas esta ronda y no se te devuelve el dinero de tus tablas. Tus tablas quedan guardadas para la siguiente ronda.",
    () => accion(() => responderApuesta(store, { guestId: yo, decision: "rechazar" }))
  );
}

async function aceptarApuesta() {
  await accion(() => responderApuesta(store, { guestId: yo, decision: "aceptar" }));
}

async function pedirApostar() {
  await accion(async () => {
    await prepararApuesta(store, { proponente: yo, elegibles: elegiblesApuesta(gente, rondaN()) });
    preparandoLocal = true;
  });
}

async function enviarApuesta() {
  const cap = topeApuesta(gente, elegiblesApuesta(gente, rondaN()));
  const monto = Math.floor(Number(ui.monto));
  if (!Number.isFinite(monto) || monto <= 0) {
    ui.error = "Escribe un monto válido.";
    pintar();
    return;
  }
  if (monto > cap) {
    ui.error = `El máximo es ${fmtNum(cap)} SC.`;
    pintar();
    return;
  }
  await accion(async () => {
    const res = await iniciarApuesta(store, { proponente: yo, monto });
    ui.monto = "";
    if (res && res.estado === APUESTA.CANCELADA) {
      ui.error = "La apuesta se canceló: ya no había otros jugadores.";
    }
  });
}

async function cancelarApostar() {
  await accion(() => cancelarPreparacion(store, { guestId: yo }));
}

async function enviarSubida() {
  const extra = Number(ui.subida);
  if (!Number.isFinite(extra) || extra <= 0) {
    ui.error = "Escribe cuánto quieres subir.";
    pintar();
    return;
  }
  await accion(async () => {
    await subirApuesta(store, { guestId: yo, extra });
    ui.subida = "";
  });
}

function betHtml({ g, rondaN: rn, elegibles, tope, confirmacion }) {
  const a = apuesta && Number(apuesta.ronda) === rn ? apuesta : null;
  const nombre = (id) => (gente && gente[id] && gente[id].nombre) || "Alguien";

  if (a && a.estado === APUESTA.PREPARANDO) {
    if (a.proponente === yo) {
      const capPrep = topeApuesta(gente, a.elegibles || elegibles) || tope;
      return `
        <div class="apuesta-caja">
          <p class="kicker">Apuesta de la ronda</p>
          <p class="apuesta-texto">Elige el monto. Mientras tanto nadie más puede apostar ni oprimir «Jugar».</p>
          <div class="form-fila">
            <label class="sr-only" for="montoApuesta">Monto de la apuesta</label>
            <input id="montoApuesta" type="number" min="1" max="${capPrep}" step="1" inputmode="numeric" value="${esc(ui.monto)}" placeholder="Monto (máximo ${capPrep})" ${ui.ocupado ? "disabled" : ""}>
            <button class="btn oro" type="button" data-accion="confirmar-apuesta" ${ui.ocupado ? "disabled" : ""}>Confirmar apuesta</button>
          </div>
          <div class="apuesta-acciones">
            <button class="btn fantasma" type="button" data-accion="cancelar-apuesta" ${ui.ocupado ? "disabled" : ""}>Cancelar</button>
          </div>
        </div>`;
    }
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="apuesta-texto">${esc(nombre(a.proponente))} está preparando la apuesta.</p>
        <p class="micro">Espera a que proponga el monto. Mientras tanto no se puede apostar ni oprimir «Jugar».</p>
      </div>`;
  }

  if (a && a.estado === APUESTA.PENDIENTE) {
    const enApuesta = (a.elegibles || []).includes(yo);
    const respuesta = a.respuestas && a.respuestas[yo];
    const esMiTurno = a.turno === yo;
    const turnoNombre = a.turno ? nombre(a.turno) : "";
    let acciones = "";

    if (esMiTurno) {
      const still = (a.elegibles || []).filter((id) => !(a.respuestas && a.respuestas[id] === "rechazar"));
      const capStill = topeApuesta(gente, still);
      const maxExtra = Math.max(0, capStill - (Number(a.montoFinal) || 0));
      const puedeSubir = !a.subidor && yo !== a.proponente && maxExtra > 0;
      acciones = `
        <p class="apuesta-turno"><b>Es tu turno.</b> Acepta, rechaza o sube la apuesta.</p>
        <div class="apuesta-acciones">
          <button class="btn oro" type="button" data-accion="aceptar" ${ui.ocupado ? "disabled" : ""}>Aceptar</button>
          <button class="btn peligro" type="button" data-accion="rechazar" ${ui.ocupado ? "disabled" : ""}>Rechazar</button>
        </div>
        ${puedeSubir ? `
          <div class="apuesta-subir">
            <label class="micro" for="montoSubida">Subir la apuesta (hasta ${fmtNum(maxExtra)} SC más)</label>
            <div class="form-fila">
              <input id="montoSubida" type="number" min="1" max="${maxExtra}" step="1" inputmode="numeric" value="${esc(ui.subida)}" placeholder="Monto a subir" ${ui.ocupado ? "disabled" : ""}>
              <button class="btn" type="button" data-accion="enviar-subida" ${ui.ocupado ? "disabled" : ""}>Subir</button>
            </div>
          </div>` : ""}`;
    } else if (a.subidor === yo) {
      acciones = `<p class="micro">Subiste la apuesta; quedó en ${fmtNum(a.montoFinal)} SC.${turnoNombre ? ` Esperando el turno de ${esc(turnoNombre)}.` : " Esperando el cierre."}</p>`;
    } else if (a.proponente === yo) {
      const subida = a.subidor ? ` La apuesta va en ${fmtNum(a.montoFinal)} SC.` : "";
      acciones = `<p class="micro">Propusiste la apuesta de ${fmtNum(a.monto)} SC.${subida}${turnoNombre ? ` Esperando el turno de ${esc(turnoNombre)}.` : " Esperando respuestas."}</p>`;
    } else if (respuesta === "aceptar") {
      acciones = `<p class="micro">Aceptaste ${fmtNum(a.montoFinal)} SC.${turnoNombre ? ` Esperando el turno de ${esc(turnoNombre)}.` : " Esperando el cierre."}</p>`;
    } else if (enApuesta) {
      acciones = `<p class="micro">${turnoNombre ? `Esperando el turno de ${esc(turnoNombre)}.` : "Esperando respuestas."}</p>`;
    }

    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="apuesta-texto">${esc(textoApuesta(a, gente))}</p>
        ${acciones}
      </div>`;
  }

  if (a) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="apuesta-texto">${esc(textoApuesta(a, gente))}</p>
      </div>`;
  }

  if (preparandoLocal) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">Preparando la apuesta…</p>
      </div>`;
  }

  if (!elegibles.includes(yo)) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">${g.listo ? "Ya estás listo; la apuesta se hace antes de jugar." : "Necesitas al menos una tabla para apostar."}</p>
      </div>`;
  }
  if (elegibles.length < 2) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">Se necesitan al menos dos jugadores con tabla para apostar.</p>
      </div>`;
  }
  if (tope <= 0) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">No hay saldo suficiente entre los jugadores para apostar.</p>
      </div>`;
  }
  if (!confirmacion || !confirmacion.ok) {
    const textoConf = confirmacion && confirmacion.motivo === "nuevos"
      ? "Llegó alguien nuevo. El encargado debe confirmar de nuevo que ya están todos para poder apostar."
      : "Todavía no se puede apostar: el encargado debe confirmar que ya entraron todos los que van a jugar.";
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">${textoConf}</p>
      </div>`;
  }

  return `
    <div class="apuesta-caja">
      <p class="kicker">Apuesta de la ronda</p>
      <p class="micro">Puedes proponer una apuesta. El máximo es el saldo más bajo: ${fmtNum(tope)} SC.</p>
      <button class="btn oro btn-ancho" type="button" data-accion="apostar" ${ui.ocupado ? "disabled" : ""}>Apostar</button>
    </div>`;
}

function programarCuenta() {
  if (cuentaTimer) {
    clearInterval(cuentaTimer);
    cuentaTimer = null;
  }
  const num = document.getElementById("cuentaJuego");
  if (!num || !estado || estado.fase !== FASES.CUENTA) return;
  const tick = () => {
    const el = document.getElementById("cuentaJuego");
    if (!el) {
      clearInterval(cuentaTimer);
      cuentaTimer = null;
      return;
    }
    const restante = Math.max(0, Math.ceil(((Number(estado.cuentaHasta) || 0) - Date.now()) / 1000));
    el.textContent = restante;
    if (restante <= 0) {
      clearInterval(cuentaTimer);
      cuentaTimer = null;
      avanzarCuenta(store).catch(() => {});
    }
  };
  tick();
  cuentaTimer = setInterval(tick, 250);
}

function actualizarAvisoMando() {
  const aviso = document.getElementById("avisoMando");
  if (!aviso) return;
  const esAdmin = !!(estado && estado.adminId && estado.adminId === yo);
  aviso.hidden = !(esAdmin && mensajeTeleActivo(estado, ronda));
}

async function cerrarMensajeTele() {
  if (!estado || !ronda) return;
  if (ronda.anuncio && ronda.anuncio.abierto) {
    await accion(() => cerrarAnuncio(store));
    return;
  }
  if (ronda.anuncio && !ronda.anuncio.oculto &&
    ronda.anuncio.resultado && ronda.anuncio.resultado.absoluto) {
    await accion(() => ocultarAnuncio(store));
    return;
  }
  if (estado.mostrarRanking) {
    await accion(() => store.setEstado({ mostrarRanking: false, rankingActualizado: Date.now() }));
  }
}

function pintar() {
  if (!yo) {
    location.replace("index.html");
    return;
  }
  if (!genteListo || !rondaListo || !tablerosListo || !estado) {
    app.innerHTML = `<section class="panel"><p class="micro">Cargando tu tabla…</p></section>`;
    return;
  }

  const g = gente[yo];
  if (!g) {
    localStorage.removeItem("lot_yo");
    location.replace("index.html");
    return;
  }

  if (!g.entro) {
    store.setGente(yo, { entro: true, entradoEn: Date.now() }).catch(() => {});
  }

  const rn = rondaN();
  const fase = estado.fase || FASES.ESPERA;
  const enPrep = fase === FASES.ESPERA || fase === FASES.PREPARACION;
  const esAdmin = esEncargado();
  enJuegoActual = fase === FASES.JUEGO && !g.fuera;
  const anuncio = ronda && ronda.anuncio;
  anuncioAbierto = !!(anuncio && anuncio.abierto);
  const misTableros = tablerosDe(yo, rn, tableros);
  const precio = Number(ronda.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla;
  const max = Number(ronda.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas;
  const saldo = Number(g.saldo) || 0;
  const resumen = resumenListos(gente, rn);
  const betDeRonda = apuesta && Number(apuesta.ronda) === rn;
  const betActiva = betDeRonda && apuestaActiva(apuesta);
  const elegibles = elegiblesApuesta(gente, rn);
  const tope = topeApuesta(gente, elegibles);
  const confApuesta = estadoConfirmacionApuesta(ronda, gente, rn, estado && estado.adminId);

  const puedeComprar = enPrep && !g.fuera && !g.listo && !betActiva
    && misTableros.length < max && saldo >= precio && !ui.ocupado;
  const puedeNoJuego = enPrep && !g.fuera && !g.listo && !betActiva && !ui.ocupado;
  const puedeJugar = enPrep && !g.fuera && !g.listo && !betActiva
    && misTableros.length >= 1 && !ui.ocupado;

  const errorHtml = ui.error ? `<div class="aviso-panel" data-tipo="error">${esc(ui.error)}</div>` : "";
  const fueraNombres = resumen.fuera.filter((x) => x.id !== yo).map((x) => x.nombre);
  const fueraHtml = fueraNombres.length
    ? `<p class="micro fuera-linea">Fuera de la ronda: ${fueraNombres.map(esc).join(", ")}.</p>`
    : "";
  const avisoSaldo = misTableros.length === 0 && saldo < precio
    ? `<p class="micro aviso-saldo">No te alcanza para una tabla. Quedarás fuera cuando empiece la ronda.</p>`
    : misTableros.length >= max
      ? `<p class="micro">Ya tienes tus ${max} tablas.</p>`
      : "";

  const cabecera = `
    <section class="panel prep-cab">
      <h1>Hola, ${esFredy() ? `<em class="nombre-secreto" data-accion="auto-marca">${esc(g.nombre)}</em>` : `<em>${esc(g.nombre)}</em>`}</h1>
      <p class="micro">${esc(textoFase(fase, g))}</p>
      <div class="fichas">
        <div class="ficha"><span>Saldo</span><b>${fmtNum(saldo)} SC</b></div>
        <div class="ficha"><span>Tablas</span><b>${misTableros.length}/${max}</b></div>
        <div class="ficha"><span>Pozo</span><b>${fmtNum(ronda.pozo)} SC</b></div>
        <div class="ficha"><span>Listos</span><b>${resumen.listosN}/${resumen.conTabla.length}</b></div>
      </div>
      ${errorHtml}
    </section>`;

  const modosSeccion = `
    <section class="panel">
      <div class="lista-cabecera">
        <h2>Modos de la ronda</h2>
        ${esAdmin && enPrep && !ronda.terminada ? `<button class="btn btn-chico" type="button" data-accion="elegir-modos" ${ui.ocupado ? "disabled" : ""}>${modosListos(ronda) ? "Cambiar modos" : "Elegir modos"}</button>` : ""}
      </div>
      <div class="modos-caja">${resumenModosHtml(ronda, { fase, pendiente: modoPendienteTexto() })}</div>
      ${esAdmin && enPrep && !ronda.terminada ? `<p class="micro">Los modos se pueden cambiar hasta que empiece la cuenta regresiva. La Llena siempre se juega.</p>` : ""}
    </section>`;

  const tablerosSeccion = `
    <section class="panel">
      <div class="lista-cabecera">
        <h2>Mis tablas</h2>
        <span class="micro">${misTableros.length}/${max}</span>
      </div>
      ${tablerosHtml(misTableros)}
    </section>`;

  let vista = "";

  if (g.fuera) {
    vista = `
      <section class="panel out-panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>Quedaste fuera</h1>
        <p class="micro">${esc(motivoFueraTexto(g))}</p>
        <p class="micro">Puedes seguir el juego desde la tele.</p>
        ${fueraHtml}
      </section>`;
  } else if (enPrep) {
    vista = `
      <section class="panel">
        <p class="kicker">Preparación</p>
        <p class="micro">Tabla: <b>${fmtNum(precio)} SC</b> · Máximo ${max} por persona.</p>
        <div class="prep-acciones">
          <button class="btn oro btn-ancho" type="button" data-accion="comprar" ${puedeComprar ? "" : "disabled"}>Comprar tabla (${fmtNum(precio)} SC)</button>
          <button class="btn fantasma btn-ancho" type="button" data-accion="no-juego" ${puedeNoJuego ? "" : "disabled"}>No juego</button>
          <button class="btn ${g.listo ? "fantasma" : "oro"} btn-ancho" type="button" data-accion="jugar" ${puedeJugar ? "" : "disabled"}>${g.listo ? "Listo, esperando" : "Jugar"}</button>
        </div>
        ${avisoSaldo}
        ${betHtml({ g, rondaN: rn, elegibles, tope, confirmacion: confApuesta })}
        ${fueraHtml}
      </section>`;
  } else if (fase === FASES.CUENTA) {
    vista = `
      <section class="panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>La partida comienza…</h1>
        <p class="micro">Mira la tele. Cuenta regresiva: <b id="cuentaJuego">5</b></p>
        ${fueraHtml}
      </section>`;
  } else if (fase === FASES.JUEGO) {
    vista = juegoTableroHtml(misTableros, rn, fueraHtml);
  } else {
    vista = `
      <section class="panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>${fase === FASES.GANADOR ? "Hay un ganador" : "La ronda terminó"}</h1>
        <p class="micro">Mira la tele para ver el resultado.</p>
        ${fueraHtml}
      </section>`;
  }

  const zoomPrevio = document.querySelector(".zoom-marco");
  const scrollPrevio = zoomPrevio ? { left: zoomPrevio.scrollLeft, top: zoomPrevio.scrollTop } : null;
  const conTableros =
    (fase === FASES.ESPERA || fase === FASES.PREPARACION || fase === FASES.CUENTA || g.fuera) &&
    fase !== FASES.TERMINADA && fase !== FASES.GANADOR;
  app.innerHTML = cabecera + modosSeccion + vista + (conTableros ? tablerosSeccion : "") + `
    <p class="pie"><a href="index.html" data-accion="cambiar">No soy yo</a></p>`;
  if (scrollPrevio) {
    const z = document.querySelector(".zoom-marco");
    if (z) {
      z.scrollLeft = scrollPrevio.left;
      z.scrollTop = scrollPrevio.top;
    }
  }

  const btnMando = document.getElementById("btnMandoFlotante");
  if (btnMando) btnMando.hidden = !esAdmin;
  actualizarAvisoMando();

  programarCuenta();
  actualizarModalModos();
  mostrarGaneSiToca();
  if (typeof window.actualizarGuiaJuego === "function") window.actualizarGuiaJuego();
}

app.addEventListener("click", (e) => {
  const celda = e.target.closest(".celda[data-celda]");
  if (celda) {
    if (ignorarClick || suprimirClick) {
      ignorarClick = false;
      suprimirClick = false;
      return;
    }
    if (enJuegoActual) toggleMarca(celda);
    return;
  }

  const el = e.target.closest("[data-accion]");
  if (!el) return;
  const a = el.dataset.accion;
  if (a === "cambiar") {
    e.preventDefault();
    localStorage.removeItem("lot_yo");
    location.href = "index.html";
    return;
  }
  if (a === "auto-marca") {
    tocarNombre();
    return;
  }
  if (el.disabled) return;
  if (a === "comprar") comprar();
  else if (a === "no-juego") pedirNoJuego();
  else if (a === "jugar") pedirJugar();
  else if (a === "apostar") pedirApostar();
  else if (a === "confirmar-apuesta") enviarApuesta();
  else if (a === "cancelar-apuesta") cancelarApostar();
  else if (a === "aceptar") aceptarApuesta();
  else if (a === "rechazar") pedirRechazo();
  else if (a === "enviar-subida") enviarSubida();
  else if (a === "zoom") { zoomNivel = (zoomNivel + 1) % ZOOM_PCT.length; pintar(); }
  else if (a === "tablero") {
    const idx = Number(el.dataset.idx);
    if (Number.isFinite(idx)) {
      tableroIdx = idx;
      zoomNivel = 0;
      pintar();
    }
  }
  else if (a === "tablero-prev") cambiarTablero(-1);
  else if (a === "tablero-next") cambiarTablero(1);
  else if (a === "loteria") reclamar();
  else if (a === "elegir-modos") abrirModalModos(true);
});

app.addEventListener("input", (e) => {
  if (e.target.id === "montoApuesta") ui.monto = e.target.value;
  if (e.target.id === "montoSubida") ui.subida = e.target.value;
});

app.addEventListener("pointerdown", (e) => {
  const celda = e.target.closest(".celda[data-celda]");
  if (!celda || !enJuegoActual || e.button !== 0) return;
  clearTimeout(pressTimer);
  const x = e.clientX;
  const y = e.clientY;
  const mover = (ev) => {
    if (Math.hypot(ev.clientX - x, ev.clientY - y) > 12) {
      clearTimeout(pressTimer);
      pressTimer = null;
      ignorarClick = true;
      setTimeout(() => { ignorarClick = false; }, 400);
    }
  };
  const soltar = () => {
    clearTimeout(pressTimer);
    pressTimer = null;
    document.removeEventListener("pointermove", mover);
    document.removeEventListener("pointerup", soltar);
    document.removeEventListener("pointercancel", soltar);
  };
  document.addEventListener("pointermove", mover);
  document.addEventListener("pointerup", soltar);
  document.addEventListener("pointercancel", soltar);
  pressTimer = setTimeout(() => {
    const img = celda.querySelector("img");
    if (img) {
      abrirCartaCompleta(img.src);
      suprimirClick = true;
    }
  }, 3000);
});

app.addEventListener("touchstart", (e) => {
  if (!enJuegoActual || zoomNivel !== 0) return;
  if (!e.target.closest(".zoom-marco")) return;
  swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });

app.addEventListener("touchend", (e) => {
  if (!swipeStart) return;
  const dx = e.changedTouches[0].clientX - swipeStart.x;
  const dy = e.changedTouches[0].clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    ignorarClick = true;
    setTimeout(() => { ignorarClick = false; }, 400);
    cambiarTablero(dx < 0 ? 1 : -1);
  }
}, { passive: true });

app.addEventListener("contextmenu", (e) => {
  if (e.target.closest(".celda[data-celda]")) e.preventDefault();
});

const overlayCarta = document.getElementById("cartaCompleta");
if (overlayCarta) {
  overlayCarta.addEventListener("click", () => {
    if (Date.now() - overlayAbiertaEn < 500) return;
    overlayCarta.hidden = true;
    suprimirClick = false;
  });
}

const btnCerrarMensaje = document.getElementById("btnCerrarMensaje");
if (btnCerrarMensaje) btnCerrarMensaje.addEventListener("click", cerrarMensajeTele);

const opcionesModos = document.getElementById("modosOpciones");
if (opcionesModos) {
  opcionesModos.addEventListener("change", () => {
    modalModosError = "";
    pintarEstadoModalModos();
    pintarResumenModalModos();
  });
}
const btnModosConfirmar = document.getElementById("modosConfirmar");
if (btnModosConfirmar) btnModosConfirmar.addEventListener("click", confirmarModos);

cuandoLotListo((detalle) => {
  store = detalle.store;
  if (!yo) {
    location.replace("index.html");
    return;
  }
  store.gente((g) => { gente = g || {}; genteListo = true; pintar(); latirPresencia(); autoIntentar(); });
  store.tableros((t) => { tableros = t || {}; tablerosListo = true; pintar(); autoIntentar(); });
  store.ronda((r) => { ronda = r; rondaListo = true; pintar(); autoIntentar(); });
  store.estado((e) => { estado = e; pintar(); autoIntentar(); });
  store.apuestas((a) => { apuesta = a; preparandoLocal = false; pintar(); });

  if (latidoTimer) clearInterval(latidoTimer);
  latidoTimer = setInterval(() => latirPresencia(), 30000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") latirPresencia();
  });

  if (cartaTimerJuego) clearInterval(cartaTimerJuego);
  cartaTimerJuego = setInterval(() => {
    if (!store || !estado || !ronda || !estado.adminId || estado.adminId !== yo) return;
    if (ronda.modoCarta !== "tiempo" || estado.fase !== FASES.JUEGO) return;
    if (ronda.anuncio && ronda.anuncio.abierto) return;
    if (ronda.cartaPausada) return;
    if (avanzandoCartaJuego) return;
    const baraja = Array.isArray(ronda.baraja) ? ronda.baraja : [];
    const indice = Number(ronda.indice) || 0;
    const vista = ronda.vista != null ? Number(ronda.vista) : -1;
    if (vista >= 0 && indice >= baraja.length && vista >= indice - 1) return;
    const proxima = Number(ronda.proximaCartaEn) || 0;
    if (proxima && Date.now() < proxima) return;
    avanzandoCartaJuego = true;
    avanzarPorTiempo(store).catch(() => {}).finally(() => { avanzandoCartaJuego = false; });
  }, 1000);

  pintar();
});

cuandoLotError(() => {
  app.innerHTML = `
    <section class="panel">
      <h1>Sin conexión con la base</h1>
      <p class="micro">Pídele al organizador que revise la conexión.</p>
    </section>`;
  const aviso = document.getElementById("avisoMando");
  if (aviso) aviso.hidden = true;
  const btnMando = document.getElementById("btnMandoFlotante");
  if (btnMando) btnMando.hidden = true;
  cerrarModalModos();
  if (cartaTimerJuego) {
    clearInterval(cartaTimerJuego);
    cartaTimerJuego = null;
  }
  if (latidoTimer) {
    clearInterval(latidoTimer);
    latidoTimer = null;
  }
});
