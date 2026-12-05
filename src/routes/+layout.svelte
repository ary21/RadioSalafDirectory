<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { navigating, page } from '$app/stores';
	import { player } from '$lib/stores/player.svelte';
	import { bgStore } from '$lib/stores/background.svelte';
	import { analytics } from '$lib/stores/analytics.svelte';

	let { children } = $props();
	let showRouteLoader = $state(false);

	$effect(() => {
		if ($navigating) {
			const timer = setTimeout(() => {
				showRouteLoader = true;
			}, 220);
			return () => clearTimeout(timer);
		} else {
			showRouteLoader = false;
		}
	});

	$effect(() => {
		const pathname = $page.url.pathname;
		analytics.updateRoute(pathname);
	});

	onMount(() => {
		player.init();
		bgStore.init();
		analytics.init($page.url.pathname);

		// Smoothly dismiss opening splash screen after brief brand animation
		const splash = document.getElementById('app-splash');
		if (splash) {
			const hide = () => {
				splash.classList.add('splash-hidden');
				setTimeout(() => splash.remove(), 500);
			};
			setTimeout(hide, 480);
		}

		// Clean up any legacy manual cache ('radiosalaf-v1') and register PWA service worker
		if ('caches' in window) {
			caches.delete('radiosalaf-v1').catch(() => {});
		}
		if (import.meta.env.PROD && 'serviceWorker' in navigator) {
			navigator.serviceWorker.register('/sw.js').catch(() => {});
		}
	});
</script>

{#if showRouteLoader}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs transition-opacity"
		aria-live="polite"
	>
		<div class="flex flex-col items-center gap-3 rounded-3xl bg-[#0c1713]/90 border border-white/10 px-6 py-5 shadow-2xl">
			<div class="relative flex items-center justify-center">
				<span class="absolute -inset-1.5 rounded-2xl border border-emerald-400/40 animate-ping"></span>
				<img src="/icons/icon.svg" alt="Memuat" class="w-12 h-12 rounded-xl relative z-10" />
			</div>
			<span class="text-xs font-medium text-emerald-200/80 tracking-wide">Memuat halaman...</span>
		</div>
	</div>
{/if}

{@render children()}
