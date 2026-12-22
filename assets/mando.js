/* ============================================================
   Mando · Etapa 2
   QR, pozo, listos, apuesta, cerrar apuesta e iniciar ronda.
   ============================================================ */

let store = null;
let estado = null;
let gente = {};
let presencias = {};
let presenciaFirma = "";
let presenciaTimer = null;
let ronda = null;
let apuesta = null;
let ajustes = AJUSTES_POR_DEFECTO;
let verificando = false;
let barajaAsegurada = false;
let genteListo = false;
let yo = localStorage.getItem("lot_yo") || null;
let cartaTimer = null;
let avanzandoCarta = false;
let cambiandoVitrina = false;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function rondaN() {
  return Number(ronda && ronda.n) || 1;
}

function firmaEnLinea(ahora = Date.now()) {
  return Object.keys(gente || {}).sort()
    .map((id) => (vistoEnLinea(presencias[id], ahora) ? "1" : "0"))
    .join("");
}

function faseDeVitrina() {
  const fase = (estado && estado.fase) || "";
  return fase === FASES.ESPERA || fase === FASES.PREPARACION || fase === FASES.TERMINADA;
}

function vitrinaDeMando() {
  const v = estado && estado.vitrina;
  if (!v || !Array.isArray(v.orden)) return null;
  const pos = Number(v.pos);
  if (pos < 0 || pos >= v.orden.length) return null;
  return v;
}

function soyAdmin() {
  if (!estado || !estado.adminId || !yo) return false;
  if (!genteListo) return false;
  if (!gente[estado.adminId]) return false;
  return estado.adminId === yo;
}

function nombreAdmin() {
  const adminId = estado && estado.adminId;
  return adminId && gente[adminId] ? gente[adminId].nombre : "";
}

function urlEntrada() {
  return new URL("index.html", location.href).href;
}

function apuestaDeRonda() {
  return apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
}

function quizasIniciar() {
  if (verificando || !store || !ronda || !estado || !soyAdmin()) return;
  if (estado.fase !== FASES.ESPERA && estado.fase !== FASES.PREPARACION) return;
  const a = apuestaDeRonda();
  if (apuestaActiva(a)) return;
  verificando = true;
  verificarInicio(store, { gente, ronda })
    .catch(() => {})
    .finally(() => { verificando = false; });
}

function asegurarBarajaSiToca() {
  if (barajaAsegurada || !store || !estado || estado.fase !== FASES.JUEGO || !soyAdmin()) return;
  if (ronda && Array.isArray(ronda.baraja) && ronda.baraja.length === 40) {
    barajaAsegurada = true;
    return;
  }
  asegurarBaraja(store)
    .then(() => { barajaAsegurada = true; })
    .catch(() => {});
}

async function siguiente() {
  if (ronda && ronda.anuncio && ronda.anuncio.abierto) return;
  const aviso = $("#mandoCartaAviso");
  if (aviso) aviso.textContent = "";
  try {
    if (faseDeVitrina() && vitrinaDeMando()) {
      await moverVitrina(store, 1);
      return;
    }
    await asegurarBaraja(store);
    await siguienteCarta(store);
  } catch (e) {
    if (aviso) aviso.textContent = "No se pudo: " + (e.message || "revisa la conexión.");
  }
}

async function anterior() {
  if (ronda && ronda.anuncio && ronda.anuncio.abierto) return;
  const aviso = $("#mandoCartaAviso");
  if (aviso) aviso.textContent = "";
  try {
    if (faseDeVitrina() && vitrinaDeMando()) {
      await moverVitrina(store, -1);
      return;
    }
    await anteriorCarta(store);
  } catch (e) {
    if (aviso) aviso.textContent = "No se pudo: " + (e.message || "revisa la conexión.");
  }
}

async function alternarVitrinaMando() {
  if (cambiandoVitrina) return;
  cambiandoVitrina = true;
  const aviso = $("#mandoCartaAviso");
  if (aviso) aviso.textContent = "";
  try {
    if (vitrinaDeMando()) await cerrarVitrina(store);
    else await iniciarVitrina(store);
  } catch (e) {
    if (aviso) aviso.textContent = "No se pudo: " + (e.message || "revisa la conexión.");
  } finally {
    cambiandoVitrina = false;
  }
}

