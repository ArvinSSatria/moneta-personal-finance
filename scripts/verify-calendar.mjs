import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync('src/features/transactions/calendar-grid.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const module = { exports: {} };
new Function('module', 'exports', compiled)(module, module.exports);
const { calendarDays } = module.exports;

const december = calendarDays(new Date(2026, 11, 1));
assert.equal(december.length, 35);
assert.deepEqual(december.slice(0, 4), [null, null, 1, 2]);
assert.equal(december[14], 13);
assert.equal(december.at(-1), null);

const leapFebruary = calendarDays(new Date(2028, 1, 1));
assert.ok(leapFebruary.includes(29));
assert.equal(leapFebruary.filter((day) => day !== null).length, 29);
assert.equal(calendarDays(new Date(2026, 1, 1)).length, 28);
console.log('Calendar alignment, month lengths, and leap year: OK');
