// Popisek přihlášeného zařízení z User-Agent a text „naposledy aktivní“.
import { describe, it, expect } from 'vitest';
import { deviceLabel, seenText, czDate, UNKNOWN_DEVICE } from '../src/lib/devices';
import { UA } from './support/user-agents';


describe('popisek zařízení z User-Agent', () => {
  it('rozezná běžné systémy a prohlížeče', () => {
    expect(deviceLabel(UA.iphoneSafari)).toBe('iPhone · Safari');
    expect(deviceLabel(UA.iphoneChrome)).toBe('iPhone · Chrome');
    expect(deviceLabel(UA.iphonePwa)).toBe('iPhone · Safari');
    expect(deviceLabel(UA.ipad)).toBe('iPad · Safari');
    expect(deviceLabel(UA.windowsChrome)).toBe('Windows · Chrome');
    expect(deviceLabel(UA.windowsEdge)).toBe('Windows · Edge');
    expect(deviceLabel(UA.windowsFirefox)).toBe('Windows · Firefox');
    expect(deviceLabel(UA.androidChrome)).toBe('Android · Chrome');
    expect(deviceLabel(UA.androidSamsung)).toBe('Android · Samsung Internet');
    expect(deviceLabel(UA.macSafari)).toBe('Mac · Safari');
    expect(deviceLabel(UA.macChrome)).toBe('Mac · Chrome');
    expect(deviceLabel(UA.linuxFirefox)).toBe('Linux · Firefox');
    expect(deviceLabel(UA.chromebook)).toBe('Chromebook · Chrome');
    expect(deviceLabel(UA.opera)).toBe('Windows · Opera');
  });

  it('neznámé nebo chybějící → „Neznámé zařízení“; nic víc než systém a prohlížeč', () => {
    expect(deviceLabel(null)).toBe(UNKNOWN_DEVICE);
    expect(deviceLabel('')).toBe(UNKNOWN_DEVICE);
    expect(deviceLabel('curl/8.5.0')).toBe(UNKNOWN_DEVICE);
    expect(deviceLabel('Node.js')).toBe(UNKNOWN_DEVICE);
    // žádné verze ani modely telefonu
    for (const ua of Object.values(UA)) expect(deviceLabel(ua)).not.toMatch(/\d|Pixel|SM-/);
  });
});

describe('naposledy aktivní', () => {
  const now = new Date('2026-12-21T12:00:00Z').getTime();
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  it('teď / minuty / hodiny / dny / datum', () => {
    expect(seenText(null, now)).toBe('zatím nepoužité');
    expect(seenText(ago(3), now)).toBe('aktivní teď');
    expect(seenText(ago(14), now)).toBe('aktivní teď');
    expect(seenText(ago(25), now)).toBe('aktivní před 25 min');
    expect(seenText(ago(150), now)).toBe('aktivní před 2 h');
    expect(seenText(ago(26 * 60), now)).toBe('aktivní včera');
    expect(seenText(ago(3 * 24 * 60), now)).toBe('aktivní před 3 dny');
    expect(seenText(ago(20 * 24 * 60), now)).toBe(`naposledy ${czDate(ago(20 * 24 * 60))}`);
    expect(czDate('2026-03-05T12:00:00Z')).toBe('5. 3. 2026');
  });
});
