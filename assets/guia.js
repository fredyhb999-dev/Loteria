/* ============================================================
   Guía opcional del encargado sobre la pantalla de juego.
   Solo acompaña: usa las mismas acciones y reglas del mando y del panel.
   ============================================================ */

(function () {
  const TOTAL_PASOS = 8;
  const PASO = {
    ENTRADA: 1,
    TABLAS: 2,
    CONFIRMAR: 3,
    APUESTAS: 4,
    LISTOS: 5,
    INICIO: 6,
    PARTIDA: 7,
    CIERRE: 8
  };
  const TITULOS = {
    1: "Entrada",
    2: "Tablas",
    3: "Confirmar que ya están todos",
    4: "Apuestas",
    5: "Listos",
    6: "Inicio",
    7: "Partida",
    8: "Cierre"
  };

  let guiaPresencias = {};
  let guiaActiva = false;
  let guiaPanelAbierto = false;
  let guiaAviso = { texto: "", tipo: "" };
  let guiaAvisoTimer = null;
  let guiaPresenciaTimer = null;
  let guiaRelojTimer = null;
  let guiaPasoPrevio = 0;

  const $id = (id) => document.getElementById(id);
  const escapar = (texto) => (typeof esc === "function" ? esc(texto) : String(texto == null ? "" : texto));
  const nombreDe = (id) => (gente && gente[id] && gente[id].nombre) || "Alguien";
  const nombresDe = (ids) => (ids || []).map((id) => (gente && gente[id] && gente[id].nombre) || "Alguien").filter(Boolean);
  const enLinea = (id, ahora) => vistoEnLinea(guiaPresencias[id], ahora);
  const faseActual = () => (estado && estado.fase) || FASES.ESPERA;

  function contexto() {
    const ahora = Date.now();
    const fase = faseActual();
    const rn = rondaN();
    const enPrep = fase === FASES.ESPERA || fase === FASES.PREPARACION;
    const bet = apuesta && Number(apuesta.ronda) === rn ? apuesta : null;
    const activa = apuestaActiva(bet);
    const resumen = resumenListos(gente, rn);
    const conf = estadoConfirmacionApuesta(ronda, gente, rn, estado && estado.adminId);
    const elegibles = elegiblesApuesta(gente, rn);
    const presentes = presentesEnRonda(gente);
    const pendientes = pendientesDeEntrada(gente, rn);
    const pendientesOnline = pendientes.filter((g) => enLinea(g.id, ahora));
    const apuestaDisponible = !!(enPrep && !(ronda && ronda.terminada) && !activa &&
      (!bet || (bet.estado === APUESTA.CANCELADA && bet.motivoCierre === "preparacion")));
    const adminIdValido = !!(estado && estado.adminId && gente && gente[estado.adminId]);
    const esAdmin = esEncargado();
    const juegoTerminado = !!(estado && estado.juegoTerminado);
    const anuncio = ronda && ronda.anuncio;
    const anuncioAbierto = !!(anuncio && anuncio.abierto);
    const pagadoLlena = !!(anuncio && !anuncio.abierto && !anuncio.oculto &&
      anuncio.resultado && anuncio.resultado.absoluto);
    const faseTerminada = fase === FASES.GANADOR || fase === FASES.TERMINADA;
    const terminada = !!(ronda && ronda.terminada) || faseTerminada || juegoTerminado;
    const fasePermitidaTerminar = [FASES.ESPERA, FASES.PREPARACION, FASES.JUEGO, FASES.CUENTA].includes(fase);
    const puedeTerminarRonda = !!(store && !ui.ocupado && estado && ronda && !ronda.terminada &&
      !juegoTerminado && fasePermitidaTerminar && !activa && !anuncioAbierto);
    const puedeConfirmar = !!(store && esAdmin && apuestaDisponible && !conf.ok &&
      elegibles.length >= 2 && !ui.ocupado);
    const puedeForzar = !!(store && esAdmin && enPrep && ronda && !ronda.terminada && !activa &&
      resumen.conTabla.length > 0 && adminIdValido && modosListos(ronda) && !juegoTerminado && !ui.ocupado);
    const registrados = Object.keys(gente || {});
    const enLineaIds = registrados.filter((id) => enLinea(id, ahora));
    const faltanIds = registrados.filter((id) => !enLinea(id, ahora));

    return {
      ahora, fase, rn, enPrep, bet, activa, resumen, conf, elegibles, presentes, pendientes,
      pendientesOnline, apuestaDisponible, adminIdValido, esAdmin, juegoTerminado,
      anuncio, anuncioAbierto, pagadoLlena, terminada, puedeTerminarRonda,
      puedeConfirmar, puedeForzar, registrados, enLineaIds, faltanIds
    };
  }

  function detectarPaso(c) {
    if (c.fase === FASES.CUENTA) return PASO.INICIO;
    if (c.fase === FASES.JUEGO && !c.terminada) return PASO.PARTIDA;
    if (c.terminada || c.fase === FASES.GANADOR) return PASO.CIERRE;
    if (c.fase !== FASES.ESPERA && c.fase !== FASES.PREPARACION) return PASO.CIERRE;
    if (c.activa) return PASO.APUESTAS;
    if (c.resumen.conTabla.length === 0) return PASO.ENTRADA;
    if (c.resumen.listosN > 0) return PASO.LISTOS;
    if (c.conf.ok && c.elegibles.length >= 2 && c.apuestaDisponible) return PASO.APUESTAS;
    if (!c.apuestaDisponible || c.conf.ok) return PASO.LISTOS;
    if (c.elegibles.length >= 2 && c.pendientesOnline.length === 0) return PASO.CONFIRMAR;
    return PASO.TABLAS;
  }

  function botonGuia(accion, texto, opciones = {}) {
    const clase = opciones.clase ? ` ${opciones.clase}` : "";
    const dis = opciones.disabled ? " disabled" : "";
    return `<button class="btn${clase}" type="button" data-guia="${escapar(accion)}"${dis}>${escapar(texto)}</button>`;
  }

  function aviso(texto, tipo = "") {
    return `<p class="guia-aviso"${tipo ? ` data-tipo="${escapar(tipo)}"` : ""}>${escapar(texto)}</p>`;
  }

  function bloque(titulo, html) {
    return `<div class="guia-bloque">${titulo ? `<h3>${escapar(titulo)}</h3>` : ""}${html}</div>`;
  }

  function enlacesFallback() {
    return `<div class="guia-enlaces">
      <a class="btn btn-chico fantasma" href="mando.html">Abrir mando clásico</a>
      <a class="btn btn-chico fantasma" href="panel.html">Abrir panel</a>
    </div>`;
  }

  function confirmarHtml(c) {
    if (!c.apuestaDisponible) return "";
    if (c.conf.ok) {
      return aviso("Ya están todos confirmados. La apuesta está habilitada para los jugadores.", "ok");
    }
    const pendientesNombres = c.pendientes.map((g) => g.nombre).filter(Boolean);
    const nuevos = nombresDe(c.conf.nuevos);
    let html = "";
    if (c.conf.motivo === "nuevos") {
      html += aviso(`Llegó alguien nuevo o alguien más compró tabla${nuevos.length ? ` (${nuevos.join(", ")})` : ""}. Confirma otra vez que ya están todos.`, "warn");
    } else if (c.elegibles.length < 2) {
      html += `<p class="guia-nota">Se necesitan al menos dos jugadores con tabla para habilitar la apuesta.</p>`;
    } else {
      html += `<p class="guia-nota">Confirma cuando ya hayan entrado y comprado tabla todos los que van a jugar. Si no van a apostar, pueden marcar «Jugar» y seguir.</p>`;
    }
    if (pendientesNombres.length) {
      html += `<p class="guia-nota">Aún no entran o no tienen tabla: ${escapar(pendientesNombres.join(", "))}.</p>`;
    }
    html += `<div class="guia-acciones">${botonGuia("confirmar-todos", "Confirmar que ya están todos", { clase: "oro", disabled: !c.puedeConfirmar })}</div>`;
    return html;
  }

  function renderPasoEntrada(c) {
    const total = c.registrados.length;
    const qrVisible = !!(estado && estado.qrVisible);
    let html = "";
    html += `<p class="guia-texto">Pide a tus invitados que entren con el QR de la tele y elijan su nombre.</p>`;
    html += `<div class="guia-fichas">
      <span class="guia-ficha"><b>${c.enLineaIds.length}</b> en línea</span>
      <span class="guia-ficha"><b>${c.faltanIds.length}</b> faltan</span>
      <span class="guia-ficha"><b>${total}</b> registrados</span>
    </div>`;
    if (!total) {
      html += aviso("Todavía no hay invitados registrados. Regístralos en el panel.", "warn");
    } else {
      if (c.enLineaIds.length) {
        html += `<p class="guia-texto"><b>En línea:</b> ${escapar(nombresDe(c.enLineaIds).join(", "))}</p>`;
      }
      if (c.faltanIds.length) {
        html += `<p class="guia-nota"><b>Faltan por entrar o sin conexión:</b> ${escapar(nombresDe(c.faltanIds).join(", "))}</p>`;
      }
    }
    html += aviso(qrVisible
      ? "El QR está visible en la tele."
      : "El QR está oculto. Ábrelo desde el mando clásico o el panel.", qrVisible ? "ok" : "warn");
    html += `<div class="guia-bloque">
      <h3>QR en la tele</h3>
      <div class="guia-acciones"><a class="btn btn-chico oro" href="mando.html">Abrir mando para el QR</a></div>
    </div>`;
    html += `<p class="guia-nota">Cuando alguien compre su primera tabla, la guía pasa sola a Tablas.</p>`;
    html += enlacesFallback();
    return {
      titulo: TITULOS[PASO.ENTRADA],
      resumen: `${c.enLineaIds.length}/${total} en línea · ${c.faltanIds.length} faltan`,
      html
    };
  }

  function renderPasoTablas(c) {
    const conTabla = c.resumen.conTabla;
    const precio = Number(ronda && ronda.precioTabla) || AJUSTES_POR_DEFECTO.precioTabla;
    const max = Number(ronda && ronda.maxTablas) || AJUSTES_POR_DEFECTO.maxTablas;
    const sinTabla = c.pendientes.filter((g) => !g.fuera && (!g.entro || !tieneTabla(g, c.rn)));
    const nombresSin = sinTabla.map((g) => g.nombre).filter(Boolean);
    let html = "";
    html += `<div class="guia-fichas">
      <span class="guia-ficha"><b>${conTabla.length}</b> con tabla</span>
      <span class="guia-ficha"><b>${c.pendientesOnline.length}</b> en línea sin tabla</span>
      <span class="guia-ficha">Tabla <b>${fmtNum(precio)} SC</b></span>
      <span class="guia-ficha">Máximo <b>${max}</b></span>
    </div>`;
    html += `<p class="guia-texto">Cada invitado compra sus tablas y decide si juega o no desde su celular.</p>`;
    if (nombresSin.length) {
      html += `<p class="guia-nota"><b>Aún sin tabla:</b> ${escapar(nombresSin.join(", "))}</p>`;
    }
    const g = gente && gente[yo];
    if (g) {
      if (g.fuera) {
        html += `<p class="guia-nota">Estás fuera de esta ronda, pero sigues como encargado.</p>`;
      } else if (!tieneTabla(g, c.rn)) {
        html += aviso("Tú también juegas: compra tu tabla en tu pantalla.", "warn");
      } else if (!g.listo) {
        html += `<p class="guia-nota">Ya tienes tabla. Cuando termines de comprar, marca «Jugar» en tu pantalla.</p>`;
      }
    }
    if (conTabla.length < 2) {
      html += `<p class="guia-nota">Para apostar hacen falta al menos dos jugadores con tabla. Si van a jugar sin apuesta, cada quien marca «Jugar».</p>`;
    }
    const confirmacion = confirmarHtml(c);
    if (confirmacion) html += bloque("Apuesta", confirmacion);
    html += enlacesFallback();
    return {
      titulo: TITULOS[PASO.TABLAS],
      resumen: `${conTabla.length} con tabla · ${c.pendientesOnline.length} en línea sin tabla`,
      html
    };
  }

  function renderPasoConfirmar(c) {
    const conTabla = c.resumen.conTabla;
    const confirmacion = confirmarHtml(c) || `<p class="guia-nota">La apuesta ya no está disponible en esta ronda.</p>`;
    let html = "";
    html += `<p class="guia-texto">Cuando ya hayan entrado y comprado tabla todos los que van a jugar, confirma aquí para habilitar la apuesta.</p>`;
    html += `<div class="guia-fichas">
      <span class="guia-ficha"><b>${conTabla.length}</b> con tabla</span>
      <span class="guia-ficha"><b>${c.elegibles.length}</b> pueden apostar</span>
    </div>`;
    if (conTabla.length) {
      html += `<p class="guia-nota"><b>Con tabla:</b> ${escapar(conTabla.map((g) => g.nombre || "Alguien").join(", "))}</p>`;
    }
    html += bloque("Confirmación", confirmacion);
    html += `<p class="guia-nota">Si entra alguien nuevo o alguien más compra su primera tabla, la guía te avisará para confirmar otra vez.</p>`;
    html += enlacesFallback();
    return {
      titulo: TITULOS[PASO.CONFIRMAR],
      resumen: c.conf.motivo === "nuevos" ? "Hay que confirmar otra vez" : "Falta confirmar que ya están todos",
      html
    };
  }

  function renderPasoApuestas(c) {
    const a = c.bet;
    let html = "";
    let resumen = "Confirmados · pueden apostar o marcar Jugar";

    if (a && c.activa) {
      resumen = textoApuesta(a, gente) || "Apuesta en curso";
      html += `<p class="guia-texto">${escapar(resumen)}</p>`;
      const respuestas = a.respuestas || {};
      const ids = a.elegibles || [];
      const aceptados = ids.filter((id) => respuestas[id] === "aceptar").length;
      const rechazados = ids.filter((id) => respuestas[id] === "rechazar").length;
      const pendientes = Math.max(0, ids.length - aceptados - rechazados);
      html += `<div class="guia-fichas">
        <span class="guia-ficha"><b>${aceptados}</b> aceptaron</span>
        <span class="guia-ficha"><b>${pendientes}</b> faltan</span>
        <span class="guia-ficha"><b>${rechazados}</b> rechazaron</span>
      </div>`;

      if (a.estado === APUESTA.PREPARANDO) {
        if (a.proponente === yo) {
          html += aviso("Te toca escribir el monto en tu pantalla. Si la guía tapa el campo, pulsa «Minimizar».", "warn");
        } else {
          html += `<p class="guia-nota">${escapar(nombreDe(a.proponente))} está preparando la apuesta.</p>`;
        }
        html += `<div class="guia-acciones">${botonGuia("cerrar-apuesta", "Cancelar preparación", { clase: "peligro", disabled: ui.ocupado })}</div>`;
      } else {
        const turnoNombre = a.turno ? nombreDe(a.turno) : "";
        if (a.turno === yo) {
          html += aviso("Es tu turno: acepta, rechaza o sube la apuesta en tu pantalla. Puedes minimizar la guía para verla.", "warn");
        } else if (turnoNombre) {
          html += `<p class="guia-nota">Turno de ${escapar(turnoNombre)}.</p>`;
        }
        if (!c.conf.ok && c.conf.motivo === "nuevos") {
          const nuevos = nombresDe(c.conf.nuevos);
          html += aviso(`Entró alguien nuevo${nuevos.length ? ` (${nuevos.join(", ")})` : ""} mientras la apuesta está en curso. Cuando se cierre, confirma otra vez si quieren apostar.`, "warn");
        }
        const acciones = [];
        if (a.turno) {
          acciones.push(botonGuia("pasar-turno", `Pasar turno de ${turnoNombre || "el jugador"}`, { clase: "peligro", disabled: ui.ocupado }));
        }
        acciones.push(botonGuia("cerrar-apuesta", "Cerrar apuesta", { clase: "peligro", disabled: ui.ocupado }));
        html += `<div class="guia-acciones">${acciones.join("")}</div>`;
        html += `<p class="guia-nota">Pasar turno saca de la ronda a quien no responde. Cerrar apuesta cierra con las respuestas que ya hay.</p>`;
      }
    } else {
      if (a && a.estado === APUESTA.CANCELADA && a.motivoCierre === "preparacion") {
        html += aviso("La apuesta anterior se canceló antes de poner el monto. Pueden intentarlo otra vez.", "");
      }
      html += `<p class="guia-texto">Ya están todos confirmados. Alguien puede oprimir «Apostar» en su celular y escribir el monto.</p>`;
      if (c.elegibles.length) {
        html += `<p class="guia-nota"><b>Pueden apostar:</b> ${escapar(nombresDe(c.elegibles).join(", "))}</p>`;
      }
      html += `<p class="guia-nota">Si nadie apuesta, que marquen «Jugar» en sus celulares; la guía pasa sola a Listos.</p>`;
      if (a && a.estado === APUESTA.CANCELADA) {
        html += `<p class="guia-nota">${escapar(textoApuesta(a, gente))}</p>`;
      }
    }
    html += enlacesFallback();
    return { titulo: TITULOS[PASO.APUESTAS], resumen, html };
  }

  function renderPasoListos(c) {
    const r = c.resumen;
    const conTabla = r.conTabla;
    const faltan = conTabla.filter((g) => !g.listo);
    const modosOk = modosListos(ronda);
    const pozo = Number(ronda && ronda.pozo) || 0;
    let html = "";
    html += `<div class="guia-fichas">
      <span class="guia-ficha"><b>${r.listosN}/${conTabla.length}</b> listos</span>
      <span class="guia-ficha"><b>${r.fuera.length}</b> fuera</span>
      <span class="guia-ficha">Pozo <b>${fmtNum(pozo)} SC</b></span>
    </div>`;
    if (r.listos.length) {
      html += `<p class="guia-texto"><b>Ya marcaron Jugar:</b> ${escapar(r.listos.map((g) => g.nombre || "Alguien").join(", "))}</p>`;
    }
    if (faltan.length) {
      html += `<p class="guia-nota"><b>Faltan por marcar Jugar:</b> ${escapar(faltan.map((g) => g.nombre || "Alguien").join(", "))}</p>`;
    } else if (conTabla.length) {
      html += aviso("Todos los jugadores con tabla ya están listos. La cuenta regresiva debe empezar sola.", "ok");
    }
    if (r.fuera.length) {
      html += `<p class="guia-nota"><b>Fuera de la ronda:</b> ${escapar(r.fuera.map((g) => g.nombre || "Alguien").join(", "))}</p>`;
    }
    const g = gente && gente[yo];
    if (g && !g.fuera && !g.listo) {
      html += aviso(tieneTabla(g, c.rn)
        ? "Tú también juegas: marca «Jugar» en tu pantalla cuando tengas tus tablas."
        : "Tú también juegas: compra tu tabla y luego marca «Jugar» en tu pantalla.", "warn");
    }
    if (!modosOk) {
      html += aviso("Faltan los modos de la ronda. Sin ellos no empieza la cuenta ni funciona «Forzar inicio».", "warn");
    }
    if (c.conf.motivo === "nuevos" && c.apuestaDisponible) {
      const nuevos = nombresDe(c.conf.nuevos);
      html += aviso(`Llegó alguien nuevo o alguien más compró tabla${nuevos.length ? ` (${nuevos.join(", ")})` : ""}. Si van a apostar, confirma otra vez que ya están todos.`, "warn");
    } else if (r.listosN > 0 && !c.conf.ok && conTabla.length >= 2 && c.apuestaDisponible) {
      html += aviso("Ya marcaron «Jugar» antes de confirmar que estaban todos. Si van a apostar, la apuesta solo incluye a quienes no han marcado «Jugar».", "warn");
    }
    if (c.bet && c.bet.estado === APUESTA.CERRADA) {
      html += `<p class="guia-nota">${escapar(textoApuesta(c.bet, gente))}</p>`;
    }
    const confirmacion = confirmarHtml(c);
    if (confirmacion && !c.conf.ok && c.elegibles.length >= 2) {
      html += bloque("Apuesta", confirmacion);
    }
    const acciones = [];
    acciones.push(botonGuia("forzar-inicio", "Forzar inicio", { clase: "oro", disabled: !c.puedeForzar }));
    if (ronda && !ronda.terminada && !ui.ocupado) {
      acciones.push(botonGuia("elegir-modos", modosOk ? "Cambiar modos" : "Elegir modos", { disabled: !store || !estado }));
    }
    html += `<div class="guia-acciones">${acciones.join("")}</div>`;
    html += `<p class="guia-nota">Si todos marcan Jugar, la cuenta empieza sola. «Forzar inicio» deja fuera a quienes no estén listos.</p>`;
    html += enlacesFallback();
    return {
      titulo: TITULOS[PASO.LISTOS],
      resumen: `${r.listosN}/${conTabla.length} listos`,
      html
    };
  }

  function renderPasoInicio(c) {
    const restante = Math.max(0, Math.ceil(((Number(estado && estado.cuentaHasta) || 0) - Date.now()) / 1000));
    let html = `<p class="guia-texto">La partida comienza… Cuenta regresiva: <b id="guiaCuenta">${restante}</b> s.</p>`;
    if (c.resumen.fuera.length) {
      html += `<p class="guia-nota"><b>Fuera de la ronda:</b> ${escapar(c.resumen.fuera.map((g) => g.nombre || "Alguien").join(", "))}</p>`;
    }
    html += `<p class="guia-nota">Cuando termine la cuenta, la guía pasa sola a Partida.</p>`;
    html += enlacesFallback();
    return { titulo: TITULOS[PASO.INICIO], resumen: `Cuenta regresiva · ${restante} s`, html };
  }

  function renderPasoPartida(c) {
    const r = ronda || {};
    const baraja = Array.isArray(r.baraja) ? r.baraja : [];
    const indice = Number(r.indice) || 0;
    const vista = r.vista != null ? Number(r.vista) : -1;
    const carta = vista >= 0 && vista < baraja.length ? baraja[vista] : null;
    const modoTiempo = r.modoCarta === "tiempo";
    const agotada = baraja.length > 0 && indice >= baraja.length;
    const pausada = !!r.cartaPausada;
    const abierto = c.anuncioAbierto;
    const pagado = c.pagadoLlena;
    const bloqueo = !store || ui.ocupado || abierto;
    const sinSiguiente = baraja.length > 0 && indice >= baraja.length && vista >= indice - 1;
    const segundos = segundosDeCarta(r);
    const totalCartas = baraja.length || 40;
    let html = "";

    html += `<div class="guia-fichas">
      <span class="guia-ficha">Modo <b>${modoTiempo ? `Tiempo (${segundos} s)` : "Manual"}</b></span>
      <span class="guia-ficha"><b>${indice}/${totalCartas}</b> cartas cantadas</span>
      <span class="guia-ficha">Ciclo <b>${Number(r.ciclo) || 1}</b></span>
    </div>`;
    if (carta != null) {
      html += `<p class="guia-texto"><b>Carta en pantalla:</b> ${escapar(carta)}${vista < indice - 1 ? " (repasando una carta anterior)" : ""}.</p>`;
    }

    if (abierto) {
      const res = typeof resumenAnuncio === "function" ? resumenAnuncio(r) : null;
      const n = res ? (res.ganadores || []).length : 0;
      html += aviso(`Hay un reclamo de Lotería en curso.${n ? ` ${n} mesa(s) reclamando.` : ""} Pulsa «Quitar anuncio» para cerrar el reclamo y pagar.`, "warn");
    } else if (pagado) {
      html += aviso("La Llena ya se pagó. Pulsa «Quitar anuncio» para quitar el mensaje de la tele y seguir.", "warn");
    }
    if (pausada && modoTiempo) {
      html += aviso("El tiempo entre cartas está en pausa.", "warn");
    }
    if (agotada && !abierto) {
      html += aviso("Se agotaron las 40 cartas. Puedes volver a barajear o terminar la ronda.", "warn");
    }
    const sinTabla = c.resumen.jugadores.filter((g) => !tieneTabla(g, c.rn));
    if (sinTabla.length) {
      html += `<p class="guia-nota"><b>Entraron sin tabla y quedan fuera de esta ronda:</b> ${escapar(sinTabla.map((g) => g.nombre || "Alguien").join(", "))}.</p>`;
    }
    if (estado && estado.mostrarRanking) {
      html += `<p class="guia-nota">El ranking está visible en la tele.</p>`;
    }

    const acciones = [];
    if (modoTiempo) {
      if (!abierto && !r.terminada) {
        acciones.push(botonGuia("pausar-tiempo", pausada ? "Reanudar tiempo" : "Pausar tiempo", {
          clase: pausada ? "oro" : "",
          disabled: bloqueo
        }));
      }
    } else {
      acciones.push(botonGuia("siguiente-carta", "Siguiente carta", { clase: "oro", disabled: bloqueo || sinSiguiente }));
      acciones.push(botonGuia("anterior-carta", "Anterior", { disabled: bloqueo || vista <= 0 }));
    }
    acciones.push(botonGuia("quitar-anuncio", "Quitar anuncio", { disabled: ui.ocupado || (!abierto && !pagado) }));
    if (estado && estado.mostrarRanking) {
      acciones.push(botonGuia("ranking", "Ocultar ranking", { disabled: !store || ui.ocupado }));
    }
    if (agotada) {
      acciones.push(botonGuia("barajear", "Volver a barajear", { disabled: bloqueo }));
    }
    html += `<div class="guia-acciones">${acciones.join("")}</div>`;
    html += `<p class="guia-nota">${modoTiempo
      ? `La tele saca sola la siguiente carta cada ${segundos} segundos.`
      : "En modo manual tú cantas cada carta desde aquí o desde el mando clásico."}</p>`;
    if (c.puedeTerminarRonda) {
      html += `<div class="guia-acciones">${botonGuia("terminar-ronda", "Terminar ronda", { clase: "peligro", disabled: ui.ocupado })}</div>`;
    }
    html += enlacesFallback();

    let resumen = `${modoTiempo ? `Tiempo (${segundos} s)` : "Manual"} · ${indice}/${totalCartas} cartas`;
    if (abierto) resumen += " · Reclamo abierto";
    else if (pagado) resumen += " · Falta quitar el anuncio";
    else if (agotada) resumen += " · Baraja agotada";
    else if (pausada && modoTiempo) resumen += " · En pausa";
    return { titulo: TITULOS[PASO.PARTIDA], resumen, html };
  }

  function renderPasoCierre(c) {
    const r = ronda || {};
    const terminadaRonda = !!(r.terminada) || c.fase === FASES.TERMINADA || c.fase === FASES.GANADOR;
    const abierto = c.anuncioAbierto;
    const pagado = c.pagadoLlena;
    const rankingVisible = !!(estado && estado.mostrarRanking);
    let html = "";

    let motivo = "La ronda terminó.";
    if (c.juegoTerminado) motivo = "El juego terminó.";
    else if (r.terminadaPor === "solo") motivo = "La ronda terminó sola: quedó un solo jugador en juego.";
    else if (Array.isArray(r.ganadorAbsoluto) && r.ganadorAbsoluto.length) motivo = "Se ganó la Llena y la ronda terminó.";
    else if (r.terminadaPor === "manual" || r.terminadaPor === "terminar-juego") motivo = "La ronda se terminó a mano.";
    html += `<p class="guia-texto">${escapar(motivo)}</p>`;

    const res = typeof resumenAnuncio === "function" ? resumenAnuncio(r) : null;
    const ganadores = res && Array.isArray(res.ganadores) ? res.ganadores : [];
    if (ganadores.length) {
      const nombres = ganadores.map((x) => (x && x.id ? nombreDe(x.id) : "")).filter(Boolean);
      if (nombres.length) {
        html += `<p class="guia-nota"><b>Ganadores de la Llena:</b> ${escapar(nombres.join(", "))}.</p>`;
      }
    }

    if (abierto) {
      html += aviso(`Hay un reclamo de Lotería abierto.${ganadores.length ? ` ${ganadores.length} mesa(s) reclamando.` : ""} Quita el anuncio para cerrar el reclamo y pagar.`, "warn");
    } else if (pagado) {
      html += aviso("La Llena ya se pagó. Quita el mensaje del ganador en la tele para seguir.", "warn");
    }
    if (c.juegoTerminado) {
      html += aviso("El juego terminó y se muestra el ranking. Para jugar otra noche, usa «Comenzar juego nuevo»: se borran tablas, apuestas y premios.", "warn");
    }
    if (r.terminadaPor === "manual" || r.terminadaPor === "terminar-juego") {
      const total = (Array.isArray(r.devolucion) ? r.devolucion : []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
      if (total > 0) {
        html += `<p class="guia-nota">Se devolvieron <b>${fmtNum(total)} SC</b> en proporción a lo que puso cada quien.</p>`;
      }
    } else if (r.terminadaPor === "solo") {
      html += `<p class="guia-nota">El pozo quedó para el único jugador en juego.</p>`;
    }

    if (rankingVisible) {
      const lista = typeof rankingDe === "function" ? rankingDe(gente, true) : [];
      const filas = lista.length
        ? lista.map((g, i) => `<div class="ranking-fila"><span>${i + 1}</span><b>${escapar(g.nombre || "Invitado")}</b><span>${fmtNum(g.premios)} SC</span><small>${fmtNum(g.saldo)} SC</small></div>`).join("")
        : `<p class="guia-nota">Todavía no hay premios ganados.</p>`;
      html += bloque("Ranking en la tele", filas);
    }

    const acciones = [];
    if (abierto || pagado) {
      acciones.push(botonGuia("quitar-anuncio", pagado ? "Quitar mensaje del ganador" : "Cerrar reclamo y pagar", {
        clase: "oro",
        disabled: !store || ui.ocupado
      }));
    }
    if (terminadaRonda && !c.juegoTerminado) {
      acciones.push(botonGuia("nueva-ronda", `Empezar ronda ${(Number(r.n) || 1) + 1}`, { clase: "oro", disabled: !store || ui.ocupado }));
    }
    if (!terminadaRonda && c.puedeTerminarRonda) {
      acciones.push(botonGuia("terminar-ronda", "Terminar ronda", { clase: "peligro", disabled: !store || ui.ocupado }));
    }
    acciones.push(botonGuia("ranking", rankingVisible ? "Ocultar ranking" : "Mostrar ranking", { disabled: !store || ui.ocupado }));
    acciones.push(botonGuia("terminar-juego", "Terminar juego", { clase: "peligro", disabled: !store || c.juegoTerminado || ui.ocupado }));
    acciones.push(botonGuia("comenzar-juego", "Comenzar juego nuevo", { clase: "peligro", disabled: !store || ui.ocupado }));
    html += `<div class="guia-acciones">${acciones.join("")}</div>`;
    html += `<p class="guia-nota">«Terminar juego» muestra el ranking por premios ganados. «Comenzar juego nuevo» borra tablas, apuestas y premios, y devuelve el saldo de todos a 1000 SC. «Empezar la siguiente ronda» conserva saldos, premios y las tablas guardadas.</p>`;
    html += enlacesFallback();

    let resumen = c.juegoTerminado ? "Juego terminado" : terminadaRonda ? "Ronda terminada" : "Falta cerrar la ronda";
    if (abierto) resumen += " · Reclamo abierto";
    else if (pagado) resumen += " · Falta quitar el anuncio";
    return { titulo: TITULOS[PASO.CIERRE], resumen, html };
  }

  function mostrarAvisoLocal(texto, tipo = "") {
    guiaAviso = { texto: texto || "", tipo: tipo || "" };
    if (guiaAvisoTimer) {
      clearTimeout(guiaAvisoTimer);
      guiaAvisoTimer = null;
    }
    if (!texto) return;
    guiaAvisoTimer = setTimeout(() => {
      guiaAviso = { texto: "", tipo: "" };
      guiaAvisoTimer = null;
      renderGuia();
    }, tipo === "error" ? 15000 : 9000);
  }

  async function ejecutarAccion(fn, okTexto) {
    if (ui.ocupado) return;
    ui.error = "";
    await accion(fn);
    const err = ui.error;
    if (err) {
      mostrarAvisoLocal(err, "error");
      avisoJuego(err);
    } else if (okTexto) {
      mostrarAvisoLocal(okTexto, "ok");
      avisoJuego(okTexto);
    }
    renderGuia();
  }

  async function alAccionGuia(nombre) {
    if (!store || !estado || !ronda || ui.ocupado) return;
    const rn = rondaN();
    const bet = apuesta && Number(apuesta.ronda) === rn ? apuesta : null;

    if (nombre === "confirmar-todos") {
      await ejecutarAccion(
        () => confirmarApuesta(store, {
          guestId: yo,
          ids: elegiblesApuesta(gente, rn),
          presentes: presentesEnRonda(gente)
        }),
        "Apuesta habilitada para los jugadores."
      );
      return;
    }

    if (nombre === "cerrar-apuesta") {
      const preparando = !!(bet && bet.estado === APUESTA.PREPARANDO);
      const texto = preparando
        ? "¿Cancelar la apuesta que se está preparando?"
        : "¿Cerrar la apuesta? Los que no hayan respondido quedarán fuera de la ronda.";
      if (!confirm(texto)) return;
      await ejecutarAccion(
        () => cerrarApuestaForzada(store),
        preparando ? "Preparación de la apuesta cancelada." : "Apuesta cerrada."
      );
      return;
    }

    if (nombre === "pasar-turno") {
      const nombreTurno = bet && bet.turno && gente[bet.turno] ? gente[bet.turno].nombre : "el jugador";
      if (!confirm(`¿Pasar el turno de ${nombreTurno}? Quedará fuera de la ronda.`)) return;
      await ejecutarAccion(() => pasarTurnoApuesta(store), `Se pasó el turno de ${nombreTurno}.`);
      return;
    }

    if (nombre === "forzar-inicio") {
      if (!confirm("¿Iniciar ahora? Los que no estén listos quedarán fuera de la ronda.")) return;
      await ejecutarAccion(() => forzarInicio(store, { gente, ronda }), "La ronda va a comenzar.");
      return;
    }

    if (nombre === "siguiente-carta") {
      if (ronda.anuncio && ronda.anuncio.abierto) {
        mostrarAvisoLocal("Hay un reclamo abierto. Ciérralo antes de cantar otra carta.", "warn");
        renderGuia();
        return;
      }
      await ejecutarAccion(async () => {
        await asegurarBaraja(store);
        await siguienteCarta(store);
      });
      return;
    }

    if (nombre === "anterior-carta") {
      if (ronda.anuncio && ronda.anuncio.abierto) {
        mostrarAvisoLocal("Hay un reclamo abierto. Ciérralo antes de mover las cartas.", "warn");
        renderGuia();
        return;
      }
      await ejecutarAccion(() => anteriorCarta(store));
      return;
    }

    if (nombre === "pausar-tiempo") {
      const pausar = !ronda.cartaPausada;
      await ejecutarAccion(
        () => pausarCarta(store, { pausado: pausar }),
        pausar ? "Tiempo en pausa." : "Tiempo reanudado."
      );
      return;
    }

    if (nombre === "barajear") {
      if (ronda.anuncio && ronda.anuncio.abierto) {
        mostrarAvisoLocal("Hay un reclamo abierto. Ciérralo antes de barajear.", "warn");
        renderGuia();
        return;
      }
      if (!confirm("¿Volver a barajear las 40 cartas?")) return;
      await ejecutarAccion(() => volverABarajear(store), "Baraja nueva lista.");
      return;
    }

    if (nombre === "quitar-anuncio") {
      const a = ronda.anuncio;
      const abierto = !!(a && a.abierto);
      const pagado = !!(a && !a.abierto && !a.oculto && a.resultado && a.resultado.absoluto);
      if (!abierto && !pagado) {
        if (estado.mostrarRanking) {
          await ejecutarAccion(
            () => store.setEstado({ mostrarRanking: false, rankingActualizado: Date.now() }),
            "Ranking oculto."
          );
        }
        return;
      }
      const pregunta = abierto
        ? "¿Cerrar el reclamo y pagar a los ganadores?"
        : "¿Quitar el mensaje del ganador de la tele?";
      if (!confirm(pregunta)) return;
      await ejecutarAccion(
        async () => { if (abierto) await cerrarAnuncio(store); else await ocultarAnuncio(store); },
        abierto ? "Reclamo cerrado y pagado." : "Mensaje quitado de la tele."
      );
      return;
    }

    if (nombre === "terminar-ronda") {
      if (!confirm(`¿Terminar la ronda? Se devolverán ${fmtNum(ronda.pozo)} SC en proporción a lo que puso cada quien.`)) return;
      let total = 0;
      await ejecutarAccion(async () => {
        const res = await terminarRonda(store);
        total = (res && Array.isArray(res.pagos) ? res.pagos : []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
      });
      if (!ui.error) {
        const texto = `Ronda terminada. Devueltos ${fmtNum(total)} SC.`;
        mostrarAvisoLocal(texto, "ok");
        avisoJuego(texto);
        renderGuia();
      }
      return;
    }

    if (nombre === "nueva-ronda") {
      if (!confirm("¿Empezar la siguiente ronda? Se conservan saldos, premios y las tablas guardadas.")) return;
      let nuevaN = 0;
      await ejecutarAccion(async () => {
        const res = await nuevaRonda(store);
        nuevaN = res && res.ronda;
      });
      if (!ui.error) {
        const texto = nuevaN ? `Ronda ${nuevaN} lista.` : "Ronda nueva lista.";
        mostrarAvisoLocal(texto, "ok");
        avisoJuego(texto);
        renderGuia();
      }
      return;
    }

    if (nombre === "terminar-juego") {
      if (!confirm("¿Terminar el juego? Se muestra el ranking por premios ganados.")) return;
      await ejecutarAccion(() => terminarJuego(store), "Juego terminado. Revisa el ranking.");
      return;
    }

    if (nombre === "comenzar-juego") {
      if (!confirm("¿Comenzar un juego nuevo? Se borran tablas, apuestas y premios.")) return;
      if (!confirm("Se devuelve el saldo de todos a 1000. ¿Seguro?")) return;
      await ejecutarAccion(() => comenzarJuego(store), "Juego nuevo listo.");
      return;
    }

    if (nombre === "ranking") {
      const mostrar = !(estado && estado.mostrarRanking);
      await ejecutarAccion(
        () => store.setEstado({ mostrarRanking: mostrar, rankingActualizado: Date.now() }),
        mostrar ? "Ranking visible en la tele." : "Ranking oculto."
      );
      return;
    }

    if (nombre === "elegir-modos") {
      abrirModalModos(true);
      return;
    }
  }

  function renderGuia() {
    const cont = $id("guiaJuego");
    const btn = $id("btnGuiaFlotante");
    if (!cont || !btn) return;
    const admin = !!(store && typeof esEncargado === "function" && esEncargado());
    if (!admin) {
      guiaActiva = false;
      guiaPanelAbierto = false;
      cont.hidden = true;
      btn.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      return;
    }
    btn.hidden = false;
    btn.setAttribute("aria-expanded", guiaActiva ? "true" : "false");
    cont.hidden = !guiaActiva;
    const panel = $id("guiaPanel");
    const desplegar = $id("guiaDesplegar");
    if (desplegar) {
      desplegar.textContent = guiaPanelAbierto ? "Cerrar panel" : "Abrir panel";
      desplegar.setAttribute("aria-expanded", guiaPanelAbierto ? "true" : "false");
    }
    if (!guiaActiva) {
      if (panel) panel.hidden = true;
      return;
    }

    const c = contexto();
    const paso = detectarPaso(c);
    let vista;
    if (paso === PASO.ENTRADA) vista = renderPasoEntrada(c);
    else if (paso === PASO.TABLAS) vista = renderPasoTablas(c);
    else if (paso === PASO.CONFIRMAR) vista = renderPasoConfirmar(c);
    else if (paso === PASO.APUESTAS) vista = renderPasoApuestas(c);
    else if (paso === PASO.LISTOS) vista = renderPasoListos(c);
    else if (paso === PASO.INICIO) vista = renderPasoInicio(c);
    else if (paso === PASO.PARTIDA) vista = renderPasoPartida(c);
    else vista = renderPasoCierre(c);

    const kicker = $id("guiaPasoKicker");
    const titulo = $id("guiaTitulo");
    const barraTitulo = $id("guiaBarraTitulo");
    const barraResumen = $id("guiaBarraResumen");
    const cuerpo = $id("guiaCuerpo");
    if (kicker) kicker.textContent = `Paso ${paso} de ${TOTAL_PASOS}`;
    if (titulo) titulo.textContent = vista.titulo;
    if (barraTitulo) barraTitulo.textContent = `Paso ${paso}/${TOTAL_PASOS} · ${vista.titulo}`;
    if (barraResumen) barraResumen.textContent = vista.resumen || "";
    if (panel) panel.hidden = !guiaPanelAbierto;
    if (cuerpo) {
      const scrollPrevio = cuerpo.scrollTop;
      const avisoHtml = guiaAviso.texto
        ? `<p class="guia-aviso"${guiaAviso.tipo ? ` data-tipo="${escapar(guiaAviso.tipo)}"` : ""}>${escapar(guiaAviso.texto)}</p>`
        : "";
      cuerpo.innerHTML = avisoHtml + vista.html;
      cuerpo.scrollTop = (guiaAviso.texto || guiaPasoPrevio !== paso) ? 0 : scrollPrevio;
    }
    guiaPasoPrevio = paso;
  }

  const btnFlotante = $id("btnGuiaFlotante");
  if (btnFlotante) {
    btnFlotante.addEventListener("click", () => {
      if (!store || typeof esEncargado !== "function" || !esEncargado()) return;
      if (guiaActiva) {
        guiaActiva = false;
        guiaPanelAbierto = false;
      } else {
        guiaActiva = true;
        guiaPanelAbierto = true;
        guiaAviso = { texto: "", tipo: "" };
        if (guiaAvisoTimer) {
          clearTimeout(guiaAvisoTimer);
          guiaAvisoTimer = null;
        }
      }
      renderGuia();
    });
  }
  const btnMinimizar = $id("guiaMinimizar");
  if (btnMinimizar) {
    btnMinimizar.addEventListener("click", () => {
      guiaPanelAbierto = false;
      renderGuia();
    });
  }
  const btnDesplegar = $id("guiaDesplegar");
  if (btnDesplegar) {
    btnDesplegar.addEventListener("click", () => {
      guiaPanelAbierto = !guiaPanelAbierto;
      renderGuia();
    });
  }
  const contenedorGuia = $id("guiaJuego");
  if (contenedorGuia) {
    contenedorGuia.addEventListener("click", (e) => {
      const el = e.target.closest("[data-guia]");
      if (!el || el.disabled) return;
      e.preventDefault();
      alAccionGuia(el.dataset.guia);
    });
  }

  window.actualizarGuiaJuego = renderGuia;

  cuandoLotListo((detalle) => {
    const st = detalle && detalle.store;
    if (st && typeof st.presencias === "function") {
      st.presencias((p) => {
        guiaPresencias = p || {};
        if (guiaActiva) renderGuia();
      });
    }
    if (guiaPresenciaTimer) clearInterval(guiaPresenciaTimer);
    guiaPresenciaTimer = setInterval(() => {
      if (guiaActiva) renderGuia();
    }, 30000);
    if (guiaRelojTimer) clearInterval(guiaRelojTimer);
    guiaRelojTimer = setInterval(() => {
      if (!guiaActiva || !estado || estado.fase !== FASES.CUENTA) return;
      const restante = Math.max(0, Math.ceil(((Number(estado.cuentaHasta) || 0) - Date.now()) / 1000));
      const el = $id("guiaCuenta");
      if (el) el.textContent = String(restante);
      const resumen = $id("guiaBarraResumen");
      if (resumen) resumen.textContent = `Cuenta regresiva · ${restante} s`;
    }, 500);
    renderGuia();
  });

  cuandoLotError(() => {
    guiaActiva = false;
    guiaPanelAbierto = false;
    const cont = $id("guiaJuego");
    const btn = $id("btnGuiaFlotante");
    if (cont) cont.hidden = true;
    if (btn) {
      btn.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }
    if (guiaPresenciaTimer) {
      clearInterval(guiaPresenciaTimer);
      guiaPresenciaTimer = null;
    }
    if (guiaRelojTimer) {
      clearInterval(guiaRelojTimer);
      guiaRelojTimer = null;
    }
  });
})();
