"""Extract plane-bound roof elevation samples from an approved local DSM. No network."""
import argparse
from datetime import date, datetime
import json
import math
import os
from pathlib import Path
import tempfile

from osgeo import gdal
from prepare_roof_pilot_crop import sha, spatial_reference


def read_record(path):
    if not path.is_file() or path.stat().st_size > 50_000:
        raise ValueError("Missing or oversized input record.")
    result = json.loads(path.read_text())
    if not isinstance(result, dict):
        raise ValueError("Expected a JSON object.")
    return result


def whole_mm(metres):
    return math.floor(metres * 1000 + .5)


def inside_and_inset(x, y, vertices, inset):
    inside = False
    for (ax, ay), (bx, by) in zip(vertices, vertices[1:] + vertices[:1]):
        dx, dy = bx-ax, by-ay
        span = dx*dx+dy*dy
        if not span:
            raise ValueError("Roof vertices cannot repeat.")
        t = min(1, max(0, ((x-ax)*dx+(y-ay)*dy)/span))
        if math.hypot(x-ax-t*dx, y-ay-t*dy) <= inset:
            return False
        if (ay > y) != (by > y) and x < ax + (y-ay)*dx/dy:
            inside = not inside
    return inside


def affine(transform):
    if (not isinstance(transform, (list, tuple)) or len(transform) != 6
            or any(type(v) not in (int,float) or not math.isfinite(v) for v in transform)
            or transform[2] or transform[4] or transform[1] <= 0 or transform[5] >= 0):
        raise ValueError("Need a north-up affine raster in the image's stated metre grid.")
    return transform


