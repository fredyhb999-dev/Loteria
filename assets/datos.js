/* ============================================================
   Lotería de Año Nuevo · datos y reglas base
   ============================================================ */

const APP = {
  nombre: "Lotería de Año Nuevo",
  version: "0.1.0",
  columnas: 4,
  filas: 4
};

const TOTAL_CARTAS = 40;
const CARTAS = Array.from({ length: TOTAL_CARTAS }, (_, i) => {
  const n = i + 1;
  return { n, archivo: String(n).padStart(2, "0") + ".jpg" };
});

const MODOS = [
  { id: "linea", nombre: "Chorro", detalle: "Una fila o una columna completa." },
  { id: "esquina", nombre: "Esquina", detalle: "Las cuatro esquinas." },
  { id: "tache", nombre: "Tache", detalle: "Las dos diagonales completas." },
  { id: "marco", nombre: "Marco", detalle: "Todas las casillas del borde." }
];

const ORDEN_MODOS = ["linea", "esquina", "tache", "marco"];
const NOMBRE_LLENA = "Llena";

/* ---------- presencia en línea ---------- */
const PRESENCIA_MINUTOS = 20;
const PRESENCIA_MS = PRESENCIA_MINUTOS * 60 * 1000;
const LATIDO_PRESENCIA_MS = 60 * 1000;

function vistoEnLinea(visto, ahora = Date.now()) {
  const t = Number(visto) || 0;
  return t > 0 && ahora - t <= PRESENCIA_MS;
}

function textoPresencia(g, visto, ahora = Date.now()) {
  if (vistoEnLinea(visto, ahora)) return "En línea";
  return g && g.entro ? "Sin conexión" : "No ha entrado";
}

const AJUSTES_POR_DEFECTO = {
  saldoInicial: 1000,
  precioTabla: 200,
  maxTablas: 5,
  rimasVersion: 2,
  voz: "femenina",
  reverso: 5,
  porcentajes: {
    linea: 20,
    esquina: 15,
    tache: 15,
    marco: 15,
    absoluto: 35
  }
};

const REVERSOS = [
  { id: 1, nombre: "Reverso 1" },
  { id: 2, nombre: "Reverso 2" },
  { id: 3, nombre: "Reverso 3" },
  { id: 4, nombre: "Reverso 4" },
  { id: 5, nombre: "Reverso 5" }
];

const FASES = {
  ESPERA: "espera",
  PREPARACION: "preparacion",
  CUENTA: "cuenta",
  JUEGO: "juego",
  GANADOR: "ganador",
  TERMINADA: "terminada"
};

/* Patrones de la tabla 4x4, en orden de lectura:
   0  1  2  3
   4  5  6  7
   8  9 10 11
  12 13 14 15 */
const PATRONES = {
  linea: [
    [0, 1, 2, 3],
    [4, 5, 6, 7],
    [8, 9, 10, 11],
    [12, 13, 14, 15],
    [0, 4, 8, 12],
    [1, 5, 9, 13],
    [2, 6, 10, 14],
    [3, 7, 11, 15]
  ],
  esquina: [[0, 3, 12, 15]],
  tache: [[0, 5, 10, 15, 3, 6, 9, 12]],
  marco: [[0, 1, 2, 3, 12, 13, 14, 15, 4, 8, 7, 11]],
  completa: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]]
};

function patronesDe(modo) {
  return PATRONES[modo] || [];
}

/* ---------- modos elegidos por ronda y prorrateo ---------- */

function normalizarModos(lista) {
  const set = new Set(Array.isArray(lista) ? lista : []);
  return ORDEN_MODOS.filter((id) => set.has(id));
}

/* Devuelve la lista elegida, o null si la ronda todavía no tiene modos confirmados.
   Una lista vacía es válida: solo se juega la Llena. */
function seleccionModos(ronda) {
  if (!ronda || !Array.isArray(ronda.modosElegidos)) return null;
  return normalizarModos(ronda.modosElegidos);
}

function modosListos(ronda) {
  return !!(ronda && Array.isArray(ronda.modosElegidos));
}

/* Para cálculo de premios: una ronda anterior sin el campo se juega con los cuatro modos. */
function modosActivosDe(ronda) {
  const sel = seleccionModos(ronda);
  return sel === null ? ORDEN_MODOS.slice() : sel;
}

/* Reparte el 100 % entre los modos elegidos y la Llena según sus pesos.
   Cada modo se redondea a entero y la Llena absorbe el ajuste. */
function prorratearPorcentajes(porcentajesBase, modosElegidos) {
  const p = porcentajesBase || AJUSTES_POR_DEFECTO.porcentajes;
  const elegidos = normalizarModos(modosElegidos);
  const pesos = elegidos.map((id) => Math.max(0, Number(p[id]) || 0));
  const pesoLlena = Math.max(0, Number(p.absoluto) || 0);
  const total = pesos.reduce((s, n) => s + n, 0) + pesoLlena;
  const salida = {};
  if (total <= 0) {
    salida.absoluto = 100;
    return salida;
  }
  let sumaModos = 0;
  elegidos.forEach((id, i) => {
    const pct = pesos[i] > 0 ? Math.round(pesos[i] / total * 100) : 0;
    salida[id] = pct;
    sumaModos += pct;
  });
  salida.absoluto = Math.max(0, 100 - sumaModos);
  return salida;
}

function porcentajesDeRonda(ronda) {
  const base = (ronda && ronda.porcentajes) || AJUSTES_POR_DEFECTO.porcentajes;
  return prorratearPorcentajes(base, modosActivosDe(ronda));
}

