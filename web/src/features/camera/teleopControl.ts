/** Shared WASD and D-pad axes. The center pad button is a stop, not an axis. */
export type TeleopSource =
  | 'key:forward' | 'key:back' | 'key:left' | 'key:right'
  | 'pad:forward' | 'pad:back' | 'pad:left' | 'pad:right';

export type TeleopVelocity = { linearX: number; angularZ: number };

export type TeleopPhase = 'IDLE' | 'SENDING' | 'WAITING_ACK' | 'ACTIVE' | 'STOPPING' | 'ERROR';

export type TeleopCommand = TeleopVelocity & { sessionId: string; sequence: number };

export type TeleopSend = (command: TeleopCommand) => Promise<void>;

/** Gateway ACK. This is not the POST body and does not prove the motors moved. */
export type TeleopAck = { sequence: number; accepted: boolean; status?: string };

export type TeleopSession = { sessionId: string; sequence: number };

const SESSION_KEY = 'hsmibot.teleop.session';
const RENEW_MS = 100;
const LEASE_MS = 350;

// #region agent log
function dbg(location: string, message: string, hypothesisId: string, data: Record<string, unknown>) {
  fetch('http://127.0.0.1:7555/ingest/ca619402-5016-4e61-81e8-895a829502e1', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '085236' }, body: JSON.stringify({ sessionId: '085236', location, message, hypothesisId, data, timestamp: Date.now() }) }).catch(() => {});
}
// #endregion
const ZERO: TeleopVelocity = { linearX: 0, angularZ: 0 };

export function axisFromKey(key: string): TeleopSource | null {
  switch (key.toLowerCase()) {
    case 'w': case 'arrowup': return 'key:forward';
    case 's': case 'arrowdown': return 'key:back';
    case 'a': case 'arrowleft': return 'key:left';
    case 'd': case 'arrowright': return 'key:right';
    default: return null;
  }
}

function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function held(sources: ReadonlySet<TeleopSource>, axis: 'forward' | 'back' | 'left' | 'right'): boolean {
  return sources.has(`key:${axis}`) || sources.has(`pad:${axis}`);
}

/** One sign per axis. Opposite directions cancel. Either source is enough for that direction. */
export function calculateTeleopVelocity(
  sources: ReadonlySet<TeleopSource>,
  linearSpeed: number,
  angularSpeed: number,
): TeleopVelocity {
  const linearSign = Number(held(sources, 'forward')) - Number(held(sources, 'back'));
  const angularSign = Number(held(sources, 'left')) - Number(held(sources, 'right'));
  return {
    linearX: round2(linearSign * linearSpeed),
    angularZ: round2(angularSign * angularSpeed),
  };
}

export function sameVelocity(a: TeleopVelocity, b: TeleopVelocity): boolean {
  return a.linearX === b.linearX && a.angularZ === b.angularZ;
}

export function readTeleopSession(storage: Pick<Storage, 'getItem' | 'setItem'> | null): TeleopSession {
  const raw = storage?.getItem(SESSION_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<TeleopSession>;
      if (typeof parsed.sessionId === 'string' && parsed.sessionId && Number.isInteger(parsed.sequence) && parsed.sequence! >= 0) {
        return { sessionId: parsed.sessionId, sequence: parsed.sequence! };
      }
    } catch {
      /* replace a damaged record */
    }
  }
  const created = { sessionId: `web-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`, sequence: 0 };
  storage?.setItem(SESSION_KEY, JSON.stringify(created));
  return created;
}

type Pending = { velocity: TeleopVelocity; stop: boolean };

/**
 * One POST at a time. A newer sample replaces the one waiting. A stop replaces a waiting
 * motion sample. Sequence increases only when a request actually starts.
 */
export class TeleopCommandQueue {
  readonly session: TeleopSession;
  phase: TeleopPhase = 'IDLE';
  /** True only after a Gateway ACK with accepted=true. POST queued does not set this. */
  accepted = false;
  /** The serial POST could not refresh the 350 ms lease. A transport limit, not a reason to overlap requests. */
  leaseOverrun = false;
  errorMessage = '';
  private inFlight: (Pending & { sequence: number }) | null = null;
  private pending: Pending | null = null;
  private desired: TeleopVelocity = ZERO;
  private lastSent: TeleopVelocity | null = null;
  private lastSentAt = 0;
  private latestStarted = 0;
  private sender: TeleopSend;

  constructor(
    session: TeleopSession,
    send: TeleopSend,
    private readonly now: () => number = Date.now,
    private readonly storage: Pick<Storage, 'setItem'> | null = null,
  ) {
    this.session = session;
    this.sender = send;
  }

  setSender(send: TeleopSend) {
    this.sender = send;
  }

  hold(velocity: TeleopVelocity) {
    this.desired = velocity;
    if (velocity.linearX === 0 && velocity.angularZ === 0) {
      this.release();
      return;
    }
    if (this.pending?.stop) return;
    this.pending = { velocity, stop: false };
    this.errorMessage = '';
    this.kick();
  }

