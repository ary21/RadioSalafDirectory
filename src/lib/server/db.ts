import { PrismaClient } from '@prisma/client';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { createClient } from '@libsql/client';
import { env } from '$env/dynamic/private';

declare global {
	// eslint-disable-next-line no-var
	var __prisma__: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
	const isProd = import.meta.env?.MODE === 'production' || process.env.NODE_ENV === 'production';
	const forceTurso = env.USE_TURSO === 'true' || process.env.USE_TURSO === 'true';
	const forceLocal = env.USE_LOCAL_DB === 'true' || process.env.USE_LOCAL_DB === 'true';

	if (!forceLocal && (isProd || forceTurso)) {
		const url =
			env.TURSO_DATABASE_URL ||
			process.env.TURSO_DATABASE_URL ||
			env.DATABASE_URL ||
			process.env.DATABASE_URL;
		const authToken = env.TURSO_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;

		if (
			url &&
			(url.startsWith('libsql://') ||
				url.startsWith('wss://') ||
				url.startsWith('ws://') ||
				url.startsWith('https://'))
		) {
			const client = createClient({ url, authToken });
			const adapter = new PrismaLibSQL(client);
			return new PrismaClient({ adapter });
		}
	}

	return new PrismaClient();
}

function getPrisma(): PrismaClient {
	if (!globalThis.__prisma__) {
		globalThis.__prisma__ = createPrismaClient();
	}
	return globalThis.__prisma__;
}

export const prisma = new Proxy({} as PrismaClient, {
	get(_target, prop, receiver) {
		const instance = getPrisma();
		const value = Reflect.get(instance, prop, receiver);
		return typeof value === 'function' ? value.bind(instance) : value;
	}
});
