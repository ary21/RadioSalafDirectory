import { prisma } from './db';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const KEY_LEN = 64;

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16).toString('hex');
	const derived = (await scrypt(password, salt, KEY_LEN)) as Buffer;
	return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
	if (!storedHash || !password) return false;

	// Native Node.js scrypt format: scrypt$<saltHex>$<keyHex>
	if (storedHash.startsWith('scrypt$')) {
		const parts = storedHash.split('$');
		if (parts.length !== 3) return false;
		const [, salt, keyHex] = parts;
		const expected = Buffer.from(keyHex, 'hex');
		const derived = (await scrypt(password, salt, expected.length)) as Buffer;
		if (expected.length !== derived.length) return false;
		return timingSafeEqual(expected, derived);
	}

	// Legacy argon2 hashes (e.g. existing local dev.db)
	if (storedHash.startsWith('$argon2')) {
		try {
			const { verify } = await import('argon2');
			return await verify(storedHash, password);
		} catch (e) {
			console.error('Failed to load argon2 for legacy hash verification:', e);
			return false;
		}
	}

	// Plaintext fallback only for non-hashed dev placeholders
	const a = Buffer.from(storedHash);
	const b = Buffer.from(password);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function generateSessionToken(): string {
	return randomBytes(32).toString('hex');
}

export async function createSession(adminId: string) {
	const token = generateSessionToken();
	const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30); // 30 days

	await prisma.session.create({
		data: {
			id: token,
			adminId,
			expiresAt: expires
		}
	});

	return { token, expires };
}

export async function getAdminBySession(token: string) {
	if (!token) return null;
	const session = await prisma.session.findUnique({
		where: { id: token },
		include: { admin: true }
	});
	if (!session) return null;
	if (session.expiresAt < new Date()) return null;
	return session.admin;
}
