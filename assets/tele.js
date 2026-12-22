/* ============================================================
   Tele · Etapa 2
   QR, pozo, listos, apuesta y cuenta regresiva.
   ============================================================ */

let store = null;
let estado = null;
let gente = {};
let presencias = {};
let presenciaFirma = "";
let presenciaTimer = null;
let ronda = null;
let apuesta = null;
let cuentaTimer = null;
let cartaTimer = null;
let avanzandoCarta = false;
let vitrinaTimer = null;
let avanzandoVitrina = false;
let asegurandoBaraja = false;
let RIMAS = { 1: {}, 2: {} };
let rimasVersion = 2;
let vozPreferida = "femenina";
let reversoActual = 5;
let VOCES = [];
let ultimaCartaClave = "";
let rimaToken = 0;
let audioCtx = null;
let ultimoAnuncioId = "";
let fuegosRaf = 0;
let fuegosParticulas = [];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function firmaEnLinea(ahora = Date.now()) {
  return Object.keys(gente || {}).sort()
    .map((id) => (vistoEnLinea(presencias[id], ahora) ? "1" : "0"))
    .join("");
}

const VOCES_FEMENINAS = ["sabina", "helena", "laura", "dalia", "elvira", "esperanza", "carmen", "monica", "mónica", "paulina", "lupe", "sofia", "sofía", "lucia", "lucía", "camila", "marisol", "angelica", "angélica", "isabela", "ximena", "renata", "valeria", "google español"];
const VOCES_MASCULINAS = ["raul", "raúl", "jorge", "diego", "pablo", "carlos", "juan", "alvaro", "álvaro", "andres", "andrés", "luis", "miguel", "gerardo", "francisco", "javier", "manuel", "pedro", "ricardo", "salvador"];

async function cargarRimas() {
  const leer = async (archivo) => {
    try {
      const r = await fetch(archivo, { cache: "no-store" });
      return r.ok ? await r.json() : {};
    } catch (e) {
      return {};
    }
  };
  const [v1, v2] = await Promise.all([leer("assets/rimas1.json"), leer("assets/rimas2.json")]);
  RIMAS = { 1: v1 || {}, 2: v2 || {} };
}

function rimasActivas() {
  const elegidas = RIMAS[rimasVersion];
  return elegidas && Object.keys(elegidas).length ? elegidas : (RIMAS[1] || {});
}

function cargarVoces() {
  if (!("speechSynthesis" in window)) return;
  try {
    VOCES = speechSynthesis.getVoices() || [];
  } catch (e) {
    VOCES = [];
  }
}

function generoVoz(v) {
  const n = String((v && v.name) || "").toLowerCase();
  if (VOCES_FEMENINAS.some((x) => n.includes(x))) return "femenina";
  if (VOCES_MASCULINAS.some((x) => n.includes(x))) return "masculina";
  return "";
}

function elegirVoz() {
  if (!VOCES.length) cargarVoces();
  const espanolas = VOCES.filter((v) => /^es([-_]|$)/i.test(String(v.lang || "")));
  if (!espanolas.length) return null;
  const esMexico = (v) => /^es[-_]mx/i.test(String(v.lang || ""));
  const porMexico = (lista) =>
    lista.slice().sort((a, b) => (esMexico(b) ? 1 : 0) - (esMexico(a) ? 1 : 0));
  const preferidas = espanolas.filter((v) => generoVoz(v) === vozPreferida);
  return porMexico(preferidas.length ? preferidas : espanolas)[0];
}

function decirRima(n) {
  if (!("speechSynthesis" in window)) return;
  const r = rimasActivas()[String(n).padStart(2, "0")];
  const verso = String((r && r.rima) || "").trim();
  if (!verso) return;
  const nombre = String((r && r.referencia) || "").trim();
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(nombre ? nombre + ". " + verso : verso);
    u.lang = "es-MX";
    u.rate = 0.95;
    const v = elegirVoz();
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) {}
}

function aplicarAjustesTele(a) {
  rimasVersion = Number(a && a.rimasVersion) === 1 ? 1 : 2;
  vozPreferida = a && a.voz === "masculina" ? "masculina" : "femenina";
  reversoActual = Number(a && a.reverso) || AJUSTES_POR_DEFECTO.reverso;
  const img = document.querySelector(".baraja-reverso");
  if (img) img.src = archivoReverso(reversoActual);
}

function programarRima(n) {
  const token = ++rimaToken;
  setTimeout(() => {
    if (token === rimaToken) decirRima(n);
  }, 950);
}

