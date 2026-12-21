/* ============================================================
   Lotería de Año Nuevo · base de la Etapa 0
   Conecta con Firestore, crea los documentos iniciales si
   faltan y deja el estado de la base visible en la página.
   ============================================================ */

window.LOT_LISTO = null;
window.LOT_ERROR = null;

function cuandoLotListo(fn) {
  if (window.LOT_LISTO) fn(window.LOT_LISTO);
  else window.addEventListener("lot-listo", (ev) => fn(ev.detail), { once: true });
}

function cuandoLotError(fn) {
  if (window.LOT_ERROR) fn(window.LOT_ERROR);
  else window.addEventListener("lot-error", (ev) => fn(ev.detail), { once: true });
}

(function () {
  const estados = document.querySelectorAll("[data-estado-base]");

  function pintarEstado(texto, tipo) {
    estados.forEach((el) => {
      el.textContent = texto;
      if (tipo) el.dataset.tipo = tipo;
      else delete el.dataset.tipo;
    });
  }

  function pintarDato(selector, valor) {
    document.querySelectorAll(selector).forEach((el) => { el.textContent = valor; });
  }

  (async function () {
    pintarEstado("Conectando con la base…");
    const store = await abrirStore();

    if (!store || store.error) {
      pintarEstado("Sin conexión con la base", "error");
      pintarErrorBase(store && store.detalle);
      document.body.dataset.base = "error";
      window.LOT_ERROR = { error: (store && store.error) || "sin-conexion", detalle: store && store.detalle };
      window.dispatchEvent(new CustomEvent("lot-error", { detail: window.LOT_ERROR }));
      return;
    }

    window.LOT_STORE = store;

    try {
      let ajustes = await store.getDoc(COL.ajustes, "principal");
      if (!ajustes) {
        await store.setAjustes(AJUSTES_POR_DEFECTO);
        ajustes = AJUSTES_POR_DEFECTO;
      }

      let estado = await store.getDoc(COL.estado, "principal");
      if (!estado) {
        await store.setEstado({
          app: APP.nombre,
          version: APP.version,
          creada: Date.now(),
          fase: FASES.ESPERA
        });
        estado = { fase: FASES.ESPERA };
      }

      let ronda = await store.getDoc(COL.ronda, "principal");
      if (!ronda) {
        await store.setRonda({
          n: 1,
          pozo: 0,
          precioTabla: Number((ajustes && ajustes.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla),
          porcentajes: (ajustes && ajustes.porcentajes) || AJUSTES_POR_DEFECTO.porcentajes,
          maxTablas: Number((ajustes && ajustes.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas),
          modosElegidos: null,
          creada: Date.now()
        });
      }

      pintarEstado("Base conectada", "ok");
      pintarDato("[data-proyecto]", FBCFG.projectId);
      pintarDato("[data-precio]", fmtNum((ajustes && ajustes.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla) + " SC");
      document.body.dataset.base = "ok";

      store.gente((gente) => {
        pintarDato("[data-invitados]", Object.keys(gente || {}).length);
      });

      window.LOT_LISTO = { store, ajustes, estado };
      window.dispatchEvent(new CustomEvent("lot-listo", { detail: window.LOT_LISTO }));
    } catch (e) {
      pintarEstado("La base no permite escribir", "error");
      pintarErrorBase(e.message);
      document.body.dataset.base = "error";
      window.LOT_ERROR = { error: "sin-escritura", detalle: e.message };
      window.dispatchEvent(new CustomEvent("lot-error", { detail: window.LOT_ERROR }));
    }
  })();
})();
