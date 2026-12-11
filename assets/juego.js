/* ============================================================
   Jugador · Etapa 2
   Compra de tablas, apuestas y espera del inicio de ronda.
   ============================================================ */

const app = document.getElementById("app");

let store = null;
let gente = {};
let tableros = {};
let ronda = null;
let estado = null;
let apuesta = null;
let genteListo = false;
let tablerosListo = false;
let rondaListo = false;
let yo = localStorage.getItem("lot_yo") || null;
let cuentaTimer = null;

const ui = { monto: "", subida: "", ocupado: false, error: "" };

function rondaN() {
  return Number(ronda && ronda.n) || 1;
}

function textoFase(fase, g) {
  if (g && g.fuera) return "Fuera de la ronda.";
  if (g && g.listo && (fase === FASES.ESPERA || fase === FASES.PREPARACION)) {
    return "Estás listo. Esperando a los demás.";
  }
  return {
    [FASES.ESPERA]: "Preparando la ronda.",
    [FASES.PREPARACION]: "Preparando la ronda.",
    [FASES.CUENTA]: "La partida está por comenzar.",
    [FASES.JUEGO]: "La partida está en curso.",
    [FASES.GANADOR]: "Hay un ganador.",
    [FASES.TERMINADA]: "La ronda terminó."
  }[fase] || "Preparando la ronda.";
}

function tablerosHtml(misTableros) {
  if (!misTableros.length) {
    return `<div class="placeholder">Todavía no tienes tablas. Compra la primera.</div>`;
  }
  return `<div class="tableros">${misTableros.map((t, i) => `
    <article class="tablero">
      <div class="tablero-cab"><span>Tabla ${i + 1}</span><small>${(t.celdas || []).length} cartas</small></div>
      <div class="tablero-grid">
        ${(t.celdas || []).map((n) => `<div class="celda"><img src="${archivoCarta(n)}" alt="" loading="lazy"></div>`).join("")}
      </div>
    </article>`).join("")}</div>`;
}

function confirmar(titulo, texto, onOk) {
  const modal = document.getElementById("modal");
  if (!modal) return;
  document.getElementById("modalTitulo").textContent = titulo;
  document.getElementById("modalTexto").textContent = texto;
  modal.hidden = false;
  const ok = document.getElementById("modalOk");
  const cancel = document.getElementById("modalCancelar");
  const cerrar = () => {
    modal.hidden = true;
    ok.onclick = null;
    cancel.onclick = null;
  };
  ok.onclick = () => { cerrar(); onOk(); };
  cancel.onclick = cerrar;
}

async function accion(fn) {
  if (ui.ocupado) return;
  ui.ocupado = true;
  ui.error = "";
  pintar();
  try {
    await fn();
  } catch (e) {
    ui.error = e.message || "No se pudo completar la acción.";
  }
  ui.ocupado = false;
  pintar();
}

async function comprar() {
  await accion(() => comprarTabla(store, { guestId: yo, celdas: repartirTabla() }));
}

function pedirNoJuego() {
  confirmar(
    "No jugar esta ronda",
    "No jugarás esta ronda y no se te devuelve el dinero de tus tablas. Tus tablas quedan guardadas para la siguiente ronda.",
    () => accion(() => salirDeRonda(store, { guestId: yo }))
  );
}

function pedirJugar() {
  confirmar(
    "¿Listo para jugar?",
    "Ya no podrás comprar más tablas.",
    () => accion(async () => {
      await store.setGente(yo, { listo: true, listoEn: Date.now() });
      const genteActual = { ...gente, [yo]: { ...gente[yo], listo: true } };
      await verificarInicio(store, { gente: genteActual, ronda });
    })
  );
}

function pedirRechazo() {
  confirmar(
    "Rechazar la apuesta",
    "Si rechazas, no juegas esta ronda y no se te devuelve el dinero de tus tablas. Tus tablas quedan guardadas para la siguiente ronda.",
    () => accion(() => responderApuesta(store, { guestId: yo, decision: "rechazar" }))
  );
}

async function aceptarApuesta() {
  await accion(() => responderApuesta(store, { guestId: yo, decision: "aceptar" }));
}

