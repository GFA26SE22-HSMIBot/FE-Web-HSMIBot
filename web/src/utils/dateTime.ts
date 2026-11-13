/**
 * Chuẩn hóa chuỗi thời gian từ Backend sang đối tượng Date an toàn.
 *
 * Backend HSMIBot lưu trữ và xử lý toàn bộ thời gian theo chuẩn UTC (LocalDateTime.now(ZoneOffset.UTC)).
 * Tuy nhiên khi Jackson serialize ra JSON, các trường LocalDateTime thường không có hậu tố 'Z'
 * (ví dụ: "2026-11-10T07:31:39" hoặc "2026-11-10T07:31:39.123456").
 *
 * Trình duyệt khi gặp chuỗi không có 'Z' sẽ mặc định coi đó là GIỜ LOCAL của máy (Local Time),
 * dẫn đến việc hiển thị sai lệch múi giờ (bị thụt lùi 7 tiếng so với thực tế UTC+7 tại Việt Nam).
 * Hàm này đảm bảo ép chuẩn UTC ('Z') để hiển thị chính xác theo múi giờ địa phương của người dùng.
 */
export function parseBackendDate(value?: string | number | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const str = String(value).trim();
  if (!str) return null;

  // Nếu chuỗi ISO chưa có hậu tố 'Z' hoặc offset múi giờ (+/-HH:mm)
  const isIsoWithoutTz = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str);
  const normalizedStr = isIsoWithoutTz ? `${str}Z` : str;

  const d = new Date(normalizedStr);
  if (!Number.isNaN(d.getTime())) return d;

  // Fallback nếu parser thất bại
  const fallback = new Date(str);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Định dạng thời gian đầy đủ (Giờ:Phút:Giây Ngày/Tháng/Năm) theo giờ địa phương Việt Nam / Quốc tế.
 */
export function formatDateTime(value?: string | number | Date | null, vi = true): string {
  const date = parseBackendDate(value);
  if (!date) return '—';
  try {
    return date.toLocaleString(vi ? 'vi-VN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return String(value);
  }
}

/**
 * Định dạng ngày (Ngày/Tháng/Năm)
 */
export function formatDateOnly(value?: string | number | Date | null, vi = true): string {
  const date = parseBackendDate(value);
  if (!date) return '—';
  try {
    return date.toLocaleDateString(vi ? 'vi-VN' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return String(value);
  }
}

/**
 * Định dạng giờ (Giờ:Phút:Giây)
 */
export function formatTimeOnly(value?: string | number | Date | null, vi = true): string {
  const date = parseBackendDate(value);
  if (!date) return '—';
  try {
    return date.toLocaleTimeString(vi ? 'vi-VN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return String(value);
  }
}
