import { DEVICE_PROFILE_V1, type DeviceFactor } from '../worker/domain';
import type { DeviceProfile } from './device-profile';

export const factors = Object.keys(DEVICE_PROFILE_V1.weights) as DeviceFactor[];
export const radarBox = {width:300, height:256, centerY:134};
export const radarViewBox = `-${radarBox.width/2} -${radarBox.centerY} ${radarBox.width} ${radarBox.height}`;
export const labelCenters = [[0,-110],[117,-38],[74,96],[-74,96],[-117,-38]];

function point(i:number, score:number) {
  const angle = i * 2 * Math.PI / factors.length;
  return [Math.sin(angle),-Math.cos(angle)].map(n=>Number((n*score*.82).toFixed(3)));
}

function polygon(score:(key:DeviceFactor)=>number) {
  return 'M'+factors.map((key,i)=>point(i,score(key))).join('L')+'Z';
}

// A partial profile has independent sectors. The tip sits on the same linear
// scale as a complete profile, without interpolating a missing neighbour.
function sector(i:number,score:number) {
  const edge = score*Math.cos(Math.PI/factors.length);
  return 'M'+point(i-.5,edge)+'L'+point(i,score)+'L'+point(i+.5,edge);
}

export function radarGeometry({values,overall}:DeviceProfile) {
  const paths:{d:string;cls:string;factor?:DeviceFactor}[]=[];
  function addSector(i:number,score:number,cls:string) {
    const edge=sector(i,score);
    const factor=factors[i];
    // Outline only the score boundary, not the sides between unrelated axes.
    paths.push({d:edge+'L0,0Z',cls:cls+' sector-fill',factor},{d:edge,cls:cls+' sector-edge',factor});
  }
  const dots:{factor:DeviceFactor;cx:number;cy:number}[]=[];
  for (const level of [100,75,50,25]) paths.push({d:polygon(()=>level),cls:'grid-ring ring-'+level});
  for (const [i,key] of factors.entries()) {
    paths.push({d:'M0,0L'+point(i,100),cls:values[key]?'axis':'axis missing',factor:key});
  }
  if (overall) {
    if (factors.some(key=>values[key]!.max>values[key]!.min)) {
      paths.push({d:polygon(key=>values[key]!.max),cls:'possible'});
    }
    paths.push({d:polygon(key=>values[key]!.min),cls:'confirmed-range'});
  }
  for (const [i,key] of factors.entries()) {
    const value=values[key];
    if (!value) continue;
    if (!overall) {
      if (value.max>value.min) addSector(i,value.max,'possible');
      if (value.min>0) addSector(i,value.min,'measured');
    }
    const [cx,cy]=point(i,value.min);
    dots.push({factor:key,cx,cy});
  }
  return {paths,dots};
}
