/* ============================================================
   Jugador · Etapa 1
   Identifica a la persona y muestra su saldo mientras espera.
   ============================================================ */

let store = null;
let gente = {};
let genteListo = false;
let estado = null;
let yo = localStorage.getItem("lot_yo") || null;

const $ = (sel) => document.querySelector(sel);

function pintar() {
  if (!genteListo) return;
  if (!yo || !gente[yo]) {
    if (yo) localStorage.removeItem("lot_yo");
    location.replace("index.html");
    return;
  }

  const g = gente[yo];
  const saludo = $("#saludo");
  if (saludo) saludo.innerHTML = `Hola, <em>${esc(g.nombre)}</em>`;

  const saldo = $("#miSaldo");
  if (saldo) saldo.textContent = fmtNum(g.saldo) + " SC";

  const fase = $("#juegoEstado");
  if (fase) {
    const textos = {
      espera: "Esperando que empiece la partida.",
      preparacion: "Preparando la ronda.",
      cuenta: "La partida está por comenzar.",
      juego: "La partida está en curso.",
      ganador: "Hay un ganador.",
      terminada: "La ronda terminó."
    };
    fase.textContent = textos[(estado && estado.fase) || "espera"] || "Esperando la partida.";
  }
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  if (!yo) {
    location.replace("index.html");
    return;
  }
  store.gente((g) => { gente = g || {}; genteListo = true; pintar(); });
  store.estado((e) => { estado = e; pintar(); });
  pintar();
});

const cambiar = document.getElementById("cambiarNombre");
if (cambiar) {
  cambiar.addEventListener("click", (e) => {
    e.preventDefault();
    localStorage.removeItem("lot_yo");
    location.href = "index.html";
  });
}
