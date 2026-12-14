import { LINK_DEFS } from './scene3d.js';

/**
 * Network Switching Simulator Engine
 * Supports 5 interactive modes with dynamic routing & live node power-off / crash handling:
 *  - circuit      (Conmutación de Circuitos)
 *  - storeForward (Entramado Store and Forward)
 *  - x25          (Conmutación de Paquetes X.25)
 *  - frameRelay   (Frame Relay)
 *  - atm          (Conmutación de Celdas ATM - 53 bytes)
 */

export const MODE_META = {
  circuit: {
    badge: 'RTPC · CAMINO DEDICADO',
    title: 'Conmutación de Circuitos',
    accent: '#2563EB',
    accentHex: 0x2563eb,
    desc: 'Simula una llamada RTPC completa: descolgar, discado DTMF, reserva de ruta troncal, timbre, voz bidireccional (A ↔ B) y cuelgue. Si cae una central activa, la llamada se corta.',
    unit: 'Voz bidireccional',
    errorCtrl: 'Bloqueo por saturación',
    nodeRoles: { A: 'Teléfono A', B: 'Teléfono B', R1: 'CTL 1', R2: 'CTL 2', R3: 'CTL 3', R4: 'CTL 4' },
    supportsError: true,
    errorToggleLabel: 'Simular saturación troncal',
    legend: [
      { color: '#2563EB', label: 'Circuito / Voz A→B' },
      { color: '#06B6D4', label: 'Voz retorno B→A' },
      { color: '#38BDF8', label: 'Señalización / Timbre' },
      { color: '#DC2626', label: 'Saturación / Corte' },
    ],
  },
  storeForward: {
    badge: 'ALMACENAMIENTO Y REENVÍO',
    title: 'Entramado Store & Forward',
    accent: '#D97706',
    accentHex: 0xd97706,
    desc: 'Cada router almacena el paquete completo en su buffer (0%→100%) y verifica CRC antes de reenviar. Si apagas un router, los paquetes se reenrutan dinámicamente.',
    unit: 'Paquetes var.',
    errorCtrl: 'CRC por salto',
    nodeRoles: { A: 'Emisor', B: 'Receptor', R1: 'Router 1', R2: 'Router 2', R3: 'Router 3', R4: 'Router 4' },
    supportsError: true,
    errorToggleLabel: 'Simular error en enlace',
    legend: [
      { color: '#D97706', label: 'Paquete / Buffer lleno' },
      { color: '#1E293B', label: 'Cabecera + CRC' },
      { color: '#059669', label: 'Verificado OK' },
      { color: '#DC2626', label: 'Error / Router caído' },
    ],
  },
  x25: {
    badge: 'PAQUETES CONFIABLES · CAPA 2/3',
    title: 'Conmutación X.25',
    accent: '#059669',
    accentHex: 0x059669,
    desc: 'Circuito virtual con control de errores salto a salto (ACK/REJ). Si falla un nodo activo, el CV se rompe (CLEAR) y renegocia uno nuevo por una ruta sana.',
    unit: 'Paquetes X.25',
    errorCtrl: 'ACK/REJ salto a salto',
    nodeRoles: { A: 'Emisor', B: 'Receptor', R1: 'Nodo X.25', R2: 'Nodo X.25', R3: 'Nodo X.25', R4: 'Nodo X.25' },
    supportsError: true,
    errorToggleLabel: 'Simular error en enlace',
    legend: [
      { color: '#059669', label: 'Paquete X.25 (LAPB+PLP)' },
      { color: '#10B981', label: 'Confirmación ACK' },
      { color: '#DC2626', label: 'REJ / Caída de CV' },
    ],
  },
  frameRelay: {
    badge: 'CONMUTACIÓN RÁPIDA · CAPA 2',
    title: 'Frame Relay (DLCI)',
    accent: '#EA580C',
    accentHex: 0xea580c,
    desc: 'Elimina ACK salto a salto usando DLCI. Si falla un enlace o switch del PVC, descarta tramas y conmuta a un DLCI de respaldo con recuperación extremo a extremo.',
    unit: 'Tramas (DLCI)',
    errorCtrl: 'Descarte + Extremo a extremo',
    nodeRoles: { A: 'Emisor', B: 'Receptor', R1: 'Switch FR', R2: 'Switch FR', R3: 'Switch FR', R4: 'Switch FR' },
    supportsError: true,
    errorToggleLabel: 'Simular error en enlace',
    legend: [
      { color: '#EA580C', label: 'Trama Frame Relay' },
      { color: '#F59E0B', label: 'Circuito Virtual DLCI' },
      { color: '#DC2626', label: 'Descarte / Fallo PVC' },
    ],
  },
  atm: {
    badge: 'CELDAS FIJAS · 53 BYTES',
    title: 'Conmutación de Celdas ATM',
    accent: '#7C3AED',
    accentHex: 0x7c3aed,
    desc: 'Segmenta en celdas fijas de 53 bytes (5B VPI/VCI + 48B carga). Ante fallo de un switch ATM, realiza conmutación de protección hacia una ruta virtual sana.',
    unit: '53 B (5+48)',
    errorCtrl: 'HEC solo cabecera',
    nodeRoles: { A: 'Emisor', B: 'Receptor', R1: 'Switch ATM', R2: 'Switch ATM', R3: 'Switch ATM', R4: 'Switch ATM' },
    supportsError: true,
    errorToggleLabel: 'Simular error en enlace',
    legend: [
      { color: '#7C3AED', label: 'Celda ATM (48B carga)' },
      { color: '#312E81', label: 'Cabecera 5B (VPI/VCI)' },
      { color: '#06B6D4', label: 'Tráfico multiplexado' },
    ],
  },
};

// Build adjacency map from LINK_DEFS
const ADJACENCY = {};
LINK_DEFS.forEach(([a, b]) => {
  if (!ADJACENCY[a]) ADJACENCY[a] = [];
  if (!ADJACENCY[b]) ADJACENCY[b] = [];
  ADJACENCY[a].push(b);
  ADJACENCY[b].push(a);
});

