export const VICMAP_QUERY='https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/ArcGIS/rest/services/Vicmap_Address/FeatureServer/0/query'
export type AddressCandidate={addressId:string;propertyId:string|null;address:string;qualityCode:string|null;longitude:number;latitude:number;source:'vicmap-address';crs:'EPSG:4326'}
export type ManualLocator={addressId:null;propertyId:null;address:string;qualityCode:null;longitude:number;latitude:number;source:'manual-locator';crs:'EPSG:4326'}
export type Locator=AddressCandidate|ManualLocator
export type PropertyLocationRevision=Locator & {id:string;jobId:string;jobAddress:string;revision:number;confirmedAt:string}
export function buildVicmapQuery(address:string):URL{
 const raw=address.trim().toUpperCase()
 if(raw.length>120||!/^[A-Z0-9\s,.\/'-]+$/.test(raw))throw Error('Enter a Victorian street address, without wildcard or special query characters.')
 const normalized=raw.replace(/[,.]/g,' ').replace(/\s+/g,' ').trim().replace(/\s+(?:VIC|VICTORIA)(?=\s+\d{4}$|$)/,'').replace(/\s+AUSTRALIA$/,'')
 const parts=normalized.split(' ')
 if(parts.length<3||!/^\d+[A-Z]?(?:\/\d+[A-Z]?)?$/.test(parts[0]!))throw Error('Include street number, street name and locality.')
 const pattern=parts.map(p=>p.replaceAll("'","''")).join('%')+'%'
 const url=new URL(VICMAP_QUERY)
 url.search=new URLSearchParams({where:"UPPER(ezi_address) LIKE '"+pattern+"'",outFields:'pfi,property_pfi,ezi_address,feature_quality_id',returnGeometry:'true',outSR:'4326',resultRecordCount:'12',f:'json'}).toString()
 return url
}
function obj(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid address-provider response.');return value as Record<string,unknown>}
function optional(value:unknown):string|null{if(value==null)return null;if(typeof value!=='string')throw Error('Invalid address metadata.');return value}
export function parseVicmapResponse(data:unknown):{candidates:AddressCandidate[];truncated:boolean}{
 const root=obj(data)
 if(root.error)throw Error('Vicmap returned an error.')
 const crs=obj(root.spatialReference)
 if(crs.wkid!==4326&&crs.latestWkid!==4326)throw Error('Unexpected address coordinate reference.')
 if(!Array.isArray(root.features)||root.features.length>12)throw Error('Unexpected address result count.')
 const candidates=root.features.map(feature=>{
  const f=obj(feature),a=obj(f.attributes),g=obj(f.geometry)
  if(typeof a.pfi!=='string'||!a.pfi||typeof a.ezi_address!=='string'||!a.ezi_address.trim()||typeof g.x!=='number'||typeof g.y!=='number'||!Number.isFinite(g.x)||!Number.isFinite(g.y)||g.x<140.8||g.x>150.1||g.y< -39.3||g.y> -33.9)throw Error('Invalid Victorian address point.')
  return {addressId:a.pfi,propertyId:optional(a.property_pfi),address:a.ezi_address,qualityCode:optional(a.feature_quality_id),longitude:g.x,latitude:g.y,source:'vicmap-address' as const,crs:'EPSG:4326' as const}
 })
 return {candidates,truncated:root.exceededTransferLimit===true}
}
export async function searchVicmap(address:string,request:typeof fetch=fetch){
 const response=await request(buildVicmapQuery(address),{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Vicmap address service unavailable.')
 return parseVicmapResponse(await response.json())
}
export function manualLocator(address:string,longitude:number,latitude:number):ManualLocator{
 if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||longitude<112||longitude>154||latitude< -44||latitude> -10)throw Error('Enter valid Australian longitude and latitude.')
 return {addressId:null,propertyId:null,address,qualityCode:null,longitude,latitude,source:'manual-locator',crs:'EPSG:4326'}
}

export async function searchVicmapWithRetry(address:string,request:typeof fetch=fetch,delay:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const url=buildVicmapQuery(address)
 for(let attempt=0;attempt<3;attempt++){
  let response:Response
  try{response=await request(url,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)})}
  catch(error){if(attempt===2)throw Error('Vicmap connection failed after 3 attempts: '+(error instanceof Error?error.name:'network error'));await delay(500*2**attempt);continue}
  if(response.ok)return parseVicmapResponse(await response.json())
  if(![408,429,500,502,503,504].includes(response.status)||attempt===2)throw Error('Vicmap address service HTTP '+response.status+' (attempt '+(attempt+1)+').')
  if(response.status===429&&response.headers.has('Retry-After'))throw Error('Vicmap rate limited the request. Retry later.')
  await delay(500*2**attempt)
 }
 throw Error('Vicmap unavailable.')
}
