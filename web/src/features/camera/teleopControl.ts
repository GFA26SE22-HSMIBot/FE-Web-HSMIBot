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
/** A held key with no Gateway ACK for this long is reported as an error instead of "sending" forever. */
export const ACK_TIMEOUT_MS = 1_500;

/**
 * Speed bounds. The slider floor and the angular ceiling are fixed; the linear ceiling comes from the
 * Robot, because the operating limit is an opt-in profile on the Robot (HSMIBOT_MAX_LINEAR_SPEED) and
 * the Gateway rejects anything above it. SPEED_FALLBACK_MAX is what a Robot that reports no ceiling is
 * assumed to allow, which is the Gateway's own default.
 */
export const SPEED_MIN = 0.05;
export const SPEED_FALLBACK_MAX = 0.20;
/** The mechanical limit the Backend validates against. The UI never offers it. */
export const SPEED_HARD_CEILING = 0.50;
export const ANGULAR_MIN = 0.10;
/** The angular hard ceiling the Backend validates against; offered only when the Robot reports it. */
export const ANGULAR_MAX = 0.80;
/** What a Robot that reports no angular ceiling is assumed to allow (older Gateways enforce 0.50). */
export const ANGULAR_FALLBACK_MAX = 0.50;
export const DEFAULT_LINEAR_SPEED = 0.15;
export const DEFAULT_ANGULAR_SPEED = 0.35;

/** The Robot's reported ceilings, as the Web App receives them. */
export type TeleopLimits = { maxLinearSpeed: number; maxAngularSpeed: number };

/**
 * The linear ceiling the slider may offer. A Robot that reports nothing keeps the 0.20 default rather
 * than the mechanical 0.50. A reported 0 means the Robot refuses Teleop, which disables motion instead
 * of quietly driving at the default; the caller reads {@link teleopDisabledByLimit} for that.
 */
export function effectiveLinearMax(limits: TeleopLimits | null | undefined): number {
  const reported = limits?.maxLinearSpeed;
  if (typeof reported !== 'number' || !Number.isFinite(reported)) return SPEED_FALLBACK_MAX;
  if (reported <= 0) return 0;
  return Math.min(Math.max(reported, SPEED_MIN), SPEED_HARD_CEILING);
}

/** The angular ceiling the slider may offer; a Robot reporting none keeps the older 0.50 limit. */
export function effectiveAngularMax(limits: TeleopLimits | null | undefined): number {
  const reported = limits?.maxAngularSpeed;
  if (typeof reported !== 'number' || !Number.isFinite(reported) || reported <= 0) return ANGULAR_FALLBACK_MAX;
  return Math.min(Math.max(reported, ANGULAR_MIN), ANGULAR_MAX);
}

/** True when the Robot reported a ceiling of 0: it admits no Teleop at all. */
export function teleopDisabledByLimit(limits: TeleopLimits | null | undefined): boolean {
  return typeof limits?.maxLinearSpeed === 'number' && Number.isFinite(limits.maxLinearSpeed)
    && limits.maxLinearSpeed <= 0;
}

/** Keep a chosen speed inside the ceiling in force, so a lowered profile never leaves a stale value. */
export function clampToMax(speed: number, max: number, min: number): number {
  if (max <= 0) return 0;
  const bounded = Math.min(Math.max(speed, Math.min(min, max)), max);
  return Math.round(bounded * 100) / 100;
}

const ZERO: TeleopVelocity = { linearX: 0, angularZ: 0 };

/**
 * What the operator is shown about the control link, derived in one place so the Camera page and the
 * Mapping Studio panel can never disagree. OFFLINE and BUSY block motion; REJECTED reports the
 * Gateway's own refusal rather than presenting it as readiness.
 */
export type TeleopState = 'OFFLINE' | 'REJECTED' | 'BUSY' | 'MOVING' | 'SENDING' | 'READY';