export class NetworkSimulator {
  constructor(scene3d, sound, callbacks = {}) {
    this.scene3d = scene3d;
    this.sound = sound;
    this.cb = callbacks;

    this.mode = 'circuit';
    this.running = false;
    this.paused = false;
    this.completed = false;
    this.speed = 1.0;
    this.injectError = false;
    this.simTimeMs = 0;
    this.runId = 0;

    this.offlineNodes = new Set();
    this.activeNodes = new Set();
    this.movers = [];
    this.timers = [];
    this.state = {};
  }

  /**
   * BFS shortest path avoiding offline nodes.
   * If preferAlternate is true, tries R2/R4 ordering first.
   */
  findPath(start, end, preferAlternate = false) {
    if (this.offlineNodes.has(start) || this.offlineNodes.has(end)) return null;
    const queue = [[start]];
    const visited = new Set([start]);

    while (queue.length > 0) {
      const path = queue.shift();
      const curr = path[path.length - 1];
      if (curr === end) return path;

      let neighbors = [...(ADJACENCY[curr] || [])];
      if (preferAlternate) neighbors.reverse();

      for (const next of neighbors) {
        if (!visited.has(next) && !this.offlineNodes.has(next)) {
          visited.add(next);
          queue.push([...path, next]);
        }
      }
    }
    return null;
  }

  isNodeInUse(nodeId) {
    if (!this.running) return false;
    if (this.activeNodes.has(nodeId)) return true;
    return this.movers.some((m) => m.from === nodeId || m.to === nodeId);
  }

  toggleNode(nodeId) {
    if (nodeId === 'A' || nodeId === 'B') return;

    const turningOff = !this.offlineNodes.has(nodeId);
    if (!turningOff) {
      // Power ON (normal sound + animation)
      this.offlineNodes.delete(nodeId);
      this.sound.playPowerOn();
      this.scene3d.setNodeOffline(nodeId, false, false);
      this._log(`Nodo ${nodeId} encendido y disponible.`, 'ok');
      return;
    }

    // Power OFF: check if active right now!
    const wasActive = this.isNodeInUse(nodeId);
    this.offlineNodes.add(nodeId);

    if (wasActive) {
      // CRASH: dramatic failure sound + shockwave + shake
      this.sound.playNodeCrash();
      this.scene3d.setNodeOffline(nodeId, true, true);
      this._handleActiveNodeCrash(nodeId);
    } else {
      // IDLE: normal subtle power-off sound + smooth dim
      this.sound.playPowerOff();
      this.scene3d.setNodeOffline(nodeId, true, false);
      this._log(`Nodo ${nodeId} apagado (en reposo).`);
    }
  }

