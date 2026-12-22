/* ============================================================
   Entrada · Etapa 1
   El invitado elige su nombre de la lista registrada.
   ============================================================ */

let store = null;
let gente = {};
let genteListo = false;
let yo = localStorage.getItem("lot_yo") || null;
let guardando = false;

function cont() {
  return document.getElementById("entradaContenido");
}

function urlJuego() {
  return new URL("juego.html", location.href).href;
}

function pintar() {
  const caja = cont();
  if (!caja || !genteListo) return;

  const todos = Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));

  if (!todos.length) {
    caja.innerHTML = `
      <h2>¿Quién eres?</h2>
      <p class="micro">Todavía no hay invitados registrados. Pídele al organizador que te agregue.</p>`;
    return;
  }

  if (yo && gente[yo]) {
    const g = gente[yo];
    caja.innerHTML = `
      <h2>Hola, ${esc(g.nombre)}</h2>
      <p class="micro">Ya estás en la lista. Saldo: ${fmtNum(g.saldo)} SC.</p>
      <div class="acciones-entrada">
        <button class="btn oro btn-ancho" type="button" id="btnEntrar">Entrar a la partida</button>
        <button class="btn fantasma btn-ancho" type="button" id="btnCambiar">No soy yo</button>
      </div>`;

    const entrar = document.getElementById("btnEntrar");
    if (entrar) entrar.addEventListener("click", async () => {
      try {
        await store.setGente(yo, { entro: true, entradoEn: Date.now() });
        await store.setPresencia(yo);
      } catch (e) {}
      location.href = urlJuego();
    });

    const cambiar = document.getElementById("btnCambiar");
    if (cambiar) cambiar.addEventListener("click", () => {
      if (yo && gente[yo] && store) {
        store.setGente(yo, { entro: false }).catch(() => {});
        store.setPresencia(yo, 0).catch(() => {});
      }
      localStorage.removeItem("lot_yo");
      yo = null;
      pintar();
    });
    return;
  }

  if (yo && !gente[yo]) {
    localStorage.removeItem("lot_yo");
    yo = null;
  }

  caja.innerHTML = `
    <h2>¿Quién eres?</h2>
    <p class="micro">Elige tu nombre de la lista.</p>
    <div class="lista-nombres">
      ${todos.map((g) => `<button class="btn-nombre" type="button" data-id="${esc(g.id)}">${esc(g.nombre)}</button>`).join("")}
    </div>`;

  caja.querySelectorAll("[data-id]").forEach((btn) => {
    btn.addEventListener("click", () => elegir(btn.dataset.id));
  });
}

async function elegir(id) {
  if (guardando || !store || !gente[id]) return;
  guardando = true;
  const caja = cont();
  if (caja) {
    caja.querySelectorAll("[data-id]").forEach((btn) => { btn.disabled = true; });
  }
  try {
    await store.setGente(id, { entro: true, entradoEn: Date.now() });
    await store.setPresencia(id);
    localStorage.setItem("lot_yo", id);
    yo = id;
    location.href = urlJuego();
  } catch (e) {
    guardando = false;
    if (caja) {
      caja.innerHTML = `
        <h2>No se pudo entrar</h2>
        <p class="micro">${esc(e.message || "Revisa la conexión.")}</p>
        <button class="btn oro btn-ancho" type="button" id="btnReintentar">Reintentar</button>`;
      const btn = document.getElementById("btnReintentar");
      if (btn) btn.addEventListener("click", pintar);
    }
  }
}

cuandoLotListo((detalle) => {
  store = detalle.store;
  store.gente((g) => { gente = g || {}; genteListo = true; pintar(); });
  pintar();
});

cuandoLotError(() => {
  const caja = cont();
  if (caja) {
    caja.innerHTML = `
      <h2>Sin conexión con la base</h2>
      <p class="micro">Pídele al organizador que revise la conexión.</p>`;
  }
});
