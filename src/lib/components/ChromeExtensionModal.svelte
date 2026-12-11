<script lang="ts">
	let { open = $bindable(false) }: { open?: boolean } = $props();

	let copiedUrl = $state(false);

	function close() {
		open = false;
	}

	async function copyExtensionsUrl() {
		try {
			await navigator.clipboard.writeText('chrome://extensions');
			copiedUrl = true;
			setTimeout(() => {
				copiedUrl = false;
			}, 2200);
		} catch {
			// Ignore
		}
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
		role="dialog"
		aria-modal="true"
		aria-label="Pasang Chrome Extension Radio Sunnah"
	>
		<button
			type="button"
			class="fixed inset-0 cursor-default"
			aria-label="Tutup modal"
			onclick={close}
		></button>

		<div
			class="relative z-10 w-full max-w-lg rounded-3xl bg-[#0d1814]/96 border border-white/15 p-6 text-white shadow-2xl space-y-5"
		>
			<div class="flex items-start justify-between gap-3">
				<div class="flex items-center gap-3">
					<div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2D8A60] to-[#52B788] flex items-center justify-center shadow-lg shadow-emerald-900/40 shrink-0">
						<svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M14.25 6.087c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.036-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959v0a.64.64 0 0 1-.657.643 48.39 48.39 0 0 1-4.163-.3c.186 1.613.293 3.25.315 4.907a.656.656 0 0 1-.658.663v0c-.355 0-.676-.186-.959-.401a1.647 1.647 0 0 0-1.003-.349c-1.036 0-1.875 1.007-1.875 2.25s.84 2.25 1.875 2.25c.369 0 .713-.128 1.003-.349.283-.215.604-.401.959-.401v0c.31 0 .555.26.532.57a48.039 48.039 0 0 1-.642 5.056c1.518.19 3.058.309 4.616.354a.64.64 0 0 0 .657-.643v0c0-.355-.186-.676-.401-.959a1.647 1.647 0 0 1-.349-1.003c0-1.035 1.008-1.875 2.25-1.875 1.243 0 2.25.84 2.25 1.875 0 .369-.128.713-.349 1.003-.215.283-.4.604-.4.959v0c0 .333.277.599.61.58a48.1 48.1 0 0 0 5.427-.63 48.05 48.05 0 0 0 .582-4.717.532.532 0 0 0-.533-.57v0c-.355 0-.676.186-.959.401-.29.221-.634.349-1.003.349-1.035 0-1.875-1.007-1.875-2.25s.84-2.25 1.875-2.25c.37 0 .713.128 1.003.349.283.215.604.401.96.401v0a.656.656 0 0 0 .658-.663 48.422 48.422 0 0 0-.37-5.36c-1.886.342-3.81.574-5.766.689a.578.578 0 0 1-.61-.58v0Z" />
						</svg>
					</div>
					<div>
						<h3 class="text-base font-extrabold text-white">Radio Sunnah Chrome Extension</h3>
						<p class="text-xs text-emerald-300/85">Dengar kajian & murottal langsung dari toolbar laptop tanpa buka tab</p>
					</div>
				</div>

				<button
					type="button"
					onclick={close}
					class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition cursor-pointer shrink-0"
					aria-label="Tutup"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
					</svg>
				</button>
			</div>

			<!-- Key Highlights -->
			<div class="grid grid-cols-3 gap-2.5 text-center">
				<div class="rounded-2xl bg-white/[0.05] border border-white/10 p-3">
					<div class="text-xs font-extrabold text-emerald-300">Tetap Menyala</div>
					<div class="text-[11px] text-white/60 mt-0.5">Siaran jalan terus walau popup ditutup</div>
				</div>
				<div class="rounded-2xl bg-white/[0.05] border border-white/10 p-3">
					<div class="text-xs font-extrabold text-emerald-300">Side Panel</div>
					<div class="text-[11px] text-white/60 mt-0.5">Bisa disematkan di panel samping Chrome</div>
				</div>
				<div class="rounded-2xl bg-white/[0.05] border border-white/10 p-3">
					<div class="text-xs font-extrabold text-emerald-300">Sinkron Otomatis</div>
					<div class="text-[11px] text-white/60 mt-0.5">Daftar stasiun selalu update dari server</div>
				</div>
			</div>

			<!-- Download CTA -->
			<a
				href="/radio-sunnah-chrome-extension.zip"
				download="radio-sunnah-chrome-extension.zip"
				class="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#2D8A60] to-[#52B788] hover:brightness-110 text-white font-extrabold text-sm shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2.5 transition"
			>
				<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
				</svg>
				<span>Download Chrome Extension (.ZIP)</span>
			</a>

			<!-- 3-Step Quick Install Guide -->
			<div class="rounded-2xl bg-black/35 border border-white/10 p-4 space-y-2.5">
				<div class="text-[11px] font-bold uppercase tracking-wider text-emerald-300/90">
					Cara Pasang di Chrome / Brave / Edge (30 Detik):
				</div>
				<ol class="space-y-2 text-xs text-white/80 list-decimal list-inside leading-relaxed">
					<li><strong>Ekstrak (Unzip)</strong> file <code class="text-emerald-200 bg-white/10 px-1.5 py-0.5 rounded">radio-sunnah-chrome-extension.zip</code> ke sebuah folder di laptop Anda.</li>
					<li>
						Buka halaman
						<button
							type="button"
							onclick={copyExtensionsUrl}
							class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-emerald-200 font-mono text-[11px] cursor-pointer"
							title="Klik untuk salin alamat"
						>
							<span>chrome://extensions</span>
							<span class="text-[10px] text-emerald-300">{copiedUrl ? '✓ Disalin' : 'Salin'}</span>
						</button>
						lalu aktifkan saklar <strong>Developer mode</strong> di pojok kanan atas.
					</li>
					<li>Klik tombol <strong>Load unpacked</strong>, pilih folder hasil ekstrak tadi, lalu klik ikon <strong>Pin (📌)</strong> di toolbar Chrome agar siap diputar kapan saja!</li>
				</ol>
			</div>
		</div>
	</div>
{/if}