  _destroyMoversTouching(nodeId) {
    let destroyed = 0;
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i];
      if (m.from === nodeId || m.to === nodeId) {
        this.scene3d.spawnBurst(m.mesh.position.clone(), 0xdc2626);
        this.scene3d.removeEntityMesh(m.mesh);
        this.movers.splice(i, 1);
        destroyed++;
      }
    }
    return destroyed;
  }

  _clearLinkHighlights() {
    LINK_DEFS.forEach(([a, b]) => {
      if (!this.offlineNodes.has(a) && !this.offlineNodes.has(b)) {
        this.scene3d.setLinkState(a, b, { color: 0xcbd5e1, glow: 0, opacity: 0.72, scale: 1 });
      }
    });
    ['A', 'R1', 'R2', 'R3', 'R4', 'B'].forEach((id) => {
      if (!this.offlineNodes.has(id)) {
        this.scene3d.setNodeAccent(id, 0x94a3b8, 0.12);
        this.scene3d.setNodeBuffer(id, 0);
        this.scene3d.setNodeStatus(id, '');
      }
    });
  }

  _abortWithOutage(phaseMsg, logMsg) {
    this.runId++;
    this.running = false;
    this.paused = false;
    this.completed = false;
    this.activeNodes.clear();
    this.timers = [];
    this.movers.forEach((m) => this.scene3d.removeEntityMesh(m.mesh));
    this.movers = [];
    this._clearLinkHighlights();
    this.cb.onPhase?.(phaseMsg, 'error');
    this._log(logMsg, 'err');
    this.cb.onComplete?.();
  }

  _handleActiveNodeCrash(nodeId) {
    this._destroyMoversTouching(nodeId);
    this.activeNodes.delete(nodeId);

    if (this.mode === 'circuit') {
      // Real-world Circuit Switching: physical dedicated path drops completely!
      this._abortWithOutage(
        `¡Circuito cortado! Falla en ${nodeId}`,
        `FALLA CRÍTICA en ${nodeId}: el circuito físico dedicado se ha interrumpido. Debes iniciar una nueva llamada.`
      );
      return;
    }

    if (this.mode === 'storeForward') {
      // Dynamic datagram rerouting for any affected or pending packets
      this._log(`¡FALLO en ${nodeId}! Routers recalculan ruta dinámica para paquetes afectados.`, 'err');
      const altPath = this.findPath('A', 'B');
      if (!altPath) {
        this._abortWithOutage(
          'Red particionada · Sin ruta disponible',
          `Al caer ${nodeId} no queda ningún camino activo entre Host A y Host B.`
        );
        return;
      }
      // Re-dispatch any packets that were on/using the crashed node
      const st = this.state;
      if (st.onCrash) st.onCrash(nodeId);
      return;
    }

    if (this.mode === 'x25') {
      // Virtual Circuit breaks (CLEAR) -> renegotiate a new VC on healthy path!
      const st = this.state;
      this.runId++;
      this.timers = [];
      this.movers.forEach((m) => this.scene3d.removeEntityMesh(m.mesh));
      this.movers = [];
      this.activeNodes.clear();
      this._clearLinkHighlights();

      const newPath = this.findPath('A', 'B');
      if (!newPath) {
        this._abortWithOutage(
          'CV X.25 caído · Sin ruta disponible',
          `Fallo en ${nodeId} rompió el Circuito Virtual y no hay ruta alternativa hacia Host B.`
        );
        return;
      }
      this._log(`CLEAR INDICATION: fallo en ${nodeId} rompió el CV X.25. Renegociando por ${newPath.join('→')}...`, 'err');
      this._startX25(st.delivered || 0, newPath);
      return;
    }

    if (this.mode === 'frameRelay') {
      const st = this.state;
      this.runId++;
      this.timers = [];
      this.movers.forEach((m) => this.scene3d.removeEntityMesh(m.mesh));
      this.movers = [];
      this.activeNodes.clear();
      this._clearLinkHighlights();

      const newPath = this.findPath('A', 'B');
      if (!newPath) {
        this._abortWithOutage(
          'Fallo de PVC · Sin ruta Frame Relay',
          `Fallo en switch ${nodeId}: PVC DLCI caído y sin ruta de respaldo.`
        );
        return;
      }
      this._log(`Fallo en switch ${nodeId}: tramas perdidas. Conmutando a PVC respaldo DLCI 204 (${newPath.join('→')}).`, 'err');
      this._startFrameRelay(st.delivered || 0, newPath, 'DLCI 204');
      return;
    }

    if (this.mode === 'atm') {
      const st = this.state;
      this.runId++;
      this.timers = [];
      this.movers.forEach((m) => this.scene3d.removeEntityMesh(m.mesh));
      this.movers = [];
      this.activeNodes.clear();
      this._clearLinkHighlights();

      const newPath = this.findPath('A', 'B');
      if (!newPath) {
        this._abortWithOutage(
          'Fallo VPI/VCI · Sin ruta ATM',
          `Fallo en switch ATM ${nodeId}: sin ruta virtual disponible hacia Host B.`
        );
        return;
      }
      this._log(`Fallo en Switch ATM ${nodeId}: protección PNNI conmuta celdas restantes a ${newPath.join('→')}.`, 'err');
      this._startATM(st.delivered || 0, st.dropped || 0, newPath);
    }
  }

  setMode(mode) {
    if (!MODE_META[mode]) return;
    this.mode = mode;
    this.reset();
    const meta = MODE_META[mode];
    Object.entries(meta.nodeRoles).forEach(([id, role]) => {
      this.scene3d.setNodeRole(id, role);
    });
  }

  setSpeed(speed) {
    this.speed = speed;
  }

  setInjectError(enabled) {
    this.injectError = enabled;
  }

  setPaused(paused) {
    this.paused = paused;
  }

  reset() {
    this.runId++;
    this.running = false;
    this.paused = false;
    this.completed = false;
    this.simTimeMs = 0;
    this.activeNodes.clear();
    this.movers = [];
    this.timers = [];
    this.state = {};
    this.scene3d.resetVisuals();
    this.cb.onPhase?.('Listo para transmitir', 'idle');
    this.cb.onRtpcStage?.(-1, false);
    this.cb.onMetrics?.({ timeMs: 0, deliveredText: '0%' });
    this.cb.onClearLog?.();
  }

  start() {
    this.reset();

    // Check connectivity before starting
    const initialPath = this.findPath('A', 'B');
    if (!initialPath) {
      this.sound.playError();
      this.cb.onPhase?.('Sin ruta disponible · Enciende algún nodo', 'error');
      this._log('No existe un camino activo entre Host A y Host B. Haz clic en un nodo apagado para encenderlo.', 'err');
      this.cb.onComplete?.();
      return;
    }

    this.running = true;
    this.paused = false;
    this.completed = false;

    if (this.mode === 'circuit') this._startCircuit(initialPath);
    else if (this.mode === 'storeForward') this._startStoreForward();
    else if (this.mode === 'x25') this._startX25(0, initialPath);
    else if (this.mode === 'frameRelay') this._startFrameRelay(0, initialPath, 'DLCI 102');
    else if (this.mode === 'atm') this._startATM(0, 0, initialPath);
  }

  _schedule(delaySec, fn, ownerNode = null) {
    const rid = this.runId;
    this.timers.push({
      remaining: delaySec,
      ownerNode,
      fn: () => {
        if (rid !== this.runId) return;
        fn();
      },
    });
  }

  _move({
    kind,
    color,
    headerColor,
    from,
    to,
    duration,
    corruptAt = null,
    onCorrupt = null,
    onArrive = null,
    yOffset = 0,
  }) {
    const rid = this.runId;
    const mesh = this.scene3d.createEntityMesh(kind, { color, headerColor });
    const startPos = this.scene3d.getNodePosition(from);
    const endPos = this.scene3d.getNodePosition(to);
    startPos.y += yOffset;
    endPos.y += yOffset;
    mesh.position.copy(startPos);
    this.scene3d.orientAlong(mesh, startPos, endPos);

    const mover = {
      rid,
      from,
      to,
      mesh,
      startPos,
      endPos,
      elapsed: 0,
      duration,
      corruptAt,
      corrupted: false,
      onCorrupt,
      onArrive: () => {
        if (rid !== this.runId) return;
        onArrive?.();
      },
    };
    this.movers.push(mover);
    return mover;
  }

  _highlightPath(path, colorHex, glow = 0.22, scale = 1.35) {
    for (let i = 0; i < path.length - 1; i++) {
      this.scene3d.setLinkState(path[i], path[i + 1], {
        color: colorHex,
        emissive: colorHex,
        glow,
        opacity: 0.95,
        scale,
      });
    }
    path.forEach((n) => {
      if (!this.offlineNodes.has(n)) {
        this.scene3d.setNodeAccent(n, colorHex, 0.45);
      }
    });
  }

  _log(text, type = 'info') {
    this.cb.onLog?.(text, this.simTimeMs, type);
  }

  _finish(summaryText) {
    this.running = false;
    this.completed = true;
    this.activeNodes.clear();
    this.sound.playComplete();
    this.cb.onPhase?.(summaryText, 'done');
    this.cb.onComplete?.();
  }

  // =========================================================================
  // 1. CONMUTACIÓN DE CIRCUITOS (Llamada RTPC completa + Saturación)
  // =========================================================================
  _startCircuit(path) {
    const blue = 0x2563eb;
    const cyan = 0x06b6d4;
    const sky = 0x38bdf8;
    const firstCtl = path[1];
    path.forEach((n) => this.activeNodes.add(n));

    // STAGE 0: Descolgar y tono de marcado
    this.cb.onRtpcStage?.(0, false);
    this.cb.onPhase?.('01 · Descolgar auricular y tono de línea', 'running');
    this._log('Teléfono A descuelga. El bucle local solicita tono de marcado a ' + firstCtl + '.');
    this.scene3d.setNodeAccent('A', blue, 0.5);
    this.scene3d.setNodeStatus('A', 'DESCOLGADO ☎', 'ok');
    this.sound.playDialTone();

    // STAGE 1: Discado DTMF y señalización hacia CTL A
    this._schedule(0.55, () => {
      this.cb.onRtpcStage?.(1, false);
      this.cb.onPhase?.('02 · Discado DTMF y análisis de dirección', 'running');
      this._log('Teléfono A envía dígitos DTMF hacia ' + firstCtl + ' para localizar a Teléfono B.');
      this.scene3d.setNodeStatus('A', 'DISCANDO DTMF', 'ok');
      this.sound.playDTMFSequence();

      this._move({
        kind: 'signal',
        color: sky,
        from: 'A',
        to: firstCtl,
        duration: 0.65,
        onArrive: () => {
          this.scene3d.setLinkState('A', firstCtl, {
            color: blue,
            emissive: blue,
            glow: 0.22,
            opacity: 0.95,
            scale: 1.4,
          });
          this.scene3d.setNodeAccent(firstCtl, blue, 0.5);
          this.scene3d.setNodeStatus(firstCtl, 'ANALIZANDO', 'ok');

          // STAGE 2: Selección de ruta y verificación de saturación troncal
          this._schedule(0.35, () => {
            this.cb.onRtpcStage?.(2, this.injectError);

            if (this.injectError) {
              // TRUNK SATURATION -> CALL BLOCKED!
              this.cb.onPhase?.('Llamada bloqueada · Red troncal saturada', 'error');
              this._log(`¡Red troncal saturada en ${firstCtl}! No hay canales libres hacia Teléfono B.`, 'err');
              this.scene3d.setNodeAccent(firstCtl, 0xdc2626, 0.55);
              this.scene3d.setNodeStatus(firstCtl, 'SATURADO ✕', 'err');
              this.scene3d.triggerNodeRing(firstCtl, 0xdc2626);
              this.sound.playBusyTone();

              this._move({
                kind: 'ack',
                color: 0xdc2626,
                from: firstCtl,
                to: 'A',
                duration: 0.55,
                onArrive: () => {
                  this.scene3d.setLinkState('A', firstCtl, { color: 0xcbd5e1, glow: 0, opacity: 0.72, scale: 1 });
                  this.scene3d.setNodeAccent('A', 0xdc2626, 0.5);
                  this.scene3d.setNodeStatus('A', 'TONO OCUPADO', 'err');
                  this._log('Teléfono A recibe tono de ocupado. Llamada rechazada por falta de circuito.', 'err');
                  this.running = false;
                  this.activeNodes.clear();
                  this.cb.onComplete?.();
                },
              });
              return;
            }

            this.cb.onPhase?.(`03 · Reservando circuito troncal (${path.join('→')})`, 'running');
            this._log(`${firstCtl} reserva canal troncal exclusivo por ruta ${path.join('→')}.`);
            this.scene3d.setNodeStatus(firstCtl, 'RESERVADO', 'ok');
            reserveHop(1);
          });
        },
      });
    });

    const reserveHop = (idx) => {
      const from = path[idx];
      const to = path[idx + 1];
      this._move({
        kind: 'signal',
        color: sky,
        from,
        to,
        duration: 0.55,
        onArrive: () => {
          this.scene3d.setLinkState(from, to, {
            color: blue,
            emissive: blue,
            glow: 0.26,
            opacity: 1,
            scale: 1.5,
          });
          this.scene3d.setNodeAccent(to, blue, 0.5);
          this.sound.playForward();

          if (idx + 1 < path.length - 1) {
            this.scene3d.setNodeStatus(to, 'RESERVADO', 'ok');
            this._log(`${to} conmuta su matriz hacia ${path[idx + 2]}.`);
            reserveHop(idx + 1);
          } else {
            startRinging();
          }
        },
      });
    };

    // STAGE 3: Timbre en Teléfono B y respuesta
    const startRinging = () => {
      this.cb.onRtpcStage?.(3, false);
      this.cb.onPhase?.('04 · Timbre en Teléfono B (esperando respuesta)', 'running');
      this._log('Central de destino activa el timbre en Teléfono B; Teléfono A oye tono de llamada.');
      this.scene3d.setNodeStatus('B', 'TIMBRANDO ☎', 'storing');
      this.scene3d.triggerNodeRing('B', 0x0ea5e9);
      this.sound.playRingback();

      this._schedule(0.45, () => {
        this.scene3d.triggerNodeRing('B', 0x0ea5e9);
      });

      this._schedule(0.95, () => {
        this.scene3d.setNodeAccent('B', 0x059669, 0.55);
        this.scene3d.setNodeStatus('B', 'CONTESTÓ ✓', 'ok');
        this._log('Teléfono B descuelga y contesta. Confirmando circuito dedicado...', 'ok');
        sendAnswerHop(path.length - 1);
      });
    };

    const sendAnswerHop = (idx) => {
      const from = path[idx];
      const to = path[idx - 1];
      this._move({
        kind: 'ack',
        color: 0x059669,
        from,
        to,
        duration: 0.38,
        onArrive: () => {
          if (idx - 1 > 0) sendAnswerHop(idx - 1);
          else startConversation();
        },
      });
    };

    // STAGE 4: Conversación bidireccional (Voz A <-> B simultánea)
    const startConversation = () => {
      this.cb.onRtpcStage?.(4, false);
      this.cb.onPhase?.('05 · Conversación: voz bidireccional (A ↔ B)', 'running');
      this._log(`Circuito dedicado activo (${path.join('→')}). Voz en ambos sentidos sin buffering.`, 'ok');
      this.scene3d.setNodeStatus('A', 'VOZ A → B', 'ok');
      path.slice(1, -1).forEach((mid) => this.scene3d.setNodeStatus(mid, 'PASO DIRECTO', 'ok'));
      this.scene3d.setNodeStatus('B', 'VOZ B → A', 'ok');

      const pairs = 6;
      const totalPulses = pairs * 2;
      let arrived = 0;

      const onPulseDone = () => {
        arrived++;
        const pct = Math.round((arrived / totalPulses) * 100);
        this.cb.onMetrics?.({ timeMs: this.simTimeMs, deliveredText: `${pct}%` });
        if (arrived === totalPulses) {
          startHangup();
        }
      };

      const glideForward = (hopIdx) => {
        this._move({
          kind: 'stream',
          color: 0x1d4ed8,
          from: path[hopIdx],
          to: path[hopIdx + 1],
          duration: 0.4,
          yOffset: 0.1,
          onArrive: () => {
            if (hopIdx + 1 < path.length - 1) glideForward(hopIdx + 1);
            else onPulseDone();
          },
        });
      };

      const glideReturn = (hopIdx) => {
        this._move({
          kind: 'stream',
          color: cyan,
          from: path[hopIdx],
          to: path[hopIdx - 1],
          duration: 0.4,
          yOffset: -0.1,
          onArrive: () => {
            if (hopIdx - 1 > 0) glideReturn(hopIdx - 1);
            else onPulseDone();
          },
        });
      };

      for (let i = 0; i < pairs; i++) {
        this._schedule(i * 0.46, () => {
          if (i % 2 === 0) this.sound.playVoicePulse(false);
          glideForward(0);
        });
        this._schedule(i * 0.46 + 0.22, () => {
          if (i % 2 === 1) this.sound.playVoicePulse(true);
          glideReturn(path.length - 1);
        });
      }
    };

    // STAGE 5: Cuelgue y liberación de recursos
    const startHangup = () => {
      this.cb.onRtpcStage?.(5, false);
      this.cb.onPhase?.('06 · Cuelgue y liberación de matrices', 'running');
      this._log('Fin de la conversación. Teléfono A cuelga y libera el circuito dedicado.');
      this.scene3d.setNodeStatus('A', 'COLGANDO', 'off');
      this.sound.playHangup();

      const releaseHop = (idx) => {
        const from = path[idx];
        const to = path[idx + 1];
        this._move({
          kind: 'signal',
          color: 0x64748b,
          from,
          to,
          duration: 0.45,
          onArrive: () => {
            this.scene3d.setLinkState(from, to, { color: 0xcbd5e1, glow: 0, opacity: 0.72, scale: 1 });
            this.scene3d.setNodeAccent(from, 0x94a3b8, 0.12);
            this.scene3d.setNodeStatus(from, '');
            if (idx + 1 < path.length - 1) {
              releaseHop(idx + 1);
            } else {
              this.scene3d.setNodeAccent(to, 0x059669, 0.45);
              this.scene3d.setNodeStatus(to, 'LIBERADO ✓', 'ok');
              this._log('Matrices desconectadas. Recursos troncales libres para nuevas llamadas.', 'ok');
              this._finish('Llamada finalizada · Circuito liberado');
            }
          },
        });
      };
      releaseHop(0);
    };
  }

  // =========================================================================
  // 2. ENTRAMADO STORE & FORWARD (Enrutamiento dinámico por salto)
  // =========================================================================
  _startStoreForward() {
    const amber = 0xd97706;
    const total = 3;
    let delivered = 0;

    const packets = [
      { id: 'P1', preferAlt: false, delay: 0, willCorrupt: false, status: 'pending', currentNode: 'A' },
      { id: 'P2', preferAlt: true, delay: 0.85, willCorrupt: this.injectError, status: 'pending', currentNode: 'A' },
      { id: 'P3', preferAlt: false, delay: 1.9, willCorrupt: false, status: 'pending', currentNode: 'A' },
    ];

    this.cb.onPhase?.('Transmitiendo paquetes con almacenamiento completo', 'running');
    this._log('Host A segmenta el mensaje en 3 paquetes con enrutamiento independiente.');
    this.scene3d.setNodeAccent('A', amber, 0.45);

    const launchFrom = (pkt, currNode) => {
      if (pkt.status === 'done') return;
      const dynPath = this.findPath(currNode, 'B', pkt.preferAlt);
      if (!dynPath || dynPath.length < 2) {
        this._abortWithOutage(
          'Red particionada · Sin ruta disponible',
          `${pkt.id} no encuentra ningún camino activo hacia Host B.`
        );
        return;
      }

      const from = dynPath[0];
      const to = dynPath[1];
      pkt.currentNode = from;
      pkt.nextNode = to;
      pkt.status = 'transit';
      this.activeNodes.add(from);
      this.activeNodes.add(to);

      const isCorruptHop = pkt.willCorrupt && from !== 'A' && to !== 'B';

      this.scene3d.setLinkState(from, to, {
        color: amber,
        emissive: amber,
        glow: 0.14,
        opacity: 0.9,
        scale: 1.25,
      });

      let corrupted = false;
      this._move({
        kind: 'packet',
        color: amber,
        headerColor: 0x1e293b,
        from,
        to,
        duration: 0.95,
        corruptAt: isCorruptHop ? 0.52 : null,
        onCorrupt: (mesh) => {
          corrupted = true;
          pkt.willCorrupt = false;
          mesh.children[0].material.color.setHex(0xdc2626);
          mesh.children[0].material.emissive.setHex(0xdc2626);
          this.sound.playError();
          this._log(`¡Ruido en enlace ${from}→${to}! Bits alterados en ${pkt.id}.`, 'err');
        },
        onArrive: () => {
          if (!this.offlineNodes.has(from) && !this.offlineNodes.has(to)) {
            this.scene3d.setLinkState(from, to, { color: 0xcbd5e1, glow: 0, opacity: 0.72, scale: 1 });
          }
          if (this.offlineNodes.has(to)) return;

          if (to === 'B') {
            pkt.status = 'done';
            delivered++;
            this.sound.playForward();
            this.scene3d.setNodeAccent('B', 0x059669, 0.45);
            this.scene3d.setNodeStatus('B', `RECIBIDO ${delivered}/${total}`, 'ok');
            this._log(`${pkt.id} llegó íntegro a Host B.`, 'ok');
            this.cb.onMetrics?.({
              timeMs: this.simTimeMs,
              deliveredText: `${Math.round((delivered / total) * 100)}%`,
            });
            if (delivered === total) {
              this._finish('Todos los paquetes almacenados y entregados');
            }
            return;
          }

          // STORE phase in router `to`
          pkt.currentNode = to;
          pkt.nextNode = null;
          pkt.status = 'buffering';
          this.sound.playStore();
          this.scene3d.setNodeAccent(to, amber, 0.5);
          this._log(`${to} recibe ${pkt.id} completo en su buffer antes de reenviar.`);

          const storeDuration = 1.05;
          const steps = 6;
          for (let s = 1; s <= steps; s++) {
            this._schedule(
              (storeDuration / steps) * s,
              () => {
                if (this.offlineNodes.has(to)) return;
                const ratio = s / steps;
                this.scene3d.setNodeBuffer(to, ratio, corrupted ? 0xdc2626 : amber);
                this.scene3d.setNodeStatus(to, `BUFFER ${Math.round(ratio * 100)}%`, corrupted ? 'err' : 'storing');
              },
              to
            );
          }

          this._schedule(
            storeDuration + 0.15,
            () => {
              if (this.offlineNodes.has(to)) return;
              if (corrupted) {
                this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
                this.scene3d.setNodeBuffer(to, 0);
                this.scene3d.setNodeAccent(to, 0xdc2626, 0.5);
                this.scene3d.setNodeStatus(to, 'CRC ERROR ✕', 'err');
                this.sound.playError();
                this._log(`${to} detecta CRC inválido en ${pkt.id} y lo descarta. Reenviando desde A.`, 'err');

                this._schedule(0.75, () => {
                  if (!this.offlineNodes.has(to)) {
                    this.scene3d.setNodeStatus(to, '');
                    this.scene3d.setNodeAccent(to, 0x94a3b8, 0.12);
                  }
                  pkt.id = `${pkt.id}*`;
                  launchFrom(pkt, 'A');
                });
              } else {
                this.scene3d.setNodeStatus(to, 'CRC OK → ENVÍA', 'ok');
                this.scene3d.setNodeAccent(to, 0x059669, 0.45);
                this.sound.playForward();

                this._schedule(
                  0.28,
                  () => {
                    if (this.offlineNodes.has(to)) return;
                    this.scene3d.setNodeBuffer(to, 0);
                    this.scene3d.setNodeStatus(to, '');
                    launchFrom(pkt, to);
                  },
                  to
                );
              }
            },
            to
          );
        },
      });
    };

    // Crash recovery callback for Store & Forward
    this.state.onCrash = (crashedNode) => {
      // Cancel buffered timers belonging to the crashed router
      this.timers = this.timers.filter((t) => t.ownerNode !== crashedNode);

      // Re-route any packet that was lost inside or heading to/from crashedNode
      packets.forEach((pkt) => {
        if (pkt.status !== 'done' && (pkt.currentNode === crashedNode || pkt.nextNode === crashedNode)) {
          pkt.id = pkt.id.endsWith('*') ? pkt.id : `${pkt.id}*`;
          this._log(`${pkt.id} perdido por caída de ${crashedNode}. Reenviando por ruta alternativa desde A.`, 'warn');
          this._schedule(0.5, () => launchFrom(pkt, 'A'));
        }
      });
    };

    packets.forEach((pkt) => {
      this._schedule(pkt.delay, () => {
        const previewPath = this.findPath('A', 'B', pkt.preferAlt);
        if (previewPath) {
          this._log(`Host A inyecta ${pkt.id} hacia ${previewPath[1]}.`);
        }
        launchFrom(pkt, 'A');
      });
    });
  }

  // =========================================================================
  // 3. CONMUTACIÓN DE PAQUETES X.25
  // =========================================================================
  _startX25(alreadyDelivered = 0, path = null) {
    const usePath = path || this.findPath('A', 'B');
    if (!usePath) {
      this._abortWithOutage('CV X.25 caído · Sin ruta disponible', 'No hay ruta activa para establecer el CV X.25.');
      return;
    }

    const green = 0x059669;
    const totalPackets = 3;
    let delivered = alreadyDelivered;
    this.state = { delivered };
    usePath.forEach((n) => this.activeNodes.add(n));

    this.cb.onPhase?.(`Estableciendo Circuito Virtual X.25 (${usePath.join('→')})...`, 'running');
    this._log(`Host A envía CALL REQUEST por ${usePath.join('→')}.`);
    this.sound.playSetup();

    const setupHop = (idx) => {
      this._move({
        kind: 'signal',
        color: green,
        from: usePath[idx],
        to: usePath[idx + 1],
        duration: 0.45,
        onArrive: () => {
          this.scene3d.setLinkState(usePath[idx], usePath[idx + 1], {
            color: green,
            emissive: green,
            glow: 0.18,
            opacity: 0.9,
            scale: 1.3,
          });
          this.scene3d.setNodeAccent(usePath[idx + 1], green, 0.4);
          if (idx + 1 < usePath.length - 1) {
            setupHop(idx + 1);
          } else {
            this._log(`Circuito Virtual X.25 activo (${usePath.join('→')}). Control ACK salto a salto.`, 'ok');
            this.cb.onPhase?.('X.25: Control de errores LAPB salto a salto', 'running');
            sendPacket(delivered + 1, this.injectError);
          }
        },
      });
    };

    const sendPacket = (pktNum, allowError) => {
      if (pktNum > totalPackets) {
        this._finish('X.25 completado · 100% confiable salto a salto');
        return;
      }

      const willCorrupt = allowError && pktNum === 2;
      let errorDone = false;

      const doHop = (hopIdx) => {
        const from = usePath[hopIdx];
        const to = usePath[hopIdx + 1];
        const corruptThis = willCorrupt && !errorDone && hopIdx === 1;

        this._log(`X.25 Paquete #${pktNum}: ${from} → ${to}`);
        let isCorrupted = false;

        this._move({
          kind: 'packet',
          color: green,
          headerColor: 0x064e3b,
          from,
          to,
          duration: 0.85,
          corruptAt: corruptThis ? 0.5 : null,
          onCorrupt: (mesh) => {
            isCorrupted = true;
            errorDone = true;
            mesh.children[0].material.color.setHex(0xdc2626);
            mesh.children[0].material.emissive.setHex(0xdc2626);
            this.sound.playError();
            this._log(`Error de transmisión en Paquete #${pktNum} (${from}→${to}).`, 'err');
          },
          onArrive: () => {
            this.sound.playStore();
            this.scene3d.setNodeBuffer(to, 0.85, isCorrupted ? 0xdc2626 : green);
            this.scene3d.setNodeStatus(to, isCorrupted ? 'ERROR · REJ' : 'VERIF. LAPB', isCorrupted ? 'err' : 'storing');

            this._schedule(0.55, () => {
              this.scene3d.setNodeBuffer(to, 0);

              if (isCorrupted) {
                this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
                this._log(`${to} envía REJ (NACK) a ${from} solicitando retransmisión local.`, 'err');
                this._move({
                  kind: 'ack',
                  color: 0xdc2626,
                  from: to,
                  to: from,
                  duration: 0.55,
                  onArrive: () => {
                    this.sound.playError();
                    this.scene3d.setNodeStatus(from, 'RETRANSMITE', 'err');
                    this._log(`${from} retransmite Paquete #${pktNum} desde su buffer local.`, 'warn');
                    this._schedule(0.4, () => {
                      this.scene3d.setNodeStatus(from, '');
                      this.scene3d.setNodeStatus(to, '');
                      doHop(hopIdx);
                    });
                  },
                });
                return;
              }

              this.scene3d.setNodeStatus(to, 'ENVÍA ACK ✓', 'ok');
              this.sound.playAck();
              this._log(`${to} valida Paquete #${pktNum} y envía ACK a ${from}.`, 'ok');

              this._move({
                kind: 'ack',
                color: 0x10b981,
                from: to,
                to: from,
                duration: 0.48,
                onArrive: () => {
                  this.scene3d.setNodeStatus(to, '');
                  if (hopIdx + 1 < usePath.length - 1) {
                    doHop(hopIdx + 1);
                  } else {
                    delivered++;
                    this.state.delivered = delivered;
                    this.scene3d.setNodeStatus('B', `X.25 ${delivered}/${totalPackets}`, 'ok');
                    this.cb.onMetrics?.({
                      timeMs: this.simTimeMs,
                      deliveredText: `${Math.round((delivered / totalPackets) * 100)}%`,
                    });
                    if (delivered < totalPackets) {
                      this._schedule(0.25, () => sendPacket(pktNum + 1, allowError));
                    } else {
                      this._finish('X.25 completado · 100% confiable salto a salto');
                    }
                  }
                },
              });
            });
          },
        });
      };

      doHop(0);
    };

    setupHop(0);
  }

  // =========================================================================
  // 4. FRAME RELAY (DLCI)
  // =========================================================================
  _startFrameRelay(alreadyDelivered = 0, path = null, dlciName = 'DLCI 102') {
    const usePath = path || this.findPath('A', 'B');
    if (!usePath) {
      this._abortWithOutage('Fallo de PVC · Sin ruta Frame Relay', 'No hay ruta disponible para el PVC Frame Relay.');
      return;
    }

    const orange = 0xea580c;
    const totalFrames = 4;
    let delivered = alreadyDelivered;
    let droppedFrameId = null;
    this.state = { delivered };
    usePath.forEach((n) => this.activeNodes.add(n));

    this._highlightPath(usePath, orange, 0.16, 1.25);
    this.cb.onPhase?.(`Frame Relay: Reenvío rápido por ${dlciName} sin ACK`, 'running');
    this._log(`PVC ${dlciName} activo (${usePath.join('→')}). Sin confirmaciones intermedias.`);
    this.sound.playSetup();

    const sendFrame = (frameNum, isRetransmit = false) => {
      const label = isRetransmit ? `F${frameNum}*` : `F${frameNum}`;
      const willCorrupt = this.injectError && !isRetransmit && frameNum === 2 && alreadyDelivered === 0;

      const hop = (hopIdx) => {
        const from = usePath[hopIdx];
        const to = usePath[hopIdx + 1];
        let corrupted = false;

        this._move({
          kind: 'frame',
          color: orange,
          headerColor: 0x7c2d12,
          from,
          to,
          duration: 0.56,
          corruptAt: willCorrupt && hopIdx === 1 ? 0.5 : null,
          onCorrupt: (mesh) => {
            corrupted = true;
            mesh.children[0].material.color.setHex(0xdc2626);
            mesh.children[0].material.emissive.setHex(0xdc2626);
            this.sound.playError();
            this._log(`Interferencia corrompe trama ${label} en ${from}→${to}.`, 'err');
          },
          onArrive: () => {
            if (to === 'B') {
              delivered++;
              this.state.delivered = delivered;
              this.sound.playForward();
              this.scene3d.setNodeStatus('B', `DLCI ${delivered}/${totalFrames}`, 'ok');
              this._log(`Trama ${label} entregada en Host B.`, 'ok');
              this.cb.onMetrics?.({
                timeMs: this.simTimeMs,
                deliveredText: `${Math.round((delivered / totalFrames) * 100)}%`,
              });

              if (delivered >= totalFrames) {
                this._finish('Frame Relay completado · Baja latencia');
              } else if (droppedFrameId !== null && delivered === totalFrames - 1 && !isRetransmit) {
                this._schedule(0.45, () => {
                  this.cb.onPhase?.('Capa superior (extremo a extremo) recupera trama perdida', 'running');
                  this._log(`Host B detecta falta de F${droppedFrameId} y pide reenvío extremo a extremo a Host A.`, 'warn');
                  this.scene3d.setNodeStatus('B', `FALTA F${droppedFrameId}`, 'err');

                  const e2eBack = (idx) => {
                    this._move({
                      kind: 'ack',
                      color: 0xf59e0b,
                      from: usePath[idx],
                      to: usePath[idx - 1],
                      duration: 0.34,
                      onArrive: () => {
                        if (idx - 1 > 0) e2eBack(idx - 1);
                        else {
                          this._log(`Host A retransmite F${droppedFrameId} (recuperación extremo a extremo).`, 'warn');
                          sendFrame(droppedFrameId, true);
                        }
                      },
                    });
                  };
                  e2eBack(usePath.length - 1);
                });
              }
              return;
            }

            if (corrupted) {
              droppedFrameId = frameNum;
              this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
              this.scene3d.setNodeStatus(to, 'FCS ERR · DESCARTE', 'err');
              this.sound.playError();
              this._log(`${to} detecta error FCS en ${label} y la DESCARTA silenciosamente (sin NACK).`, 'err');
              this._schedule(0.9, () => this.scene3d.setNodeStatus(to, ''));
              return;
            }

            this.scene3d.setNodeStatus(to, `${dlciName} →`, 'storing');
            this.sound.playForward();
            this._schedule(0.14, () => {
              this.scene3d.setNodeStatus(to, '');
              hop(hopIdx + 1);
            });
          },
        });
      };

      hop(0);
    };

    const startFrame = alreadyDelivered + 1;
    for (let f = startFrame; f <= totalFrames; f++) {
      this._schedule((f - startFrame) * 0.55, () => {
        this._log(`Host A envía trama F${f} (${dlciName}).`);
        sendFrame(f, false);
      });
    }
  }

  // =========================================================================
  // 5. CONMUTACIÓN DE CELDAS ATM (53 BYTES)
  // =========================================================================
  _startATM(alreadyDelivered = 0, alreadyDropped = 0, path = null) {
    const mainPath = path || this.findPath('A', 'B');
    if (!mainPath) {
      this._abortWithOutage('Fallo VPI/VCI · Sin ruta ATM', 'Sin ruta virtual ATM disponible.');
      return;
    }

    const violet = 0x7c3aed;
    const cyan = 0x06b6d4;
    const totalCells = 10;
    let delivered = alreadyDelivered;
    let dropped = alreadyDropped;
    this.state = { delivered, dropped };
    mainPath.forEach((n) => this.activeNodes.add(n));

    this._highlightPath(mainPath, violet, 0.22, 1.35);

    // Optional background multiplexed cells only if R2, R3, R4 are online
    const muxPath = ['R2', 'R3', 'R4'];
    const muxAvailable = muxPath.every((n) => !this.offlineNodes.has(n));
    if (muxAvailable) {
      this.scene3d.setLinkState('R2', 'R3', { color: cyan, emissive: cyan, glow: 0.1, opacity: 0.8, scale: 1.1 });
      this.scene3d.setLinkState('R3', 'R4', { color: cyan, emissive: cyan, glow: 0.1, opacity: 0.8, scale: 1.1 });
      for (let m = 0; m < 4; m++) {
        this._schedule(0.35 + m * 0.62, () => {
          const moveMux = (idx) => {
            if (this.offlineNodes.has(muxPath[idx]) || this.offlineNodes.has(muxPath[idx + 1])) return;
            this._move({
              kind: 'cell',
              color: cyan,
              headerColor: 0x155e75,
              from: muxPath[idx],
              to: muxPath[idx + 1],
              duration: 0.44,
              yOffset: 0.22,
              onArrive: () => {
                if (idx + 1 < muxPath.length - 1) moveMux(idx + 1);
              },
            });
          };
          moveMux(0);
        });
      }
    }

    this.cb.onPhase?.(`ATM: Celdas fijas de 53 bytes (${mainPath.join('→')})`, 'running');
    if (alreadyDelivered === 0) {
      this._log(`Host A segmenta el tráfico en 10 celdas uniformes de 53B por ${mainPath.join('→')}.`);
    }
    this.scene3d.setNodeStatus('A', '53B · VPI 1/VCI 32', 'atm');
    mainPath.slice(1, -1).forEach((mid) => this.scene3d.setNodeStatus(mid, 'HW SWITCH', 'atm'));
    this.sound.playSetup();

    const checkDone = () => {
      if (delivered + dropped >= totalCells) {
        const pct = Math.round((delivered / totalCells) * 100);
        this.cb.onMetrics?.({ timeMs: this.simTimeMs, deliveredText: `${delivered}/${totalCells} (${pct}%)` });
        this._finish(
          dropped > 0
            ? `ATM completado · ${delivered}/${totalCells} celdas (${dropped} descartada por HEC)`
            : 'ATM completado · Flujo determinista de 53 bytes'
        );
      }
    };

    const startCell = delivered + dropped + 1;
    if (startCell > totalCells) {
      checkDone();
      return;
    }

    for (let c = startCell; c <= totalCells; c++) {
      this._schedule((c - startCell) * 0.27, () => {
        const willCorrupt = this.injectError && c === 5 && alreadyDropped === 0;
        this.sound.playCell(c);

        const moveCell = (hopIdx) => {
          const from = mainPath[hopIdx];
          const to = mainPath[hopIdx + 1];
          let corrupted = false;

          this._move({
            kind: 'cell',
            color: violet,
            headerColor: 0x312e81,
            from,
            to,
            duration: 0.4,
            corruptAt: willCorrupt && hopIdx === 1 ? 0.5 : null,
            onCorrupt: (mesh) => {
              corrupted = true;
              mesh.children[1].material.color.setHex(0xdc2626);
              mesh.children[0].material.color.setHex(0xdc2626);
              this.sound.playError();
              this._log(`Error en cabecera (HEC) de Celda #${c} en ${from}→${to}.`, 'err');
            },
            onArrive: () => {
              if (to === 'B') {
                delivered++;
                this.state.delivered = delivered;
                this.scene3d.setNodeStatus('B', `CELDAS ${delivered}/${totalCells}`, 'atm');
                const pct = Math.round((delivered / totalCells) * 100);
                this.cb.onMetrics?.({ timeMs: this.simTimeMs, deliveredText: `${delivered}/${totalCells} (${pct}%)` });
                if (c === 1) this._log('Primera celda de 53B recibida con latencia mínima.', 'ok');
                checkDone();
                return;
              }

              if (corrupted) {
                dropped++;
                this.state.dropped = dropped;
                this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
                this.scene3d.setNodeStatus(to, 'HEC ERR · DROP', 'err');
                this._log(`${to} descarta Celda #${c} por fallo HEC sin detener el flujo.`, 'err');
                this._schedule(0.7, () => {
                  if (!this.offlineNodes.has(to)) this.scene3d.setNodeStatus(to, 'HW SWITCH', 'atm');
                });
                checkDone();
                return;
              }

              moveCell(hopIdx + 1);
            },
          });
        };

        moveCell(0);
      });
    }
  }

  // =========================================================================
  // FRAME UPDATE LOOP
  // =========================================================================
  update(rawDt) {
    if (!this.running || this.paused) return;

    const dt = Math.min(rawDt, 0.05) * this.speed;
    this.simTimeMs += dt * 100;

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.remaining -= dt;
      if (t.remaining <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }

    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i];
      m.elapsed += dt;
      const progress = Math.min(1, m.elapsed / m.duration);
      m.mesh.position.lerpVectors(m.startPos, m.endPos, progress);

      if (m.corruptAt !== null && !m.corrupted && progress >= m.corruptAt) {
        m.corrupted = true;
        m.onCorrupt?.(m.mesh);
      }

      if (progress >= 1) {
        this.movers.splice(i, 1);
        this.scene3d.removeEntityMesh(m.mesh);
        m.onArrive?.();
      }
    }

    this.cb.onTimeTick?.(this.simTimeMs);
  }
}
