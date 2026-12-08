// Printer encoding and transport. A "mono" image is {w,h,px}, px[i]=1 means black.
const SERVICES = [0x18f0, 0xff00, 0xffe0, 0xfff0, 0xae30, 0xaf30, 0xfee7,
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'];

const PRINT_CHARS = ['00002af1', '0000ff02', '0000ae01', '0000ffe1', '0000fff2', '49535343-8841', 'bef8d6c9'];
const rank = c => { const i = PRINT_CHARS.findIndex(p => c.uuid.startsWith(p)); return i < 0 ? PRINT_CHARS.length : i; };

function packRows(m, lsbFirst) {
  const bpr = Math.ceil(m.w / 8), out = new Uint8Array(bpr * m.h);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++)
    if (m.px[y * m.w + x]) out[y * bpr + (x >> 3)] |= lsbFirst ? 1 << (x & 7) : 0x80 >> (x & 7);
  return { bpr, out };
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function escpos(m, feed) {
  const { bpr, out } = packRows(m, false), parts = [[0x1b, 0x40]];
  for (let y = 0; y < m.h; y += 128) {            // banded for small printer buffers
    const n = Math.min(128, m.h - y);
    parts.push([0x1d, 0x76, 0x30, 0, bpr & 255, bpr >> 8, n & 255, n >> 8], out.subarray(y * bpr, (y + n) * bpr));
  }
  for (let f = feed; f > 0; f -= 255) parts.push([0x1b, 0x4a, Math.min(255, f)]);
  return concat(parts);
}

function crc8(data) {
  let c = 0;
  for (const b of data) { c ^= b; for (let i = 0; i < 8; i++) c = c & 0x80 ? ((c << 1) ^ 7) & 255 : (c << 1) & 255; }
  return c;
}
const catPacket = (cmd, data) => [0x51, 0x78, cmd, 0, data.length & 255, data.length >> 8, ...data, crc8(data), 0xff];

function catprinter(m, feed, energy) {
  const { bpr, out } = packRows(m, true);          // cat heads are 384 dots wide
  const parts = [catPacket(0xa4, [0x33]), catPacket(0xaf, [energy & 255, energy >> 8]), catPacket(0xbe, [0]),
    catPacket(0xa6, [0xaa, 0x55, 0x17, 0x38, 0x44, 0x5f, 0x5f, 0x5f, 0x44, 0x38, 0x2c])];
  for (let y = 0; y < m.h; y++) parts.push(catPacket(0xa2, out.subarray(y * bpr, (y + 1) * bpr)));
  parts.push(catPacket(0xa6, [0xaa, 0x55, 0x17, 0, 0, 0, 0, 0, 0, 0, 0x17]), catPacket(0xa1, [feed & 255, feed >> 8]));
  return concat(parts);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const Printer = {
  link: null,
  async bluetooth(customUuid, onLost) {
    if (!navigator.bluetooth) throw new Error('This browser has no Web Bluetooth. Use Chrome or Edge on Android or a computer.');
    const services = customUuid ? [...SERVICES, customUuid.trim().toLowerCase()] : SERVICES;
    const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: services });
    const open = async () => {
      const server = await device.gatt.connect();
      const found = [];
      for (const s of await server.getPrimaryServices())
        for (const c of await s.getCharacteristics())
          if (c.properties.writeWithoutResponse || c.properties.write) found.push(c);
      if (found.length) return found.sort((a, b) => rank(a) - rank(b))[0];
      device.gatt.disconnect();
      throw new Error('Connected, but no print channel found. Try the custom service ID or the serial button.');
    };
    let ch = await open();
    device.addEventListener('gattserverdisconnected', onLost);
    this.link = {
      name: device.name || 'Unnamed printer',
      async send(bytes, pace) {
        if (!device.gatt.connected) ch = await open();
        for (let i = 0; i < bytes.length; i += 100) {
          const chunk = bytes.slice(i, i + 100);
          if (ch.properties.writeWithoutResponse) await sendChunk(() => ch.writeValueWithoutResponse(chunk), chunk, ch);
          else await ch.writeValueWithResponse(chunk);
          await sleep(pace);
        }
      }
    };
    return this.link.name;
  },
  async serial() {
    if (!navigator.serial) throw new Error('Serial connection is not supported in this browser.');
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    this.link = {
      name: 'Serial printer',
      async send(bytes) { const w = port.writable.getWriter(); try { await w.write(bytes); } finally { w.releaseLock(); } }
    };
    return this.link.name;
  }
};
// Some printers only allow 20-byte writes; fall back if a 100-byte write is refused.
async function sendChunk(write, chunk, ch) {
  try { await write(); }
  catch (e) {
    for (let i = 0; i < chunk.length; i += 20) { await ch.writeValueWithoutResponse(chunk.slice(i, i + 20)); await sleep(10); }
  }
}
