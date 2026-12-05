import { prisma } from '$lib/server/db';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { validateSubmissionForm } from '$lib/server/validation';

export const load: PageServerLoad = async ({ url }) => {
	const submitted = url.searchParams.get('submitted') === '1';
	return { submitted };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const form = await request.formData();
		const params = new URLSearchParams();
		form.forEach((value, key) => params.set(key, String(value)));

		const { values, errors } = validateSubmissionForm(params);
		if (Object.keys(errors).length) {
			return fail(400, {
				message: 'Periksa kembali isian formulir yang belum valid.',
				errors,
				values
			});
		}

		await prisma.submission.create({
			data: {
				name: values.name,
				city: values.city || null,
				frequencyLabel: values.frequencyLabel || null,
				websiteUrl: values.websiteUrl || null,
				streamUrlGuess: values.streamUrlGuess || null,
				note: values.note || null,
				status: 'PENDING'
			}
		});

		return {
			success: true,
			submittedName: values.name
		};
	}
};
