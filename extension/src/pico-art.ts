// Pico master artwork. Only bundled vector paths go into this module, never listing data.
const bright = '<path d="M16 18Q16 27 24 27Q16 27 16 36Q16 27 8 27Q16 27 16 18M98 25Q98 32 104 32Q98 32 98 39Q98 32 92 32Q98 32 98 25" fill="#f3b63e" stroke="none"/>';
const eyes = 'M42 54v5M67 54v5';
const smile = 'M50 64q5 7 10 0';
const happy = 'M37 57q5-9 10 0M62 57q5-9 10 0';
const arms = 'M26 59Q12 67 9 51M82 58Q99 63 101 46';
const down = 'M26 58Q15 62 19 74M84 58Q95 62 91 74';
const standing = 'M43 77 42 89H36M66 77 69 89H75';
const leaf = 'M54 33Q62 8 86 9Q82 34 54 33Z';
const vein = 'M54 33 72 19';

interface Drawing {
  face:string;
  arms:string;
  feet?:string;
  extra?:string;
  leaf?:string;
  vein?:string;
  palette?:[string,string,string,string];
  tilt?:number;
}

const drawings = {
  wave: {face:eyes+smile,arms,extra:bright},
  search: {face:'M40 53v5M72 52v5M49 65q4-3 8 0',arms:'M25 60Q11 66 14 76M84 62Q90 74 99 68',tilt:-5,
    extra:'<path d="m84 60 18 15" stroke-width="7"/><circle cx="74" cy="50" r="15" fill="#dbf6ff" fill-opacity=".45"/><path d="M66 46q2-5 7-5" stroke="white"/>'},
  report: {face:eyes+smile,arms:'M26 59Q13 61 12 51M85 57Q99 59 99 70',
    extra:'<g transform="rotate(9 86 68)"><rect x="69" y="49" width="32" height="36" rx="4" fill="#fffdf0"/><path d="M76 58h17M76 65h9" stroke-width="2.4"/><path d="M76 73h13" stroke="#55a461"/><path d="M99 68h-3" stroke-width="6"/></g>'},
  thinking: {face:'M39 53v4M63 51v4M47 64h6',arms:'M25 61Q13 66 20 75M86 59Q100 80 73 78',tilt:-7,
    extra:'<path d="M68 77q-2-9-11-10" stroke-width="4"/><path d="M92 28c0-10 15-10 15-1 0 6-8 5-8 11M99 44v.3" stroke-width="4"/>'},
  loading: {face:eyes+'M51 64h8',arms:'M25 59Q10 73 9 59M86 59Q99 72 101 58',feet:'M43 77 39 87H33M66 77 75 85 82 82',
    extra:'<g class="pico-dots" fill="#31764c" stroke="none"><circle cx="11" cy="42" r="3"/><circle cx="20" cy="32" r="3"/><circle cx="32" cy="26" r="3"/></g>'},
  saved: {face:happy+'M51 62q4 5 8 0',arms:'M26 59Q17 70 25 72M85 59Q94 70 85 72',
    extra:'<path fill="#ff9077" stroke-width="2.5" d="M55 89 41 78c-7-8 5-16 14-7 9-9 21-1 14 7Z"/><path d="M25 72q3 6 14 5M85 72q-3 6-14 5"/>'+bright},
  joy: {face:happy+'M48 63Q55 79 62 63Z',arms:'M26 58Q11 54 10 39M84 57Q98 54 102 39',feet:'M42 77 32 87 25 82M68 77 79 87 86 82',tilt:-6,extra:bright},
  smile: {face:eyes+smile,arms:'M26 59Q17 64 20 72M84 58Q101 63 99 44',
    extra:'<path d="M92 36l-3-6M99 35l2-7M105 39l5-3" stroke="#468351" stroke-width="2.5"/>'},
  wilt: {face:'M37 56h9M63 56h9M50 66q5-5 10 0',arms:down,
    leaf:'M54 33Q74 5 94 32Q70 42 54 33Z',vein:'M54 33Q68 25 81 29',palette:['#ffe38a','#ecae39','#78490e','#f59d60'],
    extra:'<path d="M22 31q-12 16-1 16t1-16Z" fill="#9cdedc" stroke-width="2.3"/>'},
  worry: {face:'M37 51l9-4M63 47l9 4M42 56v4M67 56v4M48 69q7-9 14 0',arms:'M24 55Q10 67 16 74M85 56Q101 67 95 74',
    leaf:'M54 33Q77 8 95 43Q66 41 54 33Z',vein:'M54 33Q71 26 82 36',palette:['#ff9784','#ec5244','#762c2c','#ef604d'],
    extra:'<path d="M14 31v10M14 48v.3" stroke-width="4"/><path d="M16 74Q21 78 30 66M95 74Q90 78 80 66"/>'},
  ash: {face:'M36 56l10 2M63 58l10-2M47 68q8-9 16 0',arms:down,
    leaf:'M54 33Q85 8 95 52L79 43 80 37 74 42Z',vein:'M54 33Q72 26 86 40',palette:['#39414b','#242931','#151b25','#a1afbb'],
    extra:'<path d="M20 26l4 6-5 5 4 6M10 35l3 4-4 4 3 4" stroke="#68727b" stroke-width="2.6"/><path d="M68 62q-7 11 0 11t0-11" fill="#bde8f4" stroke="none"/>'},
  rest: {face:'M36 56q5 6 10 0M63 56q5 6 10 0M52 65q3 3 6 0',arms:down,tilt:6,
    feet:'M43 78 30 83 28 78M66 78 79 83 81 78',extra:'<path d="M12 38h8l-8 9h8M20 19h12L20 32h12" stroke-width="2.5"/>'},
} satisfies Record<string,Drawing>;

export type Pose = keyof typeof drawings;
export const poses = Object.keys(drawings) as Pose[];

export function picoSvg(pose:Pose) {
  const art: Drawing = drawings[pose];
  const [body,sprout,ink,blush] = art.palette ?? ['#c5ed88','#61ac6e','#1a533b','#f59069'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 114 101" width="456" height="404" class="pico" data-pose="${pose}">
  <ellipse cx="56" cy="91" rx="34" ry="4" fill="#193928" opacity=".14"/>
  <g stroke="${ink}" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="${art.feet ?? standing}"/>
    <g transform="rotate(${art.tilt ?? 0} 55 65)">
      <path d="${art.arms}"/>
      <path d="M25 57Q27 34 53 33Q82 30 86 58Q91 83 56 83Q19 83 25 57Z" fill="${body}"/>
      <g class="pico-leaf">
        <path d="${art.leaf ?? leaf}" fill="${sprout}"/>
        <path d="${art.vein ?? vein}" stroke="${pose==='ash'?'#858f98':ink}"/>
      </g>
      <path d="${art.face}" stroke="${pose==='ash'?'#fff8e8':ink}"/>
      <path d="M33 63H37M73 63H77" stroke="${blush}" stroke-width="4"/>
    </g>
    ${art.extra ?? ''}
  </g>
</svg>`;
}
