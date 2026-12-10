import { describe, expect, it } from 'vitest';
import doc from '../../docs/DESIGN-SYSTEM.md?raw';
import appCss from '../app.css?raw';

// DESIGN-SYSTEM.md is the source of truth; app.css must not drift from it.
const declarations = (css: string) =>
	new Map(
		[...css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [
			m[1],
			m[2].trim().replaceAll('"', "'")
		])
	);

const docTokens = declarations(
	[...doc.matchAll(/```css\n([\s\S]*?)```/g)]
		.map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, ''))
		.join('\n')
);
const appTokens = declarations(appCss);

describe('design tokens', () => {
	it('reads the token blocks from the design system', () => {
		expect(docTokens.get('--color-canvas')).toBe('#09090b');
		expect(docTokens.size).toBeGreaterThanOrEqual(25);
	});

	it.each([...docTokens])('app.css declares %s exactly as documented', (name, value) => {
		expect(appTokens.get(name)).toBe(value);
	});

	it('maps the typography, radius and motion tables', () => {
		expect(appTokens.get('--text-body')).toBe('13px');
		expect(appTokens.get('--text-body--line-height')).toBe('20px');
		expect(appTokens.get('--radius-lg')).toBe('10px');
		expect(appTokens.get('--radius-xl')).toBe('14px');
		expect(appTokens.get('--ease-out')).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');
		expect(appTokens.get('--duration-fast')).toBe('120ms');
	});
});
