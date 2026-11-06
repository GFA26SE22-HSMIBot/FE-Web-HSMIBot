// Backend relay frames are well under 2 MiB; anything larger is treated as a broken stream.
const MAX_FRAME_BYTES = 4 * 1024 * 1024;
const MAX_HEADER_BYTES = 2048;

/**
 * Extracts multipart boundary from Content-Type header.
 * Supports both quoted (e.g. boundary="hsmibotframe") and unquoted (boundary=hsmibotframe).
 */
export function parseMultipartBoundary(contentType: string | null | undefined): string | null {
  if (!contentType) return null;
  const match = /boundary=(?:["']([^"']+)["']|([^;\s]+))/i.exec(contentType);
  return match ? (match[1] || match[2] || null) : null;
}

const concat = (a: Uint8Array, b: Uint8Array): Uint8Array => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
};

const headerEnd = (buffer: Uint8Array): number => {
  for (let i = 0; i + 3 < buffer.length; i++) {
    if (buffer[i] === 13 && buffer[i + 1] === 10 && buffer[i + 2] === 13 && buffer[i + 3] === 10) return i;
  }
  return -1;
};

/**
 * Reads a multipart/x-mixed-replace body and calls onFrame with each JPEG, using the part's
 * Content-Length (always sent by the Backend relay). Resolves when the server ends the stream.
 */
export async function readMjpegFrames(
  body: ReadableStream<Uint8Array>,
  onFrame: (jpeg: Uint8Array) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = new Uint8Array(0);
  let length = -1; // body bytes of the current part; -1 while reading its headers
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer = concat(buffer, value);
      for (;;) {
        if (length < 0) {
          const end = headerEnd(buffer);
          if (end < 0) {
            if (buffer.length > MAX_HEADER_BYTES) throw new Error('MJPEG part headers too long');
            break;
          }
          const match = /content-length:\s*(\d+)/i.exec(decoder.decode(buffer.subarray(0, end)));
          length = match ? Number(match[1]) : 0;
          if (length <= 0 || length > MAX_FRAME_BYTES) throw new Error('MJPEG part has no valid Content-Length');
          buffer = buffer.slice(end + 4);
        }
        if (buffer.length < length) break;
        onFrame(buffer.slice(0, length));
        buffer = buffer.slice(length);
        length = -1;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}
