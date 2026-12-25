'use strict';

// From the plugin root, run npm ci and then node tests/benchmarks/group-matching.js.
// Copy this file to the same location on the base revision to compare both versions.
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { Linter } = require('eslint');
const plugin = require('../../lib');

const linter = new Linter();
const rules = {};
for (const name of ['no-contradicting-classname', 'enforces-shorthand']) {
  linter.defineRule(name, plugin.rules[name]);
  rules[name] = 'error';
}

function benchmark(label, config, classAt) {
  const options = {
    parserOptions: { ecmaVersion: 2020, ecmaFeatures: { jsx: true } },
    settings: { tailwindcss: { config } },
    rules,
  };
  const rows = Array.from({ length: 64 }, (_, i) =>
    `<div className="flex hidden p-2 md:px-4 hover:opacity-75 w-full h-full ${classAt(i)}" />`
  );
  const source = `<main>\n${rows.join('\n')}\n</main>`;
  const start = performance.now();
  const expected = linter.verify(source, options);
  const first = performance.now() - start;
  assert(expected.some(m => m.ruleId === 'no-contradicting-classname'));
  assert(expected.some(m => m.ruleId === 'enforces-shorthand' && m.fix));
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const before = performance.now();
    const messages = linter.verify(source, options);
    samples.push(performance.now() - before);
    assert.deepStrictEqual(messages, expected);
  }
  samples.sort((a, b) => a - b);
  console.log(label, 'first', first.toFixed(2), 'ms, warm', samples[1].toFixed(2), 'ms,', expected.length, 'diagnostics');
}

const colors = Object.fromEntries(Array.from({ length: 256 }, (_, i) => [`tone${i}`, '#123456']));
benchmark('repeated', {}, () => 'bg-blue-500');
benchmark('varied', {}, i => `mt-[${i}px] text-[${i + 10}px] rotate-[${i}deg]`);
benchmark('extended', { theme: { extend: { colors } } }, i => `bg-tone${i} text-tone${255 - i}`);
