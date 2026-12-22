/* ============================================================
   Panel · Etapa 2
   Invitados, ajustes de la ronda y controles de respaldo.
   ============================================================ */

let store = null;
let gente = {};
let presencias = {};
let presenciaFirma = "";
let presenciaTimer = null;
let ajustes = AJUSTES_POR_DEFECTO;
let estado = null;
let ronda = null;
let apuesta = null;
let listo = false;
let ajustesCargados = false;
let verificando = false;
let cambiandoVitrina = false;
let asegurandoAdmin = false;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function urlEntrada() {
  return new URL("index.html", location.href).href;
}

function rondaN() {
  return Number(ronda && ronda.n) || 1;
}

function avisoPanel(texto, tipo = "") {
  const caja = $("#avisoPanel");
  if (!caja) return;
  if (!texto) {
    caja.hidden = true;
    caja.textContent = "";
    return;
  }
  caja.hidden = false;
  caja.textContent = texto;
  caja.dataset.tipo = tipo;
  clearTimeout(avisoPanel._t);
  avisoPanel._t = setTimeout(() => { caja.hidden = true; }, 4000);
}

function avisoAjustes(texto, tipo = "") {
  const caja = $("#avisoAjustes");
  if (!caja) return;
  caja.hidden = false;
  caja.textContent = texto;
  caja.dataset.tipo = tipo;
  clearTimeout(avisoAjustes._t);
  avisoAjustes._t = setTimeout(() => { caja.hidden = true; }, 5000);
}

function ordenarGente() {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
}

function firmaEnLinea(ahora = Date.now()) {
  return Object.keys(gente || {}).sort()
    .map((id) => (vistoEnLinea(presencias[id], ahora) ? "1" : "0"))
    .join("");
}

function textoPresenciaAdmin(g) {
  if (vistoEnLinea(presencias[g.id])) return "";
  return g.entro ? " · sin conexión" : " · no ha entrado";
}

