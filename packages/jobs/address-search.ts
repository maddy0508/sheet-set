// National address locator: Open Land Fabric (G-NAF).
// Only explicit user searches; no API key, customer name, job ID or automatic bulk lookup.
export const ADDRESS_QUERY='https://openlandfabric.org/arcgis/rest/services/OpenLandFabric/GeocodeServer/findAddressCandidates'
export const GNAF_ATTRIBUTION='Incorporates or developed using G-NAF © Geoscape Australia licensed by the Commonwealth of Australia under the Open Geo-coded National Address File (G-NAF) End User Licence Agreement.'
export const GNAF_MAIL_RESTRICTION='Verify addresses independently before using them to send mail.'
type AddressPoint={addressId:string;propertyId:string|null;address:string;qualityCode:string|null;longitude:number;latitude:number;crs:'EPSG:4326'}
export type AddressCandidate=AddressPoint & {source:'gnaf-address';qualityCode:'exact'|'review'}
// Historical provenance is retained; there is no active Vicmap request path.
type LegacyAddressCandidate=AddressPoint & {source:'vicmap-address'}
export type ManualLocator={addressId:null;propertyId:null;address:string;qualityCode:null;longitude:number;latitude:number;source:'manual-locator';crs:'EPSG:4326'}
export type Locator=AddressCandidate|LegacyAddressCandidate|ManualLocator
export type PropertyLocationRevision=Locator & {id:string;jobId:string;jobAddress:string;revision:number;confirmedAt:string}
export function buildAddressQuery(address:string):URL{
 const raw=address.trim().replace(/\s+/g,' ')
 if(raw.length<3||raw.length>200||!/[\p{L}\d]/u.test(raw)||!/^[-\p{L}\p{M}\d\s,.\/'’#]+$/u.test(raw))throw Error('Enter an Australian street address or locality.')
 const url=new URL(ADDRESS_QUERY)
 url.search=new URLSearchParams({SingleLine:raw,outSR:'4326',outFields:'*',maxLocations:'12',f:'json'}).toString()
 return url
}
function obj(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid address-provider response.');return value as Record<string,unknown>}
export function manualLocator(address:string,longitude:number,latitude:number):ManualLocator{
 if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||longitude<112||longitude>154||latitude< -44||latitude> -10)throw Error('Enter valid Australian longitude and latitude.')
 return {addressId:null,propertyId:null,address,qualityCode:null,longitude,latitude,source:'manual-locator',crs:'EPSG:4326'}
}
export function parseAddressResponse(input:unknown):{candidates:AddressCandidate[];truncated:boolean}{
 const data=obj(input)
 if(data.error)throw Error('Address provider returned an error.')
 const crs=obj(data.spatialReference)
 if(crs.wkid!==4326&&crs.latestWkid!==4326)throw Error('Address coordinates are not WGS84.')
 if(!Array.isArray(data.candidates)||data.candidates.length>12)throw Error('Invalid address result count.')
 const unique=new Map<string,AddressCandidate>()
 for(const raw of data.candidates){
  const c=obj(raw),a=obj(c.attributes),g=obj(c.location)
  if(typeof c.address!=='string'||!c.address.trim()||c.address.length>300||typeof c.score!=='number'||!Number.isFinite(c.score)||c.score<0||c.score>100||a.Country!=='AUS'||typeof g.x!=='number'||typeof g.y!=='number')throw Error('Invalid Australian address candidate.')
  manualLocator(c.address,g.x,g.y)
  // The locator response supplies the parcel ID, not a G-NAF primary key.
  // Keep an opaque local candidate identity; do not claim it is an official G-NAF ID.
  const address=c.address.trim(),addressId='olf:'+address.toUpperCase()+':'+g.x.toFixed(7)+','+g.y.toFixed(7)
  const propertyId=typeof a.ParcelID==='string'&&a.ParcelID.trim()?a.ParcelID:null
  if(propertyId!==null&&propertyId.length>200)throw Error('Invalid parcel identity.')
  const qualityCode=a.NumberMatch==='exact'&&a.Addr_type==='PointAddress'&&a.Status==='M'&&c.score>=95?'exact':'review'
  unique.set(addressId,{addressId,propertyId,address,qualityCode,longitude:g.x,latitude:g.y,source:'gnaf-address',crs:'EPSG:4326'})
 }
 return {candidates:[...unique.values()].sort((a,b)=>Number(b.qualityCode==='exact')-Number(a.qualityCode==='exact')),truncated:data.candidates.length===12}
}
export async function searchAddress(address:string,request:typeof fetch=fetch,delay:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const url=buildAddressQuery(address)
 for(let attempt=0;attempt<3;attempt++){
  let response:Response
  try{response=await request(url,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)})}
  catch{if(attempt===2)throw Error('Address search could not connect. Use the map pin or enter coordinates.');await delay(500*2**attempt);continue}
  if(response.ok)return parseAddressResponse(await response.json())
  if(response.status===429)throw Error('Address service is busy. Please try again later.')
  if(![408,500,502,503,504].includes(response.status)||attempt===2)throw Error('Address search unavailable (HTTP '+response.status+').')
  await delay(500*2**attempt)
 }
 throw Error('Address search unavailable.')
}
