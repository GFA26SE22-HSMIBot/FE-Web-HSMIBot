import { fetchAssistantActivity, ActivityError } from '../../../services/voiceCommandApi';
import { houseApi, type HouseDetail } from '../../../services/houseApi';
import { mappingApi } from '../../../services/mappingApi';
import { missionApi, type MissionView as Mission } from '../../../services/missionApi';
import { robotApi } from '../../../services/robotApi';
import { catalog, sameActivity, stillValid, type Activity, type Plan } from './assistantGuide';

export class ReviewError extends Error {}

export async function placesForHouse(houseId: number) {
  // Refresh just this home’s active map before reviewing a destination.
  mappingApi.clearCache(houseId);
  const map = await mappingApi.getMap(houseId);
  if (map.houseId !== houseId || map.status !== 'READY') throw new ReviewError('map');
  const [zones, points] = await Promise.all([
    mappingApi.listZones(map.mapId, true),
    mappingApi.listEndpoints(map.mapId, true),
  ]);
  return catalog(map.mapId, zones, points);
}

export async function readActivity(
  houseId: number,
  robotId: number,
  history: boolean,
  signal?: AbortSignal,
): Promise<Activity> {
  try {
    const result = await fetchAssistantActivity(houseId, robotId, signal);
    const m = result?.mission;
    if (
      typeof result?.busy !== 'boolean' ||
      (m && (!result.busy || m.houseId !== houseId || m.robotId !== robotId))
    ) {
      throw new ReviewError('activity');
    }
    return { busy: result.busy, mission: history && m ? m : null };
  } catch (err) {
    // Older servers only expose mission history. Never request it without permission.
    if (!(err instanceof ActivityError) || ![404, 405].includes(err.status)) throw err;
    if (!history) throw new ReviewError('legacy');
    const page = await missionApi.list(houseId, { robotId, size: 10, signal });
    const mission = page.content.find(
      (m) =>
        m.robotId === robotId &&
        m.houseId === houseId &&
        ['QUEUED', 'RUNNING', 'PAUSED', 'CANCEL_REQUESTED', 'RECONCILING'].includes(m.status),
    );
    return { busy: !!mission, mission: mission ?? null };
  }
}

export function canStop(house: HouseDetail, mission: Mission, run: boolean) {
  const voice = ['VOICE_COMMAND', 'VOICE_TTS'].includes(mission.triggerType);
  return (
    mission.houseId === house.house.houseId &&
    house.membership.status === 'ACTIVE' &&
    ['RUNNING', 'QUEUED', 'PAUSED'].includes(mission.status) &&
    (house.membership.role === 'OWNER' ||
      ((voice || run) &&
        !!house.membership.accountId &&
        house.membership.accountId === mission.requestedByAccountId &&
        (voice || mission.triggerType === 'MANUAL')))
  );
}

export async function validateAction(
  house: HouseDetail,
  robotId: number,
  history: boolean,
  expected?: Mission,
  plan?: Plan,
) {
  const id = house.house.houseId;
  const [statuses, activity, places, policy] = await Promise.all([
    robotApi.listHouseRobotStatus(id),
    readActivity(id, robotId, history),
    plan ? placesForHouse(id) : null,
    house.membership.role === 'OWNER' ? null : houseApi.getMyMemberPermissions(id),
  ]);
  if (
    house.membership.status !== 'ACTIVE' ||
    (house.membership.role !== 'OWNER' &&
      (!policy?.robotCommandEnabled || policy.houseMemberId !== house.membership.houseMemberId))
  )
    throw new ReviewError('access');
  if (!statuses.find((s) => s.robotId === robotId)?.online) throw new ReviewError('offline');
  if (!sameActivity(expected, activity)) throw new ReviewError('changed');
  if (plan && (!places || plan.robotId !== robotId || !stillValid(plan, places)))
    throw new ReviewError('map');
  if (
    expected &&
    (!history ||
      (policy && !policy.historyEnabled) ||
      !activity.mission ||
      !canStop(house, activity.mission, !!policy?.missionRunEnabled))
  )
    throw new ReviewError('access');
}

export function guideError(err: unknown, vi: boolean) {
  if (
    (err instanceof ActivityError && err.status === 403) ||
    (err instanceof ReviewError && err.message === 'access')
  )
    return vi
      ? 'Quyền của bạn đã thay đổi. Hãy kiểm tra lại với gia chủ.'
      : 'Your access has changed. Please check with the homeowner.';
  if (err instanceof ReviewError && err.message === 'offline')
    return vi
      ? 'Robot đang ngoại tuyến. Hãy kiểm tra nguồn điện và kết nối mạng của robot.'
      : 'The robot is offline. Check its power and network connection.';
  if (err instanceof ReviewError && err.message === 'changed')
    return vi
      ? 'Nhiệm vụ hiện tại đã thay đổi. Hãy kiểm tra lại trước khi tiếp tục.'
      : 'The current mission changed. Review it before continuing.';
  if (
    (err instanceof ReviewError && err.message === 'map') ||
    (err as { code?: string })?.code === 'ACTIVE_MAP_NOT_SET'
  )
    return vi
      ? 'Bản đồ đã thay đổi hoặc chưa sẵn sàng. Hãy kiểm tra lại các khu vực của nhà.'
      : 'The map changed or is not ready. Please review the available areas.';
  return vi
    ? 'Mình chưa kiểm tra được thông tin. Bạn thử lại nhé.'
    : 'I couldn’t check the details. Please try again.';
}
