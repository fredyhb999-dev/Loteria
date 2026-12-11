/* ============================================================
   Mando · Etapa 2
   QR, pozo, listos, apuesta, cerrar apuesta e iniciar ronda.
   ============================================================ */

let store = null;
let estado = null;
let gente = {};
let ronda = null;
let apuesta = null;
let verificando = false;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function rondaN() {
  return Number(ronda && ronda.n) || 1;
}

function urlEntrada() {
  return new URL("index.html", location.href).href;
}

function fasePermiteQR() {
  const fase = (estado && estado.fase) || FASES.ESPERA;
  return fase === FASES.ESPERA || fase === FASES.PREPARACION;
}

function apuestaDeRonda() {
  return apuesta && Number(apuesta.ronda) === rondaN() ? apuesta : null;
}

function quizasIniciar() {
  if (verificando || !store || !ronda || !estado) return;
  if (estado.fase !== FASES.ESPERA && estado.fase !== FASES.PREPARACION) return;
  const a = apuestaDeRonda();
  if (a && a.estado === APUESTA.PENDIENTE) return;
  verificando = true;
  verificarInicio(store, { gente, ronda })
    .catch(() => {})
    .finally(() => { verificando = false; });
}

function pintar() {
  const total = Object.keys(gente || {}).length;
  const dentro = Object.values(gente || {}).filter((g) => g.entro).length;
  const resumen = resumenListos(gente, rondaN());
  const pozo = Number(ronda && ronda.pozo) || 0;

  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = Math.max(0, total - dentro); });
  $$("[data-pozo]").forEach((el) => { el.textContent = fmtNum(pozo) + " SC"; });
  $$("[data-listos]").forEach((el) => { el.textContent = `${resumen.listosN}/${resumen.conTabla.length}`; });
  $$("[data-fuera-n]").forEach((el) => { el.textContent = resumen.fuera.length; });

  const bet = $("#betMando");
  if (bet) bet.textContent = textoApuesta(apuestaDeRonda(), gente) || "Sin apuesta.";

  const url = $("#urlMando");
  if (url) url.textContent = urlEntrada();

  const btnQR = $("#btnQR");
  const nota = $("#qrNota");
  if (btnQR) {
    const visible = !!(estado && estado.qrVisible);
    const permite = fasePermiteQR();
    btnQR.disabled = !permite;
    btnQR.textContent = visible ? "Quitar QR de la tele" : "Mostrar QR en la tele";
    btnQR.classList.toggle("oro", !visible);
    btnQR.classList.toggle("fantasma", visible);
    if (nota) {
      nota.textContent = !permite
        ? "El QR se desactiva cuando empieza la ronda."
        : visible
          ? "El QR está visible en la tele."
          : "El QR está oculto.";
    }
  }

  const a = apuestaDeRonda();
  const pendiente = a && a.estado === APUESTA.PENDIENTE;
  const enPrep = estado && (estado.fase === FASES.ESPERA || estado.fase === FASES.PREPARACION);
  const btnCerrar = $("#btnCerrarApuesta");
  if (btnCerrar) btnCerrar.disabled = !pendiente;
  const btnForzar = $("#btnForzarInicio");
  if (btnForzar) btnForzar.disabled = !enPrep || !!pendiente || !resumen.conTabla.length;

  quizasIniciar();
}

async function alternarQR() {
  if (!store || !fasePermiteQR()) return;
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
  if (!confirm("¿Cerrar la apuesta? Los que no hayan respondido quedarán fuera de la ronda.")) return;
  try {
    await cerrarApuestaForzada(store);
  } catch (e) {
    const bet = $("#betMando");
    if (bet) bet.textContent = "No se pudo cerrar: " + (e.message || "revisa la conexión.");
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
  enlazarTabs();
  const btnQR = $("#btnQR");
  if (btnQR) btnQR.addEventListener("click", alternarQR);
  const btnCerrar = $("#btnCerrarApuesta");
  if (btnCerrar) btnCerrar.addEventListener("click", cerrarApuesta);
  const btnForzar = $("#btnForzarInicio");
  if (btnForzar) btnForzar.addEventListener("click", forzar);

  store.estado((e) => { estado = e; pintar(); });
  store.gente((g) => { gente = g || {}; pintar(); });
  store.ronda((r) => { ronda = r; pintar(); });
  store.apuestas((a) => { apuesta = a; pintar(); });
  pintar();
});

cuandoLotError(() => {
  const btnQR = $("#btnQR");
  if (btnQR) btnQR.disabled = true;
  const btnCerrar = $("#btnCerrarApuesta");
  if (btnCerrar) btnCerrar.disabled = true;
  const btnForzar = $("#btnForzarInicio");
  if (btnForzar) btnForzar.disabled = true;
});
