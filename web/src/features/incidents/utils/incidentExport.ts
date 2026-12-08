import type { AlertResponse } from '../../../services/alertApi';

export type CsvExportableAlert = Pick<
  AlertResponse,
  'id' | 'severity' | 'type' | 'title' | 'message' | 'source' | 'status' | 'createdAt' | 'readAt'
> & {
  zoneNameSnapshot?: string | null;
};

/** Neutralizes formula-like leading characters and escapes RFC-4180 CSV cells safely. */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

const formatReadState = (readAt: string | null | undefined, vi: boolean): string => {
  if (readAt) return vi ? 'Đã đọc' : 'Read';
  return vi ? 'Chưa đọc' : 'Unread';
};

/**
 * Builds a UTF-8 BOM CSV string for filtered or selected security incidents so Vietnamese text
 * opens cleanly in Microsoft Excel without character corruption.
 */
export function buildIncidentsCsv(alerts: CsvExportableAlert[], lang: 'vi' | 'en'): string {
  const vi = lang === 'vi';
  const headers = vi
    ? [
        'Mã sự cố',
        'Mức độ',
        'Loại sự cố',
        'Tiêu đề',
        'Nội dung',
        'Nguồn phát hiện',
        'Khu vực',
        'Trạng thái',
        'Thời gian tạo',
        'Trạng thái đọc',
      ]
    : [
        'ID',
        'Severity',
        'Type',
        'Title',
        'Message',
        'Source',
        'Zone',
        'Status',
        'Created At',
        'Read Status',
      ];

  const rows = alerts.map((a) =>
    [
      a.id,
      a.severity || '',
      a.type || '',
      a.title || '',
      a.message || '',
      a.source || '',
      a.zoneNameSnapshot || '',
      a.status || '',
      a.createdAt || '',
      formatReadState(a.readAt, vi),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function downloadIncidentsCsv(
  alerts: CsvExportableAlert[],
  lang: 'vi' | 'en',
  filenamePrefix = 'HSMIBot_Security_Alerts'
): boolean {
  if (alerts.length === 0) return false;
  const csv = buildIncidentsCsv(alerts, lang);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
