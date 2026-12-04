import { PrismaClient } from '@prisma/client';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { createClient } from '@libsql/client';
import { readFileSync } from 'node:fs';
import { randomBytes, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const scrypt = promisify(scryptCb);
const __dirname = dirname(fileURLToPath(import.meta.url));
const stations = JSON.parse(
	readFileSync(join(__dirname, '../.agent/stations.seed.json'), 'utf-8')
);

const args = process.argv.slice(2);
const useTurso = args.includes('--turso') || process.env.USE_TURSO === 'true';
const forceReset = args.includes('--reset');

function buildPrisma() {
	if (useTurso) {
		const url = process.env.TURSO_DATABASE_URL;
		const authToken = process.env.TURSO_AUTH_TOKEN;
		if (!url) {
			throw new Error('TURSO_DATABASE_URL tidak ditemukan di environment/.env');
		}
		console.log(`Menghubungkan seed ke Turso: ${url}`);
		const client = createClient({ url, authToken });
		const adapter = new PrismaLibSQL(client);
		return new PrismaClient({ adapter });
	}
	console.log('Menghubungkan seed ke SQLite lokal (DATABASE_URL)...');
	return new PrismaClient();
}

async function hashScrypt(password) {
	const salt = randomBytes(16).toString('hex');
	const derived = await scrypt(password, salt, 64);
	return `scrypt$${salt}$${derived.toString('hex')}`;
}

const prisma = buildPrisma();

async function main() {
	const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
	const adminPassword = process.env.ADMIN_PASSWORD || 'givemepassword123';
	const passwordHash = await hashScrypt(adminPassword);

	if (forceReset) {
		await prisma.session.deleteMany();
		await prisma.station.deleteMany();
		await prisma.admin.deleteMany();
	}

	await prisma.admin.upsert({
		where: { email: adminEmail },
		update: { passwordHash },
		create: { email: adminEmail, passwordHash }
	});
	console.log(`Admin siap: ${adminEmail}`);

	const existingStations = await prisma.station.count();
	if (existingStations === 0) {
		let idx = 1;
		for (const s of stations) {
			await prisma.station.create({
				data: {
					name: s.name,
					city: s.city,
					frequencyLabel: s.frequencyLabel,
					websiteUrl: s.websiteUrl,
					streamUrl: s.streamUrl,
					tags: s.tags,
					sortOrder: idx++,
					status: s.status,
					visibility: s.visibility,
					permissionNote: s.note
				}
			});
		}
		console.log(`Berhasil menambahkan ${stations.length} stasiun awal.`);
	} else {
		console.log(`Melewati seed stasiun (sudah ada ${existingStations} stasiun di database). Gunakan --reset untuk menimpa.`);
	}

	console.log('Seed selesai.');
}

main()
	.catch((e) => {
		console.error(e);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
