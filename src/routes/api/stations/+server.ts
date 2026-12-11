import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { prisma } from '$lib/server/db';

const CORS_HEADERS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, OPTIONS',
	'Access-Control-Allow-Headers': 'Content-Type, Accept',
	'Cache-Control': 'public, max-age=60, stale-while-revalidate=300'
};

export const OPTIONS: RequestHandler = async () => {
	return new Response(null, { status: 204, headers: CORS_HEADERS });
};

export const GET: RequestHandler = async () => {
	try {
		const stations = await prisma.station.findMany({
			where: {
				status: 'APPROVED_PUBLIC',
				visibility: 'PUBLIC'
			},
			orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
			select: {
				id: true,
				name: true,
				city: true,
				frequencyLabel: true,
				websiteUrl: true,
				streamUrl: true,
				tags: true,
				sortOrder: true
			}
		});

		return json(
			{
				ok: true,
				count: stations.length,
				updatedAt: new Date().toISOString(),
				stations
			},
			{ headers: CORS_HEADERS }
		);
	} catch (err) {
		console.error('[api/stations] Failed loading public stations:', err);
		return json(
			{ ok: false, stations: [] },
			{ status: 500, headers: CORS_HEADERS }
		);
	}
};