async function enviarApuesta() {
  const ids = elegiblesApuesta(gente, rondaN());
  const cap = topeApuesta(gente, ids);
  const monto = Number(ui.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    ui.error = "Escribe un monto válido.";
    pintar();
    return;
  }
  if (monto > cap) {
    ui.error = `El máximo es ${fmtNum(cap)} SC.`;
    pintar();
    return;
  }
  await accion(async () => {
    await iniciarApuesta(store, { proponente: yo, monto, elegibles: ids });
    ui.monto = "";
  });
}

async function enviarSubida() {
  const extra = Number(ui.subida);
  if (!Number.isFinite(extra) || extra <= 0) {
    ui.error = "Escribe cuánto quieres subir.";
    pintar();
    return;
  }
  await accion(async () => {
    await subirApuesta(store, { guestId: yo, extra });
    ui.subida = "";
  });
}

function betHtml({ g, rondaN: rn, elegibles, tope }) {
  const a = apuesta && Number(apuesta.ronda) === rn ? apuesta : null;
  const pendiente = a && a.estado === APUESTA.PENDIENTE;

  if (pendiente) {
    const enApuesta = (a.elegibles || []).includes(yo);
    const respuesta = a.respuestas && a.respuestas[yo];
    let acciones = "";
    if (enApuesta && !respuesta) {
      const still = (a.elegibles || []).filter((id) => !(a.respuestas && a.respuestas[id] === "rechazar"));
      const capStill = topeApuesta(gente, still);
      const maxExtra = Math.max(0, capStill - (Number(a.montoFinal) || 0));
      const puedeSubir = !a.subidor && yo !== a.proponente && maxExtra > 0;
      acciones = `
        <div class="apuesta-acciones">
          <button class="btn oro" type="button" data-accion="aceptar" ${ui.ocupado ? "disabled" : ""}>Aceptar</button>
          <button class="btn peligro" type="button" data-accion="rechazar" ${ui.ocupado ? "disabled" : ""}>Rechazar</button>
        </div>
        ${puedeSubir ? `
          <div class="apuesta-subir">
            <label class="micro" for="montoSubida">Subir la apuesta (hasta ${fmtNum(maxExtra)} SC más)</label>
            <div class="form-fila">
              <input id="montoSubida" type="number" min="1" max="${maxExtra}" step="1" inputmode="numeric" value="${esc(ui.subida)}" placeholder="Monto a subir" ${ui.ocupado ? "disabled" : ""}>
              <button class="btn" type="button" data-accion="enviar-subida" ${ui.ocupado ? "disabled" : ""}>Subir</button>
            </div>
          </div>` : ""}`;
    } else if (enApuesta && respuesta) {
      if (a.subidor === yo) {
        acciones = `<p class="micro">Subiste la apuesta; quedó en ${fmtNum(a.montoFinal)} SC.</p>`;
      } else if (a.proponente === yo) {
        acciones = `<p class="micro">Propusiste la apuesta de ${fmtNum(a.monto)} SC. Esperando respuestas.</p>`;
      } else {
        acciones = `<p class="micro">Aceptaste la apuesta de ${fmtNum(a.montoFinal)} SC. Esperando a los demás.</p>`;
      }
    }

    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="apuesta-texto">${esc(textoApuesta(a, gente))}</p>
        ${acciones}
      </div>`;
  }

  if (a) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="apuesta-texto">${esc(textoApuesta(a, gente))}</p>
      </div>`;
  }

  if (!elegibles.includes(yo)) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">${g.listo ? "Ya estás listo; la apuesta se hace antes de jugar." : "Necesitas al menos una tabla para apostar."}</p>
      </div>`;
  }
  if (elegibles.length < 2) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">Se necesitan al menos dos jugadores con tabla para apostar.</p>
      </div>`;
  }
  if (tope <= 0) {
    return `
      <div class="apuesta-caja">
        <p class="kicker">Apuesta de la ronda</p>
        <p class="micro">No hay saldo suficiente entre los jugadores para apostar.</p>
      </div>`;
  }

  return `
    <div class="apuesta-caja">
      <p class="kicker">Apuesta de la ronda</p>
      <p class="micro">Puedes proponer una apuesta. El máximo es el saldo más bajo: ${fmtNum(tope)} SC.</p>
      <div class="form-fila">
        <label class="sr-only" for="montoApuesta">Monto de la apuesta</label>
        <input id="montoApuesta" type="number" min="1" max="${tope}" step="1" inputmode="numeric" value="${esc(ui.monto)}" placeholder="Monto (máximo ${tope})" ${ui.ocupado ? "disabled" : ""}>
        <button class="btn oro" type="button" data-accion="enviar-apuesta" ${ui.ocupado ? "disabled" : ""}>Apostar</button>
      </div>
    </div>`;
}