async function barajear() {
  if (ronda && ronda.anuncio && ronda.anuncio.abierto) return;
  if (!confirm("¿Volver a barajear las 40 cartas?")) return;
  const aviso = $("#mandoCartaAviso");
  if (aviso) aviso.textContent = "";
  try {
    await volverABarajear(store);
  } catch (e) {
    if (aviso) aviso.textContent = "No se pudo: " + (e.message || "revisa la conexión.");
  }
}

async function quitarAnuncio() {
  const a = ronda && ronda.anuncio;
  const abierto = !!(a && a.abierto);
  const pagado = !!(a && !a.abierto && a.resultado && a.resultado.absoluto);
  if (!abierto && !pagado) return;
  const pregunta = abierto
    ? "¿Cerrar el reclamo y pagar a los ganadores?"
    : "¿Quitar el mensaje del ganador de la tele?";
  if (!confirm(pregunta)) return;
  const aviso = $("#mandoCartaAviso");
  if (aviso) aviso.textContent = "";
  try {
    if (abierto) await cerrarAnuncio(store);
    else await ocultarAnuncio(store);
  } catch (e) {
    if (aviso) aviso.textContent = (abierto ? "No se pudo cerrar: " : "No se pudo quitar: ") + (e.message || "revisa la conexión.");
  }
}

function avisoControlMando(texto, tipo = "") {
  const el = $("#mandoControlAviso");
  if (!el) return;
  el.textContent = texto;
  el.dataset.tipo = tipo;
  clearTimeout(avisoControlMando._t);
  if (texto) avisoControlMando._t = setTimeout(() => { el.textContent = ""; }, 7000);
}

function pintarRankingMando() {
  const caja = $("#rankingMando");
  if (!caja) return;
  const lista = rankingDe(gente, true);
  caja.innerHTML = lista.length
    ? lista.map((g, i) => `<div class="ranking-fila"><span>${i + 1}</span><b>${esc(g.nombre)}</b><span>${fmtNum(g.premios)} SC</span><small>${fmtNum(g.saldo)} SC</small></div>`).join("")
    : `<p class="micro">Todavía no hay ganadores.</p>`;
}

async function toggleRankingMando() {
  try {
    await store.setEstado({
      mostrarRanking: !(estado && estado.mostrarRanking),
      rankingActualizado: Date.now()
    });
  } catch (e) {
    avisoControlMando(e.message || "No se pudo mostrar el ranking.", "error");
  }
}

async function pedirAjusteMando() {
  const opciones = listaGente(gente).map((g) => ({
    id: g.id,
    nombre: g.nombre,
    detalle: `${fmtNum(Number(g.saldo) || 0)} SC · ${textoPresencia(g, presencias[g.id])}${g.fuera ? " · fuera" : ""}`
  }));
  if (!opciones.length) {
    avisoControlMando("Todavía no hay invitados para ajustar.", "error");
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
    avisoControlMando(`Saldo de ${g ? g.nombre : "el jugador"}: ${fmtNum(r.saldo)} SC.`, "ok");
  } catch (e) {
    avisoControlMando(e.message || "No se pudo ajustar.", "error");
  }
}

async function pedirSacarMando() {
  const opciones = listaGente(gente, { soloDentro: true }).map((g) => ({
    id: g.id,
    nombre: g.nombre,
    detalle: `${fmtNum(Number(g.saldo) || 0)} SC`
  }));
  if (!opciones.length) {
    avisoControlMando("No hay jugadores dentro de la ronda para sacar.", "error");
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
    avisoControlMando(`${g ? g.nombre : "El jugador"} quedó fuera de la ronda.`, "ok");
  } catch (e) {
    avisoControlMando(e.message || "No se pudo sacar.", "error");
  }
}

async function confTerminarRondaMando() {
  if (!ronda) return;
  if (!confirm(`¿Terminar la ronda? Se devolverán ${fmtNum(ronda.pozo)} SC en proporción a lo que puso cada quien.`)) return;
  try {
    const r = await terminarRonda(store);
    const total = (r.pagos || []).reduce((s, p) => s + p.monto, 0);
    avisoControlMando(`Ronda terminada. Devueltos ${fmtNum(total)} SC.`, "ok");
  } catch (e) {
    avisoControlMando(e.message || "No se pudo terminar.", "error");
  }
}

