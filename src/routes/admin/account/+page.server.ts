import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { prisma } from '$lib/server/db';
import { hashPassword, verifyPassword } from '$lib/server/auth';
import { validateEmail } from '$lib/server/validation';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.admin) throw redirect(303, '/admin/login');
	return {
		admin: locals.admin
	};
};

export const actions: Actions = {
	default: async ({ request, locals, cookies }) => {
		if (!locals.admin) throw redirect(303, '/admin/login');

		const formData = await request.formData();
		const email = String(formData.get('email') || '').trim();
		const currentPassword = String(formData.get('currentPassword') || '');
		const newPassword = String(formData.get('newPassword') || '');
		const confirmPassword = String(formData.get('confirmPassword') || '');

		if (!email || !validateEmail(email)) {
			return fail(400, {
				error: 'Masukkan alamat email yang valid.',
				values: { email }
			});
		}

		if (!currentPassword) {
			return fail(400, {
				error: 'Kata sandi saat ini wajib diisi untuk konfirmasi keamanan.',
				values: { email }
			});
		}

		const wantsPasswordChange = newPassword.length > 0 || confirmPassword.length > 0;

		if (wantsPasswordChange) {
			if (newPassword.length < 8) {
				return fail(400, {
					error: 'Kata sandi baru minimal harus 8 karakter.',
					values: { email }
				});
			}

			if (newPassword !== confirmPassword) {
				return fail(400, {
					error: 'Konfirmasi kata sandi baru tidak cocok.',
					values: { email }
				});
			}
		}

		const adminRecord = await prisma.admin.findUnique({
			where: { id: locals.admin.id }
		});

		if (!adminRecord) {
			throw redirect(303, '/admin/login');
		}

		const emailChanged = email !== adminRecord.email;

		if (!emailChanged && !wantsPasswordChange) {
			return fail(400, {
				error: 'Tidak ada perubahan email maupun kata sandi baru yang diisi.',
				values: { email }
			});
		}

		const validCurrent = await verifyPassword(adminRecord.passwordHash, currentPassword);
		if (!validCurrent) {
			return fail(401, {
				error: 'Kata sandi saat ini salah.',
				values: { email }
			});
		}

		if (emailChanged) {
			const existingEmail = await prisma.admin.findUnique({ where: { email } });
			if (existingEmail && existingEmail.id !== adminRecord.id) {
				return fail(400, {
					error: 'Alamat email tersebut sudah digunakan.',
					values: { email }
				});
			}
		}

		const updateData: { email: string; passwordHash?: string } = { email };
		if (wantsPasswordChange) {
			updateData.passwordHash = await hashPassword(newPassword);
		}

		await prisma.admin.update({
			where: { id: adminRecord.id },
			data: updateData
		});

		locals.admin = { id: adminRecord.id, email };

		if (wantsPasswordChange) {
			// Revoke all other sessions except the active one when password changes
			const currentToken = cookies.get('session');
			await prisma.session.deleteMany({
				where: {
					adminId: adminRecord.id,
					...(currentToken ? { id: { not: currentToken } } : {})
				}
			});
		}

		const changedLabel =
			emailChanged && wantsPasswordChange
				? 'Email dan kata sandi admin berhasil diperbarui.'
				: emailChanged
					? 'Alamat email admin berhasil diperbarui.'
					: 'Kata sandi admin berhasil diperbarui.';

		return {
			success: true,
			message: changedLabel,
			values: { email }
		};
	}
};
