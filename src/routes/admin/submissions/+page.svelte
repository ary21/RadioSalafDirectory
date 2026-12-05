<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form }: { data: any; form: any } = $props();

	let processingId = $state<string | null>(null);
	let feedbackMessage = $state('');
	let feedbackType = $state<'success' | 'error'>('success');

	$effect(() => {
		if (form?.success) {
			feedbackType = 'success';
			feedbackMessage =
				form.action === 'approved'
					? `Usulan "${form.stationName || 'Stasiun'}" berhasil disetujui dan masuk ke daftar stasiun (Menunggu Izin).`
					: `Usulan "${form.stationName || 'Stasiun'}" telah ditolak.`;
		} else if (form?.message) {
			feedbackType = 'error';
			feedbackMessage = form.message;
		}
	});
</script>

<svelte:head>
	<title>Moderasi Usulan Masuk — Admin Radio Salaf Directory</title>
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
					<span class="text-sm font-extrabold tracking-tight text-slate-900">Moderasi Usulan Masuk</span>
				</div>
			</div>
		</div>
	</header>

	<!-- Container -->
	<main class="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
		<div class="mb-6">
			<h2 class="text-xl font-bold text-slate-900">Usulan Radio dari Pengunjung</h2>
			<p class="text-sm text-slate-500 mt-1">
				Tinjau usulan stasiun radio baru. Menyetujui usulan akan membuat stasiun baru dengan status "Menunggu Izin".
			</p>
		</div>

		{#if feedbackMessage}
			<div
				class="mb-6 rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-bold
					{feedbackType === 'error'
						? 'bg-rose-50 border-rose-200 text-rose-800'
						: 'bg-emerald-50 border-emerald-200 text-emerald-800'}"
			>
				<div class="flex items-center gap-2.5">
					<span class="w-2 h-2 rounded-full {feedbackType === 'error' ? 'bg-rose-500' : 'bg-emerald-500'}"></span>
					<span>{feedbackMessage}</span>
				</div>
				{#if feedbackType === 'success'}
					<a
						href="/admin"
						class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition"
					>
						Lihat di Daftar Stasiun →
					</a>
				{/if}
			</div>
		{/if}

		{#if data.submissions.length}
			<div class="space-y-4">
				{#each data.submissions as s (s.id)}
					{@const isBusy = processingId === s.id}
					<div class="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col sm:flex-row sm:items-start justify-between gap-6 hover:border-slate-300 transition-all">
						<div class="space-y-2 min-w-0">
							<div class="flex items-baseline gap-2 flex-wrap">
								<h4 class="font-bold text-slate-900 text-lg leading-tight">{s.name}</h4>
								{#if s.city}
									<span class="text-xs font-semibold text-slate-400">({s.city})</span>
								{/if}
							</div>

							{#if s.frequencyLabel}
								<div class="text-xs font-bold text-slate-500">Frekuensi: {s.frequencyLabel}</div>
							{/if}

							{#if s.websiteUrl || s.streamUrlGuess}
								<div class="space-y-1 pt-1">
									{#if s.websiteUrl}
										<div class="text-xs text-slate-500">
											Situs:
											<a
												href={s.websiteUrl}
												target="_blank"
												rel="noopener noreferrer"
												class="text-emerald-600 hover:underline font-semibold break-all"
											>
												{s.websiteUrl}
											</a>
										</div>
									{/if}
									{#if s.streamUrlGuess}
										<div class="text-xs text-slate-500">
											Perkiraan Stream:
											<span class="bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded-sm font-mono break-all">
												{s.streamUrlGuess}
											</span>
										</div>
									{/if}
								</div>
							{/if}

							{#if s.note}
								<div class="bg-slate-50 rounded-xl p-3 border border-slate-200/50 mt-2 text-sm text-slate-600">
									<span class="text-xs font-bold block uppercase tracking-wider text-slate-400 mb-1">
										Catatan Pengusul
									</span>
									{s.note}
								</div>
							{/if}
						</div>

						<!-- Actions -->
						<div class="flex sm:flex-col items-stretch gap-2.5 shrink-0 pt-2 sm:pt-0">
							<form
								method="POST"
								action="?/approve"
								class="w-full"
								use:enhance={() => {
									processingId = s.id;
									return async ({ update }) => {
										await update();
										processingId = null;
									};
								}}
							>
								<input type="hidden" name="id" value={s.id} />
								<button
									type="submit"
									disabled={isBusy}
									class="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs py-2.5 px-4 rounded-xl transition-all cursor-pointer shadow-md shadow-emerald-500/10"
								>
									{isBusy ? 'Memproses...' : 'Setujui Usulan'}
								</button>
							</form>

							<form
								method="POST"
								action="?/reject"
								class="w-full"
								use:enhance={({ cancel }) => {
									if (!confirm(`Apakah Anda yakin ingin menolak usulan "${s.name}"?`)) {
										cancel();
										return;
									}
									processingId = s.id;
									return async ({ update }) => {
										await update();
										processingId = null;
									};
								}}
							>
								<input type="hidden" name="id" value={s.id} />
								<button
									type="submit"
									disabled={isBusy}
									class="w-full bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-600 hover:text-rose-700 font-semibold text-xs py-2.5 px-4 rounded-xl transition-all cursor-pointer"
								>
									Tolak Usulan
								</button>
							</form>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-xl mx-auto shadow-xs">
				<div class="bg-slate-100 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
					<svg class="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
					</svg>
				</div>
				<h3 class="text-slate-900 font-bold text-lg mb-1">Semua Bersih</h3>
				<p class="text-slate-500 text-sm">
					Saat ini tidak ada usulan baru dari pengunjung yang perlu dimoderasi.
				</p>
			</div>
		{/if}
	</main>
</div>