function activarSonido() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    const u = new SpeechSynthesisUtterance("Sonido activado.");
    u.lang = "es-MX";
    const v = elegirVoz();
    if (v) u.voice = v;
    speechSynthesis.speak(u);
    const b = document.getElementById("btnSonido");
    if (b) {
      b.textContent = "Sonido activado";
      b.disabled = true;
    }
  } catch (e) {}
}

function sonarFanfarria() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = audioCtx;
    if (ctx.state === "suspended") ctx.resume();
    const ahora = ctx.currentTime;
    const notas = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notas.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t = ahora + i * 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.34);
    });
  } catch (e) {}
}

function iniciarFuegos(duracion = 4500) {
  const canvas = document.getElementById("fuegos");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  cancelAnimationFrame(fuegosRaf);
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  fuegosParticulas = [];
  const colores = ["#f0cf8b", "#d8a84e", "#ff7a59", "#9be3c2", "#fff4d6"];
  const crear = (x, y) => {
    const n = 26 + Math.floor(Math.random() * 18);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const vel = 1.5 + Math.random() * 3.6;
      fuegosParticulas.push({
        x, y,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel,
        vida: 1,
        color: colores[Math.floor(Math.random() * colores.length)]
      });
    }
  };
  const fin = Date.now() + duracion;
  let ultimoBum = 0;
  const bucle = () => {
    const now = Date.now();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (now < fin && now - ultimoBum > 320) {
      ultimoBum = now;
      crear(canvas.width * (0.2 + Math.random() * 0.6), canvas.height * (0.15 + Math.random() * 0.35));
    }
    fuegosParticulas = fuegosParticulas.filter((p) => p.vida > 0.02);
    for (const p of fuegosParticulas) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.03;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.vida *= 0.985;
      ctx.globalAlpha = Math.max(0, p.vida);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (now < fin || fuegosParticulas.length) {
      fuegosRaf = requestAnimationFrame(bucle);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
  bucle();
}

function sinPartidaTele() {
  return !!(estado && (estado.fase === FASES.TERMINADA || estado.juegoTerminado)) ||
    !!(ronda && ronda.terminada);
}

function pintarModosTele() {
  const caja = document.getElementById("teleModos");
  const cont = document.getElementById("modosTele");
  if (!caja || !cont) return;
  if (!ronda || !estado || estado.qrVisible || sinPartidaTele()) {
    caja.hidden = true;
    return;
  }
  const fase = estado.fase || "";
  caja.hidden = false;
  cont.innerHTML = resumenModosHtml(ronda, {
    fase,
    pendiente: "Los modos están por definirse."
  });
}

function pintarAnuncio() {
  const cont = document.getElementById("anuncioGanador");
  if (!cont) return;
  const a = ronda && ronda.anuncio;
  const res = a ? resumenAnuncio(ronda) : null;
  const visible = !!(a && res && !a.oculto && (a.abierto || (res.absoluto && !a.abierto)));
  cont.hidden = !visible;
  if (!visible) return;

  const kicker = document.getElementById("anuncioKicker");
  const titulo = document.getElementById("anuncioTitulo");
  const detalle = document.getElementById("anuncioDetalle");
  const pie = document.getElementById("anuncioPie");
  if (!kicker || !titulo || !detalle || !pie) return;

  const solo = res.motivo === "solo";
  kicker.textContent = res.absoluto ? "Ganador de la Llena" : "Lotería";
  titulo.textContent = solo
    ? "¡Ganó todo el pozo!"
    : res.absoluto
      ? "¡Llena!"
      : `¡${(res.ganadores || []).length === 1 ? "Ganador" : "Ganadores"}!`;

  const partes = [];
  if (solo) {
    const quien = (res.ganadores || [])[0];
    if (quien) partes.push(`<p class="anuncio-pozo">Solo quedó <b>${esc(quien.nombre)}</b> en la apuesta.</p>`);
    partes.push(`<p class="anuncio-pozo">Se lleva todo el pozo: <b>${fmtNum(res.base)} SC</b></p>`);
  } else {
    partes.push(`<p class="anuncio-pozo">Pozo de la ronda: <b>${fmtNum(res.base)} SC</b>${res.abierto ? "" : ` · queda: <b>${fmtNum(res.pozoFinal)} SC</b>`}</p>`);
    for (const d of res.detalle || []) {
      const quienes = (d.ganadores || []).map((g) => `${esc(g.nombre)} <b>${fmtNum(g.total)} SC</b>`).join(" · ");
      partes.push(`<p><span class="modo">${esc(d.nombre)}</span> <span class="pct">${d.porcentaje} %</span> — ${quienes}</p>`);
    }
    if (res.absoluto && (res.ganadores || []).length) {
      const pctAbs = res.modosNuevos && res.modosNuevos.absoluto ? res.modosNuevos.absoluto.porcentaje : "";
      const quienes = res.ganadores.map((g) => `${esc(g.nombre)} <b>${fmtNum(g.total)} SC</b>`).join(" · ");
      partes.push(`<p><span class="modo">Llena</span> ${pctAbs !== "" ? `<span class="pct">${pctAbs} %</span>` : ""} — ${quienes}</p>`);
    }
    if (res.anulados && res.anulados.length) {
      partes.push(`<p class="anulados">La Llena se impuso: ${res.anulados.map((x) => esc(x.nombre)).join(", ")} no cobran su modo.</p>`);
    }
  }
  detalle.innerHTML = partes.join("");
  pie.textContent = res.abierto
    ? "Reclamo en curso. El mando cerrará el anuncio para pagar."
    : "Pago confirmado.";

  if (a.id !== ultimoAnuncioId) {
    ultimoAnuncioId = a.id;
    iniciarFuegos(4500);
    sonarFanfarria();
  }
}

cargarRimas();
if ("speechSynthesis" in window) {
  cargarVoces();
  try { speechSynthesis.addEventListener("voiceschanged", cargarVoces); } catch (e) {}
}
const btnSonido = document.getElementById("btnSonido");
if (btnSonido) btnSonido.addEventListener("click", activarSonido);

function pantallaCompletaActiva() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

function pintarBotonPantallaCompleta() {
  const b = document.getElementById("btnPantallaCompleta");
  if (!b) return;
  const activa = pantallaCompletaActiva();
  b.setAttribute("aria-pressed", activa ? "true" : "false");
  b.setAttribute("aria-label", activa ? "Salir de pantalla completa" : "Pantalla completa");
  const texto = b.querySelector(".pantalla-texto");
  if (texto) texto.textContent = activa ? "Salir de pantalla completa" : "Pantalla completa";
}

async function alternarPantallaCompleta() {
  try {
    if (pantallaCompletaActiva()) {
      const salir = document.exitFullscreen || document.webkitExitFullscreen;
      if (salir) await salir.call(document);
    } else {
      const raiz = document.documentElement;
      const entrar = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
      if (entrar) await entrar.call(raiz);
    }
  } catch (e) {}
  pintarBotonPantallaCompleta();
}

const btnPantallaCompleta = document.getElementById("btnPantallaCompleta");
if (btnPantallaCompleta) {
  const raiz = document.documentElement;
  if (raiz.requestFullscreen || raiz.webkitRequestFullscreen) {
    btnPantallaCompleta.hidden = false;
    btnPantallaCompleta.addEventListener("click", alternarPantallaCompleta);
    document.addEventListener("fullscreenchange", pintarBotonPantallaCompleta);
    document.addEventListener("webkitfullscreenchange", pintarBotonPantallaCompleta);
    pintarBotonPantallaCompleta();
  }
}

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

function faseDeVitrina() {
  const fase = (estado && estado.fase) || "";
  return fase === FASES.ESPERA || fase === FASES.PREPARACION || fase === FASES.TERMINADA;
}

function vitrinaActual() {
  const v = estado && estado.vitrina;
  if (!v || !Array.isArray(v.orden)) return null;
  const pos = Number(v.pos);
  if (pos < 0 || pos >= v.orden.length) return null;
  return v;
}

function vitrinaEnPantalla() {
  return !!(faseDeVitrina() && vitrinaActual());
}

function mmss(seg) {
  const s = Math.max(0, Math.floor(Number(seg) || 0));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

function textoTiempo(seg) {
  const s = Math.max(0, Math.floor(Number(seg) || 0));
  return s >= 60 ? mmss(s) : s + " s";
}

function pintarTimerCarta() {
  const el = document.getElementById("cartaTimerTele");
  if (!el) return;
  if (vitrinaEnPantalla()) return;
  const activo = !!(ronda && ronda.modoCarta === "tiempo" && estado && estado.fase === FASES.JUEGO);
  el.hidden = !activo;
  if (!activo) return;
  if (ronda.anuncio && ronda.anuncio.abierto) {
    el.textContent = "Próxima carta en pausa";
    return;
  }
  const baraja = Array.isArray(ronda.baraja) ? ronda.baraja : [];
  const indice = Number(ronda.indice) || 0;
  const vista = ronda.vista != null ? Number(ronda.vista) : -1;
  if (vista >= 0 && indice >= baraja.length && vista >= indice - 1) {
    el.textContent = "Baraja agotada";
    return;
  }
  if (ronda.cartaPausada) {
    const restantePausa = Math.max(0, Math.ceil((Number(ronda.restanteCartaMs) || 0) / 1000));
    el.textContent = "Tiempo en pausa" + (restantePausa > 0 ? " · Próxima carta en " + textoTiempo(restantePausa) : "");
    return;
  }
  const restante = Math.max(0, Math.ceil(((Number(ronda.proximaCartaEn) || 0) - Date.now()) / 1000));
  el.textContent = restante > 0
    ? "Próxima carta en " + textoTiempo(restante)
    : "Sacando la siguiente carta…";
}

function asegurarBarajaTele() {
  if (asegurandoBaraja || !store || !estado || estado.fase !== FASES.JUEGO) return;
  if (ronda && Array.isArray(ronda.baraja) && ronda.baraja.length === 40) return;
  asegurandoBaraja = true;
  asegurarBaraja(store).catch(() => {}).finally(() => { asegurandoBaraja = false; });
}

function programarTimerCarta() {
  if (cartaTimer) {
    clearInterval(cartaTimer);
    cartaTimer = null;
  }
  pintarTimerCarta();
  if (!ronda || ronda.modoCarta !== "tiempo" || !estado || estado.fase !== FASES.JUEGO) return;
  const tick = () => {
    pintarTimerCarta();
    if (!ronda || ronda.modoCarta !== "tiempo" || !estado || estado.fase !== FASES.JUEGO) return;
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
  };
  cartaTimer = setInterval(tick, 500);
}

function pintarTimerVitrina() {
  const el = document.getElementById("cartaTimerTele");
  if (!el) return;
  if (!vitrinaEnPantalla()) return;
  const modoTiempo = !!(ronda && ronda.modoCarta === "tiempo");
  el.hidden = !modoTiempo;
  if (!modoTiempo) return;
  const v = vitrinaActual();
  if (Number(v.pos) >= v.orden.length - 1) {
    el.textContent = "Fin de las cartas";
    return;
  }
  const segundos = segundosDeCarta(ronda);
  const restante = Math.max(0, Math.ceil((Number(v.cartaEn || 0) + segundos * 1000 - Date.now()) / 1000));
  el.textContent = "Próxima carta en " + textoTiempo(restante);
}

function programarTimerVitrina() {
  if (vitrinaTimer) {
    clearInterval(vitrinaTimer);
    vitrinaTimer = null;
  }
  pintarTimerVitrina();
  if (!vitrinaEnPantalla() || !ronda || ronda.modoCarta !== "tiempo") return;
  const segundos = segundosDeCarta(ronda);
  const tick = () => {
    pintarTimerVitrina();
    if (avanzandoVitrina || !vitrinaEnPantalla()) return;
    const v = vitrinaActual();
    if (!v || Number(v.pos) >= v.orden.length - 1) return;
    if (Date.now() < Number(v.cartaEn || 0) + segundos * 1000) return;
    avanzandoVitrina = true;
    avanzarVitrina(store).catch(() => {}).finally(() => { avanzandoVitrina = false; });
  };
  vitrinaTimer = setInterval(tick, 500);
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
  const ahora = Date.now();
  const total = Object.keys(gente || {}).length;
  const dentro = Object.keys(gente || {}).filter((id) => vistoEnLinea(presencias[id], ahora)).length;
  const faltan = Math.max(0, total - dentro);
  presenciaFirma = firmaEnLinea(ahora);
  const resumen = resumenListos(gente, rn);
  const pozo = Number(ronda && ronda.pozo) || 0;

  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = faltan; });
  $$("[data-pozo]").forEach((el) => { el.textContent = fmtNum(pozo) + " SC"; });
  $$("[data-listos]").forEach((el) => { el.textContent = `${resumen.listosN}/${resumen.conTabla.length}`; });

  const sinPartida = sinPartidaTele();
  const pieEl = $(".tele-mensajes");
  if (pieEl) pieEl.hidden = sinPartida;

  const fueraEl = $("[data-fuera]");
  if (fueraEl) {
    const nombres = resumen.fuera.map((g) => g.nombre);
    fueraEl.hidden = sinPartida || !nombres.length;
    fueraEl.textContent = nombres.length ? `Fuera de la ronda: ${nombres.join(", ")}.` : "";
  }

  const betEl = $("#betTele");
  if (betEl) {
    const a = apuesta && Number(apuesta.ronda) === rn ? apuesta : null;
    const texto = sinPartida ? "" : textoApuesta(a, gente);
    betEl.hidden = !texto || !!(estado && estado.qrVisible);
    betEl.textContent = texto;
  }

  const rankingEl = document.getElementById("rankingTele");
  if (rankingEl) {
    const visible = !!(estado && estado.mostrarRanking) && !vitrinaEnPantalla();
    rankingEl.hidden = !visible;
    if (visible) {
      const det = document.getElementById("rankingTeleDetalle");
      if (det) {
        const lista = rankingDe(gente, true);
        det.innerHTML = lista.length
          ? lista.map((g, i) => `<p class="ranking-tele-fila"><span>${i + 1}</span><b>${esc(g.nombre)}</b><span>${fmtNum(g.premios)} SC <small>· saldo ${fmtNum(g.saldo)} SC</small></span></p>`).join("")
          : `<p class="micro">Nadie ganó premios esta noche.</p>`;
      }
    }
  }

  const panel = $("#qrPanel");
  if (panel) {
    const visible = !!(estado && estado.qrVisible);
    panel.hidden = !visible;
    if (!visible) {
      panel.innerHTML = "";
    } else {
      const todos = Object.entries(gente || {})
        .map(([id, g]) => ({ id, ...g }))
        .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
      const entrados = todos.filter((g) => vistoEnLinea(presencias[g.id], ahora));
      const faltantes = todos.filter((g) => !vistoEnLinea(presencias[g.id], ahora));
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
            <h2>En línea <span>${entrados.length}</span></h2>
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
    const vt = faseDeVitrina() ? vitrinaActual() : null;
    const cerrada = !!(faseDeVitrina() && estado && estado.vitrina && estado.vitrina.cerrada && !vt);
    let carta = null;
    let clave = "";
    if (vt) {
      carta = vt.orden[Number(vt.pos)];
      clave = `v:${vt.pos}:${vt.cartaEn || 0}:${carta}`;
    } else if (!cerrada && !sinPartidaTele()) {
      const baraja = ronda && Array.isArray(ronda.baraja) ? ronda.baraja : [];
      const vista = ronda ? Number(ronda.vista) : -1;
      carta = vista >= 0 && vista < baraja.length ? baraja[vista] : null;
      clave = carta != null ? `${vista}:${ronda.cartaEn || 0}:${carta}` : "";
    }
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
  programarTimerCarta();
  programarTimerVitrina();
  asegurarBarajaTele();
  pintarModosTele();
  pintarAnuncio();
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  aplicarAjustesTele(detalle.ajustes);
  store.ajustes((a) => { aplicarAjustesTele(a); });
  store.estado((e) => { estado = e; pintar(); });
  store.gente((g) => { gente = g || {}; pintar(); });
  store.ronda((r) => { ronda = r; pintar(); });
  store.apuestas((a) => { apuesta = a; pintar(); });
  store.presencias((p) => {
    presencias = p || {};
    if (estado && estado.qrVisible) return;
    if (firmaEnLinea() !== presenciaFirma) pintar();
  });
  if (presenciaTimer) clearInterval(presenciaTimer);
  presenciaTimer = setInterval(() => {
    if (document.visibilityState === "hidden") return;
    if (estado && estado.qrVisible) return;
    if (firmaEnLinea() !== presenciaFirma) pintar();
  }, 30000);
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
  if (cartaTimer) {
    clearInterval(cartaTimer);
    cartaTimer = null;
  }
  if (vitrinaTimer) {
    clearInterval(vitrinaTimer);
    vitrinaTimer = null;
  }
  if (presenciaTimer) {
    clearInterval(presenciaTimer);
    presenciaTimer = null;
  }
  const cartaTimerEl = $("#cartaTimerTele");
  if (cartaTimerEl) cartaTimerEl.hidden = true;
  const carta = $("#cartaViva");
  if (carta) {
    carta.hidden = true;
    carta.innerHTML = "";
  }
  const anuncio = document.getElementById("anuncioGanador");
  if (anuncio) anuncio.hidden = true;
  const ranking = document.getElementById("rankingTele");
  if (ranking) ranking.hidden = true;
  const modos = document.getElementById("teleModos");
  if (modos) modos.hidden = true;
});