function cargarAjustes() {
  if (ajustesCargados || !ronda) return;
  const p = (ronda && ronda.porcentajes) || (ajustes && ajustes.porcentajes) || AJUSTES_POR_DEFECTO.porcentajes;
  const precio = Number((ronda && ronda.precioTabla) || (ajustes && ajustes.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla);
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set("precioTabla", precio);
  ORDEN_MODOS.forEach((id) => set("pct" + id.charAt(0).toUpperCase() + id.slice(1), p[id] != null ? p[id] : 0));
  set("pctAbsoluto", p.absoluto != null ? p.absoluto : 0);
  ajustesCargados = true;
}

function quizasIniciar() {
  if (verificando || !store || !ronda || !estado) return;
  if (estado.fase !== FASES.ESPERA && estado.fase !== FASES.PREPARACION) return;
  const a = apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
  if (apuestaActiva(a)) return;
  verificando = true;
  verificarInicio(store, { gente, ronda })
    .catch(() => {})
    .finally(() => { verificando = false; });
}

function avisoControl(texto, tipo = "") {
  const el = $("#controlAviso");
  if (!el) return;
  el.textContent = texto;
  el.dataset.tipo = tipo;
  clearTimeout(avisoControl._t);
  if (texto) avisoControl._t = setTimeout(() => { el.textContent = ""; }, 7000);
}

function adminActual() {
  const id = estado && estado.adminId;
  return id && gente[id] ? { id, ...gente[id] } : null;
}

function quizasAsegurarAdmin() {
  if (asegurandoAdmin || !store || !listo || !estado) return;
  if (adminActual()) return;
  const fredy = ordenarGente().find((g) => claveNombre(g.nombre) === "fredy");
  if (!fredy) return;
  asegurandoAdmin = true;
  store.getDoc(COL.gente, fredy.id)
    .then((doc) => {
      if (!doc || adminActual()) return null;
      return store.setEstado({ adminId: fredy.id, adminEn: Date.now() });
    })
    .catch(() => {})
    .finally(() => { asegurandoAdmin = false; });
}

function pintarAdmin() {
  const sel = $("#adminSelect");
  const actual = adminActual();
  const todos = ordenarGente();
  const fredy = todos.find((g) => claveNombre(g.nombre) === "fredy");

  if (sel) {
    const prev = sel.value;
    sel.innerHTML = todos.length
      ? todos.map((g) => `<option value="${esc(g.id)}">${esc(g.nombre || g.id)}${textoPresenciaAdmin(g)}</option>`).join("")
      : `<option value="">No hay invitados registrados</option>`;
    const elegido = prev && todos.some((g) => g.id === prev)
      ? prev
      : (actual
        ? actual.id
        : ((fredy && fredy.id) || (todos[0] && todos[0].id) || ""));
    sel.value = elegido;
    sel.disabled = !listo || !todos.length;
  }

  const nota = $("#adminActual");
  if (nota) {
    if (actual) {
      const enLinea = vistoEnLinea(presencias[actual.id]);
      nota.textContent = enLinea
        ? `Encargado: ${actual.nombre}.`
        : actual.entro
          ? `Encargado: ${actual.nombre} (sin conexión).`
          : `Encargado: ${actual.nombre} (todavía no ha entrado).`;
    } else {
      nota.textContent = "Sin encargado: elige uno para poder iniciar la ronda.";
    }
  }

  const asignar = $("#btnAsignarAdmin");
  if (asignar) {
    const elegido = sel ? sel.value : "";
    const cambio = !!(actual && elegido && elegido !== actual.id);
    asignar.textContent = cambio ? "Transferir encargado" : "Asignar encargado";
    asignar.disabled = !listo || !elegido || !gente[elegido] || !!(actual && elegido === actual.id);
  }

  const linkMando = document.querySelector('.links-base a[href="mando.html"]');
  if (linkMando) linkMando.textContent = actual ? `Mando (${actual.nombre})` : "Mando";
}

function pintarModo() {
  const sel = $("#modoCarta");
  const min = $("#segundosCarta");
  const actual = (ronda && ronda.modoCarta) || "manual";
  if (sel && document.activeElement !== sel) sel.value = actual;
  if (min && document.activeElement !== min) min.value = segundosDeCarta(ronda);

  const puede = listo && !!estado && !!ronda;
  if (sel) sel.disabled = !puede;
  if (min) min.disabled = !puede || !sel || sel.value !== "tiempo";
  const btn = $("#btnGuardarModoCarta");
  if (btn) btn.disabled = !puede;

  const nota = $("#notaModoCarta");
  if (nota) {
    const m = sel ? sel.value : actual;
    const segs = min ? Number(min.value) || SEGUNDOS_CARTA_POR_DEFECTO : SEGUNDOS_CARTA_POR_DEFECTO;
    const texto = m === "tiempo"
      ? `La tele saca la siguiente carta cada ${segs} segundos.`
      : "Manual: el encargado saca cada carta.";
    nota.textContent = estado && estado.fase === FASES.TERMINADA
      ? `${texto} Se guardará para la próxima partida.`
      : texto;
  }
}

function pintarVitrina() {
  const v = estado && estado.vitrina;
  const activa = !!(v && Array.isArray(v.orden) && Number(v.pos) >= 0);
  const pos = activa ? Number(v.pos) : -1;
  const total = activa ? v.orden.length : 0;
  const manual = !(ronda && ronda.modoCarta === "tiempo");
  const fase = (estado && estado.fase) || "";
  const permitida = !estado || fase === FASES.ESPERA || fase === FASES.PREPARACION || fase === FASES.TERMINADA;

  const btn = $("#btnVitrina");
  if (btn) {
    btn.disabled = !listo || (!activa && !permitida);
    btn.textContent = activa ? "Quitar cartas" : "Mostrar cartas";
    btn.classList.toggle("oro", !activa);
  }

  const ant = $("#btnVitrinaAnterior");
  const sig = $("#btnVitrinaSiguiente");
  if (ant) ant.disabled = !listo || !activa || !manual || pos <= 0;
  if (sig) sig.disabled = !listo || !activa || !manual || pos >= total - 1;

  const nota = $("#notaVitrina");
  if (!nota) return;
  if (!activa) {
    nota.textContent = permitida
      ? "Sin partida, la tele puede mostrar las cartas y decir la rima."
      : "La vitrina se apaga mientras hay una partida activa.";
    return;
  }
  const n = Number(v.orden[pos]);
  const segundos = segundosDeCarta(ronda);
  const modo = manual
    ? "Manual"
    : `Automático cada ${segundos} segundos`;
  nota.textContent = `Carta ${pos + 1} de ${total} (${String(n).padStart(2, "0")}) · ${modo}.`;
}

function pintarRimasVoz() {
  const selV = $("#rimasVersion");
  const selZ = $("#vozTele");
  const version = Number(ajustes && ajustes.rimasVersion) === 1 ? "1" : "2";
  const voz = ajustes && ajustes.voz === "masculina" ? "masculina" : "femenina";
  if (selV && document.activeElement !== selV) selV.value = version;
  if (selZ && document.activeElement !== selZ) selZ.value = voz;
  if (selV) selV.disabled = !listo;
  if (selZ) selZ.disabled = !listo;
  const btn = $("#btnGuardarRimasVoz");
  if (btn) btn.disabled = !listo;

  const nota = $("#notaRimasVoz");
  if (nota) {
    const v = selV ? selV.value : version;
    const z = selZ ? selZ.value : voz;
    nota.textContent = `La tele usa la versión ${v} con voz ${z === "masculina" ? "masculina" : "femenina"}.`;
  }
}

function pintarReverso() {
  const sel = $("#reversoCarta");
  const guardado = Number(ajustes && ajustes.reverso) || AJUSTES_POR_DEFECTO.reverso;
  if (sel) {
    if (!sel.dataset.listo) {
      sel.innerHTML = REVERSOS.map((r) => `<option value="${r.id}">${r.nombre}</option>`).join("");
      sel.dataset.listo = "1";
    }
    if (document.activeElement !== sel) sel.value = String(guardado);
    sel.disabled = !listo;
  }
  pintarPreviewReverso();
}

function pintarPreviewReverso() {
  const sel = $("#reversoCarta");
  const guardado = Number(ajustes && ajustes.reverso) || AJUSTES_POR_DEFECTO.reverso;
  const elegido = sel ? Number(sel.value) || guardado : guardado;
  const prev = $("#previewReverso");
  if (prev) prev.src = archivoReverso(elegido);
  const btn = $("#btnGuardarReverso");
  if (btn) btn.disabled = !listo;
  const nota = $("#notaReverso");
  if (nota) {
    nota.textContent = elegido === guardado
      ? `La tele y el mando usan el Reverso ${guardado}.`
      : `Se usará el Reverso ${elegido} al guardar.`;
  }
}

function pintarRanking() {
  const caja = $("#rankingPanel");
  if (!caja) return;
  const lista = rankingDe(gente, true);
  caja.innerHTML = lista.length
    ? lista.map((g, i) => `<div class="ranking-fila"><span>${i + 1}</span><b>${esc(g.nombre)}</b><span>${fmtNum(g.premios)} SC</span><small>${fmtNum(g.saldo)} SC</small></div>`).join("")
    : `<p class="micro">Todavía no hay ganadores.</p>`;
}

async function toggleRanking() {
  try {
    await store.setEstado({
      mostrarRanking: !(estado && estado.mostrarRanking),
      rankingActualizado: Date.now()
    });
  } catch (e) {
    avisoControl(e.message || "No se pudo mostrar el ranking.", "error");
  }
}

async function pedirAjuste() {
  const opciones = listaGente(gente).map((g) => ({
    id: g.id,
    nombre: g.nombre,
    detalle: `${fmtNum(Number(g.saldo) || 0)} SC · ${textoPresencia(g, presencias[g.id])}${g.fuera ? " · fuera" : ""}`
  }));
  if (!opciones.length) {
    avisoControl("Todavía no hay invitados para ajustar.", "error");
    return;
  }
  const elegido = await elegirJugador({
    titulo: "Ajustar SnowCoins",
    texto: "Elige al jugador y escribe cuántos SnowCoins sumar o restar.",
    opciones,
    conMonto: true,
    textoConfirmar: "Ajustar"
  });
  if (!elegido) return;
  const g = gente[elegido.id];
  try {
    const r = await ajustarSaldo(store, { guestId: elegido.id, delta: elegido.monto });
    avisoControl(`Saldo de ${g ? g.nombre : "el jugador"}: ${fmtNum(r.saldo)} SC.`, "ok");
  } catch (e) {
    avisoControl(e.message || "No se pudo ajustar.", "error");
  }
}

async function pedirSacar() {
  const opciones = listaGente(gente, { soloDentro: true }).map((g) => ({
    id: g.id,
    nombre: g.nombre,
    detalle: `${fmtNum(Number(g.saldo) || 0)} SC`
  }));
  if (!opciones.length) {
    avisoControl("No hay jugadores dentro de la ronda para sacar.", "error");
    return;
  }
  const elegido = await elegirJugador({
    titulo: "Sacar jugador",
    texto: "Elige a quién sacar de la ronda. No se le devuelve el dinero de sus tablas.",
    opciones,
    peligro: true,
    textoConfirmar: "Sacar jugador"
  });
  if (!elegido) return;
  const g = gente[elegido.id];
  try {
    await sacarJugador(store, { guestId: elegido.id });
    avisoControl(`${g ? g.nombre : "El jugador"} quedó fuera de la ronda.`, "ok");
  } catch (e) {
    avisoControl(e.message || "No se pudo sacar.", "error");
  }
}

async function confTerminarRonda() {
  if (!ronda) return;
  if (!confirm(`¿Terminar la ronda? Se devolverán ${fmtNum(ronda.pozo)} SC en proporción a lo que puso cada quien.`)) return;
  try {
    const r = await terminarRonda(store);
    const total = (r.pagos || []).reduce((s, p) => s + p.monto, 0);
    avisoControl(`Ronda terminada. Devueltos ${fmtNum(total)} SC.`, "ok");
  } catch (e) {
    avisoControl(e.message || "No se pudo terminar.", "error");
  }
}

async function confTerminarJuego() {
  if (!confirm("¿Terminar el juego? Se muestra el ranking por premios ganados.")) return;
  try {
    await terminarJuego(store);
    avisoControl("Juego terminado. Revisa el ranking.", "ok");
    const caja = $("#rankingPanel");
    if (caja) {
      caja.hidden = false;
      pintarRanking();
    }
  } catch (e) {
    avisoControl(e.message || "No se pudo terminar.", "error");
  }
}

async function confNuevaRonda() {
  if (!confirm("¿Empezar la siguiente ronda? Se conservan saldos, premios y las tablas guardadas.")) return;
  try {
    const r = await nuevaRonda(store);
    avisoControl(`Ronda ${r.ronda} lista.`, "ok");
  } catch (e) {
    avisoControl(e.message || "No se pudo iniciar.", "error");
  }
}

async function confComenzar() {
  if (!confirm("¿Comenzar un juego nuevo? Se borran tablas, apuestas y premios.")) return;
  if (!confirm("Se devuelve el saldo de todos a 1000. ¿Seguro?")) return;
  try {
    await comenzarJuego(store);
    avisoControl("Juego nuevo listo.", "ok");
  } catch (e) {
    avisoControl(e.message || "No se pudo reiniciar.", "error");
  }
}

function pintar() {
  const todos = ordenarGente();
  const ahora = Date.now();
  const estaEnLinea = (g) => vistoEnLinea(presencias[g.id], ahora);
  const dentro = todos.filter(estaEnLinea).length;
  const faltan = todos.length - dentro;
  presenciaFirma = firmaEnLinea(ahora);
  const resumen = resumenListos(gente, rondaN());
  const pozo = Number(ronda && ronda.pozo) || 0;

  $$("[data-total]").forEach((el) => { el.textContent = todos.length; });
  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = faltan; });
  $$("[data-pozo]").forEach((el) => { el.textContent = fmtNum(pozo) + " SC"; });
  $$("[data-listos]").forEach((el) => { el.textContent = `${resumen.listosN}/${resumen.conTabla.length}`; });
  $$("[data-fuera-n]").forEach((el) => { el.textContent = resumen.fuera.length; });

  const bet = $("#betPanel");
  if (bet) {
    const a = apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
    bet.textContent = textoApuesta(a, gente) || "Sin apuesta.";
  }

  const aConfPanel = apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
  const encargadoConf = adminActual();
  const faseConfPanel = (estado && estado.fase) || "";
  const enPrepConfPanel = faseConfPanel === FASES.ESPERA || faseConfPanel === FASES.PREPARACION;
  const apuestaDisponiblePanel = enPrepConfPanel && !(ronda && ronda.terminada) && !apuestaActiva(aConfPanel) &&
    (!aConfPanel || (aConfPanel.estado === APUESTA.CANCELADA && aConfPanel.motivoCierre === "preparacion"));
  const confApuestaPanel = estadoConfirmacionApuesta(ronda, gente, rondaN(), estado && estado.adminId);
  const pendientesPanel = pendientesDeEntrada(gente, rondaN());
  const elegiblesPanel = elegiblesApuesta(gente, rondaN());
  const btnConfPanel = $("#btnPanelConfirmarApuesta");
  const notaConfPanel = $("#notaConfirmarApuestaPanel");
  const mostrarConfPanel = !!(listo && apuestaDisponiblePanel);
  if (btnConfPanel) {
    btnConfPanel.hidden = !mostrarConfPanel;
    btnConfPanel.disabled = !mostrarConfPanel || !encargadoConf || confApuestaPanel.ok || elegiblesPanel.length < 2;
    btnConfPanel.textContent = confApuestaPanel.ok ? "Ya están todos confirmados" : "Confirmar que ya están todos";
    btnConfPanel.classList.toggle("oro", !confApuestaPanel.ok);
  }
  if (notaConfPanel) {
    notaConfPanel.hidden = !mostrarConfPanel;
    if (mostrarConfPanel) {
      const nombresConfPanel = (ids) => ids.map((id) => (gente[id] && gente[id].nombre) || "Alguien").join(", ");
      const pendientesNombresPanel = pendientesPanel.map((g) => g.nombre).filter(Boolean);
      let textoConfPanel = "";
      if (!encargadoConf) {
        textoConfPanel = "Asigna un encargado para habilitar la apuesta.";
      } else if (confApuestaPanel.ok) {
        textoConfPanel = "Apuesta habilitada para los jugadores. Si entra alguien nuevo, se pedirá confirmar otra vez.";
      } else if (elegiblesPanel.length < 2) {
        textoConfPanel = "Se necesitan al menos dos jugadores con tabla para habilitar la apuesta.";
      } else if (confApuestaPanel.motivo === "nuevos") {
        textoConfPanel = `Llegó alguien nuevo (${nombresConfPanel(confApuestaPanel.nuevos)}). Confirma otra vez que ya están todos.`;
      } else {
        textoConfPanel = "Confirma cuando ya hayan entrado y comprado tabla todos los que van a jugar.";
      }
      if (pendientesNombresPanel.length) {
        textoConfPanel += ` Aún no entran o no tienen tabla: ${pendientesNombresPanel.join(", ")}.`;
      }
      notaConfPanel.textContent = textoConfPanel;
    }
  }

  const nota = $("#notaQRPanel");
  if (nota) {
    nota.textContent = estado && estado.qrVisible
      ? "El QR está visible en la tele."
      : "El QR está oculto.";
  }

  const lista = $("#listaInvitados");
  if (lista) {
    const encargadoId = estado && estado.adminId;
    lista.innerHTML = todos.length
      ? todos.map((g) => {
        const enLinea = estaEnLinea(g);
        const presencia = textoPresencia(g, presencias[g.id], ahora);
        const marca = g.fuera ? " · Fuera" : g.listo ? " · Listo" : "";
        const esEncargado = g.id === encargadoId;
        return `
        <li class="gente-item">
          <div class="gente-datos">
            <b>${esc(g.nombre)}</b>
            <small>${fmtNum(g.saldo)} SC · <span class="presencia ${enLinea ? "on" : "off"}">${presencia}</span>${marca}${esEncargado ? " · Encargado" : ""}</small>
          </div>
          <button class="btn peligro btn-chico" type="button" data-quitar="${esc(g.id)}">Quitar</button>
        </li>`;
      }).join("")
      : `<li class="vacio">Todavía no hay invitados. Agrega el primero.</li>`;
  }

  const vaciar = $("#btnVaciar");
  if (vaciar) vaciar.disabled = !todos.length || !listo;

  const form = $("#formInvitado");
  if (form) {
    form.querySelectorAll("input, button").forEach((el) => { el.disabled = !listo; });
  }

  cargarAjustes();
  const enPrep = !estado || estado.fase === FASES.ESPERA || estado.fase === FASES.PREPARACION;
  const habilitado = listo && ajustesCargados && enPrep;
  ["precioTabla", "pctLinea", "pctEsquina", "pctTache", "pctMarco", "pctAbsoluto"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.disabled = !habilitado;
  });
  ["btnGuardarPrecio", "btnGuardarPct"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.disabled = !habilitado;
  });

  const a = apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
  const preparando = a && a.estado === APUESTA.PREPARANDO;
  const pendiente = a && a.estado === APUESTA.PENDIENTE;
  const activa = apuestaActiva(a);
  const btnCerrar = $("#btnPanelCerrarApuesta");
  if (btnCerrar) {
    btnCerrar.disabled = !listo || !activa;
    btnCerrar.textContent = preparando ? "Cancelar preparación" : "Cerrar apuesta";
  }
  const btnPasar = $("#btnPanelPasarTurno");
  if (btnPasar) {
    btnPasar.disabled = !listo || !(pendiente && a && a.turno);
    btnPasar.textContent = pendiente && a && a.turno
      ? `Pasar turno de ${(gente[a.turno] && gente[a.turno].nombre) || "jugador"}`
      : "Pasar turno";
  }
  const encargadoOk = !!adminActual();
  const modosOk = modosListos(ronda);
  const btnForzar = $("#btnPanelForzarInicio");
  if (btnForzar) {
    btnForzar.disabled = !enPrep || activa || !resumen.conTabla.length || !encargadoOk || !modosOk;
    btnForzar.title = !enPrep ? ""
      : !encargadoOk ? "Asigna un encargado para poder iniciar."
      : !modosOk ? "El encargado todavía no ha confirmado los modos."
      : !resumen.conTabla.length ? "Nadie tiene una tabla todavía."
      : "";
  }

  const terminada = !!(ronda && ronda.terminada) || (estado && estado.fase === FASES.TERMINADA);
  const juegoTerminado = !!(estado && estado.juegoTerminado);
  const anuncioAbierto = !!(ronda && ronda.anuncio && ronda.anuncio.abierto);
  const conJugadores = Object.values(gente || {}).some((g) => g.entro && !g.fuera);
  const btnAjustar = $("#btnAjustar");
  if (btnAjustar) btnAjustar.disabled = !listo || activa || !Object.keys(gente || {}).length;
  const btnSacar = $("#btnSacar");
  if (btnSacar) btnSacar.disabled = !listo || !conJugadores;
  const btnTR = $("#btnTerminarRonda");
  if (btnTR) btnTR.disabled = !listo || terminada || anuncioAbierto || activa;
  const btnTJ = $("#btnTerminarJuego");
  if (btnTJ) btnTJ.disabled = !listo || juegoTerminado;
  const btnNR = $("#btnNuevaRonda");
  if (btnNR) btnNR.disabled = !listo || !terminada || juegoTerminado;
  const btnCJ = $("#btnComenzarJuego");
  if (btnCJ) btnCJ.disabled = !listo;
  const faseActual = (estado && estado.fase) || FASES.ESPERA;
  const faseTranquila = faseActual === FASES.ESPERA || faseActual === FASES.PREPARACION || faseActual === FASES.TERMINADA;
  const btnLimpiar = $("#btnLimpiarMarcas");
  if (btnLimpiar) {
    btnLimpiar.disabled = !listo || !todos.length || !faseTranquila || activa || anuncioAbierto;
    btnLimpiar.title = activa || anuncioAbierto
      ? "No se puede usar con una apuesta en curso o un anuncio abierto."
      : !faseTranquila
        ? "No se puede usar durante la cuenta regresiva ni la partida."
        : "";
  }
  const btnRank = $("#btnRanking");
  if (btnRank) {
    btnRank.disabled = !listo;
    btnRank.textContent = estado && estado.mostrarRanking ? "Ocultar ranking" : "Ranking";
  }
  const cajaRank = $("#rankingPanel");
  if (cajaRank) {
    cajaRank.hidden = !(estado && estado.mostrarRanking);
    if (!cajaRank.hidden) pintarRanking();
  }

  const cajaModos = $("#modosPanel");
  if (cajaModos) {
    const fase = (estado && estado.fase) || "";
    const enc = adminActual();
    const encLinea = !!enc && vistoEnLinea(presencias[enc.id], ahora);
    const pendiente = !enc
      ? "Sin encargado: asigna uno para que elija los modos de la ronda."
      : encLinea
        ? `${enc.nombre} elegirá los modos de esta ronda en su celular antes de la cuenta regresiva.`
        : enc.entro
          ? `${enc.nombre} no está en línea; cuando vuelva a conectarse elegirá los modos de la ronda.`
          : `${enc.nombre} todavía no ha entrado; cuando entre elegirá los modos de la ronda.`;
    cajaModos.innerHTML = resumenModosHtml(ronda, { fase, pendiente });
  }

  pintarAdmin();
  quizasAsegurarAdmin();
  pintarModo();
  pintarVitrina();
  pintarRimasVoz();
  pintarReverso();
  quizasIniciar();
}

