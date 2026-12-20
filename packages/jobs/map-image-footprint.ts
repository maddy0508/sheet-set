export type MapCorner = [number,number]
export type MapImageCorners = [MapCorner,MapCorner,MapCorner,MapCorner]
export type MapImage = {blob:Blob;corners:MapImageCorners}

export function readMapImageFootprint(input:unknown, imageSha256:string, point:MapCorner):MapImageCorners {
 const x=input as {schemaVersion?:unknown;cornerOrder?:unknown;imageSha256?:unknown;displayOnly?:{epsg?:unknown;corners?:unknown}}|null
 if(!x||x.schemaVersion!==1||JSON.stringify(x.cornerOrder)!=='["NW","NE","SE","SW"]'||x.imageSha256!==imageSha256||x.displayOnly?.epsg!==4326)
  throw Error('Use the display footprint for the exact saved image (WGS84).')
 const corners=x.displayOnly.corners
 if(!Array.isArray(corners)||corners.length!==4||!corners.every(p=>Array.isArray(p)&&p.length===2&&
  p.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85.05))
  throw Error('Invalid map corners.')
 const c=corners as MapImageCorners
 const xs=c.map(p=>p[0]),ys=c.map(p=>p[1])
 if(Math.max(...xs)-Math.min(...xs)>.1||Math.max(...ys)-Math.min(...ys)>.1)
  throw Error('Map image must be a local property crop.')
 const side=(a:MapCorner,b:MapCorner,p:MapCorner)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
 if(c.some((a,i)=>side(a,c[(i+1)%4]!,c[(i+2)%4]!)>=0))throw Error('Map corners must form a clockwise, non-crossing footprint.')
 if(c.some((a,i)=>!(side(a,c[(i+1)%4]!,point)<0)))throw Error('The confirmed property point must be inside this image footprint.')
 return c
}
