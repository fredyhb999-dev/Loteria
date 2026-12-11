/* ============================================================
   Panel · Etapa 2
   Invitados, ajustes de la ronda y controles de respaldo.
   ============================================================ */

let store = null;
let gente = {};
let ajustes = AJUSTES_POR_DEFECTO;
let estado = null;
let ronda = null;
let apuesta = null;
let listo = false;
let ajustesCargados = false;
let verificando = false;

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
  if (a && a.estado === APUESTA.PENDIENTE) return;
  verificando = true;
  verificarInicio(store, { gente, ronda })
    .catch(() => {})
    .finally(() => { verificando = false; });
}

function pintar() {
  const todos = ordenarGente();
  const dentro = todos.filter((g) => g.entro).length;
  const faltan = todos.length - dentro;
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

  const nota = $("#notaQRPanel");
  if (nota) {
    nota.textContent = estado && estado.qrVisible
      ? "El QR está visible en la tele."
      : "El QR está oculto.";
  }

  const lista = $("#listaInvitados");
  if (lista) {
    lista.innerHTML = todos.length
      ? todos.map((g) => {
        const est = g.fuera ? "Fuera" : g.listo ? "Listo" : g.entro ? "Ya entró" : "Esperando";
        return `
        <li class="gente-item">
          <div class="gente-datos">
            <b>${esc(g.nombre)}</b>
            <small>${fmtNum(g.saldo)} SC · ${est}</small>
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
  const pendiente = a && a.estado === APUESTA.PENDIENTE;
  const btnCerrar = $("#btnPanelCerrarApuesta");
  if (btnCerrar) btnCerrar.disabled = !pendiente;
  const btnForzar = $("#btnPanelForzarInicio");
  if (btnForzar) btnForzar.disabled = !enPrep || !!pendiente || !resumen.conTabla.length;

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
  try {
    await store.setGente(id, {
      nombre: limpio,
      saldo: Number((ajustes && ajustes.saldoInicial) || 1000),
      premios: 0,
      entro: false,
      creado: Date.now()
    });
    const input = $("#nombreInvitado");
    if (input) {
      input.value = "";
      input.focus();
    }
    avisoPanel("Invitado agregado.", "ok");
  } catch (e) {
    avisoPanel("No se pudo agregar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function quitar(id, nombre) {
  if (!confirm(`¿Quitar a ${nombre} de la lista?`)) return;
  try {
    await store.borrarDoc(COL.gente, id);
    avisoPanel("Invitado quitado.", "ok");
  } catch (e) {
    avisoPanel("No se pudo quitar: " + (e.message || "revisa la conexión."), "error");
  }
}

async function vaciar() {
  const total = Object.keys(gente || {}).length;
  if (!total) return;
  if (!confirm(`¿Borrar a los ${total} invitados de la lista?`)) return;
  try {
    await Promise.all(Object.keys(gente).map((id) => store.borrarDoc(COL.gente, id)));
    avisoPanel("Lista vaciada.", "ok");
  } catch (e) {
    avisoPanel("No se pudo vaciar: " + (e.message || "revisa la conexión."), "error");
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
    avisoAjustes(`La suma debe ser 100 % y cada modo menor que el absoluto. Ahora suma ${v.suma} %.`, "error");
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

async function cerrarApuesta() {
  if (!confirm("¿Cerrar la apuesta? Los que no hayan respondido quedarán fuera de la ronda.")) return;
  try {
    await cerrarApuestaForzada(store);
  } catch (e) {
    avisoAjustes("No se pudo cerrar: " + (e.message || "revisa la conexión."), "error");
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

  const cerrar = $("#btnPanelCerrarApuesta");
  if (cerrar && !cerrar.dataset.listo) {
    cerrar.dataset.listo = "1";
    cerrar.addEventListener("click", cerrarApuesta);
  }

  const forzarBtn = $("#btnPanelForzarInicio");
  if (forzarBtn && !forzarBtn.dataset.listo) {
    forzarBtn.dataset.listo = "1";
    forzarBtn.addEventListener("click", forzar);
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
  pintar();
});

cuandoLotError(() => {
  listo = false;
  pintar();
});

pintar();