function programarCuenta() {
  if (cuentaTimer) {
    clearInterval(cuentaTimer);
    cuentaTimer = null;
  }
  const num = document.getElementById("cuentaJuego");
  if (!num || !estado || estado.fase !== FASES.CUENTA) return;
  const tick = () => {
    const el = document.getElementById("cuentaJuego");
    if (!el) {
      clearInterval(cuentaTimer);
      cuentaTimer = null;
      return;
    }
    const restante = Math.max(0, Math.ceil(((Number(estado.cuentaHasta) || 0) - Date.now()) / 1000));
    el.textContent = restante;
    if (restante <= 0) {
      clearInterval(cuentaTimer);
      cuentaTimer = null;
      avanzarCuenta(store).catch(() => {});
    }
  };
  tick();
  cuentaTimer = setInterval(tick, 250);
}

function pintar() {
  if (!yo) {
    location.replace("index.html");
    return;
  }
  if (!genteListo || !rondaListo || !tablerosListo || !estado) {
    app.innerHTML = `<section class="panel"><p class="micro">Cargando tu tabla…</p></section>`;
    return;
  }

  const g = gente[yo];
  if (!g) {
    localStorage.removeItem("lot_yo");
    location.replace("index.html");
    return;
  }

  const rn = rondaN();
  const fase = estado.fase || FASES.ESPERA;
  const enPrep = fase === FASES.ESPERA || fase === FASES.PREPARACION;
  const misTableros = tablerosDe(yo, rn, tableros);
  const precio = Number(ronda.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla;
  const max = Number(ronda.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas;
  const saldo = Number(g.saldo) || 0;
  const resumen = resumenListos(gente, rn);
  const betDeRonda = apuesta && Number(apuesta.ronda) === rn;
  const betPendiente = betDeRonda && apuesta.estado === APUESTA.PENDIENTE;
  const elegibles = elegiblesApuesta(gente, rn);
  const tope = topeApuesta(gente, elegibles);

  const puedeComprar = enPrep && !g.fuera && !g.listo && !betPendiente
    && misTableros.length < max && saldo >= precio && !ui.ocupado;
  const puedeNoJuego = enPrep && !g.fuera && !g.listo && !betPendiente && !ui.ocupado;
  const puedeJugar = enPrep && !g.fuera && !g.listo && !betPendiente
    && misTableros.length >= 1 && !ui.ocupado;

  const errorHtml = ui.error ? `<div class="aviso-panel" data-tipo="error">${esc(ui.error)}</div>` : "";
  const fueraNombres = resumen.fuera.filter((x) => x.id !== yo).map((x) => x.nombre);
  const fueraHtml = fueraNombres.length
    ? `<p class="micro fuera-linea">Fuera de la ronda: ${fueraNombres.map(esc).join(", ")}.</p>`
    : "";
  const avisoSaldo = misTableros.length === 0 && saldo < precio
    ? `<p class="micro aviso-saldo">No te alcanza para una tabla. Quedarás fuera cuando empiece la ronda.</p>`
    : misTableros.length >= max
      ? `<p class="micro">Ya tienes tus ${max} tablas.</p>`
      : "";

  const cabecera = `
    <section class="panel prep-cab">
      <h1>Hola, <em>${esc(g.nombre)}</em></h1>
      <p class="micro">${esc(textoFase(fase, g))}</p>
      <div class="fichas">
        <div class="ficha"><span>Saldo</span><b>${fmtNum(saldo)} SC</b></div>
        <div class="ficha"><span>Tablas</span><b>${misTableros.length}/${max}</b></div>
        <div class="ficha"><span>Pozo</span><b>${fmtNum(ronda.pozo)} SC</b></div>
        <div class="ficha"><span>Listos</span><b>${resumen.listosN}/${resumen.conTabla.length}</b></div>
      </div>
      ${errorHtml}
    </section>`;

  const tablerosSeccion = `
    <section class="panel">
      <div class="lista-cabecera">
        <h2>Mis tablas</h2>
        <span class="micro">${misTableros.length}/${max}</span>
      </div>
      ${tablerosHtml(misTableros)}
    </section>`;

  let vista = "";

  if (g.fuera) {
    vista = `
      <section class="panel out-panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>Quedaste fuera</h1>
        <p class="micro">${esc(motivoFueraTexto(g))}</p>
        <p class="micro">Puedes seguir el juego desde la tele.</p>
        ${fueraHtml}
      </section>`;
  } else if (enPrep) {
    vista = `
      <section class="panel">
        <p class="kicker">Preparación</p>
        <p class="micro">Tabla: <b>${fmtNum(precio)} SC</b> · Máximo ${max} por persona.</p>
        <div class="prep-acciones">
          <button class="btn oro btn-ancho" type="button" data-accion="comprar" ${puedeComprar ? "" : "disabled"}>Comprar tabla (${fmtNum(precio)} SC)</button>
          <button class="btn fantasma btn-ancho" type="button" data-accion="no-juego" ${puedeNoJuego ? "" : "disabled"}>No juego</button>
          <button class="btn ${g.listo ? "fantasma" : "oro"} btn-ancho" type="button" data-accion="jugar" ${puedeJugar ? "" : "disabled"}>${g.listo ? "Listo, esperando" : "Jugar"}</button>
        </div>
        ${avisoSaldo}
        ${betHtml({ g, rondaN: rn, elegibles, tope })}
        ${fueraHtml}
      </section>`;
  } else if (fase === FASES.CUENTA) {
    vista = `
      <section class="panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>La partida comienza…</h1>
        <p class="micro">Mira la tele. Cuenta regresiva: <b id="cuentaJuego">5</b></p>
        ${fueraHtml}
      </section>`;
  } else if (fase === FASES.JUEGO) {
    vista = `
      <section class="panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>¡A jugar!</h1>
        <p class="micro">La mesa ya está cantando cartas. El marcado de las tablas se activa en la siguiente etapa.</p>
        ${fueraHtml}
      </section>`;
  } else {
    vista = `
      <section class="panel">
        <p class="kicker">Ronda ${rn}</p>
        <h1>${fase === FASES.GANADOR ? "Hay un ganador" : "La ronda terminó"}</h1>
        <p class="micro">Mira la tele para ver el resultado.</p>
        ${fueraHtml}
      </section>`;
  }

  app.innerHTML = cabecera + vista + tablerosSeccion + `
    <p class="pie"><a href="index.html" data-accion="cambiar">No soy yo</a></p>`;

  programarCuenta();
}

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-accion]");
  if (!el) return;
  const a = el.dataset.accion;
  if (a === "cambiar") {
    e.preventDefault();
    localStorage.removeItem("lot_yo");
    location.href = "index.html";
    return;
  }
  if (el.disabled) return;
  if (a === "comprar") comprar();
  else if (a === "no-juego") pedirNoJuego();
  else if (a === "jugar") pedirJugar();
  else if (a === "aceptar") aceptarApuesta();
  else if (a === "rechazar") pedirRechazo();
  else if (a === "enviar-apuesta") enviarApuesta();
  else if (a === "enviar-subida") enviarSubida();
});

app.addEventListener("input", (e) => {
  if (e.target.id === "montoApuesta") ui.monto = e.target.value;
  if (e.target.id === "montoSubida") ui.subida = e.target.value;
});

cuandoLotListo((detalle) => {
  store = detalle.store;
  if (!yo) {
    location.replace("index.html");
    return;
  }
  store.gente((g) => { gente = g || {}; genteListo = true; pintar(); });
  store.tableros((t) => { tableros = t || {}; tablerosListo = true; pintar(); });
  store.ronda((r) => { ronda = r; rondaListo = true; pintar(); });
  store.estado((e) => { estado = e; pintar(); });
  store.apuestas((a) => { apuesta = a; pintar(); });
  pintar();
});

cuandoLotError(() => {
  app.innerHTML = `
    <section class="panel">
      <h1>Sin conexión con la base</h1>
      <p class="micro">Pídele al organizador que revise la conexión.</p>
    </section>`;
});
