/**
 * Network Switching Simulator Engine
 * Supports 5 interactive modes:
 *  - circuit      (Conmutación de Circuitos)
 *  - storeForward (Entramado Store and Forward)
 *  - x25          (Conmutación de Paquetes X.25)
 *  - frameRelay   (Frame Relay)
 *  - atm          (Conmutación de Celdas ATM - 53 bytes)
 */

export const MODE_META = {
  circuit: {
    badge: 'CAMINO DEDICADO',
    title: 'Conmutación de Circuitos',
    accent: '#2563EB',
    accentHex: 0x2563eb,
    desc: 'Establece y reserva un canal exclusivo extremo a extremo antes de transmitir. Los datos fluyen de forma continua sin almacenamiento en los nodos intermedios.',
    unit: 'Flujo continuo',
    errorCtrl: 'No en red',
    nodeRoles: { R1: 'Central 1', R2: 'Central 2', R3: 'Central 3', R4: 'Central 4' },
    supportsError: false,
    legend: [
      { color: '#2563EB', label: 'Circuito reservado' },
      { color: '#38BDF8', label: 'Señalización (Setup / Fin)' },
      { color: '#1D4ED8', label: 'Flujo continuo de datos' },
    ],
  },
  storeForward: {
    badge: 'ALMACENAMIENTO Y REENVÍO',
    title: 'Entramado Store & Forward',
    accent: '#D97706',
    accentHex: 0xd97706,
    desc: 'Cada router recibe y almacena el paquete completo en su buffer (0%→100%), verifica integridad (CRC) y solo entonces lo reenvía por el siguiente enlace.',
    unit: 'Paquetes var.',
    errorCtrl: 'CRC por salto',
    nodeRoles: { R1: 'Router 1', R2: 'Router 2', R3: 'Router 3', R4: 'Router 4' },
    supportsError: true,
    legend: [
      { color: '#D97706', label: 'Paquete / Buffer lleno' },
      { color: '#1E293B', label: 'Cabecera + CRC' },
      { color: '#059669', label: 'Verificado OK' },
      { color: '#DC2626', label: 'Error CRC / Descarte' },
    ],
  },
  x25: {
    badge: 'PAQUETES CONFIABLES · CAPA 2/3',
    title: 'Conmutación X.25',
    accent: '#059669',
    accentHex: 0x059669,
    desc: 'Orientado a circuito virtual con estricto control de errores y flujo salto a salto (LAPB/PLP). Cada nodo confirma con ACK y retransmite localmente si hay error.',
    unit: 'Paquetes X.25',
    errorCtrl: 'ACK/REJ salto a salto',
    nodeRoles: { R1: 'Nodo X.25', R2: 'Nodo X.25', R3: 'Nodo X.25', R4: 'Nodo X.25' },
    supportsError: true,
    legend: [
      { color: '#059669', label: 'Paquete X.25 (LAPB+PLP)' },
      { color: '#10B981', label: 'Confirmación ACK' },
      { color: '#DC2626', label: 'Error → REJ y retransmisión' },
    ],
  },
  frameRelay: {
    badge: 'CONMUTACIÓN RÁPIDA · CAPA 2',
    title: 'Frame Relay (DLCI)',
    accent: '#EA580C',
    accentHex: 0xea580c,
    desc: 'Elimina los ACK salto a salto de X.25 para reducir latencia. Usa circuitos virtuales DLCI; si una trama llega dañada, el nodo simplemente la descarta y los extremos recuperan.',
    unit: 'Tramas (DLCI)',
    errorCtrl: 'Descarte + Extremo a extremo',
    nodeRoles: { R1: 'Switch FR', R2: 'Switch FR', R3: 'Switch FR', R4: 'Switch FR' },
    supportsError: true,
    legend: [
      { color: '#EA580C', label: 'Trama Frame Relay' },
      { color: '#F59E0B', label: 'Circuito Virtual DLCI' },
      { color: '#DC2626', label: 'Fallo FCS → Descarte silencioso' },
    ],
  },
  atm: {
    badge: 'CELDAS FIJAS · 53 BYTES',
    title: 'Conmutación de Celdas ATM',
    accent: '#7C3AED',
    accentHex: 0x7c3aed,
    desc: 'Segmenta la información en celdas uniformes de 53 bytes (5B cabecera VPI/VCI + 48B carga). Permite conmutación por hardware ultrarrápida, determinista y multiplexada.',
    unit: '53 B (5+48)',
    errorCtrl: 'HEC solo cabecera',
    nodeRoles: { R1: 'Switch ATM', R2: 'Switch ATM', R3: 'Switch ATM', R4: 'Switch ATM' },
    supportsError: true,
    legend: [
      { color: '#7C3AED', label: 'Celda ATM (48B carga)' },
      { color: '#312E81', label: 'Cabecera 5B (VPI/VCI)' },
      { color: '#06B6D4', label: 'Tráfico multiplexado' },
    ],
  },
};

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

    // Active animated tasks
    this.movers = [];
    this.timers = [];
    this.state = {};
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
    this.running = false;
    this.paused = false;
    this.completed = false;
    this.simTimeMs = 0;
    this.movers = [];
    this.timers = [];
    this.state = {};
    this.scene3d.resetVisuals();
    this.cb.onPhase?.('Listo para transmitir', 'idle');
    this.cb.onMetrics?.({ timeMs: 0, deliveredText: '0%' });
    this.cb.onClearLog?.();
  }

  start() {
    this.reset();
    this.running = true;
    this.paused = false;
    this.completed = false;

    if (this.mode === 'circuit') this._startCircuit();
    else if (this.mode === 'storeForward') this._startStoreForward();
    else if (this.mode === 'x25') this._startX25();
    else if (this.mode === 'frameRelay') this._startFrameRelay();
    else if (this.mode === 'atm') this._startATM();
  }

  _schedule(delaySec, fn) {
    this.timers.push({ remaining: delaySec, fn });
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
    const mesh = this.scene3d.createEntityMesh(kind, { color, headerColor });
    const startPos = this.scene3d.getNodePosition(from);
    const endPos = this.scene3d.getNodePosition(to);
    startPos.y += yOffset;
    endPos.y += yOffset;
    mesh.position.copy(startPos);
    this.scene3d.orientAlong(mesh, startPos, endPos);

    const mover = {
      mesh,
      startPos,
      endPos,
      elapsed: 0,
      duration,
      corruptAt,
      corrupted: false,
      onCorrupt,
      onArrive,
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
    path.forEach((n) => this.scene3d.setNodeAccent(n, colorHex, 0.45));
  }

  _log(text, type = 'info') {
    this.cb.onLog?.(text, this.simTimeMs, type);
  }

  _finish(summaryText) {
    this.running = false;
    this.completed = true;
    this.sound.playComplete();
    this.cb.onPhase?.(summaryText, 'done');
    this.cb.onComplete?.();
  }

  // =========================================================================
  // 1. CONMUTACIÓN DE CIRCUITOS
  // =========================================================================
  _startCircuit() {
    const path = ['A', 'R1', 'R3', 'B'];
    const blue = 0x2563eb;
    const cyan = 0x0ea5e9;

    this.cb.onPhase?.('Fase 1/3: Estableciendo circuito dedicado...', 'running');
    this._log('Host A envía señal CALL SETUP hacia Host B.');
    this.sound.playSetup();
    this.scene3d.setNodeAccent('A', blue, 0.5);
    this.scene3d.setNodeStatus('A', 'CALL SETUP', 'ok');

    // Step through setup hops
    const sendSetupHop = (idx) => {
      const from = path[idx];
      const to = path[idx + 1];
      this._move({
        kind: 'signal',
        color: cyan,
        from,
        to,
        duration: 0.65,
        onArrive: () => {
          this.scene3d.setLinkState(from, to, {
            color: blue,
            emissive: blue,
            glow: 0.26,
            opacity: 1,
            scale: 1.5,
          });
          this.scene3d.setNodeAccent(to, blue, 0.5);
          this.scene3d.setNodeStatus(to, to === 'B' ? 'ACEPTADO' : 'RESERVADO', 'ok');
          this.sound.playForward();

          if (idx + 1 < path.length - 1) {
            this._log(`${to} reserva ancho de banda exclusivo hacia ${path[idx + 2]}.`);
            sendSetupHop(idx + 1);
          } else {
            this._log('Host B acepta la llamada. Confirmando circuito...', 'ok');
            sendAcceptHop(path.length - 1);
          }
        },
      });
    };

    const sendAcceptHop = (idx) => {
      const from = path[idx];
      const to = path[idx - 1];
      this._move({
        kind: 'ack',
        color: 0x059669,
        from,
        to,
        duration: 0.45,
        onArrive: () => {
          if (idx - 1 > 0) {
            sendAcceptHop(idx - 1);
          } else {
            startDataStream();
          }
        },
      });
    };

    const startDataStream = () => {
      this.cb.onPhase?.('Fase 2/3: Transferencia continua sin buffering', 'running');
      this._log('Circuito establecido (A→R1→R3→B). Flujo continuo activo.', 'ok');
      this.scene3d.setNodeStatus('A', 'TRANSMITIENDO', 'ok');
      this.scene3d.setNodeStatus('R1', 'PASO DIRECTO', 'ok');
      this.scene3d.setNodeStatus('R3', 'PASO DIRECTO', 'ok');
      this.scene3d.setNodeStatus('B', 'RECIBIENDO', 'ok');

      const totalPulses = 10;
      let arrived = 0;

      for (let i = 0; i < totalPulses; i++) {
        this._schedule(i * 0.28, () => {
          if (i % 2 === 0) this.sound.playDataPulse();
          const glide = (hopIdx) => {
            this._move({
              kind: 'stream',
              color: 0x1d4ed8,
              from: path[hopIdx],
              to: path[hopIdx + 1],
              duration: 0.42,
              onArrive: () => {
                if (hopIdx + 1 < path.length - 1) {
                  glide(hopIdx + 1);
                } else {
                  arrived++;
                  const pct = Math.round((arrived / totalPulses) * 100);
                  this.cb.onMetrics?.({ timeMs: this.simTimeMs, deliveredText: `${pct}%` });
                  if (arrived === totalPulses) {
                    startTeardown();
                  }
                }
              },
            });
          };
          glide(0);
        });
      }
    };

    const startTeardown = () => {
      this.cb.onPhase?.('Fase 3/3: Liberando circuito (Teardown)...', 'running');
      this._log('Transferencia completa. Enviando señal de desconexión.');
      this.sound.playTeardown();

      const releaseHop = (idx) => {
        const from = path[idx];
        const to = path[idx + 1];
        this._move({
          kind: 'signal',
          color: 0x64748b,
          from,
          to,
          duration: 0.48,
          onArrive: () => {
            this.scene3d.setLinkState(from, to, { color: 0xcbd5e1, glow: 0, opacity: 0.72, scale: 1 });
            this.scene3d.setNodeAccent(from, 0x94a3b8, 0.12);
            this.scene3d.setNodeStatus(from, '');
            if (idx + 1 < path.length - 1) {
              releaseHop(idx + 1);
            } else {
              this.scene3d.setNodeAccent(to, 0x059669, 0.45);
              this.scene3d.setNodeStatus(to, 'COMPLETADO', 'ok');
              this._log('Circuito físico liberado y disponible para otros usuarios.', 'ok');
              this._finish('Circuito liberado · 100% entregado');
            }
          },
        });
      };
      releaseHop(0);
    };

    sendSetupHop(0);
  }

  // =========================================================================
  // 2. ENTRAMADO STORE & FORWARD
  // =========================================================================
  _startStoreForward() {
    const amber = 0xd97706;
    const packets = [
      { id: 'P1', path: ['A', 'R1', 'R3', 'B'], delay: 0, willCorrupt: false },
      { id: 'P2', path: ['A', 'R2', 'R4', 'B'], delay: 0.85, willCorrupt: this.injectError },
      { id: 'P3', path: ['A', 'R1', 'R3', 'B'], delay: 1.9, willCorrupt: false },
    ];

    let delivered = 0;
    const total = packets.length;

    this.cb.onPhase?.('Transmitiendo paquetes con almacenamiento completo', 'running');
    this._log('Host A segmenta el mensaje en 3 paquetes independientes.');
    this.scene3d.setNodeAccent('A', amber, 0.45);

    const sendPacketHop = (pkt, hopIdx) => {
      const from = pkt.path[hopIdx];
      const to = pkt.path[hopIdx + 1];
      const isCorruptHop = pkt.willCorrupt && hopIdx === 1;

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
          mesh.children[0].material.color.setHex(0xdc2626);
          mesh.children[0].material.emissive.setHex(0xdc2626);
          this.sound.playError();
          this._log(`¡Ruido en enlace ${from}→${to}! Bits alterados en ${pkt.id}.`, 'err');
        },
        onArrive: () => {
          this.scene3d.setLinkState(from, to, { color: 0xcbd5e1, glow: 0, opacity: 0.72, scale: 1 });

          if (to === 'B') {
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

          // Intermediate router: STORE phase (fill 3D buffer 0% -> 100%)
          this.sound.playStore();
          this.scene3d.setNodeAccent(to, amber, 0.5);
          this._log(`${to} recibe ${pkt.id} completo en su buffer antes de reenviar.`);

          const storeDuration = 1.05;
          const steps = 6;
          for (let s = 1; s <= steps; s++) {
            this._schedule((storeDuration / steps) * s, () => {
              const ratio = s / steps;
              this.scene3d.setNodeBuffer(to, ratio, corrupted ? 0xdc2626 : amber);
              this.scene3d.setNodeStatus(to, `BUFFER ${Math.round(ratio * 100)}%`, corrupted ? 'err' : 'storing');
            });
          }

          this._schedule(storeDuration + 0.15, () => {
            if (corrupted) {
              this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
              this.scene3d.setNodeBuffer(to, 0);
              this.scene3d.setNodeAccent(to, 0xdc2626, 0.5);
              this.scene3d.setNodeStatus(to, 'CRC ERROR ✕', 'err');
              this.sound.playError();
              this._log(`${to} detecta CRC inválido en ${pkt.id} y lo descarta. Reenviando copia desde A.`, 'err');

              this._schedule(0.75, () => {
                this.scene3d.setNodeStatus(to, '');
                this.scene3d.setNodeAccent(to, 0x94a3b8, 0.12);
                const retryPkt = { ...pkt, id: `${pkt.id}*`, willCorrupt: false };
                sendPacketHop(retryPkt, 0);
              });
            } else {
              this.scene3d.setNodeStatus(to, 'CRC OK → ENVÍA', 'ok');
              this.scene3d.setNodeAccent(to, 0x059669, 0.45);
              this.sound.playForward();

              this._schedule(0.28, () => {
                this.scene3d.setNodeBuffer(to, 0);
                this.scene3d.setNodeStatus(to, '');
                sendPacketHop(pkt, hopIdx + 1);
              });
            }
          });
        },
      });
    };

    packets.forEach((pkt) => {
      this._schedule(pkt.delay, () => {
        this._log(`Host A inyecta ${pkt.id} hacia ${pkt.path[1]}.`);
        sendPacketHop(pkt, 0);
      });
    });
  }

  // =========================================================================
  // 3. CONMUTACIÓN DE PAQUETES X.25
  // =========================================================================
  _startX25() {
    const path = ['A', 'R1', 'R3', 'B'];
    const green = 0x059669;
    const totalPackets = 3;
    let delivered = 0;

    this.cb.onPhase?.('Estableciendo Circuito Virtual X.25...', 'running');
    this._log('Host A envía CALL REQUEST (Circuito Virtual X.25).');
    this.sound.playSetup();

    const setupHop = (idx) => {
      this._move({
        kind: 'signal',
        color: green,
        from: path[idx],
        to: path[idx + 1],
        duration: 0.45,
        onArrive: () => {
          this.scene3d.setLinkState(path[idx], path[idx + 1], {
            color: green,
            emissive: green,
            glow: 0.18,
            opacity: 0.9,
            scale: 1.3,
          });
          this.scene3d.setNodeAccent(path[idx + 1], green, 0.4);
          if (idx + 1 < path.length - 1) {
            setupHop(idx + 1);
          } else {
            this._log('Circuito Virtual X.25 activo. Iniciando envío con ACK salto a salto.', 'ok');
            this.cb.onPhase?.('X.25: Control de errores LAPB salto a salto', 'running');
            sendPacket(1, this.injectError);
          }
        },
      });
    };

    const sendPacket = (pktNum, allowError) => {
      const willCorrupt = allowError && pktNum === 2;
      let errorDone = false;

      const doHop = (hopIdx) => {
        const from = path[hopIdx];
        const to = path[hopIdx + 1];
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
                // Hop-by-hop REJ / NACK back to previous node!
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
                      doHop(hopIdx); // Local hop retransmission!
                    });
                  },
                });
                return;
              }

              // Hop-by-hop ACK back to previous node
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
                  if (hopIdx + 1 < path.length - 1) {
                    doHop(hopIdx + 1);
                  } else {
                    delivered++;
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
  _startFrameRelay() {
    const path = ['A', 'R1', 'R3', 'B'];
    const orange = 0xea580c;
    const totalFrames = 4;
    let delivered = 0;
    let droppedFrameId = null;

    this._highlightPath(path, orange, 0.16, 1.25);
    this.cb.onPhase?.('Frame Relay: Reenvío rápido por DLCI 102 sin ACK', 'running');
    this._log('PVC DLCI 102 activo (A→R1→R3→B). Sin confirmaciones intermedias.');
    this.sound.playSetup();

    const sendFrame = (frameNum, isRetransmit = false) => {
      const label = isRetransmit ? `F${frameNum}*` : `F${frameNum}`;
      const willCorrupt = this.injectError && !isRetransmit && frameNum === 2;

      const hop = (hopIdx) => {
        const from = path[hopIdx];
        const to = path[hopIdx + 1];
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
              this.sound.playForward();
              this.scene3d.setNodeStatus('B', `DLCI ${delivered}/${totalFrames}`, 'ok');
              this._log(`Trama ${label} entregada en Host B.`, 'ok');
              this.cb.onMetrics?.({
                timeMs: this.simTimeMs,
                deliveredText: `${Math.round((delivered / totalFrames) * 100)}%`,
              });

              if (delivered === totalFrames) {
                this._finish('Frame Relay completado · Baja latencia');
              } else if (droppedFrameId !== null && delivered === totalFrames - 1 && !isRetransmit) {
                // End-to-end upper-layer recovery!
                this._schedule(0.45, () => {
                  this.cb.onPhase?.('Capa superior (extremo a extremo) recupera trama perdida', 'running');
                  this._log(`Host B detecta falta de F${droppedFrameId} y pide reenvío extremo a extremo a Host A.`, 'warn');
                  this.scene3d.setNodeStatus('B', `FALTA F${droppedFrameId}`, 'err');

                  const e2eBack = (idx) => {
                    this._move({
                      kind: 'ack',
                      color: 0xf59e0b,
                      from: path[idx],
                      to: path[idx - 1],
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
                  e2eBack(path.length - 1);
                });
              }
              return;
            }

            // Fast switch forwarding (no buffering delay, no hop-by-hop ACK)
            if (corrupted) {
              droppedFrameId = frameNum;
              this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
              this.scene3d.setNodeStatus(to, 'FCS ERR · DESCARTE', 'err');
              this.sound.playError();
              this._log(`${to} detecta error FCS en ${label} y la DESCARTA silenciosamente (sin NACK).`, 'err');
              this._schedule(0.9, () => this.scene3d.setNodeStatus(to, ''));
              return;
            }

            this.scene3d.setNodeStatus(to, 'DLCI 102 →', 'storing');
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

    for (let f = 1; f <= totalFrames; f++) {
      this._schedule((f - 1) * 0.55, () => {
        this._log(`Host A envía trama F${f} (DLCI 102).`);
        sendFrame(f, false);
      });
    }
  }

  // =========================================================================
  // 5. CONMUTACIÓN DE CELDAS ATM (53 BYTES)
  // =========================================================================
  _startATM() {
    const mainPath = ['A', 'R1', 'R3', 'B'];
    const muxPath = ['R2', 'R3', 'R4'];
    const violet = 0x7c3aed;
    const cyan = 0x06b6d4;
    const totalCells = 10;
    let delivered = 0;
    let dropped = 0;

    this._highlightPath(mainPath, violet, 0.22, 1.35);
    this.scene3d.setLinkState('R2', 'R3', { color: cyan, emissive: cyan, glow: 0.1, opacity: 0.8, scale: 1.1 });
    this.scene3d.setLinkState('R3', 'R4', { color: cyan, emissive: cyan, glow: 0.1, opacity: 0.8, scale: 1.1 });

    this.cb.onPhase?.('ATM: Segmentación en celdas fijas de 53 bytes', 'running');
    this._log('Host A segmenta el tráfico en 10 celdas uniformes de 53 bytes (5B + 48B).');
    this.scene3d.setNodeStatus('A', '53B · VPI 1/VCI 32', 'atm');
    this.scene3d.setNodeStatus('R1', 'HW SWITCH', 'atm');
    this.scene3d.setNodeStatus('R3', 'MUX VPI/VCI', 'atm');
    this.sound.playSetup();

    // Background multiplexed cells to demonstrate statistical multiplexing
    for (let m = 0; m < 4; m++) {
      this._schedule(0.35 + m * 0.62, () => {
        const moveMux = (idx) => {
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

    const checkDone = () => {
      if (delivered + dropped === totalCells) {
        const pct = Math.round((delivered / totalCells) * 100);
        this.cb.onMetrics?.({ timeMs: this.simTimeMs, deliveredText: `${delivered}/${totalCells} (${pct}%)` });
        this._finish(
          dropped > 0
            ? `ATM completado · ${delivered}/${totalCells} celdas (1 descartada por HEC)`
            : 'ATM completado · Flujo determinista de 53 bytes'
        );
      }
    };

    for (let c = 1; c <= totalCells; c++) {
      this._schedule((c - 1) * 0.27, () => {
        const willCorrupt = this.injectError && c === 5;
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
                this.scene3d.setNodeStatus('B', `CELDAS ${delivered}/${totalCells}`, 'atm');
                const pct = Math.round((delivered / totalCells) * 100);
                this.cb.onMetrics?.({ timeMs: this.simTimeMs, deliveredText: `${delivered}/${totalCells} (${pct}%)` });
                if (c === 1) this._log('Primera celda de 53B recibida con latencia mínima.', 'ok');
                checkDone();
                return;
              }

              if (corrupted) {
                dropped++;
                this.scene3d.spawnBurst(this.scene3d.getNodePosition(to), 0xdc2626);
                this.scene3d.setNodeStatus(to, 'HEC ERR · DROP', 'err');
                this._log(`${to} descarta Celda #${c} por fallo HEC sin detener el flujo.`, 'err');
                this._schedule(0.7, () => this.scene3d.setNodeStatus(to, 'MUX VPI/VCI', 'atm'));
                checkDone();
                return;
              }

              // Ultra-fast deterministic hardware switching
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
    this.simTimeMs += dt * 100; // scaled simulated ms for clear comparison

    // Process scheduled timers
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.remaining -= dt;
      if (t.remaining <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }

    // Process active movers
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
