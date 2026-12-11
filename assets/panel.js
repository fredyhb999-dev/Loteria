/* ============================================================
   Panel · Etapa 1
   Registro de invitados y enlace de entrada.
   ============================================================ */

let store = null;
let gente = {};
let ajustes = AJUSTES_POR_DEFECTO;
let estado = null;
let listo = false;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function urlEntrada() {
  return new URL("index.html", location.href).href;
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

function ordenarGente() {
  return Object.entries(gente || {})
    .map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" }));
}

function pintar() {
  const todos = ordenarGente();
  const dentro = todos.filter((g) => g.entro).length;
  const faltan = todos.length - dentro;

  const total = $("[data-total]");
  if (total) total.textContent = todos.length;
  $$("[data-dentro]").forEach((el) => { el.textContent = dentro; });
  $$("[data-faltan]").forEach((el) => { el.textContent = faltan; });

  const lista = $("#listaInvitados");
  if (lista) {
    lista.innerHTML = todos.length
      ? todos.map((g) => `
        <li class="gente-item">
          <div class="gente-datos">
            <b>${esc(g.nombre)}</b>
            <small>${fmtNum(g.saldo)} SC · ${g.entro ? "Ya entró" : "Esperando"}</small>
          </div>
          <button class="btn peligro btn-chico" type="button" data-quitar="${esc(g.id)}">Quitar</button>
        </li>`).join("")
      : `<li class="vacio">Todavía no hay invitados. Agrega el primero.</li>`;
  }

  const vaciar = $("#btnVaciar");
  if (vaciar) vaciar.disabled = !todos.length || !listo;

  const nota = $("#notaQRPanel");
  if (nota) {
    nota.textContent = estado && estado.qrVisible
      ? "El QR está visible en la tele."
      : "El QR está oculto.";
  }

  const form = $("#formInvitado");
  if (form) {
    form.querySelectorAll("input, button").forEach((el) => { el.disabled = !listo; });
  }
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
  pintar();
});

cuandoLotError(() => {
  listo = false;
  pintar();
});

pintar();