async function confTerminarJuegoMando() {
  if (!confirm("¿Terminar el juego? Se muestra el ranking por premios ganados.")) return;
  try {
    await terminarJuego(store);
    avisoControlMando("Juego terminado. Revisa el ranking.", "ok");
    const caja = $("#rankingMando");
    if (caja) {
      caja.hidden = false;
      pintarRankingMando();
    }
  } catch (e) {
    avisoControlMando(e.message || "No se pudo terminar.", "error");
  }
}

async function confNuevaRondaMando() {
  if (!confirm("¿Empezar la siguiente ronda? Se conservan saldos, premios y las tablas guardadas.")) return;
  try {
    const r = await nuevaRonda(store);
    avisoControlMando(`Ronda ${r.ronda} lista.`, "ok");
  } catch (e) {
    avisoControlMando(e.message || "No se pudo iniciar.", "error");
  }
}

async function confComenzarMando() {
  if (!confirm("¿Comenzar un juego nuevo? Se borran tablas, apuestas y premios.")) return;
  if (!confirm("Se devuelve el saldo de todos a 1000. ¿Seguro?")) return;
  try {
    await comenzarJuego(store);
    avisoControlMando("Juego nuevo listo.", "ok");
  } catch (e) {
    avisoControlMando(e.message || "No se pudo reiniciar.", "error");
  }
}

