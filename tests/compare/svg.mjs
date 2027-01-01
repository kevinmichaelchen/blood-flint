// Draws one spec with the flint-chart library: node svg.mjs in.json out.svg
import { readFileSync, writeFileSync } from 'node:fs';
import { renderSvg } from 'flint-chart/render';
writeFileSync(process.argv[3], await renderSvg(JSON.parse(readFileSync(process.argv[2], 'utf8')), { background: '#fff' }));
