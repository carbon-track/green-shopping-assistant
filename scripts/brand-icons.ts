// Run pnpm icons after changing the shared leaf. Check in the generated artwork so
// the website and unpacked extension don't need an image library at runtime.
import { readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import sharp from 'sharp';
import { forest, sprout, leafPath, leafViewBox } from '../src/shared/brand';

const root = new URL('../',import.meta.url);
const manifest = JSON.parse(await readFile(new URL('extension/manifest.json',root),'utf8'));
const svg = (body:string)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${leafViewBox}" width="32" height="32">
${body}
</svg>
`;
const leaf = svg(`  <path fill="${forest}" d="${leafPath}"/>`);
const tile = (radius:number)=>svg(`  <rect width="32" height="32" rx="${radius}" fill="${forest}"/>
  <path transform="translate(3 3) scale(.8125)" fill="${sprout}" d="${leafPath}"/>`);
const favicon = tile(9);

async function save(name:string,content:Buffer|string) {
  const url = new URL(name,root);
  if (process.argv.includes('--check')) {
    if (!(await readFile(url)).equals(Buffer.from(content))) throw new Error('Stale artwork: '+name);
  } else {
    await writeFile(url,content);
  }
}

// Render the vector at 8× the target resolution before sampling to device pixels.
async function raster(size:number,source=favicon) {
  return sharp(Buffer.from(source),{density:72*size*8/32})
    .resize(size,size,{kernel:'lanczos3'}).png({compressionLevel:9}).toBuffer();
}

await save('public/leaf.svg',leaf);
// Skia can quantize coverage on tiny SVG curves. Use one 8× alpha mask for
// the 28 CSS px mark and its smaller appearances, including on Retina screens.
await save('public/leaf.png',await raster(224,leaf));
await save('public/favicon.svg',favicon);
await save('review/ui/public/favicon.svg',favicon);
await save('public/apple-touch-icon.png',await raster(180,tile(0)));
const pngs = new Map<number,Buffer>();
for (const [px,path] of Object.entries(manifest.icons)) {
  const size = Number(px);
  const data = await raster(size);
  pngs.set(size,data);
  await save('extension/'+path,data);
}

// ICO directory entries point to the same optimized PNGs as Chrome.
const sizes=[16,32,48];
const directory=Buffer.alloc(6+sizes.length*16);
directory.writeUInt16LE(1,2);
directory.writeUInt16LE(sizes.length,4);
let offset=directory.length;
const frames=sizes.map((size,i)=>{
  const frame=pngs.get(size)!;
  const entry=6+16*i;
  directory[entry]=directory[entry+1]=size;
  directory.writeUInt16LE(1,entry+4);
  directory.writeUInt16LE(32,entry+6);
  directory.writeUInt32LE(frame.length,entry+8);
  directory.writeUInt32LE(offset,entry+12);
  offset+=frame.length;
  return frame;
});
await save('public/favicon.ico',Buffer.concat([directory,...frames]));