function pintar() {
  const ahora = Date.now();
  const total = Object.keys(gente || {}).length;
  const dentro = Object.keys(gente || {}).filter((id) => vistoEnLinea(presencias[id], ahora)).length;
  presenciaFirma = firmaEnLinea(ahora);
  const resumen = resumenListos(gente, rondaN());
  const pozo = Number(ronda && ronda.pozo) || 0;
  const adminOk = soyAdmin();
  const avisoAdmin = $("#mandoAdminAviso");
  if (avisoAdmin) {
    avisoAdmin.hidden = adminOk;
    const nombre = nombreAdmin();
    avisoAdmin.textContent = adminOk
      ? ""
      : nombre
        ? `La encargada o el encargado es ${nombre}. Solo su celular puede controlar el mando; el panel sirve de respaldo.`
        : "No hay encargado asignado. El organizador debe asignarlo en el panel.";
  }

  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = Math.max(0, total - dentro); });
  $$("[data-pozo]").forEach((el) => { el.textContent = fmtNum(pozo) + " SC"; });
  $$("[data-listos]").forEach((el) => { el.textContent = `${resumen.listosN}/${resumen.conTabla.length}`; });
  $$("[data-fuera-n]").forEach((el) => { el.textContent = resumen.fuera.length; });

  const bet = $("#betMando");
  if (bet) bet.textContent = textoApuesta(apuestaDeRonda(), gente) || "Sin apuesta.";

  const aConf = apuestaDeRonda();
  const faseConf = (estado && estado.fase) || "";
  const enPrepConf = faseConf === FASES.ESPERA || faseConf === FASES.PREPARACION;
  const apuestaDisponible = enPrepConf && !(ronda && ronda.terminada) && !apuestaActiva(aConf) &&
    (!aConf || (aConf.estado === APUESTA.CANCELADA && aConf.motivoCierre === "preparacion"));
  const confApuesta = estadoConfirmacionApuesta(ronda, gente, rondaN(), estado && estado.adminId);
  const pendientesConf = pendientesDeEntrada(gente, rondaN());
  const elegiblesConf = elegiblesApuesta(gente, rondaN());
  const btnConf = $("#btnConfirmarApuestaMando");
  const notaConf = $("#notaConfirmarApuestaMando");
  const mostrarConf = !!(adminOk && apuestaDisponible);
  if (btnConf) {
    btnConf.hidden = !mostrarConf;
    btnConf.disabled = !mostrarConf || confApuesta.ok || elegiblesConf.length < 2;
    btnConf.textContent = confApuesta.ok ? "Ya están todos confirmados" : "Confirmar que ya están todos";
    btnConf.classList.toggle("oro", !confApuesta.ok);
  }
  if (notaConf) {
    notaConf.hidden = !mostrarConf;
    if (mostrarConf) {
      const nombresConf = (ids) => ids.map((id) => (gente[id] && gente[id].nombre) || "Alguien").join(", ");
      const pendientesNombres = pendientesConf.map((g) => g.nombre).filter(Boolean);
      let textoConf = "";
      if (confApuesta.ok) {
        textoConf = "Apuesta habilitada para los jugadores. Si entra alguien nuevo, se pedirá confirmar otra vez.";
      } else if (elegiblesConf.length < 2) {
        textoConf = "Se necesitan al menos dos jugadores con tabla para habilitar la apuesta.";
      } else if (confApuesta.motivo === "nuevos") {
        textoConf = `Llegó alguien nuevo (${nombresConf(confApuesta.nuevos)}). Confirma otra vez que ya están todos.`;
      } else {
        textoConf = "Confirma cuando ya hayan entrado y comprado tabla todos los que van a jugar.";
      }
      if (pendientesNombres.length) {
        textoConf += ` Aún no entran o no tienen tabla: ${pendientesNombres.join(", ")}.`;
      }
      notaConf.textContent = textoConf;
    }
  }

  const cajaModos = $("#modosMando");
  if (cajaModos) {
    const fase = (estado && estado.fase) || "";
    cajaModos.innerHTML = resumenModosHtml(ronda, {
      fase,
      pendiente: "Los modos de esta ronda están por definirse."
    });
  }
  const notaModos = $("#notaModosMando");
  if (notaModos) {
    const faseM = (estado && estado.fase) || "";
    const enPrepM = faseM === FASES.ESPERA || faseM === FASES.PREPARACION;
    if (!ronda || !modosListos(ronda)) {
      notaModos.textContent = adminOk && enPrepM
        ? "Elige los modos en tu celular, en la pantalla de juego. Se pueden cambiar hasta que empiece la cuenta regresiva."
        : "Los modos los elige el encargado en su celular antes de la cuenta regresiva.";
    } else if (enPrepM && !(ronda && ronda.terminada)) {
      notaModos.textContent = "Ya quedaron elegidos. Se pueden cambiar en tu celular hasta que empiece la cuenta regresiva.";
    } else {
      notaModos.textContent = "Así se reparte el pozo original de esta ronda.";
    }
  }

  const url = $("#urlMando");
  if (url) url.textContent = urlEntrada();

  const btnQR = $("#btnQR");
  const nota = $("#qrNota");
  if (btnQR) {
    const visible = !!(estado && estado.qrVisible);
    btnQR.disabled = !store || !estado;
    btnQR.textContent = visible ? "Quitar QR de la tele" : "Mostrar QR en la tele";
    btnQR.classList.toggle("oro", !visible);
    btnQR.classList.toggle("fantasma", visible);
    if (nota) {
      nota.textContent = visible
        ? "El QR está visible en la tele."
        : "El QR está oculto. Puedes mostrarlo cuando quieras.";
    }
  }

  const a = apuestaDeRonda();
  const preparando = a && a.estado === APUESTA.PREPARANDO;
  const pendiente = a && a.estado === APUESTA.PENDIENTE;
  const activa = apuestaActiva(a);
  const enPrep = estado && (estado.fase === FASES.ESPERA || estado.fase === FASES.PREPARACION);
  const btnCerrar = $("#btnCerrarApuesta");
  if (btnCerrar) {
    btnCerrar.disabled = !activa;
    btnCerrar.textContent = preparando ? "Cancelar preparación" : "Cerrar apuesta";
  }
  const btnPasar = $("#btnPasarTurno");
  if (btnPasar) {
    btnPasar.disabled = !(pendiente && a && a.turno);
    btnPasar.textContent = pendiente && a && a.turno
      ? `Pasar turno de ${(gente[a.turno] && gente[a.turno].nombre) || "jugador"}`
      : "Pasar turno";
  }
  const adminIdValido = !!(estado && estado.adminId && gente[estado.adminId]);
  const btnForzar = $("#btnForzarInicio");
  if (btnForzar) {
    btnForzar.disabled = !enPrep || activa || !resumen.conTabla.length || !adminIdValido || !modosListos(ronda);
  }

  const terminada = !!(ronda && ronda.terminada) || (estado && estado.fase === FASES.TERMINADA);
  const juegoTerminado = !!(estado && estado.juegoTerminado);
  const anuncioAbierto = !!(ronda && ronda.anuncio && ronda.anuncio.abierto);
  const conJugadores = Object.values(gente || {}).some((g) => g.entro && !g.fuera);
  const setDis = (id, v) => {
    const b = document.getElementById(id);
    if (b) b.disabled = v;
  };
  setDis("btnMandoAjustar", !store || activa || !Object.keys(gente || {}).length);
  setDis("btnMandoSacar", !store || !conJugadores);
  setDis("btnMandoTerminarRonda", !store || terminada || anuncioAbierto || activa);
  setDis("btnMandoTerminarJuego", !store || juegoTerminado);
  setDis("btnMandoNuevaRonda", !store || !terminada || juegoTerminado);
  setDis("btnMandoComenzar", !store);
  const btnRank = $("#btnMandoRanking");
  if (btnRank) {
    btnRank.disabled = !store;
    btnRank.textContent = estado && estado.mostrarRanking ? "Ocultar ranking" : "Ranking";
  }
  const cajaRank = $("#rankingMando");
  if (cajaRank) {
    cajaRank.hidden = !(estado && estado.mostrarRanking);
    if (!cajaRank.hidden) pintarRankingMando();
  }

  const baraja = ronda && Array.isArray(ronda.baraja) ? ronda.baraja : [];
  const vista = ronda ? Number(ronda.vista) : -1;
  const indice = Number(ronda && ronda.indice) || 0;
  const enJuego = estado && estado.fase === FASES.JUEGO;
  const modoTiempo = !!(ronda && ronda.modoCarta === "tiempo");
  const vt = faseDeVitrina() ? vitrinaDeMando() : null;
  const carta = vt
    ? vt.orden[Number(vt.pos)]
    : (vista >= 0 && vista < baraja.length ? baraja[vista] : null);

  const titulo = $("#mandoCartaTitulo");
  if (titulo) {
    titulo.textContent = carta != null
      ? (vt ? `Carta ${Number(vt.pos) + 1} de ${vt.orden.length}` : `Carta ${vista + 1} de ${baraja.length}`)
      : "Sin carta";
  }
  const img = $("#mandoCartaImg");
  if (img) img.src = carta != null ? archivoCarta(carta) : archivoReverso(ajustes && ajustes.reverso);
  const info = $("#mandoCartaInfo");
  if (info) {
    info.textContent = vt
      ? `Vitrina · ${Number(vt.pos) + 1}/${vt.orden.length} cartas`
      : ronda
        ? `Ciclo ${Number(ronda.ciclo) || 1} · ${indice}/${baraja.length || 40} cartas`
        : "La baraja se prepara al empezar la ronda.";
  }
  const anuncio = ronda && ronda.anuncio;
  const abierto = !!(anuncio && anuncio.abierto);
  const pagado = !!(anuncio && !anuncio.abierto && !anuncio.oculto &&
    anuncio.resultado && anuncio.resultado.absoluto);
  const btnAnterior = $("#btnAnterior");
  if (btnAnterior) {
    btnAnterior.disabled = vt
      ? (modoTiempo || Number(vt.pos) <= 0)
      : (!enJuego || abierto || modoTiempo || vista <= 0);
  }
  const btnSiguiente = $("#btnSiguiente");
  if (btnSiguiente) {
    btnSiguiente.disabled = vt
      ? (modoTiempo || Number(vt.pos) >= vt.orden.length - 1)
      : (!enJuego || abierto || modoTiempo || (baraja.length > 0 && indice >= baraja.length && vista >= indice - 1));
  }
  const btnVitrina = $("#btnVitrina");
  if (btnVitrina) {
    const fase = (estado && estado.fase) || "";
    const permitida = fase === FASES.ESPERA || fase === FASES.PREPARACION || fase === FASES.TERMINADA;
    btnVitrina.disabled = !store || !estado || (!vt && !permitida);
    btnVitrina.textContent = vt ? "Quitar cartas" : "Mostrar cartas";
    btnVitrina.classList.toggle("oro", !vt);
  }
  const btnBarajear = $("#btnBarajear");
  if (btnBarajear) btnBarajear.disabled = !enJuego || abierto || !baraja.length || indice < baraja.length;
  const btnQuitar = $("#btnQuitarAnuncio");
  if (btnQuitar) btnQuitar.disabled = !abierto && !pagado;
  const pausada = !!(ronda && ronda.cartaPausada);
  const btnPausa = $("#btnPausarTiempo");
  const pausaInfo = $("#mandoPausaInfo");
  const pausaVisible = !!(enJuego && modoTiempo && !abierto && !(ronda && ronda.terminada));
  if (btnPausa) {
    btnPausa.hidden = !pausaVisible;
    btnPausa.disabled = !pausaVisible || !adminOk || !store;
    btnPausa.textContent = pausada ? "Reanudar tiempo" : "Pausar tiempo";
    btnPausa.classList.toggle("oro", pausada);
    btnPausa.setAttribute("aria-pressed", pausada ? "true" : "false");
  }
  if (pausaInfo) {
    pausaInfo.hidden = !(pausaVisible && pausada);
    pausaInfo.textContent = pausada ? "El tiempo entre cartas está en pausa." : "";
  }
  const reclamo = $("#mandoReclamo");
  if (reclamo) {
    if (abierto) {
      const res = resumenAnuncio(ronda);
      const n = res ? (res.ganadores || []).length : 0;
      reclamo.textContent = `Reclamo de Lotería en curso.${n ? " " + n + " mesa(s)." : ""} Quita el anuncio para pagar.`;
    } else if (pagado) {
      reclamo.textContent = "La Llena ya se pagó. Quita el mensaje para seguir.";
    } else {
      reclamo.textContent = "";
    }
  }

  const modoSel = $("#modoCartaMando");
  const minInput = $("#segundosCartaMando");
  const modoActual = (ronda && ronda.modoCarta) || "manual";
  if (modoSel && document.activeElement !== modoSel) modoSel.value = modoActual;
  if (minInput && document.activeElement !== minInput) minInput.value = segundosDeCarta(ronda);
  const puedeModo = !!store && !!estado && !!ronda && adminOk;
  if (modoSel) modoSel.disabled = !puedeModo;
  if (minInput) minInput.disabled = !puedeModo || !modoSel || modoSel.value !== "tiempo";
  const btnModo = $("#btnGuardarModoCartaMando");
  if (btnModo) btnModo.disabled = !puedeModo;
  const notaModo = $("#notaModoCartaMando");
  if (notaModo) {
    const m = modoSel ? modoSel.value : modoActual;
    const segs = minInput ? Number(minInput.value) || SEGUNDOS_CARTA_POR_DEFECTO : SEGUNDOS_CARTA_POR_DEFECTO;
    const texto = m === "tiempo"
      ? `La tele saca la siguiente carta cada ${segs} segundos.`
      : "Manual: el encargado saca cada carta.";
    notaModo.textContent = estado && estado.fase === FASES.TERMINADA
      ? `${texto} Se guardará para la próxima partida.`
      : texto;
  }

  if (!adminOk) {
    $$("#pestanaJuego button, #pestanaControl button").forEach((b) => { b.disabled = true; });
    if (modoSel) modoSel.disabled = true;
    if (minInput) minInput.disabled = true;
  }

  if (enJuego) asegurarBarajaSiToca();

  quizasIniciar();
}

