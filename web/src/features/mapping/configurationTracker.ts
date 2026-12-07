import { ConfigurationStatus } from '../../services/configurationSyncApi';

export interface SyncView { status: ConfigurationStatus | null; error: string | null; submitting: boolean }
export interface SyncApi {
  status(house: number, robot: number, signal: AbortSignal): Promise<ConfigurationStatus>;
  sync(house: number, robot: number, signal: AbortSignal): Promise<ConfigurationStatus>;
}
/** Reads after Save; only tracks durable manual requests. No version poll or automatic POST. */
export class ConfigurationTracker {
  private controller = new AbortController();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private pollingSince = 0;
  private generation = 0;
  private state: SyncView = { status: null, error: null, submitting: false };
  constructor(private house: number, private robot: number, private api: SyncApi,
    private changed: (view: SyncView) => void, private delay = 2000, private timeout = 120000) {}

  private emit(patch: Partial<SyncView>) {
    if (!this.stopped) { this.state = { ...this.state, ...patch }; this.changed(this.state); }
  }
  async refresh() { if (!this.state.submitting) await this.load(false); }
  async sync() {
    if (this.state.submitting || this.stopped) return;
    this.emit({ submitting: true, error: null });
    await this.load(true);
    this.emit({ submitting: false });
  }
  private async load(manual: boolean) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    const generation = ++this.generation;
    try {
      const status = await this.api[manual ? 'sync' : 'status'](this.house, this.robot, this.controller.signal);
      if (this.stopped || generation !== this.generation) return;
      // Backend's ACK is the sole authority for APPLIED; never synthesize it on POST success.
      this.emit({ status, error: null });
      if (status.pendingRequestId) {
        if (!this.pollingSince) this.pollingSince = Date.now();
        if (Date.now() - this.pollingSince >= this.timeout) {
          this.emit({ error: 'Chưa nhận kết quả trong thời gian chờ. Yêu cầu vẫn được lưu; bấm Làm mới để kiểm tra.' });
        } else this.timer = setTimeout(() => { void this.refresh(); }, this.delay);
      } else this.pollingSince = 0;
    } catch (error: any) {
      if (!this.stopped && generation === this.generation && error?.name !== 'AbortError')
        this.emit({ error: error?.message || 'Không thể kết nối tới máy chủ. Bấm Làm mới để thử lại.' });
    }
  }
  close() {
    this.stopped = true;
    ++this.generation;
    this.controller.abort();
    if (this.timer) clearTimeout(this.timer);
  }
}
