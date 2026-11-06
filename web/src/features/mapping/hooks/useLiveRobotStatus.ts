import { useEffect, useState } from 'react';
import { robotApi, RobotStatus } from '../../../services/robotApi';

const POLL_MS = 1000;

export interface LiveRobotStatus {
  status: RobotStatus | null;
  error: string | null;
}

/** The House robot to draw: an online one with a pose first, then any online, then the first. */
export const pickRobot = (robots: RobotStatus[]): RobotStatus | null =>
  robots.find(robot => robot.online && robot.pose) ||
  robots.find(robot => robot.online) ||
  robots[0] ||
  null;

/** Polls the House robot status once per second while enabled and the tab is visible. */
export const useLiveRobotStatus = (houseId: number | null, enabled: boolean): LiveRobotStatus => {
  const [live, setLive] = useState<LiveRobotStatus>({ status: null, error: null });

  useEffect(() => {
    if (!enabled || !houseId) {
      setLive({ status: null, error: null });
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    const poll = async () => {
      if (document.visibilityState === 'visible') {
        try {
          const robots = await robotApi.listHouseRobotStatus(houseId, controller.signal);
          if (!stopped) {
            const picked = pickRobot(robots);
            setLive({ status: picked, error: null });
            if (typeof window !== 'undefined' && picked) {
              window.dispatchEvent(
                new CustomEvent('hsmibot:robot-status-updated', {
                  detail: { houseId, status: picked, robots }
                })
              );
            }
          }
        } catch (err: any) {
          if (!stopped && err?.name !== 'AbortError') {
            setLive(prev => ({ ...prev, error: err?.message || 'Không tải được trạng thái robot' }));
          }
        }
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    };
    poll();

    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [houseId, enabled]);

  return live;
};