async function alternarQR() {
  if (!store || !estado) return;
  const visible = !!(estado && estado.qrVisible);
  const btn = $("#btnQR");
  if (btn) btn.disabled = true;
  try {
    await store.setEstado({ qrVisible: !visible, qrActualizado: Date.now() });
  } catch (e) {
    const nota = $("#qrNota");
    if (nota) nota.textContent = "No se pudo cambiar el QR: " + (e.message || "revisa la conexión.");
  } finally {
    pintar();
  }
}

async function cerrarApuesta() {
  const a = apuestaDeRonda();
  const preparando = a && a.estado === APUESTA.PREPARANDO;
  const texto = preparando
    ? "¿Cancelar la apuesta que se está preparando?"
    : "¿Cerrar la apuesta? Los que no hayan respondido quedarán fuera de la ronda.";
  if (!confirm(texto)) return;
  try {
    await cerrarApuestaForzada(store);
  } catch (e) {
    const bet = $("#betMando");
    if (bet) bet.textContent = "No se pudo cerrar: " + (e.message || "revisa la conexión.");
  }
}

async function pasarTurno() {
  const a = apuestaDeRonda();
  const nombre = a && a.turno && gente[a.turno] ? gente[a.turno].nombre : "el jugador";
  if (!confirm(`¿Pasar el turno de ${nombre}? Quedará fuera de la ronda.`)) return;
  try {
    await pasarTurnoApuesta(store);
  } catch (e) {
    const bet = $("#betMando");
    if (bet) bet.textContent = "No se pudo pasar el turno: " + (e.message || "revisa la conexión.");
  }
}