function pozoOriginalDeRonda(ronda) {
  const base = Number(ronda && ronda.pozoBase);
  if (base > 0) return base;
  return Number(ronda && ronda.pozo) || 0;
}

/* Filas de premios para una selección: modos activos y la Llena al final.
   El monto de la Llena es lo que queda del pozo cuando se cobran todos los modos. */
function montosDeModos(porcentajesBase, seleccion, base) {
  const pct = prorratearPorcentajes(porcentajesBase, seleccion);
  const elegidos = normalizarModos(seleccion);
  const pozo = Math.max(0, Number(base) || 0);
  const filas = [];
  let pagado = 0;
  for (const modo of MODOS) {
    if (!elegidos.includes(modo.id)) continue;
    const porcentaje = Number(pct[modo.id]) || 0;
    const monto = Math.floor(pozo * porcentaje / 100);
    pagado += monto;
    filas.push({ id: modo.id, nombre: modo.nombre, porcentaje, monto });
  }
  filas.push({
    id: "absoluto",
    nombre: NOMBRE_LLENA,
    porcentaje: Number(pct.absoluto) || 0,
    monto: Math.max(0, pozo - pagado)
  });
  return filas;
}

function montosDeRonda(ronda) {
  const base = (ronda && ronda.porcentajes) || AJUSTES_POR_DEFECTO.porcentajes;
  return montosDeModos(base, modosActivosDe(ronda), pozoOriginalDeRonda(ronda));
}

/* ---------- presentación de modos y montos ---------- */

const ETIQUETAS_ESTADO_MODO = {
  ganado: "Ganado",
  pagado: "Pagado"
};

/* Estado de cada modo en la ronda: "ganado" si está en un reclamo abierto
   y "pagado" si ya se cerró y pagó. La Llena abierta anula los demás reclamos. */
function estadosDeModos(ronda) {
  const estados = {};
  const pagados = (ronda && ronda.modos) || {};
  for (const id of [...ORDEN_MODOS, "absoluto"]) {
    if (pagados[id]) estados[id] = "pagado";
  }
  const anuncio = ronda && ronda.anuncio;
  if (anuncio && anuncio.abierto) {
    if (anuncio.absoluto) {
      estados.absoluto = "ganado";
    } else {
      for (const claim of anuncio.reclamos || []) {
        for (const id of (claim && claim.modos) || []) {
          if (!estados[id]) estados[id] = "ganado";
        }
      }
    }
  }
  return estados;
}

function filaModoHtml(fila, estado = "") {
  const etiqueta = ETIQUETAS_ESTADO_MODO[estado] || "";
  return `<div class="modo-fila" data-modo="${esc(fila.id)}"${estado ? ` data-estado="${esc(estado)}"` : ""}>
    <span class="modo-nombre">${esc(fila.nombre)}${etiqueta ? ` <span class="modo-estado" data-estado="${esc(estado)}">${etiqueta}</span>` : ""}</span>
    <span class="modo-pct">${Number(fila.porcentaje) || 0} %</span>
    <b class="modo-monto">${fmtNum(fila.monto)} SC</b>
  </div>`;
}

/* Resumen de los modos activos con su porcentaje y su monto.
   Mientras no estén confirmados, muestra el aviso de pendiente.
   En fases ya iniciadas, una ronda sin el campo se muestra como los cuatro modos. */
function resumenModosHtml(ronda, { pendiente = "Los modos están por definirse.", fase = "" } = {}) {
  if (!ronda) return "";
  const enMarcha = !!fase && fase !== FASES.ESPERA && fase !== FASES.PREPARACION;
  if (!modosListos(ronda) && !enMarcha) {
    return `<p class="micro modos-pendiente">${esc(pendiente)}</p>`;
  }
  const estados = estadosDeModos(ronda);
  return montosDeRonda(ronda).map((fila) => filaModoHtml(fila, estados[fila.id] || "")).join("");
}

function barajar(lista) {
  const copia = lista.slice();
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

const SEGUNDOS_CARTA_MIN = 10;
const SEGUNDOS_CARTA_MAX = 180;
const SEGUNDOS_CARTA_POR_DEFECTO = 30;

function segundosDeCarta(r) {
  const n = Math.trunc(Number(r && r.segundosCarta));
  if (!Number.isFinite(n) || n <= 0) return SEGUNDOS_CARTA_POR_DEFECTO;
  return Math.min(SEGUNDOS_CARTA_MAX, Math.max(SEGUNDOS_CARTA_MIN, n));
}

function archivoCarta(n) {
  return "assets/cartas/" + String(n).padStart(2, "0") + ".jpg";
}

function archivoReverso(n) {
  const id = REVERSOS.some((r) => r.id === Number(n)) ? Number(n) : AJUSTES_POR_DEFECTO.reverso;
  return "assets/reversos/reverso" + id + ".jpg";
}

function repartirTabla() {
  return barajar(CARTAS.map((c) => c.n)).slice(0, 16);
}

function esc(texto) {
  return String(texto == null ? "" : texto)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("es-MX");
}

function claveNombre(nombre) {
  return String(nombre || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "invitado";
}

/* La suma de los cuatro modos más la Llena debe ser 100
   y cada modo debe valer menos que la Llena. */
function validarPorcentajes(porcentajes) {
  const p = porcentajes || {};
  const absoluto = Number(p.absoluto) || 0;
  const modos = ORDEN_MODOS.map((id) => Number(p[id]) || 0);
  const suma = modos.reduce((total, n) => total + n, 0) + absoluto;
  const cadaMenor = modos.every((n) => n < absoluto);
  return {
    ok: suma === 100 && cadaMenor && absoluto > 0,
    suma,
    cadaMenor,
    absoluto
  };
}
