/* ============================================================
   Tele · Etapa 1
   Muestra el QR de entrada y quiénes ya entraron o faltan.
   ============================================================ */

let store = null;
let estado = null;
let gente = {};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function urlEntrada() {
  return new URL("index.html", location.href).href;
}

function qrSvg(texto) {
  try {
    if (typeof qrcode !== "function") return "";
    const q = qrcode(0, "M");
    q.addData(texto);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch (e) {
    return "";
  }
}

function fasePermiteQR() {
  const fase = (estado && estado.fase) || "espera";
  return fase === "espera" || fase === "preparacion";
}

function pintar() {
  const total = Object.keys(gente || {}).length;
  const dentro = Object.values(gente || {}).filter((g) => g.entro).length;
  const faltan = Math.max(0, total - dentro);
  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = faltan; });

  const panel = $("#qrPanel");
  if (!panel) return;

  const visible = !!(estado && estado.qrVisible) && fasePermiteQR();
  panel.hidden = !visible;
  if (!visible) {
    panel.innerHTML = "";
    return;
  }

  const todos = Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
  const entrados = todos.filter((g) => g.entro);
  const faltantes = todos.filter((g) => !g.entro);
  const svg = qrSvg(urlEntrada());

  const lista = (items, vacio) => items.length
    ? items.map((g) => `<li>${esc(g.nombre)}</li>`).join("")
    : `<li class="vacio">${vacio}</li>`;

  panel.innerHTML = `
    <div class="qr-caja">
      <p class="kicker">Entrada</p>
      <h2>Escanea para entrar</h2>
      <div class="qr">${svg || "<p class='micro'>No se pudo dibujar el QR.</p>"}</div>
      <p class="micro qr-url">${esc(urlEntrada())}</p>
    </div>
    <div class="qr-listas">
      <div>
        <h2>Ya entraron <span>${entrados.length}</span></h2>
        <ul class="lista-entrada">${lista(entrados, "Nadie todavía")}</ul>
      </div>
      <div>
        <h2>Faltan <span>${faltantes.length}</span></h2>
        <ul class="lista-entrada">${lista(faltantes, "Todos adentro")}</ul>
      </div>
    </div>`;
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  store.estado((e) => { estado = e; pintar(); });
  store.gente((g) => { gente = g || {}; pintar(); });
  pintar();
});

cuandoLotError(() => {
  const panel = $("#qrPanel");
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = "";
  }
});
