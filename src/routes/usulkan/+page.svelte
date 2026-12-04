<script lang="ts">
	import { onMount } from 'svelte';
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
	let optimisticSuccess = $state(false);
	let errors = $state<Record<string, string>>({});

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
		if (data?.submitted) {
			optimisticSuccess = true;
		}
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		const formEl = e.currentTarget as HTMLFormElement;
		const fd = new FormData(formEl);

		const prev = { name, city, frequencyLabel, websiteUrl, streamUrlGuess, note };
		submitting = true;
		optimisticSuccess = true;
		errors = {};
		name = city = frequencyLabel = websiteUrl = streamUrlGuess = note = '';

		try {
			const res = await fetch('/usulkan', {
				method: 'POST',
				headers: { Accept: 'application/json' },
				body: fd
			});

			if (res.ok) {
				submitting = false;
			} else {
				const body = await res.json().catch(() => ({}));
				optimisticSuccess = false;
				submitting = false;
				errors = body.errors ?? {};
				({ name, city, frequencyLabel, websiteUrl, streamUrlGuess, note } = prev);
			}
		} catch {
			optimisticSuccess = false;
			submitting = false;
			errors = { _form: 'Terjadi masalah jaringan. Silakan coba kembali.' };
			({ name, city, frequencyLabel, websiteUrl, streamUrlGuess, note } = prev);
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

	<main class="relative z-10 flex-1 max-w-lg w-full mx-auto px-4 py-6 pb-safe">
		<div class="rounded-3xl bg-[#0b1511]/82 backdrop-blur-xl border border-white/12 p-5 sm:p-7 shadow-2xl">
			<div class="mb-5">
				<h1 class="text-lg font-extrabold text-white">Bantu Lengkapi Direktori</h1>
				<p class="text-xs text-white/65 mt-1 leading-relaxed">
					Punya informasi radio dakwah sunnah yang belum terdaftar? Kirimkan usulan Anda untuk ditinjau admin.
				</p>
			</div>

			{#if optimisticSuccess}
				<div class="bg-emerald-500/15 border border-[#52B788]/40 rounded-2xl p-4 mb-5 flex items-start gap-3">
					<svg class="w-5 h-5 text-[#52B788] shrink-0 mt-0.5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
					</svg>
					<div>
						<h4 class="font-bold text-xs text-emerald-200">Usulan Berhasil Dikirim</h4>
						<p class="text-xs text-emerald-100/75 mt-0.5">
							Jazakallahu khairan. Admin akan segera meninjau usulan stasiun radio ini.
						</p>
					</div>
				</div>
			{/if}

			{#if form?.message}
				<div class="bg-amber-500/15 border border-amber-400/30 text-amber-200 rounded-2xl p-3.5 mb-5 text-xs font-semibold">
					{form.message}
				</div>
			{/if}

			{#if errors._form}
				<div class="bg-rose-500/15 border border-rose-400/30 text-rose-200 rounded-2xl p-3.5 mb-5 text-xs font-semibold">
					{errors._form}
				</div>
			{/if}

			<form onsubmit={handleSubmit} class="space-y-4">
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
		</div>
	</main>
</div>
