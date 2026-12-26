"""Offline smoke test with synthetic reflectance, no field boundaries or downloads."""
import sys
import tempfile
from pathlib import Path
import numpy as np
import rasterio
from rasterio.transform import from_origin

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "geomaster" / "scripts"))
import raster_workflows as geo

with tempfile.TemporaryDirectory() as tmp:
    src, out = Path(tmp) / 'input.tif', Path(tmp) / 'ndvi.tif'
    transform = from_origin(500000, 1000000, 10, 10)
    with rasterio.open(src, 'w', driver='GTiff', width=3, height=2, count=2,
                       dtype='uint16', nodata=65535, crs='EPSG:32631', transform=transform) as dst:
        dst.write(np.array([[1000, 3000, 5000], [0, 65535, 2000]], 'uint16'), 1)
        dst.write(np.array([[4000, 3000, 1000], [0, 2000, 65535]], 'uint16'), 2)
    geo.write_ndvi(src, out, red_band=1, nir_band=2, scale=0.0001, offset=0.0)
    with rasterio.open(out) as result:
        assert result.crs.to_epsg() == 32631 and result.transform == transform
        assert result.descriptions == ('NDVI',)
        np.testing.assert_allclose(result.read(1), [[0.6,0,-2/3],[np.nan]*3],
                                   atol=1e-6, equal_nan=True)
    print('PASS synthetic NDVI, missing data, zero denominator and georeferencing')
