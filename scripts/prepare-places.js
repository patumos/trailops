#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const config = {
  input: null,
  output: 'assets/data/places.json',
  minPop: 0,
};

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--input') {
    config.input = args[i + 1];
    i += 1;
  } else if (arg === '--output') {
    config.output = args[i + 1];
    i += 1;
  } else if (arg === '--min-pop') {
    config.minPop = Number(args[i + 1] ?? 0);
    i += 1;
  }
}

if (!config.input) {
  console.error('Usage: node scripts/prepare-places.js --input places.geojson [--output assets/data/places.json] [--min-pop 5000]');
  process.exit(1);
}

const inputPath = path.resolve(process.cwd(), config.input);
const outputPath = path.resolve(process.cwd(), config.output);

if (!fs.existsSync(inputPath)) {
  console.error(`Input not found: ${inputPath}`);
  process.exit(1);
}

const raw = fs.readFileSync(inputPath, 'utf8');
const geojson = JSON.parse(raw);
const features = Array.isArray(geojson.features) ? geojson.features : [];

const getProp = (props, keys) => {
  for (const key of keys) {
    if (props[key] !== undefined && props[key] !== null && props[key] !== '') {
      return props[key];
    }
  }
  return null;
};

const rows = features
  .map((feature) => {
    const props = feature.properties || {};
    const name = getProp(props, ['name', 'NAME']);
    const lat = Number(getProp(props, ['lat', 'LATITUDE', 'latitude', 'LAT']));
    const lng = Number(getProp(props, ['lng', 'LONGITUDE', 'longitude', 'LON']));
    const country = getProp(props, ['country', 'ADM0NAME']);
    const iso = getProp(props, ['iso', 'ADM0_A3']);
    const pop = Number(getProp(props, ['pop', 'POP_MAX', 'POPULATION'])) || 0;
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (config.minPop && pop < config.minPop) return null;
    return { name, lat, lng, country, iso, pop };
  })
  .filter(Boolean);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(rows), 'utf8');

console.log(`Wrote ${rows.length} places to ${outputPath}`);