async function forzar() {
  if (!confirm("¿Iniciar ahora? Los que no estén listos quedarán fuera de la ronda.")) return;
  try {
    await forzarInicio(store, { gente, ronda });
  } catch (e) {
    const bet = $("#betMando");
    if (bet) bet.textContent = "No se pudo iniciar: " + (e.message || "revisa la conexión.");
  }
}

async function guardarModoMando() {
  const modo = $("#modoCartaMando").value;
  const segundos = Number($("#segundosCartaMando").value);
  try {
    const r = await guardarModoCarta(store, { modo, segundos });
    avisoControlMando(modo === "tiempo"
      ? `Cartas cada ${r.segundos} segundos.`
      : "Paso manual activado.", "ok");
  } catch (e) {
    avisoControlMando(e.message || "No se pudo guardar el paso de cartas.", "error");
  }
}

async function alternarPausaTiempo() {
  if (!store || !ronda || !soyAdmin()) return;
  const aviso = $("#mandoCartaAviso");
  if (aviso) aviso.textContent = "";
  const pausar = !ronda.cartaPausada;
  try {
    await pausarCarta(store, { pausado: pausar });
    avisoControlMando(pausar ? "Tiempo en pausa." : "Tiempo reanudado.", "ok");
  } catch (e) {
    if (aviso) aviso.textContent = (pausar ? "No se pudo pausar: " : "No se pudo reanudar: ") + (e.message || "revisa la conexión.");
  }
}