async function agregar(nombre) {
  const limpio = String(nombre || "").trim().replace(/\s+/g, " ");
  if (limpio.length < 2) {
    avisoPanel("Escribe un nombre de al menos 2 letras.", "error");
    return;
  }
  const id = claveNombre(limpio);
  if (gente && gente[id]) {
    avisoPanel("Ese nombre ya está registrado.", "error");
    return;
  }
  const adminAntes = adminActual();
  const totalAntes = Object.keys(gente || {}).length;
  const esFredyNuevo = claveNombre(limpio) === "fredy";
  const seraEncargado = !adminAntes && (esFredyNuevo || totalAntes === 0);
  try {
    await store.setGente(id, {
      nombre: limpio,
      saldo: Number((ajustes && ajustes.saldoInicial) || 1000),
      premios: 0,
      entro: false,
      creado: Date.now()
    });
    if (seraEncargado) {
      await store.setEstado({ adminId: id, adminEn: Date.now() });
    }
    const input = $("#nombreInvitado");
    if (input) {
      input.value = "";
      input.focus();
    }
    avisoPanel(seraEncargado
      ? `Invitado agregado. ${limpio} es el encargado.`
      : "Invitado agregado.", "ok");
  } catch (e) {
    avisoPanel("No se pudo agregar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function quitar(id, nombre) {
  if (!confirm(`¿Quitar a ${nombre} de la lista?`)) return;
  const eraEncargado = !!(estado && estado.adminId === id);
  try {
    if (eraEncargado) {
      const batch = store.db.batch();
      batch.set(store.db.collection(COL.estado).doc("principal"), { adminId: null, adminEn: Date.now() }, { merge: true });
      batch.delete(store.db.collection(COL.gente).doc(id));
      batch.delete(store.db.collection(COL.eventos).doc("presencia_" + id));
      await batch.commit();
    } else {
      await store.borrarDoc(COL.gente, id);
      await store.borrarDoc(COL.eventos, "presencia_" + id).catch(() => {});
    }
    if (eraEncargado) {
      const fredyQueda = ordenarGente().some((g) => g.id !== id && claveNombre(g.nombre) === "fredy");
      avisoPanel(fredyQueda
        ? "Invitado quitado. Fredy queda como encargado."
        : "Invitado quitado. Asigna un nuevo encargado.", "ok");
    } else {
      avisoPanel("Invitado quitado.", "ok");
    }
  } catch (e) {
    avisoPanel("No se pudo quitar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function vaciar() {
  const total = Object.keys(gente || {}).length;
  if (!total) return;
  if (!confirm(`¿Borrar a los ${total} invitados de la lista?`)) return;
  try {
    const batch = store.db.batch();
    batch.set(store.db.collection(COL.estado).doc("principal"), { adminId: null, adminEn: Date.now() }, { merge: true });
    Object.keys(gente).forEach((id) => {
      batch.delete(store.db.collection(COL.gente).doc(id));
      batch.delete(store.db.collection(COL.eventos).doc("presencia_" + id));
    });
    await batch.commit();
    avisoPanel("Lista vaciada. Agrega invitados para nombrar al encargado.", "ok");
  } catch (e) {
    avisoPanel("No se pudo vaciar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function limpiarMarcas() {
  const total = Object.keys(gente || {}).length;
  if (!total) return;
  const quienes = total === 1 ? "el invitado" : `los ${total} invitados`;
  if (!confirm(`¿Limpiar las marcas de ${quienes}? Se quitan «ya entró», «listo» y «fuera»; se conservan saldos, premios y tablas.`)) return;
  try {
    const borrar = firebase.firestore.FieldValue.delete();
    const batch = store.db.batch();
    Object.keys(gente).forEach((id) => {
      batch.set(store.db.collection(COL.gente).doc(id), {
        entro: false,
        listo: false,
        fuera: false,
        motivoFuera: borrar,
        listoEn: borrar,
        fueraEn: borrar,
        entradoEn: borrar
      }, { merge: true });
    });
    batch.set(store.db.collection(COL.ronda).doc("principal"), { apuestaConfirmada: borrar }, { merge: true });
    await batch.commit();
    avisoPanel("Marcas limpiadas. Los que sigan con la app abierta volverán a aparecer en línea.", "ok");
  } catch (e) {
    avisoPanel("No se pudieron limpiar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function guardarPrecio() {
  const precio = Number($("#precioTabla").value);
  if (!Number.isFinite(precio) || precio < 0) {
    avisoAjustes("Escribe un precio válido.", "error");
    return;
  }
  try {
    await store.setAjustes({ precioTabla: precio });
    await store.setRonda({ precioTabla: precio });
    avisoAjustes("Precio guardado.", "ok");
  } catch (e) {
    avisoAjustes("No se pudo guardar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function guardarPct() {
  const pct = {
    linea: Number($("#pctLinea").value) || 0,
    esquina: Number($("#pctEsquina").value) || 0,
    tache: Number($("#pctTache").value) || 0,
    marco: Number($("#pctMarco").value) || 0,
    absoluto: Number($("#pctAbsoluto").value) || 0
  };
  const v = validarPorcentajes(pct);
  if (!v.ok) {
    avisoAjustes(`La suma debe ser 100 % y cada modo menor que la Llena. Ahora suma ${v.suma} %.`, "error");
    return;
  }
  try {
    await store.setAjustes({ porcentajes: pct });
    await store.setRonda({ porcentajes: pct });
    avisoAjustes("Porcentajes guardados.", "ok");
  } catch (e) {
    avisoAjustes("No se pudo guardar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function asignarAdmin() {
  const sel = $("#adminSelect");
  const id = sel && sel.value;
  if (!id || !gente[id]) {
    avisoPanel("Elige un invitado registrado.", "error");
    return;
  }
  const antes = adminActual();
  const nombre = gente[id].nombre || "el invitado";
  try {
    await store.setEstado({ adminId: id, adminEn: Date.now() });
    avisoPanel(antes && antes.id !== id
      ? `Encargado transferido a ${nombre}.`
      : `Encargado asignado: ${nombre}.`, "ok");
  } catch (e) {
    avisoPanel("No se pudo asignar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function guardarModoPanel() {
  const modo = $("#modoCarta").value;
  const segundos = Number($("#segundosCarta").value);
  try {
    const r = await guardarModoCarta(store, { modo, segundos });
    avisoAjustes(modo === "tiempo"
      ? `Cartas cada ${r.segundos} segundos.`
      : "Paso manual activado.", "ok");
  } catch (e) {
    avisoAjustes(e.message || "No se pudo guardar el paso de cartas.", "error");
  }
}

async function alternarVitrina() {
  if (cambiandoVitrina) return;
  cambiandoVitrina = true;
  const v = estado && estado.vitrina;
  const activa = !!(v && Array.isArray(v.orden) && Number(v.pos) >= 0);
  try {
    if (activa) {
      await cerrarVitrina(store);
      avisoAjustes("La tele dejó de mostrar las cartas.", "ok");
    } else {
      await iniciarVitrina(store);
      avisoAjustes("La tele muestra las cartas. Activa el sonido para oír la rima.", "ok");
    }
  } catch (e) {
    avisoAjustes(e.message || "No se pudo cambiar la vitrina.", "error");
  } finally {
    cambiandoVitrina = false;
  }
}

async function moverVitrinaPanel(paso) {
  try {
    await moverVitrina(store, paso);
  } catch (e) {
    avisoAjustes(e.message || "No se pudo mover la carta.", "error");
  }
}

async function guardarRimasVoz() {
  const version = Number($("#rimasVersion").value);
  const voz = $("#vozTele").value;
  if (version !== 1 && version !== 2) {
    avisoAjustes("Elige una versión de rimas.", "error");
    return;
  }
  if (voz !== "femenina" && voz !== "masculina") {
    avisoAjustes("Elige una voz para la tele.", "error");
    return;
  }
  try {
    await store.setAjustes({ rimasVersion: version, voz });
    avisoAjustes(`La tele usará la versión ${version} con voz ${voz}.`, "ok");
  } catch (e) {
    avisoAjustes(e.message || "No se pudo guardar.", "error");
  }
}

async function guardarReverso() {
  const id = Number($("#reversoCarta").value);
  if (!REVERSOS.some((r) => r.id === id)) {
    avisoAjustes("Elige un reverso.", "error");
    return;
  }
  try {
    await store.setAjustes({ reverso: id });
    avisoAjustes(`La tele y el mando usarán el Reverso ${id}.`, "ok");
  } catch (e) {
    avisoAjustes(e.message || "No se pudo guardar el reverso.", "error");
  }
}

async function cerrarApuesta() {
  const a = apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
  const preparando = a && a.estado === APUESTA.PREPARANDO;
  const texto = preparando
    ? "¿Cancelar la apuesta que se está preparando?"
    : "¿Cerrar la apuesta? Los que no hayan respondido quedarán fuera de la ronda.";
  if (!confirm(texto)) return;
  try {
    await cerrarApuestaForzada(store);
  } catch (e) {
    avisoAjustes("No se pudo cerrar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function pasarTurno() {
  const a = apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
  const nombre = a && a.turno && gente[a.turno] ? gente[a.turno].nombre : "el jugador";
  if (!confirm(`¿Pasar el turno de ${nombre}? Quedará fuera de la ronda.`)) return;
  try {
    await pasarTurnoApuesta(store);
  } catch (e) {
    avisoAjustes("No se pudo pasar el turno: " + (e.message || "revisa la conexión."), "error");
  }
}

async function confirmarApuestaPanel() {
  if (!store || !estado || !estado.adminId || !gente[estado.adminId]) {
    avisoControl("Asigna un encargado para habilitar la apuesta.", "error");
    return;
  }
  try {
    await confirmarApuesta(store, {
      guestId: estado.adminId,
      ids: elegiblesApuesta(gente, rondaN()),
      presentes: presentesEnRonda(gente)
    });
    avisoControl("Apuesta habilitada para los jugadores.", "ok");
  } catch (e) {
    avisoControl(e.message || "No se pudo confirmar.", "error");
  }
}

async function forzar() {
  if (!confirm("¿Iniciar ahora? Los que no estén listos quedarán fuera de la ronda.")) return;
  try {
    await forzarInicio(store, { gente, ronda });
  } catch (e) {
    avisoAjustes("No se pudo iniciar: " + (e.message || "revisa la conexión."), "error");
  }
}

function enlazar() {
  const form = $("#formInvitado");
  if (form && !form.dataset.listo) {
    form.dataset.listo = "1";
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      agregar($("#nombreInvitado").value);
    });
  }

  const lista = $("#listaInvitados");
  if (lista && !lista.dataset.listo) {
    lista.dataset.listo = "1";
    lista.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quitar]");
      if (!btn) return;
      const g = gente[btn.dataset.quitar];
      if (g) quitar(btn.dataset.quitar, g.nombre);
    });
  }

  const vaciarBtn = $("#btnVaciar");
  if (vaciarBtn && !vaciarBtn.dataset.listo) {
    vaciarBtn.dataset.listo = "1";
    vaciarBtn.addEventListener("click", vaciar);
  }

  const limpiarBtn = $("#btnLimpiarMarcas");
  if (limpiarBtn && !limpiarBtn.dataset.listo) {
    limpiarBtn.dataset.listo = "1";
    limpiarBtn.addEventListener("click", limpiarMarcas);
  }

  const copiar = $("#btnCopiar");
  if (copiar && !copiar.dataset.listo) {
    copiar.dataset.listo = "1";
    copiar.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(urlEntrada());
        avisoPanel("Enlace copiado.", "ok");
      } catch {
        avisoPanel("Copia el enlace a mano: " + urlEntrada(), "error");
      }
    });
  }

  const guardarP = $("#btnGuardarPrecio");
  if (guardarP && !guardarP.dataset.listo) {
    guardarP.dataset.listo = "1";
    guardarP.addEventListener("click", guardarPrecio);
  }

  const guardarPctBtn = $("#btnGuardarPct");
  if (guardarPctBtn && !guardarPctBtn.dataset.listo) {
    guardarPctBtn.dataset.listo = "1";
    guardarPctBtn.addEventListener("click", guardarPct);
  }

  const asignar = $("#btnAsignarAdmin");
  if (asignar && !asignar.dataset.listo) {
    asignar.dataset.listo = "1";
    asignar.addEventListener("click", asignarAdmin);
  }

  const adminSel = $("#adminSelect");
  if (adminSel && !adminSel.dataset.listo) {
    adminSel.dataset.listo = "1";
    adminSel.addEventListener("change", pintarAdmin);
  }

  const modoSel = $("#modoCarta");
  if (modoSel && !modoSel.dataset.listo) {
    modoSel.dataset.listo = "1";
    modoSel.addEventListener("change", pintar);
  }

  const btnModo = $("#btnGuardarModoCarta");
  if (btnModo && !btnModo.dataset.listo) {
    btnModo.dataset.listo = "1";
    btnModo.addEventListener("click", guardarModoPanel);
  }

  const bv = $("#btnVitrina");
  if (bv && !bv.dataset.listo) {
    bv.dataset.listo = "1";
    bv.addEventListener("click", alternarVitrina);
  }
  const bva = $("#btnVitrinaAnterior");
  if (bva && !bva.dataset.listo) {
    bva.dataset.listo = "1";
    bva.addEventListener("click", () => moverVitrinaPanel(-1));
  }
  const bvs = $("#btnVitrinaSiguiente");
  if (bvs && !bvs.dataset.listo) {
    bvs.dataset.listo = "1";
    bvs.addEventListener("click", () => moverVitrinaPanel(1));
  }

  const selRev = $("#reversoCarta");
  if (selRev && !selRev.dataset.enlazado) {
    selRev.dataset.enlazado = "1";
    selRev.addEventListener("change", pintarPreviewReverso);
  }
  const btnRev = $("#btnGuardarReverso");
  if (btnRev && !btnRev.dataset.enlazado) {
    btnRev.dataset.enlazado = "1";
    btnRev.addEventListener("click", guardarReverso);
  }

  const rv = $("#btnGuardarRimasVoz");
  if (rv && !rv.dataset.listo) {
    rv.dataset.listo = "1";
    rv.addEventListener("click", guardarRimasVoz);
  }

  const cerrar = $("#btnPanelCerrarApuesta");
  if (cerrar && !cerrar.dataset.listo) {
    cerrar.dataset.listo = "1";
    cerrar.addEventListener("click", cerrarApuesta);
  }

  const pasar = $("#btnPanelPasarTurno");
  if (pasar && !pasar.dataset.listo) {
    pasar.dataset.listo = "1";
    pasar.addEventListener("click", pasarTurno);
  }

  const confirmarApuestaBtn = $("#btnPanelConfirmarApuesta");
  if (confirmarApuestaBtn && !confirmarApuestaBtn.dataset.listo) {
    confirmarApuestaBtn.dataset.listo = "1";
    confirmarApuestaBtn.addEventListener("click", confirmarApuestaPanel);
  }

  const forzarBtn = $("#btnPanelForzarInicio");
  if (forzarBtn && !forzarBtn.dataset.listo) {
    forzarBtn.dataset.listo = "1";
    forzarBtn.addEventListener("click", forzar);
  }

  const controles = [
    ["btnRanking", toggleRanking],
    ["btnAjustar", pedirAjuste],
    ["btnSacar", pedirSacar],
    ["btnTerminarRonda", confTerminarRonda],
    ["btnTerminarJuego", confTerminarJuego],
    ["btnNuevaRonda", confNuevaRonda],
    ["btnComenzarJuego", confComenzar]
  ];
  for (const [id, fn] of controles) {
    const b = document.getElementById(id);
    if (b && !b.dataset.listo) {
      b.dataset.listo = "1";
      b.addEventListener("click", fn);
    }
  }
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  ajustes = detalle.ajustes || AJUSTES_POR_DEFECTO;
  listo = true;
  const url = $("#urlEntrada");
  if (url) url.textContent = urlEntrada();
  enlazar();
  store.gente((g) => { gente = g || {}; pintar(); });
  store.estado((e) => { estado = e; pintar(); });
  store.ronda((r) => { ronda = r; pintar(); });
  store.apuestas((a) => { apuesta = a; pintar(); });
  store.ajustes((a) => { ajustes = a || AJUSTES_POR_DEFECTO; pintar(); });
  store.presencias((p) => {
    presencias = p || {};
    if (firmaEnLinea() !== presenciaFirma) pintar();
  });
  if (presenciaTimer) clearInterval(presenciaTimer);
  presenciaTimer = setInterval(() => {
    if (document.visibilityState === "hidden") return;
    if (firmaEnLinea() !== presenciaFirma) pintar();
  }, 30000);
  pintar();
});

cuandoLotError(() => {
  listo = false;
  pintar();
});

pintar();
