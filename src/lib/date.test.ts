import { describe, expect, it } from 'vitest';
import { formatDate, fromDateInputValue, toDateInputValue } from './date';

describe('formatDate', () => {
	it('formats a valid timestamp', () => {
		expect(formatDate(Date.UTC(2026, 0, 5))).toMatch(/2026/);
	});

	it('returns an em dash for an invalid timestamp', () => {
		expect(formatDate(Number.NaN)).toBe('—');
	});
});

describe('toDateInputValue', () => {
	it('formats a timestamp as yyyy-mm-dd', () => {
		expect(toDateInputValue(Date.UTC(2026, 0, 5))).toBe('2026-01-05');
	});

	it('returns an empty string for an invalid timestamp', () => {
		expect(toDateInputValue(Number.NaN)).toBe('');
	});
});

describe('fromDateInputValue', () => {
	it('round-trips through toDateInputValue', () => {
		const original = Date.UTC(2026, 0, 5);
		expect(fromDateInputValue(toDateInputValue(original))).toBe(original);
	});

	it('returns 0 for an unparseable value', () => {
		expect(fromDateInputValue('not-a-date')).toBe(0);
	});

	it('returns 0 for an empty value', () => {
		expect(fromDateInputValue('')).toBe(0);
	});
});
