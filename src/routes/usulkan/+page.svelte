<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { deserialize } from '$app/forms';
	import { goto } from '$app/navigation';
	import { bgStore } from '$lib/stores/background.svelte';
	import { player } from '$lib/stores/player.svelte';

	let { form, data }: { form: any; data: any } = $props();

	let name = $state('');
	let city = $state('');
	let frequencyLabel = $state('');
	let websiteUrl = $state('');
	let streamUrlGuess = $state('');
	let note = $state('');

	let submitting = $state(false);
	let submittedSuccess = $state(false);
	let submittedStationName = $state('');
	let countdown = $state(3);
	let errors = $state<Record<string, string>>({});
	let formMessage = $state('');

	let closeTimer: ReturnType<typeof setInterval> | null = null;

	function clearAutoCloseTimer() {
		if (closeTimer) {
			clearInterval(closeTimer);
			closeTimer = null;
		}
	}

	function resetFormFields() {
		name = '';
		city = '';
		frequencyLabel = '';
		websiteUrl = '';
		streamUrlGuess = '';
		note = '';
		errors = {};
		formMessage = '';
	}

	function startSuccessAutoClose(stationLabel = '') {
		clearAutoCloseTimer();
		resetFormFields();
		submittedStationName = stationLabel;
		submittedSuccess = true;
		countdown = 3;

		closeTimer = setInterval(() => {
			countdown -= 1;
			if (countdown <= 0) {
				clearAutoCloseTimer();
				goto('/');
			}
		}, 1000);
	}

	function openFreshForm() {
		clearAutoCloseTimer();
		resetFormFields();
		submittedSuccess = false;
		submittedStationName = '';
	}

	onMount(() => {
		if (form?.values) {
			name = form.values.name ?? '';
			city = form.values.city ?? '';
			frequencyLabel = form.values.frequencyLabel ?? '';
			websiteUrl = form.values.websiteUrl ?? '';
			streamUrlGuess = form.values.streamUrlGuess ?? '';
			note = form.values.note ?? '';
		}
		if (form?.errors) {
			errors = form.errors;
		}
		if (form?.message) {
			formMessage = form.message;
		}
		if (form?.success || data?.submitted) {
			startSuccessAutoClose(form?.submittedName ?? '');
		}
	});

	onDestroy(() => {
		clearAutoCloseTimer();
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (submitting) return;

		const formEl = e.currentTarget as HTMLFormElement;
		const fd = new FormData(formEl);

		submitting = true;
		errors = {};
		formMessage = '';

		try {
			const res = await fetch(formEl.action || '/usulkan', {
				method: 'POST',
				headers: { accept: 'application/json' },
				body: fd
			});

			const result = deserialize(await res.text());

			if (result.type === 'success') {
				const savedName = String((result.data as any)?.submittedName || name || '').trim();
				formEl.reset();
				startSuccessAutoClose(savedName);
			} else if (result.type === 'failure') {
				const d = (result.data ?? {}) as Record<string, any>;
				errors = d.errors ?? {};
				formMessage = d.message || 'Periksa kembali isian formulir.';
			} else if (result.type === 'redirect') {
				formEl.reset();
				startSuccessAutoClose(name.trim());
			} else {
				errors = { _form: 'Gagal mengirim usulan. Silakan coba beberapa saat lagi.' };
			}
		} catch {
			errors = { _form: 'Terjadi masalah jaringan. Silakan periksa koneksi Anda dan coba kembali.' };
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Usulkan Radio — Radio Sunnah Salafy</title>
</svelte:head>

<div class="public-theme relative min-h-screen flex flex-col">
	<!-- Shared Scenic Background -->
	<div class="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#070d0b]">
		<img src={bgStore.activeUrl} alt="" class="w-full h-full object-cover object-center" />
		<div
			class="absolute inset-0"
			style="background: linear-gradient(180deg, rgba(7, 13, 11, {Math.max(0.55, bgStore.dim)}) 0%, rgba(7, 13, 11, 0.9) 100%);"
		></div>
	</div>

	<!-- Header -->
	<header class="sticky top-0 z-30 pt-safe backdrop-blur-md bg-[#070d0b]/60 border-b border-white/10">
		<div class="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
			<a
				href="/"
				class="inline-flex items-center gap-2 text-xs font-bold text-white/85 hover:text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full transition"
			>
				<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
				</svg>
				<span>Kembali</span>
			</a>

			<div class="flex items-center gap-2">
				{#if player.isPlaying}
					<span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#52B788] bg-[#52B788]/15 px-2.5 py-1 rounded-full">
						<span class="w-1.5 h-1.5 rounded-full bg-[#52B788] animate-pulse"></span>
						Siaran Aktif
					</span>
				{/if}
				<span class="text-sm font-bold text-white">Usulkan Radio</span>
			</div>
		</div>
	</header>

	<main class="relative z-10 flex-1 max-w-lg w-full mx-auto px-4 py-6 pb-safe flex flex-col justify-center sm:justify-start">
		<div class="rounded-3xl bg-[#0b1511]/82 backdrop-blur-xl border border-white/12 p-5 sm:p-7 shadow-2xl">
			{#if submittedSuccess}
				<!-- Form Closed: Dedicated Success & Auto-Close View -->
				<div class="py-4 text-center space-y-4">
					<div class="w-16 h-16 rounded-full bg-[#52B788]/20 border border-[#52B788]/40 flex items-center justify-center mx-auto">
						<svg class="w-8 h-8 text-[#52B788]" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
						</svg>
					</div>

					<div class="space-y-1.5">
						<h2 class="text-lg font-extrabold text-white">Usulan Berhasil Dikirim!</h2>
						<p class="text-xs text-emerald-100/80 leading-relaxed max-w-sm mx-auto">
							Jazakallahu khairan. Usulan
							{#if submittedStationName}
								<strong class="text-emerald-300">"{submittedStationName}"</strong>
							{:else}
								stasiun radio Anda
							{/if}
							telah kami terima dan akan segera ditinjau oleh admin.
						</p>
					</div>

					<p class="text-[11px] font-semibold text-emerald-300/80 bg-white/[0.05] inline-block px-3.5 py-1.5 rounded-full">
						Menutup otomatis ke halaman utama dalam {countdown} detik...
					</p>

					<div class="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
						<button
							type="button"
							onclick={() => {
								clearAutoCloseTimer();
								goto('/');
							}}
							class="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#2D8A60] to-[#52B788] hover:brightness-110 text-white font-bold text-xs shadow-lg shadow-emerald-500/25 transition cursor-pointer"
						>
							Tutup & Kembali Sekarang
						</button>

						<button
							type="button"
							onclick={openFreshForm}
							class="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white/90 font-semibold text-xs transition cursor-pointer"
						>
							+ Kirim Usulan Lain
						</button>
					</div>
				</div>
			{:else}
				<div class="mb-5">
					<h1 class="text-lg font-extrabold text-white">Bantu Lengkapi Direktori</h1>
					<p class="text-xs text-white/65 mt-1 leading-relaxed">
						Punya informasi radio dakwah sunnah yang belum terdaftar? Kirimkan usulan Anda untuk ditinjau admin.
					</p>
				</div>

				{#if formMessage}
					<div class="bg-amber-500/15 border border-amber-400/30 text-amber-200 rounded-2xl p-3.5 mb-5 text-xs font-semibold">
						{formMessage}
					</div>
				{/if}

				{#if errors._form}
					<div class="bg-rose-500/15 border border-rose-400/30 text-rose-200 rounded-2xl p-3.5 mb-5 text-xs font-semibold">
						{errors._form}
					</div>
				{/if}

				<form method="POST" action="/usulkan" onsubmit={handleSubmit} class="space-y-4">
					<div>
						<label for="name" class="block text-[11px] font-bold text-white/75 uppercase tracking-wider mb-1.5">
							Nama Stasiun Radio <span class="text-rose-400">*</span>
						</label>
						<input
							id="name"
							name="name"
							bind:value={name}
							placeholder="Contoh: Radio Rodja"
							required
							class="w-full px-4 py-2.5 text-sm bg-white/[0.06] border {errors.name ? 'border-rose-400' : 'border-white/14 focus:border-[#52B788]'} rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#52B788]/25 transition"
						/>
						{#if errors.name}
							<span class="text-xs text-rose-300 mt-1 block">{errors.name}</span>
						{/if}
					</div>

					<div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
						<div>
							<label for="city" class="block text-[11px] font-bold text-white/75 uppercase tracking-wider mb-1.5">
								Kota Asal
							</label>
							<input
								id="city"
								name="city"
								bind:value={city}
								placeholder="Contoh: Bogor"
								class="w-full px-4 py-2.5 text-sm bg-white/[0.06] border border-white/14 focus:border-[#52B788] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#52B788]/25 transition"
							/>
						</div>

						<div>
							<label for="frequencyLabel" class="block text-[11px] font-bold text-white/75 uppercase tracking-wider mb-1.5">
								Frekuensi (Opsional)
							</label>
							<input
								id="frequencyLabel"
								name="frequencyLabel"
								bind:value={frequencyLabel}
								placeholder="Contoh: 756 AM / 100.1 FM"
								class="w-full px-4 py-2.5 text-sm bg-white/[0.06] border border-white/14 focus:border-[#52B788] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#52B788]/25 transition"
							/>
						</div>
					</div>

					<div>
						<label for="websiteUrl" class="block text-[11px] font-bold text-white/75 uppercase tracking-wider mb-1.5">
							Situs Web Resmi (Opsional)
						</label>
						<input
							id="websiteUrl"
							name="websiteUrl"
							bind:value={websiteUrl}
							placeholder="https://..."
							class="w-full px-4 py-2.5 text-sm bg-white/[0.06] border {errors.websiteUrl ? 'border-rose-400' : 'border-white/14 focus:border-[#52B788]'} rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#52B788]/25 transition"
						/>
						{#if errors.websiteUrl}
							<span class="text-xs text-rose-300 mt-1 block">{errors.websiteUrl}</span>
						{/if}
					</div>

					<div>
						<label for="streamUrlGuess" class="block text-[11px] font-bold text-white/75 uppercase tracking-wider mb-1.5">
							URL Stream Audio (Jika Tahu)
						</label>
						<input
							id="streamUrlGuess"
							name="streamUrlGuess"
							bind:value={streamUrlGuess}
							placeholder="https://..."
							class="w-full px-4 py-2.5 text-sm bg-white/[0.06] border {errors.streamUrlGuess ? 'border-rose-400' : 'border-white/14 focus:border-[#52B788]'} rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#52B788]/25 transition"
						/>
						{#if errors.streamUrlGuess}
							<span class="text-xs text-rose-300 mt-1 block">{errors.streamUrlGuess}</span>
						{/if}
					</div>

					<div>
						<label for="note" class="block text-[11px] font-bold text-white/75 uppercase tracking-wider mb-1.5">
							Catatan Tambahan
						</label>
						<textarea
							id="note"
							name="note"
							bind:value={note}
							rows="3"
							placeholder="Jam siaran aktif, kontak pengelola, dsb."
							class="w-full px-4 py-2.5 text-sm bg-white/[0.06] border border-white/14 focus:border-[#52B788] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#52B788]/25 transition"
						></textarea>
					</div>

					<button
						type="submit"
						disabled={submitting}
						class="w-full py-3 px-6 rounded-2xl bg-gradient-to-r from-[#2D8A60] to-[#52B788] hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-emerald-500/25 transition cursor-pointer disabled:opacity-50"
					>
						{submitting ? 'Mengirim Usulan...' : 'Kirim Usulan Radio'}
					</button>
				</form>
			{/if}
		</div>
	</main>
</div>
