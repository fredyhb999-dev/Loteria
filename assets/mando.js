/* ============================================================
   Mando · Etapa 1
   Pestañas Juego y Control. Por ahora: mostrar el QR en la tele.
   ============================================================ */

let store = null;
let estado = null;
let gente = {};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function urlEntrada() {
  return new URL("index.html", location.href).href;
}

function fasePermiteQR() {
  const fase = (estado && estado.fase) || "espera";
  return fase === "espera" || fase === "preparacion";
}

function pintar() {
  const total = Object.keys(gente || {}).length;
  const dentro = Object.values(gente || {}).filter((g) => g.entro).length;
  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = Math.max(0, total - dentro); });

  const url = $("#urlMando");
  if (url) url.textContent = urlEntrada();

  const btn = $("#btnQR");
  const nota = $("#qrNota");
  if (!btn) return;

  const visible = !!(estado && estado.qrVisible);
  const permite = fasePermiteQR();

  btn.disabled = !permite;
  btn.textContent = visible ? "Quitar QR de la tele" : "Mostrar QR en la tele";
  btn.classList.toggle("oro", !visible);
  btn.classList.toggle("fantasma", visible);

  if (nota) {
    nota.textContent = !permite
      ? "El QR se desactiva cuando empieza la ronda."
      : visible
        ? "El QR está visible en la tele."
        : "El QR está oculto.";
  }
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
  const btn = $("#btnQR");
  if (btn) btn.addEventListener("click", alternarQR);
  store.estado((e) => { estado = e; pintar(); });
  store.gente((g) => { gente = g || {}; pintar(); });
  pintar();
});

cuandoLotError(() => {
  const btn = $("#btnQR");
  if (btn) btn.disabled = true;
});