export function teleopState(input: {
  online: boolean;
  robotId: number | null;
  houseId: number | null;
  phase: TeleopPhase;
  blockedReason: string | null;
}): TeleopState {
  if (!input.houseId || !input.robotId || !input.online) return 'OFFLINE';
  if (input.phase === 'ERROR') return 'REJECTED';
  if (input.blockedReason) return 'BUSY';
  if (input.phase === 'ACTIVE') return 'MOVING';
  if (input.phase === 'SENDING' || input.phase === 'WAITING_ACK' || input.phase === 'STOPPING') return 'SENDING';
  return 'READY';
}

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
  /** Sequence of the first motion sample of the current press; 0 once a stop has been sent. */
  private pressStart = 0;
  /** When the first unacknowledged motion sample of this press started; null once accepted or idle. */
  private ackWaitSince: number | null = null;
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

  /** A mission now owns motion. Discard manual input and late acknowledgements.
   * A zero command here could cancel the mission without confirmation. */
  yieldToMission() {
    this.desired = ZERO;
    this.pending = null;
    this.pressStart = 0;
    this.accepted = false;
    this.ackWaitSince = null;
    this.phase = 'IDLE';
    this.leaseOverrun = false;
    this.errorMessage = '';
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
    if (!this.accepted) {
      if (this.pending && !this.pending.stop) this.pending = null;
      this.ackWaitSince = null;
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
    if (!this.accepted && this.ackWaitSince !== null && this.now() - this.ackWaitSince > ACK_TIMEOUT_MS) {
      this.noteError(this.latestStarted, 'TELEOP_ACK_TIMEOUT', 'Robot không phản hồi lệnh điều khiển (quá 1,5 giây). Vui lòng thử lại.');
      return;
    }
    if (this.pending?.stop || this.inFlight?.stop) return;
    if (this.desired.linearX === 0 && this.desired.angularZ === 0) return;
    this.pending = { velocity: this.desired, stop: false };
    this.kick();
  }

  /** Apply a Gateway ACK. An ACK from before the current press cannot change the current phase. */
  noteAck(ack: TeleopAck) {
    if (ack.accepted && ack.status !== 'STOPPED') {
      // At 10 Hz a newer sample is always ahead of the ACK in flight, so any ACK of this press counts.
      if (this.pressStart === 0 || ack.sequence < this.pressStart) return;
    } else if (ack.sequence < this.latestStarted) {
      return;
    }
    if (ack.accepted && ack.status === 'STOPPED') {
      // The Gateway confirmed a zero command: the session is released, not newly accepted. Treating it as
      // acceptance re-armed another STOP for every STOP ACK.
      this.accepted = false;
      this.ackWaitSince = null;
      if (!this.inFlight && !this.pending && this.phase !== 'ERROR') this.phase = 'IDLE';
      return;
    }
    if (ack.accepted) {
      this.accepted = true;
      this.ackWaitSince = null;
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

  noteError(sequence: number, code: string, message: string) {
    if (sequence < this.latestStarted) return;
    if (code === 'TELEOP_SEQUENCE_REPLAY') {
      this.kick();
      return;
    }
    this.accepted = false;
    this.ackWaitSince = null;
    this.desired = ZERO;
    this.pending = null;
    this.phase = 'ERROR';
    this.errorMessage = message || 'Không thể điều khiển robot lúc này.';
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
    if (!next.stop && !this.accepted && this.ackWaitSince === null) this.ackWaitSince = this.lastSentAt;
    if (next.stop) this.pressStart = 0;
    else if (this.pressStart === 0) this.pressStart = sequence;
    this.phase = next.stop ? 'STOPPING' : 'SENDING';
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
    if (!wasStop && this.pressStart === 0) {
      this.kick();
      return;
    }
    if (!ok) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
      if (code === 'TELEOP_SEQUENCE_REPLAY') {
        this.kick();
        return;
      }
      this.accepted = false;
      this.ackWaitSince = null;
      this.desired = ZERO;
      this.pending = null;
      this.phase = 'ERROR';
      this.errorMessage = error instanceof Error ? error.message : 'Không thể điều khiển robot lúc này.';
      return;
    }
    if (wasStop) {
      this.accepted = false;
      this.ackWaitSince = null;
      this.phase = 'IDLE';
    } else if (!this.accepted && this.desired.linearX === 0 && this.desired.angularZ === 0) {
      // Released before the Gateway accepted: nothing is held, so do not wait for an ACK. A late ACK
      // still arms the stop in noteAck.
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
