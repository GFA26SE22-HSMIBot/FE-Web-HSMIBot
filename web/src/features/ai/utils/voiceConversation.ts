import type { VoiceCommandOption } from '../../../services/voiceCommandApi';

export type VoiceConversationState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'AWAITING_LOCATION' | 'AWAITING_ROBOT' | 'AWAITING_CONFIRMATION' | 'AWAITING_CANCELLATION';
export type VoiceIntent = 'yes' | 'no' | 'unknown';

export const normalizeSpokenText = (value: string): string => value
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd')
  .toLocaleLowerCase('vi-VN').replace(/[^a-z0-9]+/g, ' ').trim();

export const matchSpokenOptions = (transcript: string, options: VoiceCommandOption[]): VoiceCommandOption[] => {
  const text = ` ${normalizeSpokenText(transcript)} `;
  const matches = options.filter(option => {
    const labels = [option.label, option.parentZoneLabel].filter((v): v is string => Boolean(v));
    return labels.some(label => {
      const normalized = normalizeSpokenText(label);
      return normalized.length > 1 && text.includes(` ${normalized} `);
    });
  });
  return matches.filter((option, index) => matches.findIndex(other => other.id === option.id) === index);
};

export const parseVoiceIntent = (transcript: string): VoiceIntent => {
  const text = normalizeSpokenText(transcript);
  if (/^(khong|huy|giu nguyen|tu choi|khong dong y)(\s|$)/.test(text)) return 'no';
  if (/^(xac nhan|dong y|duoc|tiep tuc|chap nhan|ok|okay)(\s|$)/.test(text)) return 'yes';
  return 'unknown';
};
