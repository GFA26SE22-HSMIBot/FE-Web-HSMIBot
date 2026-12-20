import { useCallback, useEffect, useRef, useState } from 'react';
import { missionApi, type MissionView } from '../../services/missionApi';
import { REALTIME_EVENT, REALTIME_RESYNC, type RealtimeEvent } from '../../services/realtimeClient';
import { cancelMissionForTeleop, getTeleopControlPreflight, type TeleopControlPreflight } from '../../services/teleopHandoffApi';

export function currentMission(result: TeleopControlPreflight, houseId: number, robotId: number) {
  const m = result.activeMission;
  if (result.status !== 'NEEDS_CANCELLATION_CONFIRMATION' || !m || m.houseId !== houseId ||
      m.robotId !== robotId || !Number.isSafeInteger(m.id) || m.id <= 0) return null;
  return ['QUEUED', 'RUNNING', 'PAUSED', 'RECONCILING', 'CANCEL_REQUESTED'].includes(m.status) ? m : null;
}

export function useMissionStop(houseId: number | null, robotId: number | null, monitor: boolean, vi: boolean) {
  const [active, setActive] = useState<MissionView | null>(null);
  const [check, setCheck] = useState<'loading' | 'known' | 'unavailable'>('loading');
  const [dialog, setDialog] = useState<MissionView | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ missionId?: number; text: string } | null>(null);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const revision = useRef(0);

  const dismiss = useCallback(() => {
    if (pending.current) return;
    setDialog(null);
    setError('');
  }, []);

  const show = useCallback((mission: MissionView, ask = true) => {
    if (pending.current || mission.houseId !== houseId || mission.robotId !== robotId) return;
    ++revision.current;
    setActive(mission);
    setCheck('known');
    setError('');
    setMessage(null);
    if (ask && mission.status !== 'CANCEL_REQUESTED') setDialog(mission);
  }, [houseId, robotId]);

  useEffect(() => {
    setActive(null);
    setCheck('loading');
    setDialog(null);
    setMessage(null);
    setError('');
    setBusy(false);
    return () => {
      ++revision.current;
      pending.current?.abort();
      pending.current = null;
    };
  }, [houseId, robotId]);

  // Mission events make the camera respond immediately. Recheck after reconnects and missed events.
  useEffect(() => {
    if (!monitor || !houseId || !robotId || busy) return;
    let request: AbortController | undefined;
    const refresh = async () => {
      if (document.hidden || pending.current) return;
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      const check = ++revision.current;
      try {
        const result = await getTeleopControlPreflight(houseId, robotId, signal);
        if (signal.aborted || check !== revision.current) return;
        const mission = currentMission(result, houseId, robotId);
        if (!mission && result.status !== 'READY_FOR_TELEOP') {
          setCheck('unavailable');
          return;
        }
        setCheck('known');
        setActive(mission);
        // Never replace the task being confirmed with a different task.
        setDialog(previous => previous && previous.id === mission?.id && mission.status !== 'CANCEL_REQUESTED'
          ? mission : null);
      } catch {
        // A failed refresh cannot prove that an active mission has ended.
        if (!signal.aborted && check === revision.current) setCheck('unavailable');
      }
    };
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail;
      if (detail?.houseId === houseId && detail.eventType?.startsWith('mission.')) void refresh();
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener(REALTIME_EVENT, onEvent);
    window.addEventListener(REALTIME_RESYNC, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener(REALTIME_EVENT, onEvent);
      window.removeEventListener(REALTIME_RESYNC, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [monitor, houseId, robotId, busy]);

  useEffect(() => {
    if (!message) return;
    if (message.missionId !== active?.id) {
      setMessage(null);
      return;
    }
    const timer = window.setTimeout(() => setMessage(null), 6000);
    return () => window.clearTimeout(timer);
  }, [message, active?.id]);

  const confirm = async () => {
    if (!houseId || !robotId || !dialog || pending.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    pending.current = controller;
    ++revision.current;
    setBusy(true);
    setError('');
    let submitted = false;
    // Bound the entire operation, including a stalled preflight, POST or status read.
    const timeout = window.setTimeout(() => controller.abort(), 60000);
    try {
      const result = await getTeleopControlPreflight(houseId, robotId, signal);
      if (signal.aborted) return;
      const fresh = currentMission(result, houseId, robotId);
      if (!fresh && result.status !== 'READY_FOR_TELEOP') throw new Error('Unknown task status');
      if (fresh?.id !== dialog.id || fresh.status === 'CANCEL_REQUESTED') {
        setActive(fresh);
        setDialog(null);
        setMessage({ missionId: fresh?.id, text: vi ? 'Nhiệm vụ đã thay đổi. Không gửi thêm yêu cầu hủy.' : 'The task changed. No cancellation was sent.' });
        return;
      }
      const response = await cancelMissionForTeleop(houseId, robotId, dialog.id, true, signal);
      if (signal.aborted) return;
      if (response.status !== 'CANCELLATION_PENDING' && response.status !== 'READY_FOR_TELEOP') {
        throw new Error('Cancellation not accepted');
      }
      submitted = true;
      setActive({ ...fresh, status: 'CANCEL_REQUESTED' });
      let latest = response.activeMission;
      while (response.status === 'CANCELLATION_PENDING') {
        latest = await missionApi.get(dialog.id, signal);
        if (signal.aborted) return;
        if (['CANCELLED', 'FAILED', 'COMPLETED'].includes(latest.status)) break;
        await new Promise(resolve => window.setTimeout(resolve, 1000));
        if (signal.aborted) return;
      }
      if (latest?.id !== dialog.id || latest.robotId !== robotId || latest.houseId !== houseId ||
          latest.status !== 'CANCELLED') throw new Error('Unconfirmed cancellation');
      setActive(null);
      setCheck('loading');
      setDialog(null);
      setMessage({ text: vi ? 'Đã hủy nhiệm vụ.' : 'Task cancelled.' });
    } catch {
      if (signal.aborted) return;
      if (submitted) {
        setDialog(null);
        setMessage({ missionId: dialog.id, text: vi ? 'Chưa xác nhận được kết quả hủy. Hãy kiểm tra lại trong mục Nhiệm vụ.' : 'Cancellation is unconfirmed. Check the task list for updates.' });
      } else {
        setError(vi ? 'Chưa hủy được nhiệm vụ. Vui lòng thử lại.' : 'Could not cancel the task. Please try again.');
      }
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) {
        if (signal.aborted) {
          setDialog(null);
          setMessage({ missionId: dialog.id, text: vi ? 'Chưa nhận được phản hồi. Hãy kiểm tra trạng thái nhiệm vụ trước khi thử lại.' : 'No response yet. Check the task status before retrying.' });
        }
        pending.current = null;
        setBusy(false);
      }
    }
  };

  const checking = monitor && houseId && robotId && check !== 'known' ? check : null;
  const feedback = message && message.missionId === active?.id ? message.text : '';
  return { active, checking, dialog, busy, error, feedback, show, dismiss, confirm };
}
