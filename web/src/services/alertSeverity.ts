/**
 * How a Backend alert severity is presented. The stored value is never rewritten and the Frontend
 * never derives a hazard level of its own: this only decides which existing visual treatment an
 * already-decided severity gets.
 *
 * The Backend emits CRITICAL and HIGH for environment threshold episodes
 * (`EnvironmentMonitoringService`), MEDIUM for the optional sensor-offline alert, and
 * WARNING / INFO elsewhere. Anything unrecognised stays informational rather than being guessed
 * upwards into an alarm.
 */
export type SeverityTone = 'critical' | 'warning' | 'info';

/** UI severity used by SecurityIncident rows. */
export type IncidentSeverityUi = 'danger' | 'warning' | 'info' | 'safe';

const TONES: Record<string, SeverityTone> = {
  CRITICAL: 'critical',
  DANGER: 'critical',
  HIGH: 'warning',
  WARNING: 'warning',
  MEDIUM: 'warning',
  INFO: 'info',
};

export function alertSeverityTone(severity: string | null | undefined): SeverityTone {
  return TONES[(severity || '').toUpperCase()] ?? 'info';
}

const INCIDENT: Record<SeverityTone, IncidentSeverityUi> = {
  critical: 'danger',
  warning: 'warning',
  info: 'info',
};

export function incidentSeverity(severity: string | null | undefined): IncidentSeverityUi {
  return INCIDENT[alertSeverityTone(severity)];
}
