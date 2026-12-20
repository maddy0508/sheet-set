"""Prepare a native-resolution, metadata-free RGB crop. Requires Python GDAL."""
import argparse
import hashlib
import json
import math
from datetime import date
from pathlib import Path
import tempfile

from osgeo import gdal, osr

gdal.UseExceptions()
gdal.SetConfigOption("GDAL_PAM_ENABLED", "NO")
gdal.SetConfigOption("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
osr.SetPROJEnableNetwork(False)


def sha(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def spatial_reference(epsg):
    crs = osr.SpatialReference()
    crs.ImportFromEPSG(epsg)
    # Application order is easting/northing or longitude/latitude.
    crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return crs


def point_in_crs(transform, point):
    x, y, _ = transform.TransformPoint(*point)
    if not math.isfinite(x) or not math.isfinite(y):
        raise ValueError("Could not transform the footprint or target to the declared CRS.")
    return [x, y]


def geographic_footprint(epsg, west, north, width_m, height_m, target_path):
    east, south = west + width_m, north - height_m
    corners = [[west, north], [east, north], [east, south], [west, south]]
    native, gda, display = map(spatial_reference, (epsg, 7844, 4326))
    status = "target-not-checked"
    if target_path is not None:
        if target_path.stat().st_size > 1024:
            raise ValueError("Target record is too large.")
        target = json.loads(target_path.read_text())
        if not isinstance(target, dict) or target.get("epsg") != 7844 or epsg not in (7854, 7855):
            raise ValueError("Target comparison requires explicit GDA2020 (EPSG:7844) and native GDA2020 / MGA.")
        point = [target.get("longitude"), target.get("latitude")]
        if any(type(v) not in (int, float) or not math.isfinite(v) for v in point) or not (-180 <= point[0] <= 180 and -90 <= point[1] <= 90):
            raise ValueError("Target must contain finite longitude and latitude.")
        x, y = point_in_crs(osr.CoordinateTransformation(gda, native), point)
        # Boundary points do not establish interior correspondence. No user-defined
        # or guessed positional tolerance makes an outside point a match.
        if not (west < x < east and south < y < north):
            raise ValueError("Target falls outside the native crop or on its boundary.")
        status = "target-inside-crop-not-roof-verified"
    def geographic_corners(destination):
        operation = osr.CoordinateTransformation(native, destination)
        return [point_in_crs(operation, point) for point in corners]

    return {
        "schemaVersion": 1,
        "cornerOrder": ["NW", "NE", "SE", "SW"],
        "native": {"epsg": epsg, "corners": corners},
        "gda2020": {"epsg": 7844, "corners": geographic_corners(gda)},
        "displayOnly": {"epsg": 4326, "corners": geographic_corners(display)},
        "placement": status,
    }


def prepare(source, rights_path, x, y, width, height, output, target_path=None):
    if source.suffix.lower() not in (".tif", ".tiff") or not source.is_file():
        raise ValueError("Provide the original local GeoTIFF.")
    if rights_path.stat().st_size > 10000:
        raise ValueError("Capture declaration is too large.")
    rights = json.loads(rights_path.read_text())
    source_hash = sha(source)
    if rights["sourceSha256"] != source_hash:
        raise ValueError("Capture declaration does not match GeoTIFF bytes.")
    required = ("sourceName", "licence", "providerImageId", "permissionReference")
    if any(not isinstance(rights[key], str) or not 0 < len(rights[key].strip()) <= 500 for key in required):
        raise ValueError("Required capture or permission evidence is missing.")
    if len(rights["providerImageId"].strip()) > 120:
        raise ValueError("Capture ID is too long.")
    permissions = ("displayAndMeasureAllowed", "cloudUploadAllowed", "commercialAiAllowed")
    if any(rights.get(key) is not True for key in permissions):
        raise ValueError("Display, measurement and private AI upload permission must be declared.")
    captured = date.fromisoformat(rights["capturedOn"])
    valid_until = date.fromisoformat(rights["permissionValidUntil"])
    if captured > date.today() or valid_until < date.today():
        raise ValueError("Capture date is future or permission has expired.")
    accuracy = rights["horizontalAccuracyMm"]
    if type(accuracy) is not int or not 1 <= accuracy <= 1000000:
        raise ValueError("Missing or invalid reported horizontal accuracy.")
    if not (0 <= x and 0 <= y and 1 <= width <= 4096 and 1 <= height <= 4096 and width * height <= 16000000):
        raise ValueError("Crop exceeds pixel limits.")

    raster = gdal.OpenEx(str(source.resolve()), gdal.OF_RASTER, allowed_drivers=["GTiff"])
    crs = raster.GetSpatialRef()
    crs_id = (crs.GetAuthorityName(None), crs.GetAuthorityCode(None)) if crs else (None, None)
    if (not crs or not crs.IsProjected() or crs_id[0] != "EPSG"
            or crs_id[1] not in ("7854", "7855", "28354", "28355") or crs.GetLinearUnits() != 1):
        raise ValueError("This pilot accepts declared MGA zone 54/55 metre rasters only.")
    epsg = int(crs_id[1])
    if "sourceEpsg" in rights and (type(rights["sourceEpsg"]) is not int or rights["sourceEpsg"] != epsg):
        raise ValueError("Declared source CRS does not match the GeoTIFF.")
    expected_crs = osr.SpatialReference()
    expected_crs.ImportFromEPSG(epsg)
    if not crs.IsSame(expected_crs):
        raise ValueError("Raster projection does not match its declared EPSG CRS.")
    transform = raster.GetGeoTransform(can_return_null=True)
    if (transform is None or not all(map(math.isfinite, transform))
            or transform[2] or transform[4] or transform[1] <= 0
            or not math.isclose(transform[1], -transform[5], rel_tol=0, abs_tol=1e-12)
            or raster.GetGCPCount() or raster.GetMetadata("RPC")):
        raise ValueError("Need a north-up, square-pixel affine raster, without alternative georeferencing.")
    if raster.GetMetadataItem("AREA_OR_POINT") not in (None, "Area"):
        raise ValueError("Need pixel-area georeferencing for this orthophoto.")
    scale = round(transform[1] * 1_000_000)
    if (not 1 <= scale <= 1000000 or max(width, height) * scale > 1000000000
            or not math.isclose(transform[1] * 1_000_000, scale, rel_tol=0, abs_tol=1e-6)):
        raise ValueError("Native scale cannot be represented in Sheet Set.")
    if x + width > raster.RasterXSize or y + height > raster.RasterYSize:
        raise ValueError("Crop exceeds source raster bounds.")
    west = transform[0] + x * transform[1]
    north = transform[3] + y * transform[5]
    footprint = geographic_footprint(epsg, west, north, width * transform[1], -height * transform[5], target_path)
    if raster.RasterCount != 3:
        raise ValueError("Expected exactly three 8-bit RGB bands.")

    # Copy decoded native pixel windows into a plain memory raster, not source metadata.
    plain = gdal.GetDriverByName("MEM").Create("", width, height, 3, gdal.GDT_Byte)
    for index, colour in enumerate((gdal.GCI_RedBand, gdal.GCI_GreenBand, gdal.GCI_BlueBand), 1):
        band = raster.GetRasterBand(index)
        if band.DataType != gdal.GDT_Byte or band.GetColorInterpretation() != colour:
            raise ValueError("Expected exactly three 8-bit RGB bands.")
        mask = band.GetMaskBand().ReadRaster(x, y, width, height)
        if mask.count(255) != width * height:
            raise ValueError("Crop contains nodata or masked pixels.")
        pixels = band.ReadRaster(x, y, width, height)
        dest = plain.GetRasterBand(index)
        dest.SetColorInterpretation(colour)
        dest.WriteRaster(0, 0, width, height, pixels)

    with tempfile.TemporaryDirectory() as tmp:
        png = Path(tmp) / "roof.png"
        gdal.GetDriverByName("PNG").CreateCopy(str(png), plain, strict=1).FlushCache()
        check = gdal.Open(str(png))
        if any(check.GetRasterBand(i).ReadRaster() != plain.GetRasterBand(i).ReadRaster() for i in range(1, 4)):
            raise ValueError("PNG pixel verification failed.")
        if sha(source) != source_hash:
            raise ValueError("Source GeoTIFF changed during preparation.")
        if png.stat().st_size > 10000000:
            raise ValueError("PNG exceeds pilot upload size; choose a smaller native window.")
        manifest = {key: rights[key] for key in (*required, *permissions)}
        manifest.update(
            sourceSha256=source_hash, imageSha256=sha(png), widthPx=width, heightPx=height,
            micrometresPerPixel=scale, capturedOn=captured.isoformat(), horizontalAccuracyMm=accuracy,
            permissionValidUntil=valid_until.isoformat(),
            nativeCrop={"epsg": epsg, "x": x, "y": y, "sourceWidthPx": raster.RasterXSize,
                        "sourceHeightPx": raster.RasterYSize, "sourceTransform": transform,
                        "cropTransform": [west, transform[1], 0, north, 0, transform[5]]},
        )
        output.mkdir(mode=0o700)
        (output / "roof.png").write_bytes(png.read_bytes())
        (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        footprint.update(sourceSha256=source_hash, imageSha256=manifest["imageSha256"])
        (output / "footprint.json").write_text(json.dumps(footprint, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("rights_path", type=Path)
    for field in ("x", "y", "width", "height"):
        parser.add_argument(field, type=int)
    parser.add_argument("output", type=Path)
    parser.add_argument("--target", dest="target_path", type=Path, help="Private EPSG:7844 target record")
    try:
        prepare(**vars(parser.parse_args()))
    except (ValueError, OSError, KeyError, TypeError, AttributeError, RuntimeError) as error:
        parser.exit(1, f"Crop preparation failed: {error}\n")
