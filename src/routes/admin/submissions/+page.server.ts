import type { PageServerLoad, Actions } from './$types';
import { prisma } from '$lib/server/db';
import { fail } from '@sveltejs/kit';

export const load: PageServerLoad = async () => {
	const submissions = await prisma.submission.findMany({
		where: { status: 'PENDING' },
		orderBy: { createdAt: 'desc' }
	});
	return { submissions };
};

export const actions: Actions = {
	approve: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Sesi admin berakhir. Silakan login kembali.' });

		const form = await request.formData();
		const id = String(form.get('id') || '').trim();
		if (!id) return fail(400, { message: 'ID usulan tidak valid.' });

		const submission = await prisma.submission.findUnique({ where: { id } });
		if (!submission) {
			return fail(404, { message: 'Data usulan tidak ditemukan atau sudah diproses.' });
		}

		if (submission.status !== 'PENDING') {
			return { success: true, action: 'approved', stationName: submission.name };
		}

		const agg = await prisma.station.aggregate({ _max: { sortOrder: true } });
		const nextOrder = (agg._max.sortOrder ?? 0) + 1;

		await prisma.$transaction([
			prisma.station.create({
				data: {
					name: submission.name,
					city: submission.city,
					frequencyLabel: submission.frequencyLabel,
					websiteUrl: submission.websiteUrl,
					streamUrl: submission.streamUrlGuess,
					tags: null,
					sortOrder: nextOrder,
					permissionNote: submission.note,
					status: 'PENDING_PERMISSION',
					visibility: 'PRIVATE'
				}
			}),
			prisma.submission.update({
				where: { id },
				data: { status: 'APPROVED' }
			})
		]);

		return { success: true, action: 'approved', stationName: submission.name };
	},

	reject: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Sesi admin berakhir. Silakan login kembali.' });

		const form = await request.formData();
		const id = String(form.get('id') || '').trim();
		if (!id) return fail(400, { message: 'ID usulan tidak valid.' });

		const submission = await prisma.submission.findUnique({ where: { id } });
		if (!submission) {
			return fail(404, { message: 'Data usulan tidak ditemukan atau sudah diproses.' });
		}

		await prisma.submission.update({
			where: { id },
			data: { status: 'REJECTED' }
		});

		return { success: true, action: 'rejected', stationName: submission.name };
	}
};