def prepare(surface, rights_path, image, manifest_path, template_path, output):
    m, rights, template = map(read_record, (manifest_path, rights_path, template_path))
    if (image.suffix.lower() != '.png' or not image.is_file() or image.stat().st_size > 10_000_000
            or surface.suffix.lower() not in ('.tif','.tiff') or not surface.is_file()
            or surface.stat().st_size > 2_000_000_000):
        raise ValueError("Provide the local pilot PNG and a bounded, local DSM GeoTIFF.")
    image_hash, surface_hash = sha(image), sha(surface)
    if (m.get('imageSha256') != image_hash or rights.get('imageSha256') != image_hash
            or rights.get('sourceSha256') != surface_hash or rights.get('surface') != 'roof'
            or rights.get('sameBuildingAndPlaneConfirmed') is not True
            or rights.get('commercialMeasurementAllowed') is not True):
        raise ValueError("Roof-only data, matching image and DSM bytes, permissions and the same-plane check are required.")
    keys = ('sourceName','sourceId','modelVersion','verticalDatum','permissionReference')
    if any(not isinstance(rights.get(k),str) or not 0 < len(rights[k].strip()) <= 200 for k in keys):
        raise ValueError("Source, version, vertical datum and permission reference are required.")
    timestamp = rights['capturedAt']
    captured = datetime.fromisoformat(timestamp)
    uncertainty = rights.get('verticalUncertaintyMm')
    if (captured.tzinfo is None or captured.date() > date.today()
            or date.fromisoformat(m['capturedOn']) > date.today()
            or date.fromisoformat(rights['permissionValidUntil']) <= date.today()
            or type(uncertainty) not in (float,int) or not 0 < uncertainty <= 100000):
        raise ValueError("Future capture, expired permission or missing vertical uncertainty.")
    # Explicit attestation covers roof changes between the independently dated datasets.
    png = gdal.OpenEx(str(image.resolve()),gdal.OF_RASTER,allowed_drivers=['PNG'])
    w,h,scale = m['widthPx'],m['heightPx'],m['micrometresPerPixel']
    native = m['nativeCrop']
    west,px,_,north,_,py = affine(native['cropTransform'])
    if (type(w) is not int or type(h) is not int or not 1 <= w <= 4096 or not 1 <= h <= 4096
            or (png.RasterXSize,png.RasterYSize)!=(w,h) or type(scale) is not int or not 1 <= scale <= 1000000
            or not math.isclose(px,scale/1e6,rel_tol=0,abs_tol=1e-12)
            or not math.isclose(-py,px,rel_tol=0,abs_tol=1e-12)):
        raise ValueError("The pilot PNG, native crop transform and scale disagree.")
    epsg = native.get('epsg')
    if epsg not in (7854,7855):
        raise ValueError("This pilot supports a matching GDA2020 MGA zone 54 or 55 only.")
    if (template.get('schemaVersion') != 1 or template.get('kind') != 'roof-surface-samples'
            or template.get('cropSha256') != image_hash or template.get('cropMicrometresPerPixel') != scale
            or template.get('frame') != 'local-mm' or template.get('units') != ['mm']*3
            or not isinstance(template.get('jobId'),str) or not template['jobId'].strip()
            or type(template.get('planeNumber')) is not int or not 1 <= template['planeNumber'] <= 20
            or not isinstance(template.get('planeVertices'),list) or not 3 <= len(template['planeVertices']) <= 100):
        raise ValueError("Use the sample template from the selected Sheet Set roof plane.")
    vertices = []
    for point in template['planeVertices']:
        x,y = point['x'],point['y']
        if (type(x) is not int or type(y) is not int or not 0 <= x <= whole_mm(w*px)
                or not whole_mm(h*py) <= y <= 0 or max(abs(x),abs(y)) > 1000000):
            raise ValueError("The selected plane is outside the pilot image. Do not use a manual or other image frame.")
        vertices.append((x,y))
    if len(set(vertices)) != len(vertices):
        raise ValueError("Roof vertices cannot repeat.")
    ds = gdal.OpenEx(str(surface.resolve()),gdal.OF_RASTER,allowed_drivers=['GTiff'])
    crs = ds.GetSpatialRef()
    if (not crs or not crs.IsSame(spatial_reference(epsg),
                                 options=['IGNORE_DATA_AXIS_TO_SRS_AXIS_MAPPING=YES'])
            or ds.RasterCount != 1 or ds.GetGCPCount() or ds.GetMetadata('RPC')
            or ds.GetMetadataItem('AREA_OR_POINT') not in (None,'Area')):
        raise ValueError("Need a matching MGA single-band pixel-area DSM, without alternate georeferencing.")
    sx,dx,_,sy,_,dy = affine(ds.GetGeoTransform(can_return_null=True))
    band = ds.GetRasterBand(1)
    if (band.GetUnitType() != 'm' or band.GetScale() not in (None,1) or band.GetOffset() not in (None,0)
            or band.DataType not in (gdal.GDT_Float32,gdal.GDT_Float64,gdal.GDT_Int16,gdal.GDT_Int32)):
        raise ValueError("Use native metre elevations, not scaled integers, terrain or image intensities.")
    full = [((west+x/1000-sx)/dx,(north+y/1000-sy)/dy) for x,y in vertices]
    c0,r0 = (math.floor(min(p[axis] for p in full)) for axis in (0,1))
    c1,r1 = (math.ceil(max(p[axis] for p in full)) for axis in (0,1))
    cw,rh = c1-c0,r1-r0
    if (c0 < 0 or r0 < 0 or c1 > ds.RasterXSize or r1 > ds.RasterYSize
            or cw <= 0 or rh <= 0 or cw*rh > 500000):
        raise ValueError("DSM does not fully cover the plane, or the requested window is too large.")
    elevations = band.ReadAsArray(c0,r0,cw,rh)
    mask = band.GetMaskBand().ReadAsArray(c0,r0,cw,rh)
    stride = max(1,math.ceil(math.sqrt(cw*rh/4500)))
    inset = math.hypot(dx,dy)*1000/2
    samples = []
    for i in range(rh):
        y = whole_mm(sy+(r0+i+.5)*dy-north)
        for j in range(cw):
            x = whole_mm(sx+(c0+j+.5)*dx-west)
            if not inside_and_inset(x,y,vertices,inset):
                continue
            z = float(elevations[i,j])
            if mask[i,j] != 255 or not math.isfinite(z) or abs(z)>1000:
                raise ValueError("Roof interior contains invalid or unsupported elevation values.")
            if i%stride==0 and j%stride==0:
                samples.append([x,y,whole_mm(z)])
    if not 6 <= len(samples) <= 5000 or len({tuple(p[:2]) for p in samples}) != len(samples):
        raise ValueError("Insufficient distinct interior DSM samples for a preview.")
    if sha(surface)!=surface_hash or sha(image)!=image_hash:
        raise ValueError("Input changed during extraction.")
    result = {k:template[k] for k in ('schemaVersion','kind','jobId','planeNumber','frame','units','planeVertices')}
    result.update({k:rights[k] for k in ('sourceName','sourceId','modelVersion','verticalDatum',
                                        'capturedAt','verticalUncertaintyMm','commercialMeasurementAllowed','permissionValidUntil')})
    result.update(surface='roof',samples=samples,cropSha256=image_hash,cropMicrometresPerPixel=scale,surfaceSha256=surface_hash,nativeEpsg=epsg)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        staged = Path(tmp) / 'sample.json'
        staged.write_text(json.dumps(result,separators=(',',':'))+'\n')
        staged.chmod(0o600)
        os.link(staged,output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('surface','rights_path','image','manifest_path','template_path','output'):
        parser.add_argument(field,type=Path)
    try:
        prepare(**vars(parser.parse_args()))
    except (ValueError,OSError,KeyError,TypeError,AttributeError,RuntimeError) as error:
        parser.exit(1,f'Roof surface preflight failed: {error}\n')