  /** Drop every held input. Send 0 only after the Gateway has accepted this session. */
  release() {
    this.desired = ZERO;
    // #region agent log
    dbg('teleopControl.ts:release', 'release', 'H2', { accepted: this.accepted, inFlight: this.inFlight !== null, pendingStop: this.pending?.stop === true, phase: this.phase });
    // #endregion
    if (!this.accepted) {
      if (this.pending && !this.pending.stop) this.pending = null;
      if (!this.inFlight) this.phase = this.phase === 'ERROR' ? 'ERROR' : 'IDLE';
      return;
    }
    this.armStop();
  }

  /** Space and the stop button. Always requests 0, still through this queue. */
  emergencyStop() {
    this.desired = ZERO;
    this.armStop();
  }

  /** 100 ms sampler. Repeats the held vector without stacking older samples. */
  tick() {
    if (this.pending?.stop || this.inFlight?.stop) return;
    if (this.desired.linearX === 0 && this.desired.angularZ === 0) return;
    this.pending = { velocity: this.desired, stop: false };
    this.kick();
  }

  /** Apply a Gateway ACK. An older sequence cannot change the current phase. */
  noteAck(ack: TeleopAck) {
    // #region agent log
    dbg('teleopControl.ts:noteAck', 'gateway ack', ack.accepted ? 'H5' : 'H4', { ackSequence: ack.sequence, accepted: ack.accepted, status: ack.status ?? '', latestStarted: this.latestStarted, linearX: this.desired.linearX, angularZ: this.desired.angularZ, phase: this.phase });
    // #endregion
    if (ack.sequence < this.latestStarted) return;
    if (ack.accepted) {
      this.accepted = true;
      const holding = this.desired.linearX !== 0 || this.desired.angularZ !== 0;
      if (!holding) {
        // The operator already let go before the Gateway accepted the session.
        this.armStop();
        return;
      }
      if (!this.pending?.stop && !this.inFlight) this.phase = 'ACTIVE';
      return;
    }
    if (this.phase === 'ACTIVE') this.phase = 'WAITING_ACK';
  }

  private armStop() {
    if (this.inFlight?.stop || this.pending?.stop) return;
    this.pending = { velocity: ZERO, stop: true };
    this.kick();
  }

  private kick() {
    if (this.inFlight || !this.pending) return;
    const next = this.pending;
    const same = this.lastSent !== null && sameVelocity(next.velocity, this.lastSent);
    const gapMs = this.lastSentAt === 0 ? 0 : this.now() - this.lastSentAt;
    if (!next.stop && same && gapMs < RENEW_MS) return;
    this.pending = null;
    if (!next.stop && this.lastSentAt !== 0 && gapMs > LEASE_MS) this.leaseOverrun = true;
    const sequence = ++this.session.sequence;
    this.latestStarted = sequence;
    this.storage?.setItem(SESSION_KEY, JSON.stringify(this.session));
    this.inFlight = { ...next, sequence };
    this.lastSent = next.velocity;
    this.lastSentAt = this.now();
    this.phase = next.stop ? 'STOPPING' : 'SENDING';
    // #region agent log
    dbg('teleopControl.ts:kick', 'sample started', 'H1', { sequence, stop: next.stop, linearX: next.velocity.linearX, angularZ: next.velocity.angularZ, gapMs, leaseOverrun: this.leaseOverrun, phase: this.phase });
    // #endregion
    try {
      this.sender({ ...next.velocity, sessionId: this.session.sessionId, sequence })
        .then(() => this.settle(sequence, true))
        .catch(error => this.settle(sequence, false, error));
    } catch (error) {
      this.settle(sequence, false, error);
    }
  }

  private settle(sequence: number, ok: boolean, error?: unknown) {
    if (!this.inFlight || this.inFlight.sequence !== sequence || sequence < this.latestStarted) return;
    const wasStop = this.inFlight.stop;
    this.inFlight = null;
    // #region agent log
    dbg('teleopControl.ts:settle', 'post finished', 'H3', { sequence, ok, wasStop, code: typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code ?? '') : '', phase: this.phase });
    // #endregion
    if (!ok) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
      if (code === 'TELEOP_SEQUENCE_REPLAY') {
        this.kick();
        return;
      }
      this.accepted = false;
      this.desired = ZERO;
      this.pending = null;
      this.phase = 'ERROR';
      this.errorMessage = error instanceof Error ? error.message : 'Teleop unavailable.';
      return;
    }
    if (wasStop) {
      this.accepted = false;
      this.phase = 'IDLE';
    } else {
      this.phase = 'WAITING_ACK';
    }
    this.kick();
  }
}

let shared: TeleopCommandQueue | null = null;

/** One session and one sequence for this tab, including after the page unmounts. */
export function sharedTeleopQueue(send: TeleopSend): TeleopCommandQueue {
  const storage = typeof sessionStorage === 'undefined' ? null : sessionStorage;
  if (!shared) shared = new TeleopCommandQueue(readTeleopSession(storage), send, Date.now, storage);
  else shared.setSender(send);
  return shared;
}
