import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStorySvg } from '../src/story.js';

test('story card: generates a portrait SVG with match stats', () => {
  const svg = buildStorySvg({ player: 'Aziz', winner: 'Malika', result: 'G‘ALABA!', rank: '1', players: '4', score: '120' });
  assert.match(svg, /width="1080" height="1920"/);
  assert.match(svg, /Aziz/);
  assert.match(svg, /Malika/);
  assert.match(svg, /1 \/ 4/);
  assert.match(svg, />120</);
});

test('story card: escapes untrusted text and clamps numeric input', () => {
  const svg = buildStorySvg({ player: '<script>&"', winner: 'x'.repeat(80), rank: '-1', players: '1', score: '999999' });
  assert.doesNotMatch(svg, /<script>/);
  assert.match(svg, /&lt;script&gt;&amp;&quot;/);
  assert.match(svg, />2 O‘YINCHI<\/text>/);
  assert.match(svg, />9999<\/text>/);
});
