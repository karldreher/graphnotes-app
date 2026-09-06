<script lang="ts">
	import type { Snippet } from 'svelte';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';
	import WorkspaceTabs from '$lib/components/layout/WorkspaceTabs.svelte';
	import '../app.css';

	/** Props for the root layout: the routed page content to render below the tab bar. */
	interface Props {
		/** The active page's rendered content. */
		children: Snippet;
	}

	let { children }: Props = $props();

	const tabs = [
		{ href: '/', label: 'Workspaces' },
		{ href: '/templates', label: 'Templates' }
	];
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 text-slate-900">
	<header
		class="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm"
	>
		<div class="flex min-w-0 flex-1 items-center gap-4">
			<a
				href="/"
				class="shrink-0 text-xl font-semibold tracking-tight text-slate-800 hover:text-slate-600"
				>GraphNotes</a
			>
			{#if page.url.pathname === '/'}
				<WorkspaceTabs />
			{/if}
		</div>
		<nav class="flex shrink-0 items-center gap-1 rounded-full bg-slate-100 p-1">
			{#each tabs as tab (tab.href)}
				<a
					href={tab.href}
					class="rounded-full px-4 py-1.5 text-sm font-medium transition-colors {page.url
						.pathname === tab.href
						? 'bg-white text-slate-900 shadow-sm'
						: 'text-slate-500 hover:text-slate-800'}"
				>
					{tab.label}
				</a>
			{/each}
		</nav>
	</header>

	<main class="min-h-0 flex-1">
		{@render children()}
	</main>
</div>
