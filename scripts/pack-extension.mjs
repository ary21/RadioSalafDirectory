import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const extDir = join(rootDir, 'chrome-extension');
const outZip = join(rootDir, 'static', 'radio-sunnah-chrome-extension.zip');

// Standard CRC-32 lookup table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
	let c = n;
	for (let k = 0; k < 8; k++) {
		c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	}
	crcTable[n] = c >>> 0;
}

function crc32(buf) {
	let crc = 0xffffffff;
	for (let i = 0; i < buf.length; i++) {
		crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir) {
	const out = [];
	for (const entry of readdirSync(dir)) {
		if (entry.startsWith('.')) continue;
		const full = join(dir, entry);
		const st = statSync(full);
		if (st.isDirectory()) {
			out.push(...collectFiles(full));
		} else if (st.isFile()) {
			out.push(full);
		}
	}
	return out;
}

const files = collectFiles(extDir).sort();
const localParts = [];
const centralParts = [];
let offset = 0;

for (const filePath of files) {
	const relName = relative(extDir, filePath).split('\\').join('/');
	const nameBuf = Buffer.from(relName, 'utf8');
	const rawData = readFileSync(filePath);
	const compressed = deflateRawSync(rawData, { level: 9 });
	const useDeflate = compressed.length < rawData.length;
	const payload = useDeflate ? compressed : rawData;
	const method = useDeflate ? 8 : 0;
	const crc = crc32(rawData);

	// Local File Header (30 bytes + filename)
	const localHeader = Buffer.alloc(30);
	localHeader.writeUInt32LE(0x04034b50, 0);
	localHeader.writeUInt16LE(20, 4); // version needed
	localHeader.writeUInt16LE(0, 6); // flags
	localHeader.writeUInt16LE(method, 8);
	localHeader.writeUInt16LE(0, 10); // mod time
	localHeader.writeUInt16LE(0x598b, 12); // mod date
	localHeader.writeUInt32LE(crc, 14);
	localHeader.writeUInt32LE(payload.length, 18);
	localHeader.writeUInt32LE(rawData.length, 22);
	localHeader.writeUInt16LE(nameBuf.length, 26);
	localHeader.writeUInt16LE(0, 28);

	localParts.push(localHeader, nameBuf, payload);

	// Central Directory File Header (46 bytes + filename)
	const centralHeader = Buffer.alloc(46);
	centralHeader.writeUInt32LE(0x02014b50, 0);
	centralHeader.writeUInt16LE(20, 4); // version made by
	centralHeader.writeUInt16LE(20, 6); // version needed
	centralHeader.writeUInt16LE(0, 8);
	centralHeader.writeUInt16LE(method, 10);
	centralHeader.writeUInt16LE(0, 12);
	centralHeader.writeUInt16LE(0x598b, 14);
	centralHeader.writeUInt32LE(crc, 16);
	centralHeader.writeUInt32LE(payload.length, 20);
	centralHeader.writeUInt32LE(rawData.length, 24);
	centralHeader.writeUInt16LE(nameBuf.length, 28);
	centralHeader.writeUInt16LE(0, 30);
	centralHeader.writeUInt16LE(0, 32);
	centralHeader.writeUInt16LE(0, 34);
	centralHeader.writeUInt16LE(0, 36);
	centralHeader.writeUInt32LE(0, 38);
	centralHeader.writeUInt32LE(offset, 42);

	centralParts.push(centralHeader, nameBuf);
	offset += localHeader.length + nameBuf.length + payload.length;
}

const centralBuf = Buffer.concat(centralParts);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(0, 4);
eocd.writeUInt16LE(0, 6);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(centralBuf.length, 12);
eocd.writeUInt32LE(offset, 16);
eocd.writeUInt16LE(0, 20);

const finalZip = Buffer.concat([...localParts, centralBuf, eocd]);
writeFileSync(outZip, finalZip);
console.log(
	`[ext:pack] Packed ${files.length} files into static/radio-sunnah-chrome-extension.zip (${(finalZip.length / 1024).toFixed(1)} KB)`
);