async function confirmarApuestaMando() {
  if (!store || !estado || !ronda || !soyAdmin()) return;
  const nota = $("#notaConfirmarApuestaMando");
  try {
    await confirmarApuesta(store, {
      guestId: yo,
      ids: elegiblesApuesta(gente, rondaN()),
      presentes: presentesEnRonda(gente)
    });
    avisoControlMando("Apuesta habilitada para los jugadores.", "ok");
  } catch (e) {
    if (nota) nota.textContent = e.message || "No se pudo confirmar.";
    avisoControlMando(e.message || "No se pudo confirmar.", "error");
  }
}

function enlazarTabs() {
  $$("[data-pestana]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const p = tab.dataset.pestana;
      $$("[data-pestana]").forEach((t) => {
        const on = t === tab;
        t.classList.toggle("on", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      const juego = $("#pestanaJuego");
      const control = $("#pestanaControl");
      if (juego) juego.hidden = p !== "juego";
      if (control) control.hidden = p !== "control";
    });
  });
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  ajustes = detalle.ajustes || AJUSTES_POR_DEFECTO;
  enlazarTabs();
  const btnQR = $("#btnQR");
  if (btnQR) btnQR.addEventListener("click", alternarQR);
  const btnCerrar = $("#btnCerrarApuesta");
  if (btnCerrar) btnCerrar.addEventListener("click", cerrarApuesta);
  const btnPasar = $("#btnPasarTurno");
  if (btnPasar) btnPasar.addEventListener("click", pasarTurno);
  const btnForzar = $("#btnForzarInicio");
  if (btnForzar) btnForzar.addEventListener("click", forzar);
  const btnSiguiente = $("#btnSiguiente");
  if (btnSiguiente) btnSiguiente.addEventListener("click", siguiente);
  const btnAnterior = $("#btnAnterior");
  if (btnAnterior) btnAnterior.addEventListener("click", anterior);
  const btnBarajear = $("#btnBarajear");
  if (btnBarajear) btnBarajear.addEventListener("click", barajear);
  const btnQuitar = $("#btnQuitarAnuncio");
  if (btnQuitar) btnQuitar.addEventListener("click", quitarAnuncio);
  const btnPausa = $("#btnPausarTiempo");
  if (btnPausa) btnPausa.addEventListener("click", alternarPausaTiempo);
  const btnConfApuesta = $("#btnConfirmarApuestaMando");
  if (btnConfApuesta) btnConfApuesta.addEventListener("click", confirmarApuestaMando);
  const btnVitrina = $("#btnVitrina");
  if (btnVitrina) btnVitrina.addEventListener("click", alternarVitrinaMando);
  const btnModo = $("#btnGuardarModoCartaMando");
  if (btnModo) btnModo.addEventListener("click", guardarModoMando);
  const modoSel = $("#modoCartaMando");
  if (modoSel) modoSel.addEventListener("change", pintar);
  const controles = [
    ["btnMandoSacar", pedirSacarMando],
    ["btnMandoAjustar", pedirAjusteMando],
    ["btnMandoTerminarRonda", confTerminarRondaMando],
    ["btnMandoTerminarJuego", confTerminarJuegoMando],
    ["btnMandoNuevaRonda", confNuevaRondaMando],
    ["btnMandoComenzar", confComenzarMando],
    ["btnMandoRanking", toggleRankingMando]
  ];
  for (const [id, fn] of controles) {
    const b = document.getElementById(id);
    if (b && !b.dataset.listo) {
      b.dataset.listo = "1";
      b.addEventListener("click", fn);
    }
  }

  store.estado((e) => { estado = e; pintar(); });
  store.gente((g) => { gente = g || {}; genteListo = true; pintar(); });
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

  if (cartaTimer) clearInterval(cartaTimer);
  cartaTimer = setInterval(() => {
    if (!store || !ronda || !estado || !soyAdmin()) return;
    if (ronda.modoCarta !== "tiempo" || estado.fase !== FASES.JUEGO) return;
    if (ronda.anuncio && ronda.anuncio.abierto) return;
    if (ronda.cartaPausada) return;
    if (avanzandoCarta) return;
    const baraja = Array.isArray(ronda.baraja) ? ronda.baraja : [];
    const indice = Number(ronda.indice) || 0;
    const vista = ronda.vista != null ? Number(ronda.vista) : -1;
    if (vista >= 0 && indice >= baraja.length && vista >= indice - 1) return;
    const proxima = Number(ronda.proximaCartaEn) || 0;
    if (proxima && Date.now() < proxima) return;
    avanzandoCarta = true;
    avanzarPorTiempo(store).catch(() => {}).finally(() => { avanzandoCarta = false; });
  }, 1000);

  pintar();
});

cuandoLotError(() => {
  const btnQR = $("#btnQR");
  if (btnQR) btnQR.disabled = true;
  const btnCerrar = $("#btnCerrarApuesta");
  if (btnCerrar) btnCerrar.disabled = true;
  const btnPasar = $("#btnPasarTurno");
  if (btnPasar) btnPasar.disabled = true;
  const btnForzar = $("#btnForzarInicio");
  if (btnForzar) btnForzar.disabled = true;
  ["btnAnterior", "btnSiguiente", "btnBarajear", "btnQuitarAnuncio",
    "btnMandoSacar", "btnMandoAjustar", "btnMandoTerminarRonda", "btnMandoTerminarJuego",
    "btnMandoNuevaRonda", "btnMandoComenzar", "btnMandoRanking",
    "btnPausarTiempo", "btnConfirmarApuestaMando",
    "btnGuardarModoCartaMando", "modoCartaMando", "segundosCartaMando"].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.disabled = true;
  });
  if (cartaTimer) {
    clearInterval(cartaTimer);
    cartaTimer = null;
  }
  if (presenciaTimer) {
    clearInterval(presenciaTimer);
    presenciaTimer = null;
  }
});
