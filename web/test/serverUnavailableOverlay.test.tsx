import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ServerUnavailableOverlay } from '../src/components/ui/ServerUnavailableOverlay.tsx';

test('ServerUnavailableOverlay renders bilingual full-screen server outage message without HTTP jargon', () => {
  const viMarkup = renderToStaticMarkup(
    <ServerUnavailableOverlay
      reason="server_unavailable"
      lang="vi"
      reconnecting={false}
      countdownSeconds={12}
      onRetry={() => {}}
      onLogout={() => {}}
      onLanguageChange={() => {}}
    />
  );

  assert.match(viMarkup, /role="alertdialog"/);
  assert.match(viMarkup, /Máy chủ tạm thời không phản hồi/);
  assert.match(viMarkup, /Thành thật xin lỗi quý khách vì sự bất tiện này/);
  assert.match(viMarkup, /Đang tự động kiểm tra kết nối lại sau 12 giây/);
  assert.match(viMarkup, /Thử kết nối lại/);
  assert.match(viMarkup, /Đăng xuất/);
  assert.doesNotMatch(viMarkup, /HSMIBot Smart Home ·|HTTP 502|HTTP 504|502 Bad Gateway/);

  const enMarkup = renderToStaticMarkup(
    <ServerUnavailableOverlay
      reason="server_unavailable"
      lang="en"
      reconnecting={true}
      countdownSeconds={15}
      onRetry={() => {}}
      onLogout={() => {}}
      onLanguageChange={() => {}}
    />
  );

  assert.match(enMarkup, /Server temporarily unavailable/);
  assert.match(enMarkup, /We sincerely apologize for the inconvenience/);
  assert.match(enMarkup, /Checking connection/);
  assert.match(enMarkup, /Reconnecting/);
  assert.match(enMarkup, /Sign out/);
  assert.doesNotMatch(enMarkup, /HSMIBot Smart Home ·/);
});

test('ServerUnavailableOverlay renders distinct offline messaging without maintenance countdown', () => {
  const offlineMarkup = renderToStaticMarkup(
    <ServerUnavailableOverlay
      reason="offline"
      lang="vi"
      reconnecting={false}
      countdownSeconds={15}
      onRetry={() => {}}
      onLogout={() => {}}
      onLanguageChange={() => {}}
    />
  );

  assert.match(offlineMarkup, /Thiết bị đang mất kết nối Internet/);
  assert.match(offlineMarkup, /Tự động kết nối lại ngay khi có mạng/);
  assert.doesNotMatch(offlineMarkup, /sau 15 giây/);
});
