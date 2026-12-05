import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { prisma } from '$lib/server/db';
import { validateStationForm } from '$lib/server/validation';
import { getAdminQuickAnalytics } from '$lib/server/analytics-dashboard';

export const load: PageServerLoad = async () => {
	const [stations, quickAnalytics] = await Promise.all([
		prisma.station.findMany({
			orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
		}),
		getAdminQuickAnalytics().catch(() => null)
	]);
	return { stations, quickAnalytics };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Unauthorized' });

		const raw = await request.formData();
		const form = new URLSearchParams();
		raw.forEach((value, key) => form.set(key, String(value)));

		const { values, errors } = validateStationForm(form);
		if (Object.keys(errors).length) {
			return fail(400, { errors, values, message: 'Periksa kembali isian form yang belum valid.' });
		}

		let sortOrder = values.sortOrder;
		if (!sortOrder || sortOrder <= 0) {
			const agg = await prisma.station.aggregate({ _max: { sortOrder: true } });
			sortOrder = (agg._max.sortOrder ?? 0) + 1;
		}

		const station = await prisma.station.create({
			data: {
				name: values.name,
				city: values.city || null,
				frequencyLabel: values.frequencyLabel || null,
				websiteUrl: values.websiteUrl || null,
				streamUrl: values.streamUrl || null,
				tags: values.tags || null,
				status: values.status,
				visibility: values.visibility,
				sortOrder,
				permissionNote: values.permissionNote || null
			}
		});

		return { success: true, station };
	},

	update: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Unauthorized' });

		const raw = await request.formData();
		const id = String(raw.get('id') || '').trim();
		if (!id) return fail(400, { message: 'ID stasiun tidak ditemukan.' });

		const form = new URLSearchParams();
		raw.forEach((value, key) => form.set(key, String(value)));

		const { values, errors } = validateStationForm(form);
		if (Object.keys(errors).length) {
			return fail(400, { errors, values, message: 'Periksa kembali isian form yang belum valid.' });
		}

		const station = await prisma.station.update({
			where: { id },
			data: {
				name: values.name,
				city: values.city || null,
				frequencyLabel: values.frequencyLabel || null,
				websiteUrl: values.websiteUrl || null,
				streamUrl: values.streamUrl || null,
				tags: values.tags || null,
				status: values.status,
				visibility: values.visibility,
				sortOrder: values.sortOrder,
				permissionNote: values.permissionNote || null
			}
		});

		return { success: true, station };
	},

	delete: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Unauthorized' });

		const raw = await request.formData();
		const id = String(raw.get('id') || '').trim();
		if (!id) return fail(400, { message: 'ID stasiun tidak ditemukan.' });

		await prisma.station.delete({ where: { id } });
		return { success: true, deletedId: id };
	},

	reorder: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Unauthorized' });

		const raw = await request.formData();
		const orderedJson = String(raw.get('orderedIds') || '[]');

		let orderedIds: string[] = [];
		try {
			const parsed = JSON.parse(orderedJson);
			if (Array.isArray(parsed)) {
				orderedIds = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
			}
		} catch {
			return fail(400, { message: 'Format urutan tidak valid.' });
		}

		if (!orderedIds.length) {
			return fail(400, { message: 'Daftar urutan kosong.' });
		}

		await prisma.$transaction(
			orderedIds.map((id, index) =>
				prisma.station.update({
					where: { id },
					data: { sortOrder: index + 1 }
				})
			)
		);

		return { success: true };
	}
};
