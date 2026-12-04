<script lang="ts">
	let { data, form }: { data: any; form: any } = $props();

	let email = $derived(form?.values?.email ?? data?.admin?.email ?? '');
	let showPasswords = $state(false);
</script>

<svelte:head>
	<title>Pengaturan Akun & Password — Admin Radio Sunnah Salafy</title>
</svelte:head>

<div class="min-h-screen bg-slate-50 flex flex-col text-slate-900">
	<!-- Header -->
	<header class="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
			<div class="flex items-center gap-3">
				<a
					href="/admin"
					class="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-all font-semibold text-sm mr-2"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
					</svg>
					Dashboard
				</a>
				<div class="h-6 w-px bg-slate-200"></div>
				<div>
					<span class="text-sm font-extrabold tracking-tight text-slate-900">Pengaturan Akun & Password</span>
				</div>
			</div>
		</div>
	</header>

	<!-- Form Area -->
	<main class="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-10">
		<div class="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-xs">
			<div class="mb-6">
				<h1 class="text-xl font-extrabold text-slate-900">Akun & Keamanan Admin</h1>
				<p class="text-xs text-slate-500 mt-1">
					Anda dapat mengganti <strong>email login saja</strong>, <strong>password saja</strong>, atau keduanya sekaligus. Cukup isi kata sandi saat ini untuk konfirmasi keamanan.
				</p>
			</div>

			{#if form?.success}
				<div class="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold rounded-xl p-4 mb-6 flex items-center gap-2.5">
					<svg class="w-5 h-5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
					</svg>
					<span>{form.message}</span>
				</div>
			{/if}

			{#if form?.error}
				<div class="bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold rounded-xl p-4 mb-6">
					{form.error}
				</div>
			{/if}

			<form method="post" class="space-y-5">
				<div class="flex flex-col gap-1.5">
					<label for="email" class="text-xs font-bold text-slate-700 uppercase tracking-wider">
						Email Login Admin <span class="text-rose-500">*</span>
					</label>
					<input
						id="email"
						name="email"
						type="email"
						value={email}
						required
						class="w-full px-4 py-2.5 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none transition-all"
					/>
					<span class="text-[11px] text-slate-400">Ubah alamat email ini jika ingin mengganti email login.</span>
				</div>

				<div class="flex flex-col gap-1.5">
					<label for="currentPassword" class="text-xs font-bold text-slate-700 uppercase tracking-wider">
						Kata Sandi Saat Ini (Wajib untuk Konfirmasi) <span class="text-rose-500">*</span>
					</label>
					<input
						id="currentPassword"
						name="currentPassword"
						type={showPasswords ? 'text' : 'password'}
						placeholder="Masukkan kata sandi saat ini"
						required
						autocomplete="current-password"
						class="w-full px-4 py-2.5 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none transition-all"
					/>
				</div>

				<div class="border-t border-slate-100 pt-4">
					<div class="mb-3">
						<span class="text-xs font-bold text-slate-800">Ganti Kata Sandi Baru</span>
						<span class="text-[11px] text-slate-400 block">Kosongkan kedua kolom di bawah jika hanya ingin mengganti email.</span>
					</div>

					<div class="space-y-4">
						<div class="flex flex-col gap-1.5">
							<label for="newPassword" class="text-xs font-bold text-slate-700 uppercase tracking-wider">
								Kata Sandi Baru <span class="text-slate-400 font-normal">(Opsional)</span>
							</label>
							<input
								id="newPassword"
								name="newPassword"
								type={showPasswords ? 'text' : 'password'}
								placeholder="Minimal 8 karakter (kosongkan jika tidak diganti)"
								minlength="8"
								autocomplete="new-password"
								class="w-full px-4 py-2.5 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none transition-all"
							/>
						</div>

						<div class="flex flex-col gap-1.5">
							<label for="confirmPassword" class="text-xs font-bold text-slate-700 uppercase tracking-wider">
								Ulangi Kata Sandi Baru <span class="text-slate-400 font-normal">(Opsional)</span>
							</label>
							<input
								id="confirmPassword"
								name="confirmPassword"
								type={showPasswords ? 'text' : 'password'}
								placeholder="Ketik ulang kata sandi baru"
								minlength="8"
								autocomplete="new-password"
								class="w-full px-4 py-2.5 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none transition-all"
							/>
						</div>
					</div>
				</div>

				<label class="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
					<input
						type="checkbox"
						bind:checked={showPasswords}
						class="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
					/>
					Tampilkan kata sandi
				</label>

				<div class="pt-2 flex items-center justify-end gap-3">
					<a
						href="/admin"
						class="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
					>
						Batal
					</a>
					<button
						type="submit"
						class="px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-500/15 transition-all cursor-pointer"
					>
						Simpan Perubahan
					</button>
				</div>
			</form>
		</div>
	</main>
</div>
