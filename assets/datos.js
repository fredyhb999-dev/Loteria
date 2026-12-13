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
  { id: "linea", nombre: "Línea", detalle: "Una fila o una columna completa." },
  { id: "esquina", nombre: "Esquina", detalle: "Las cuatro esquinas." },
  { id: "tache", nombre: "Tache", detalle: "Las dos diagonales completas." },
  { id: "marco", nombre: "Marco", detalle: "Todas las casillas del borde." }
];

const ORDEN_MODOS = ["linea", "esquina", "tache", "marco"];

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

/* La suma de los cuatro modos más el absoluto debe ser 100
   y cada modo debe valer menos que el absoluto. */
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
