const fs = require('node:fs/promises');
const path = require('node:path');
function wave(seconds = 3, frequency = 220) {
  const sampleRate = 44100, length = sampleRate * seconds;
  const buffer = Buffer.alloc(44 + length * 2);
  buffer.write('RIFF'); buffer.writeUInt32LE(buffer.length - 8, 4); buffer.write('WAVEfmt ', 8); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22); buffer.writeUInt32LE(sampleRate, 24); buffer.writeUInt32LE(sampleRate * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34); buffer.write('data', 36); buffer.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++) buffer.writeInt16LE(Math.round(Math.sin(i * frequency * 2 * Math.PI / sampleRate) * 1200), 44 + i * 2);
  return buffer;
}
async function makeTracks(dir, count = 3) {
  await fs.mkdir(dir, { recursive: true });
  const files = [];
  for (let i = 0; i < count; i++) { const file = path.join(dir, `Track ${i + 1}.wav`); await fs.writeFile(file, wave(3, 220 + i * 55)); files.push(file); }
  return files;
}
module.exports = { wave, makeTracks };
