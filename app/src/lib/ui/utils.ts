import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import { createTV } from 'tailwind-variants/lite';

// tailwind-merge only knows Tailwind's default scales. Tell it about our spacing tokens, so a
// later `p-0` replaces `px-gutter` or `px-simple-inline` instead of keeping both, and our text
// size, so `text-simple` is a size and does not replace a text color.
export const twMerge = extendTailwindMerge({
	extend: { theme: { spacing: ['gutter', 'simple-inline'], text: ['simple'] } }
});

/** Joins class names and resolves conflicting Tailwind utilities (the last one wins). */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}

/**
 * Tailwind Variants with our merge above. Import `tv` from here, never from 'tailwind-variants'
 * (eslint.config.js enforces it): the full package carries a second merge engine, about 12 KB
 * gzipped, that knows none of our tokens.
 */
export const tv = createTV({ twMerge });

// Helper types the shadcn-svelte components rely on.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, 'child'> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChildren<T> = T extends { children?: any } ? Omit<T, 'children'> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
