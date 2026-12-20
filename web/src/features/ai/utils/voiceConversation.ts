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

export function isGreeting(value: string) {
  return /^(?:(?:xin )?chao|alo|hello|hi|hey)(?: ban| robot| hsmi ?bot)?(?: oi)?$|^(?:robot|hsmi ?bot) oi$/.test(normalizeSpokenText(value));
}

export function localAssistantReply(value: string, vi: boolean): string | null {
  const text = normalizeSpokenText(value);
  if (isGreeting(value)) {
    return vi ? 'Xin chào! Bạn muốn mình kiểm tra khu vực nào trong nhà?'
      : 'Hello! Which part of your home would you like me to check?';
  }
  if (/^(?:cam on|cam on ban|cam on robot|thank you|thanks)(?: nhe)?$/.test(text)) {
    return vi ? 'Rất vui được giúp bạn!' : 'Happy to help!';
  }
  if (/^(?:ban la ai|ban lam duoc gi|huong dan|tro giup|help|who are you|what can you do)$/.test(text)) {
    return vi ? 'Mình có thể tuần tra, kiểm tra một khu vực, đến một vị trí, về trạm sạc hoặc phát lời nhắn qua loa robot.'
      : 'I can patrol, check a room, go to a location, return to the dock or play a message on the robot.';
  }

  // Keep accents for standalone "tới". Folding "tôi" into "toi" must never
  // turn statements like "Tôi đang ở phòng khách" into movement requests.
  const command = text.replace(/^(?:(?:xin chao|chao|hey|hello|hi|robot|hsmi ?bot|oi|hay|vui long|lam on|nho|(?:giup|ho|cho)(?: toi| minh)?|toi muon|minh muon|ban co the|ban|bat dau|please|can you|could you) )+/, '');
  const movement = /^(?:(?:di )?(?:tuan tra|kiem tra|kiem sat|canh gioi|den)|di toi|(?:quay |di |tro )?ve (?:tram sac|diem cho|dock|wait|start)|patrol|inspect|check|navigate to|go to|return to (?:dock|wait))(?: |$)/;
  const speaker = /^(?:noi qua loa|noi cho toi nghe|phat(?: tieng| am thanh| loi nhan| qua loa| loa| thong bao)|truyen (?:tieng|am thanh|loi nhan)|doc (?:qua loa|loi nhan|thong bao)|speak|say|play audio)(?: |$)/;
  const casualTopic = /\b(?:thoi tiet|troi mua|du bao|tin tuc|bong da|gia vang|ty gia|chung khoan|xo so|ke chuyen|hat mot bai|weather|forecast|stock price|football|news)\b/;
  const original = value.normalize('NFC');
  const toPlace = command.startsWith('toi ') && /(?:^|\s)tới\s/iu.test(original);
  const light = command.startsWith('den ') && /(?:^|\s)đèn\s/iu.test(original);
  const dictate = /^noi (?!chuyen\b|ve\b|cho (?:toi|minh) biet\b)/.test(command)
    && /(?:^|\s)nói\s/iu.test(original);
  if (speaker.test(command) || dictate || /^(noi|phat|doc)$/.test(command)) return null;
  if ((movement.test(command) || toPlace) && !light && !casualTopic.test(command)) return null;

  if (!text || /^([a-z0-9])\1*$/.test(text) || /^[a-z0-9]{1,3}$/.test(text) || /^(?:asdf|qwer|xyz|abc|123)/.test(text)) {
    return vi ? 'Mình chưa hiểu yêu cầu. Bạn thử nói hoặc nhập lại, chẳng hạn “Tuần tra phòng khách”.'
      : 'I didn’t catch that. Try saying or typing “Patrol the living room”.';
  }
  return vi ? 'Mình chỉ hỗ trợ điều khiển robot trong nhà. Bạn có thể nói “Kiểm tra phòng khách” hoặc “Về trạm sạc”.'
    : 'I can help with your home robot. Try “Check the living room” or “Return to dock”.';
}
