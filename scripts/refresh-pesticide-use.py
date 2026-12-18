#!/usr/bin/env python3
"""Build a Siskiyou section-level snapshot from California DPR's public PUR archives."""
import argparse
from collections import defaultdict
import csv
from datetime import datetime
from decimal import Decimal
import io
import json
import re
from pathlib import Path
import tempfile
import urllib.request
from shutil import copyfileobj
from zipfile import ZipFile

from pyproj import CRS, Transformer
import shapefile

ROOT = Path(__file__).resolve().parents[1]
ARCHIVES = 'https://files.cdpr.ca.gov/pub/outgoing/pur_archives/'
PLSS = ('https://calpip.cdpr.ca.gov/content/groundwater/shapefiles/'
        'Siskiyou_County_PLSS_NAD83AlbersCA.zip')
DAILY, MONTHLY = {'1', 'A', 'E'}, {'4', 'B', 'F'}
SECTION_ID = re.compile(r'47[HMS]\d{2}[NS]\d{2}[EW]\d{2}')


def downloaded(directory, filename, url):
    path = directory / filename
    if not path.exists():
        partial = path.with_suffix('.part')
        with urllib.request.urlopen(url, timeout=120) as response, partial.open('wb') as out:
            copyfileobj(response, out)
        partial.replace(path)
    return path


def member(archive, name):
    names = [name.lower()] if isinstance(name, str) else [item.lower() for item in name]
    matches = [path for path in archive.namelist() if path.rsplit('/', 1)[-1].lower() in names]
    if len(matches) != 1:
        raise ValueError(f'Expected one {name} in {archive.filename}, got {matches}')
    return matches[0]


def csv_rows(archive, name, required):
    with io.TextIOWrapper(archive.open(member(archive, name)), encoding='cp1252', newline='') as stream:
        rows = csv.DictReader(stream)
        rows.fieldnames = [field.strip().lower() for field in rows.fieldnames or []]
        if not set(required.split()) <= set(rows.fieldnames):
            raise ValueError(f'Unexpected columns in {name}: {rows.fieldnames}')
        yield from rows


def read_sections(path):
    with ZipFile(path) as archive:
        stems = [name[:-4] for name in archive.namelist() if name.lower().endswith('.shp')]
        if len(stems) != 1:
            raise ValueError('Expected one DPR section shapefile')
        stem = stems[0]
        def file(extension):
            return archive.read(member(archive, f'{stem.rsplit("/", 1)[-1]}.{extension}'))
        transformer = Transformer.from_crs(CRS.from_wkt(file('prj').decode()), 'EPSG:4326', always_xy=True)
        sections = defaultdict(list)
        with shapefile.Reader(**{ext: io.BytesIO(file(ext)) for ext in ('shp', 'shx', 'dbf')}) as reader:
            for item in reader.iterShapeRecords():
                code = item.record['CO_MTRS'].strip()
                if not SECTION_ID.fullmatch(code):
                    continue
                geometry = item.shape.__geo_interface__
                polygons = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
                for polygon in polygons:
                    rings = []
                    for ring in polygon:
                        lon, lat = transformer.transform(*zip(*ring))
                        rings.append([[round(x, 6), round(y, 6)] for x, y in zip(lon, lat)])
                    sections[code].append(rings)
    return sections


def build(directory, years):
    geometry = read_sections(downloaded(directory, 'plss.zip', PLSS))
    chemicals, sites, sections = {}, {}, defaultdict(list)
    coverage = {}
    for year in years:
        path = downloaded(directory, f'{year}.zip', f'{ARCHIVES}pur{year}.zip')
        stats = {'mapped': 0, 'withoutMappedSection': 0}
        seen = set()
        with ZipFile(path) as archive:
            chemical_names = {r['chem_code']: r['chemname'].strip()
                              for r in csv_rows(archive, 'chemical.txt', 'chem_code chemname')}
            site_names = {r['site_code']: r['site_name'].strip()
                          for r in csv_rows(archive, ('site.txt', 'pur_site.txt'), 'site_code site_name')}
            for row in csv_rows(archive, f'udc{year % 100:02}_47.txt',
                                'use_no chem_code site_code lbs_chm_used applic_dt county_cd comtrs record_id error_flag'):
                if row['county_cd'].strip() != '47':
                    raise ValueError('Unexpected county in Siskiyou PUR archive')
                code, chemical, site, kind = (row[key].strip() for key in ('comtrs', 'chem_code', 'site_code', 'record_id'))
                if chemical in {'0', '3973'}:  # DPR's inert ingredient placeholders
                    continue
                if code not in geometry or kind not in (DAILY | MONTHLY):
                    stats['withoutMappedSection'] += 1
                    continue
                chemical = chemical or 'unknown'
                record_key = row['use_no'], chemical
                if record_key in seen:
                    raise ValueError(f'Duplicate PUR row: {year}, {record_key}')
                seen.add(record_key)
                raw_date = row['applic_dt'].strip()
                date = datetime.strptime(raw_date, '%m/%d/%Y' if '/' in raw_date else '%d-%b-%Y').date().isoformat()
                if not date.startswith(f'{year}-'):
                    raise ValueError(f'Unexpected application date {date} in {year} archive')
                amount = row['lbs_chm_used'].strip()
                amount = Decimal(amount) if amount else None
                if amount is not None and (not amount.is_finite() or amount < 0):
                    raise ValueError(f'Invalid amount for {record_key}')
                chemicals[chemical] = chemical_names[chemical] if chemical != 'unknown' else 'Not identified in source'
                sites[site] = site_names.get(site) or f'DPR site code {site}'
                # Dates with month precision represent monthly reports, not application days.
                sections[code].append([date[:7] if kind in MONTHLY else date, chemical, site,
                                       float(amount) if amount is not None else None, bool(row['error_flag'].strip())])
                stats['mapped'] += 1
        if not stats['mapped']:
            raise ValueError(f'No mapped Siskiyou records found for {year}')
        coverage[year] = stats
        print(f'{year}: {stats}', flush=True)
    return {'years': years, 'coverage': coverage, 'chemicals': chemicals, 'sites': sites,
            'sections': [{'id': code,
                          'geometry': {'type': 'Polygon', 'coordinates': geometry[code][0]} if len(geometry[code]) == 1
                          else {'type': 'MultiPolygon', 'coordinates': geometry[code]},
                          'reports': sorted(sections[code], key=lambda report: tuple(report[:3]), reverse=True)}
                         for code in sorted(sections)]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--years', type=int, nargs='+', default=[2022, 2023, 2024])
    parser.add_argument('--cache', type=Path, default=ROOT / '.cache' / 'pesticide-use')
    parser.add_argument('--output', type=Path, default=ROOT / 'data' / 'pesticide-use.json')
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    snapshot = build(args.cache, sorted(set(args.years)))
    with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as stream:
        tmp = Path(stream.name)
        try:
            # Keep one section per line for review without expanding coordinates or reports.
            sections = snapshot.pop('sections')
            stream.write(json.dumps(snapshot, separators=(',', ':'), sort_keys=True)[:-1] + ',\n"sections":[\n')
            stream.write(',\n'.join(json.dumps(section, separators=(',', ':')) for section in sections))
            stream.write('\n]}\n')
            stream.close()
            tmp.chmod(0o644)
            tmp.replace(args.output)
        finally:
            tmp.unlink(missing_ok=True)
    print(f'Wrote {len(sections)} sections to {args.output}')


if __name__ == '__main__':
    main()
