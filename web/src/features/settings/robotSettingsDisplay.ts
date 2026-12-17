/** Live Robot settings values are shown only while the Backend reports the Robot online. */
export function liveRobotValue<T>(online: boolean | undefined, value: T | null | undefined): T | null {
  if (!online || value == null) return null;
  return value;
}

export function liveRobotText(online: boolean | undefined, value: string | number | null | undefined, suffix = ''): string {
  const live = liveRobotValue(online, value);
  if (live == null || live === '') return '—';
  return `${live}${suffix}`;
}
