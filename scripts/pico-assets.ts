// Run with pnpm exec tsx scripts/pico-assets.ts. Export the same paths as the extension.
import { URL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { picoSvg, poses, type Pose } from '../extension/src/pico-art';

const dir = new URL('../docs/brand/pico/',import.meta.url);
await mkdir(dir,{recursive:true});
const captions:Record<Pose,string> = {
  wave:'Welcome', search:'Looking for details', report:'Reading a source', thinking:'Needs review',
  loading:'Checking', saved:'Saved', joy:'A · Delighted', smile:'B · Encouraged',
  wilt:'C · Wilting', worry:'D · Concerned', ash:'E · Exhausted', rest:'At rest',
};
const cells = [];
for (const [i,pose] of poses.entries()) {
  const svg = picoSvg(pose);
  await writeFile(new URL(pose+'.svg',dir),svg+'\n');
  cells.push(`<g transform="translate(${44+i%4*240} ${130+Math.floor(i/4)*245})">
    <rect width="222" height="226" rx="20" fill="white"/>
    ${svg.replace('width="456" height="404"','x="22" y="6" width="178" height="158"')}
    <text x="111" y="186" text-anchor="middle" font-size="17" font-weight="bold">${captions[pose]}</text>
    <text x="111" y="208" text-anchor="middle" font-size="13" fill="#5e746a">${pose}.svg</text>
  </g>`);
}
await writeFile(new URL('pico-sheet.svg',dir),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1030 905" width="1030" height="905" font-family="Arial,sans-serif" fill="#16402f">
  <rect width="1030" height="905" rx="24" fill="#eff5e9"/>
  <text x="47" y="68" font-size="42" letter-spacing="-1.8" font-weight="bold">Pico</text>
  <text x="49" y="98" font-size="17">EcoPick character library</text>
  <text x="980" y="93" text-anchor="end" font-size="14">Expressions &amp; poses · 01</text>
  ${cells.join('\n')}
</svg>\n`);
