import type {MapCorner,MapImage} from './map-image-footprint.ts'

// One individually licensed raster service, not the general MDBA basemap.
export const archiveSource={
 name:'Echuca–Moama aerial archive',
 provider:'Geoscience Australia, served by the Murray–Darling Basin Authority',
 label:'13–19 October 2015 · 20 cm native imagery',
 service:'https://gis.mdba.gov.au/arcgis/rest/services/IMAGERY/IMAGERY_WAKOOL_EDWARD_MURRAY_20CM_RGBNIR_19_10_2015_SFA500/ImageServer',
 licence:'https://creativecommons.org/licenses/by/3.0/au/',
} as const

// Intentionally only try near the known pilot area. These bounds are not
// a provider coverage polygon and do not authorise requests elsewhere.
export function inArchivePilotArea([x,y]:MapCorner){
 return Number.isFinite(x)&&Number.isFinite(y)&&x>=144.67&&x<=144.83&&y>=-36.19&&y<=-36.07
}
export type AerialArchiveResult={kind:'available';image:MapImage}|{kind:'outside-pilot'|'no-coverage'|'unavailable'}
const side=512
const pngType='image/png'
function makeRequest(operation:'identify'|'exportImage',params:Record<string,string>){
 return new URL(archiveSource.service+'/'+operation+'?'+new URLSearchParams(params))
}
function usableValue(value:unknown){
 if(typeof value==='string'&&/^no\s*data$/i.test(value.trim()))return false
 if(typeof value!=='string')throw Error('Image service did not return a supported pixel value.')
 const parts=value.split(/[ ,]+/).filter(Boolean)
 if(parts.length<3||parts.length>4||parts.some(part=>!/^\d+$/.test(part)||Number(part)>255))
  throw Error('Image service returned malformed pixel data.')
 return !parts.slice(0,3).every(p=>Number(p)===253)
}
export async function fetchArchiveImage(point:MapCorner,signal?:AbortSignal,request:typeof fetch=fetch):Promise<AerialArchiveResult>{
 if(!inArchivePilotArea(point))return {kind:'outside-pilot'}
 const [x,y]=point.map(n=>Number(n.toFixed(6))) as MapCorner
 const coords:MapCorner=[x,y]
 const opts:RequestInit={method:'GET',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
  signal:signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000)}
 try{
  const result=await request(makeRequest('identify',{
   geometry:JSON.stringify({x:coords[0],y:coords[1],spatialReference:{wkid:4326}}),
   geometryType:'esriGeometryPoint',returnGeometry:'false',returnCatalogItems:'false',f:'json'
  }),opts)
  if(!result.ok)throw Error('Image lookup failed.')
  const content=await result.text()
  if(content.length>16000)throw Error('Unexpected imagery lookup response.')
  const parsed=JSON.parse(content)
  if(!parsed||parsed.error)throw Error('Image lookup failed.')
  if(!usableValue(parsed.value))return {kind:'no-coverage'}
  const west=+(x-.00064).toFixed(6),east=+(x+.00064).toFixed(6)
  const south=+(y-.00052).toFixed(6),north=+(y+.00052).toFixed(6)
  const response=await request(makeRequest('exportImage',{
   bbox:[west,south,east,north].join(','),bboxSR:'4326',imageSR:'4326',size:side+','+side,
   adjustAspectRatio:'false',bandIds:'0,1,2',format:'png32',f:'image'
  }),opts)
  if(!response.ok||response.headers.get('content-type')?.split(';')[0]!==pngType)throw Error('Image export was not PNG.')
  if(Number(response.headers.get('content-length'))>2000000)throw Error('Image export was too large.')
  const blob=await response.blob()
  if(blob.size<24||blob.size>2000000)throw Error('Image export had an invalid size.')
  const h=new Uint8Array(await blob.slice(0,24).arrayBuffer()),view=new DataView(h.buffer)
  if(h.slice(0,8).join(',')!=='137,80,78,71,13,10,26,10'||h.slice(12,16).join(',')!=='73,72,68,82'||
   view.getUint32(16)!==side||view.getUint32(20)!==side)throw Error('Unexpected archive image dimensions.')
  return {kind:'available',image:{blob,corners:[[west,north],[east,north],[east,south],[west,south]]}}
 }catch{
  return {kind:'unavailable'}
 }
}

// Exact public-site crop previously retrieved and recorded in MMM-202. Its PNG
// contains no CRS. These WGS84 corners were transformed from the logged
// EPSG:7855 envelope [297386,5999920,297506,6000040] with GDAL/PROJ.
export const publicEchucaArchive={
 path:'aerial/echuca-library-2015.png',
 sha256:'67336f693e340606c36fe0a00f4135707b1509f6c647c54f0b2c7b91c801c5ab',
 corners:[
  [144.7485923122089,-36.12319319285414],[144.7499248031171,-36.12321824107716],
  [144.74989393735143,-36.12429929543887],[144.74856142820227,-36.1242742462294],
 ] as MapImage['corners'],
} as const
export function inBundledEchucaCoverage([x,y]:MapCorner){
 return publicEchucaArchive.corners.every(([ax,ay],i)=>{
  const [bx,by]=publicEchucaArchive.corners[(i+1)%4]!
  return (bx-ax)*(y-ay)-(by-ay)*(x-ax)<0
 })
}
export async function verifyBundledArchive(blob:Blob):Promise<MapImage>{
 if(blob.size!==669330||blob.type!=='image/png')throw Error('The bundled archive image is unavailable.')
 const bytes=await blob.arrayBuffer()
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
 if(hash!==publicEchucaArchive.sha256)throw Error('The archive image does not match its recorded source.')
 return {blob,corners:publicEchucaArchive.corners}
}
