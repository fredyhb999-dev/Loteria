/* ============================================================
   Tele · Etapa 2
   QR, pozo, listos, apuesta y cuenta regresiva.
   ============================================================ */

let store = null;
let estado = null;
let gente = {};
let ronda = null;
let apuesta = null;
let cuentaTimer = null;
let RIMAS = {};
let ultimaCartaClave = "";
let rimaToken = 0;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

async function cargarRimas() {
  try {
    const r = await fetch("assets/rimas.json", { cache: "no-store" });
    RIMAS = await r.json();
  } catch (e) {
    RIMAS = {};
  }
}

function decirRima(n) {
  if (!("speechSynthesis" in window)) return;
  const r = RIMAS[String(n).padStart(2, "0")];
  if (!r || !String(r.rima || "").trim()) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(r.rima);
    u.lang = "es-MX";
    u.rate = 0.95;
    const voces = speechSynthesis.getVoices();
    const v = voces.find((x) => /es[-_]MX/i.test(x.lang)) || voces.find((x) => /^es/i.test(x.lang));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) {}
}

function programarRima(n) {
  const token = ++rimaToken;
  setTimeout(() => {
    if (token === rimaToken) decirRima(n);
  }, 950);
}

function activarSonido() {
  try {
    const u = new SpeechSynthesisUtterance("Sonido activado.");
    u.lang = "es-MX";
    speechSynthesis.speak(u);
    const b = document.getElementById("btnSonido");
    if (b) {
      b.textContent = "Sonido activado";
      b.disabled = true;
    }
  } catch (e) {}
}

cargarRimas();
const btnSonido = document.getElementById("btnSonido");
if (btnSonido) btnSonido.addEventListener("click", activarSonido);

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
  const fase = (estado && estado.fase) || FASES.ESPERA;
  return fase === FASES.ESPERA || fase === FASES.PREPARACION;
}

function programarCuenta() {
  if (cuentaTimer) {
    clearInterval(cuentaTimer);
    cuentaTimer = null;
  }
  const panel = $("#cuentaPanel");
  if (!panel) return;
  if (!estado || estado.fase !== FASES.CUENTA) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const tick = () => {
    const num = $("#cuentaNum");
    if (!num) {
      clearInterval(cuentaTimer);
      cuentaTimer = null;
      return;
    }
    const restante = Math.max(0, Math.ceil(((Number(estado.cuentaHasta) || 0) - Date.now()) / 1000));
    num.textContent = restante;
    if (restante <= 0) {
      clearInterval(cuentaTimer);
      cuentaTimer = null;
      avanzarCuenta(store).catch(() => {});
    }
  };
  tick();
  cuentaTimer = setInterval(tick, 200);
}

function pintar() {
  const rn = Number(ronda && ronda.n) || 1;
  const total = Object.keys(gente || {}).length;
  const dentro = Object.values(gente || {}).filter((g) => g.entro).length;
  const faltan = Math.max(0, total - dentro);
  const resumen = resumenListos(gente, rn);
  const pozo = Number(ronda && ronda.pozo) || 0;

  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = faltan; });
  $$("[data-pozo]").forEach((el) => { el.textContent = fmtNum(pozo) + " SC"; });
  $$("[data-listos]").forEach((el) => { el.textContent = `${resumen.listosN}/${resumen.conTabla.length}`; });

  const fueraEl = $("[data-fuera]");
  if (fueraEl) {
    const nombres = resumen.fuera.map((g) => g.nombre);
    fueraEl.hidden = !nombres.length;
    fueraEl.textContent = nombres.length ? `Fuera de la ronda: ${nombres.join(", ")}.` : "";
  }

  const betEl = $("#betTele");
  if (betEl) {
    const a = apuesta && Number(apuesta.ronda) === rn ? apuesta : null;
    const texto = textoApuesta(a, gente);
    betEl.hidden = !texto;
    betEl.textContent = texto;
  }

  const panel = $("#qrPanel");
  if (panel) {
    const visible = !!(estado && estado.qrVisible) && fasePermiteQR();
    panel.hidden = !visible;
    if (!visible) {
      panel.innerHTML = "";
    } else {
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
  }

  const cartaViva = $("#cartaViva");
  if (cartaViva) {
    const baraja = ronda && Array.isArray(ronda.baraja) ? ronda.baraja : [];
    const vista = ronda ? Number(ronda.vista) : -1;
    const carta = vista >= 0 && vista < baraja.length ? baraja[vista] : null;
    const clave = carta != null ? `${vista}:${ronda.cartaEn || 0}:${carta}` : "";
    if (clave !== ultimaCartaClave) {
      ultimaCartaClave = clave;
      if (carta == null) {
        cartaViva.hidden = true;
        cartaViva.innerHTML = "";
      } else {
        cartaViva.hidden = false;
        cartaViva.innerHTML = `
          <div class="carta-3d entrando">
            <img src="${archivoCarta(carta)}" alt="">
          </div>`;
        programarRima(carta);
      }
    }
  }

  programarCuenta();
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  store.estado((e) => { estado = e; pintar(); });
  store.gente((g) => { gente = g || {}; pintar(); });
  store.ronda((r) => { ronda = r; pintar(); });
  store.apuestas((a) => { apuesta = a; pintar(); });
  pintar();
});

cuandoLotError(() => {
  const panel = $("#qrPanel");
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = "";
  }
  const cuenta = $("#cuentaPanel");
  if (cuenta) cuenta.hidden = true;
  const carta = $("#cartaViva");
  if (carta) {
    carta.hidden = true;
    carta.innerHTML = "";
  }
});
