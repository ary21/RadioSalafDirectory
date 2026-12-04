import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { SvelteKitPWA } from '@vite-pwa/sveltekit';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit(),
		SvelteKitPWA({
			registerType: 'autoUpdate',
			includeAssets: [
				'robots.txt',
				'icons/favicon.ico',
				'icons/favicon.svg',
				'icons/apple-touch-icon.png',
				'icons/icon.svg',
				'icons/icon-192.png',
				'icons/icon-512.png',
				'icons/icon-maskable-512.png',
				'backgrounds/makkah.jpg',
				'backgrounds/madinah.jpg',
				'backgrounds/masjid-night.jpg'
			],
			workbox: {
				navigateFallback: null,
				globPatterns: ['client/**/*.{js,css,ico,png,svg,webp,jpg,jpeg,webmanifest}']
			},
			manifest: {
				name: 'Radio Salaf Directory',
				short_name: 'Radio Salaf',
				description: 'Direktori streaming radio dakwah sunnah & murottal Al-Qur\'an.',
				start_url: '/',
				scope: '/',
				display: 'standalone',
				orientation: 'portrait',
				background_color: '#070d0b',
				theme_color: '#070d0b',
				icons: [
					{
						src: '/icons/icon-192.png',
						sizes: '192x192',
						type: 'image/png',
						purpose: 'any'
					},
					{
						src: '/icons/icon-512.png',
						sizes: '512x512',
						type: 'image/png',
						purpose: 'any'
					},
					{
						src: '/icons/icon-maskable-512.png',
						sizes: '512x512',
						type: 'image/png',
						purpose: 'maskable'
					},
					{
						src: '/icons/icon.svg',
						sizes: 'any',
						type: 'image/svg+xml',
						purpose: 'any'
					}
				]
			}
		})
	]
});
