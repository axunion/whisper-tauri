const SAMPLE_RATE = 8000;
const HEADER_BYTES = 44;

const urls = new Map<number, string>();

/** A playable silent recording of the given length: mono, 8 bits per sample. */
export function silentWavUrl(durationMs: number): string {
  const cached = urls.get(durationMs);
  if (cached) return cached;

  const samples = Math.round((durationMs / 1000) * SAMPLE_RATE);
  const view = new DataView(new ArrayBuffer(HEADER_BYTES + samples));
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  ascii(0, "RIFF");
  view.setUint32(4, HEADER_BYTES - 8 + samples, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, "data");
  view.setUint32(40, samples, true);
  // Silence is the midpoint of unsigned 8-bit audio.
  new Uint8Array(view.buffer, HEADER_BYTES).fill(128);

  const url = URL.createObjectURL(new Blob([view], { type: "audio/wav" }));
  urls.set(durationMs, url);
  return url;
}
