'use strict';

import * as maplibregl from './vendor/maplibre/maplibre-gl.mjs';
import mlcontour from 'maplibre-contour';
import { Protocol } from './vendor/pmtiles/pmtiles.js';
import { installMapControls } from './map/controls.js';
import { createListingData } from './data/listings.js';
import { incrementParcelQuestUsage, parcelQuestUsageLabel } from './state/parcelquest.js';
import { createParcelDetails } from './ui/parcel-details.js';
import { installMapSourcesAndLayers } from './map/layers.js';
import { createWebcamViewer } from './map/webcams.js';
import { createGroundwaterViewer } from './ui/groundwater.js';
import { createUtilities, UTILITY_LIMITS_KEY, UTILITY_LAYER_GROUPS } from './map/utilities.js';
import { identifyLandCover, LAND_COVER_YEAR, landCoverLegendClass } from './map/land-cover.js';
import { identifyVegetation, loadVegetationLegend, VEGETATION_YEAR } from './map/vegetation.js';
import { buildVegetationLegend, highlightVegetationLegend } from './ui/vegetation-legend.js';
import { ParcelAdjustmentControl, ParcelAdjustmentMapControl } from './map/parcel-adjustment.js';
import { initializeMobileSheet, resetFilterControl } from './state/ui.js';
import { updateUrlParameter } from './state/url.js';
import { LEGEND_QUERY_LAYERS, legendMatches, queryLegendFeatures, queryParcelWaterFeatures, updateLegendHighlights } from './ui/legend-highlights.js';
import { buildSoilLegend, updateSoilLegendValues } from './ui/soil-legend.js';
import { createPesticideUse, PESTICIDE_LAYER_ID } from './map/pesticide-use.js';
import { SEPTIC_LAYER_ID, septicPopupHtml } from './map/septic-screening.js';

const COLORS = { 'private-land': '#42d7a6', 'private-home': '#7653b5', 'private-commercial': '#1684bc', 'previous-listing': '#55768d', 'public-land': '#ff9d4d', 'public-home': '#b94b18', 'tax-delinquent': '#c43c78' };
// Colors follow the unique-value renderer saved on Siskiyou County's official
// zoning layer. MapLibre cannot reproduce every ArcGIS hatch, so buffered
// variants retain their official zoning-family color.
const ZONING_FILL_COLOR = ['match', ['get', 'zoning'],
  ['AG-1', 'AG-1-B-40', 'AG-1-B-80'], '#38a800',
  ['AG-2', 'AG-2-B-20', 'AG-2-B-40', 'AG-2-B-80'], '#b4d79e',
  'C-C', '#ff0000', 'C-C-B-10', '#e60000', 'C-C-B-2.5', '#ff9b9b',
  'C-H', '#ffa77f', ['C-R', 'C-U'], '#ff7f7f',
  ['C-R-B-10', 'C-U-B-2.5'], '#e60000', 'C-R-B-80', '#e64c00',
  ['M-L', 'M-L-B-40'], '#e8beff',
  ['M-M', 'M-M-B-2.5', 'M-M-B-5', 'M-M-B-10'], '#aa66cd',
  'M-H', '#8400a8', 'O', '#7af5ca',
  'PD', '#d0d0d0', 'PD (C-U)', '#ff7f7f', 'PD (M-M)', '#df73ff',
  'PD (Ski Park)', '#73b2ff', 'PD (Chalets)', '#ffaa00', 'PD (MH)', '#c500ff',
  'PD (R-R)', '#ffffbe', 'PD (R-R-B-1)', '#ffff32',
  ['PD (RES-1)', 'PD (RES-1-B-5)'], '#fff000',
  'PD (RES-3)', '#ffc800', 'PD (RES-4)', '#ff9600', 'PD (Sw Ponds)', '#bee8ff',
  ['R-R', 'R-R-B-1', 'R-R-B-2.5', 'R-R-B-10', 'R-R-B-20', 'R-R-B-40', 'R-R-B-80', 'R-R-B-160'], '#ffff8c',
  'R-R-B-5', '#ffffbe',
  ['R-R-MH', 'R-R-MH-B-1', 'R-R-MH-B-2.5', 'R-R-MH-B-5', 'R-R-MH-B-10', 'R-R-MH-B-20', 'R-R-MH-B-40'], '#cdaa66',
  'RES-1', '#fff000', 'RES-2', '#ffdc00',
  ['RES-3', 'RES-3-B-2.5', 'RES-3-B-5', 'RES-3-B-20'], '#ffc800',
  ['RES-4', 'RES-4-B-2.5'], '#ff9600',
  ['TP', 'TP-B-80'], '#267300', ['Incorporated', 'Incorporated ROW'], '#e1e1e1', 'WETLANDS', '#4065eb',
  // Municipal zoning maps use each jurisdiction's own codes. Use a consistent
  // broad family color while retaining the exact municipal code in the tile.
  ['C-1', 'C-2', 'CH', 'CPO', 'CT', 'HIGHWAY', 'Business', 'Commercial', 'C2 General Commercial', 'General Commercial', 'Retail Commercial', 'EC'], '#ff7f7f',
  ['M', 'M-1', 'M-2', 'Industrial', 'General Industrial', 'Limited Industrial'], '#aa66cd',
  ['OS', 'P', 'PF', 'PA', 'P/SP'], '#7af5ca',
  ['R-1', 'R-1-U', 'R-1/B-1', 'R-1/2/3', 'R-1-10', 'R-1-12', 'R-2', 'R-3', 'R-3-12', 'R-3-16', 'R-4', 'R-A', 'RPO', 'RSC', 'MDR', 'High Density Residential', 'Residential Agriculture', 'Residential High Density', 'Residential Medium Density', 'Residential Single Family', 'Residential Single Family Expanded', 'Rural Residential'], '#fff000',
  ['PUD', 'UC', 'V-Mixed Use', 'R4 Residential Mixed Use'], '#d0d0d0',
  'transparent'
];
const PARCELQUEST_URL = 'https://assr.parcelquest.com/impl/SISASSR';
const WILDFIRE_PERIMETERS_QUERY_URL = 'https://services3.arcgis.com/JmPiYilyU1x5zuxM/arcgis/rest/services/HistoricFirePerimeters_Public/FeatureServer/0/query';
const PARCELS_QUERY_URL = 'https://services3.arcgis.com/JmPiYilyU1x5zuxM/arcgis/rest/services/Siskiyou_Parcels_Public/FeatureServer/0/query';
const RECENT_WILDFIRE_PERIMETERS_QUERY_URL = 'https://services3.arcgis.com/JmPiYilyU1x5zuxM/arcgis/rest/services/Siskiyou_Fire_Perimeters_2019_to_2025/FeatureServer/329/query';
const ADDRESS_POINTS_QUERY_URL = 'https://services3.arcgis.com/JmPiYilyU1x5zuxM/arcgis/rest/services/AddressPointNew/FeatureServer/9/query';
const DIRECTIONS_ORIGIN = 'Mt. Shasta City Park, 1315 Nixon Road, Mount Shasta, CA 96067';
const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile.bind(protocol));
const contourDemSource = new mlcontour.DemSource({
  url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  encoding: 'terrarium',
  maxzoom: 13,
  worker: true,
  cacheSize: 80,
  timeoutMs: 10000
});
contourDemSource.setupMaplibre(maplibregl);
const assetUrl = path => new URL(path, window.location.href).href;

let saleData;
let apnIndex = {};
let selectedResearchApn = '';
let selectedApn = '';
let terrainEnabled = false;
const TERRAIN_URL_PARAM = 'terrain';
const PARCEL_URL_PARAM = 'parcel';
const MAX_SAFE_TERRAIN_PITCH = 85;
const TERRAIN_RECOVERY_PITCH = 78;
const initialUrl = new URL(window.location.href);
const initialTerrainEnabled = initialUrl.searchParams.get(TERRAIN_URL_PARAM) === '1';
const initialSelectedApn = initialUrl.searchParams.get(PARCEL_URL_PARAM) || '';
let enabledCategories = new Set(Object.keys(COLORS));
let minimumAcreage = 0;
let maximumAcreage = 0;
let minimumPrice = 0;
let maximumPrice = 0;
let minimumPricePerAcre = 0;
let maximumPricePerAcre = 0;
let enabledPropertyTypes = new Set();
let minimumBeds = 0;
let minimumBaths = 0;
let listingKeywords = '';
let listedSince = '';
let listedBefore = '';

const map = new maplibregl.Map({
  container: 'map',
  center: [-122.45, 41.45],
  zoom: 8.25,
  maxZoom: 20,
  maxPitch: 90,
  pitch: 0,
  hash: true,
  attributionControl: false,
  style: {
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      satellite: {
        type: 'raster', tileSize: 256, maxzoom: 19,
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        attribution: 'Imagery © Esri'
      },
      terrain: {
        type: 'raster-dem', tileSize: 256, maxzoom: 13, encoding: 'terrarium',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        attribution: 'Terrain © AWS Terrain Tiles / Mapzen'
      },
      'usgs-3dep-slope': {
        type: 'raster', tileSize: 256, minzoom: 6, maxzoom: 15,
        tiles: ['https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256%2C256&format=png32&transparent=true&renderingRule=%7B%22rasterFunction%22%3A%22Slope%20Map%22%7D&f=image'],
        attribution: 'USGS 3D Elevation Program (3DEP)'
      }
    },
    layers: [
      { id: 'satellite', type: 'raster', source: 'satellite' },
      { id: 'usgs-3dep-slope', type: 'raster', source: 'usgs-3dep-slope', minzoom: 6, layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.68, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } },
      { id: 'terrain-relief', type: 'hillshade', source: 'terrain', layout: { visibility: 'none' }, paint: { 'hillshade-shadow-color': '#172018', 'hillshade-highlight-color': '#f5f0d0', 'hillshade-exaggeration': 0.35 } }
    ],
    sky: { 'sky-color': '#9bc9e8', 'horizon-color': '#dce8e6', 'fog-color': '#dce8e6', 'sky-horizon-blend': 0.45 }
  }
});
window.__landMap = map;
window.__landErrors = [];
map.on('error', event => { window.__landErrors.push(event.error?.message || String(event.error)); console.error(event.error); });

const terrainControl = document.createElement('div');
terrainControl.className = 'maplibregl-ctrl maplibregl-ctrl-group';
const terrainButton = document.createElement('button');
terrainButton.id = 'terrain-toggle';
terrainButton.className = 'maplibregl-ctrl-terrain-toggle';
terrainButton.type = 'button';
terrainButton.setAttribute('aria-label', 'Enable 3D terrain');
terrainButton.setAttribute('aria-pressed', 'false');
terrainButton.title = 'Enable 3D terrain';
terrainButton.innerHTML = '<span aria-hidden="true">3D</span>';
terrainControl.appendChild(terrainButton);
map.addControl({ onAdd: () => terrainControl, onRemove: () => terrainControl.remove() }, 'bottom-right');
const geolocateControl = new maplibregl.GeolocateControl({
  positionOptions: {
    enableHighAccuracy: true,
    maximumAge: 0,
    timeout: 15000
  },
  fitBoundsOptions: { maxZoom: 17 },
  trackUserLocation: true,
  showUserLocation: true,
  showAccuracyCircle: true
});
// MapLibre markers use terrain elevation when terrain is enabled, keeping the
// live location dot on the 3D surface instead of on the flat map plane.
map.addControl(geolocateControl, 'bottom-right');
window.__landGeolocateControl = geolocateControl;

const mapHelpDialog = document.querySelector('#map-controls-help');
const mapHelpControl = {
  onAdd() {
    const container = document.createElement('div');
    container.className = 'maplibregl-ctrl maplibregl-ctrl-group map-help-control';
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'How to control the map');
    button.title = 'How to control the map';
    button.textContent = '?';
    button.addEventListener('click', () => mapHelpDialog.showModal());
    container.appendChild(button);
    return container;
  },
  onRemove() {}
};
map.addControl(mapHelpControl, 'bottom-right');
document.querySelector('#map-controls-help .dialog-close').addEventListener('click', () => mapHelpDialog.close());

// MapLibre's built-in control tracks position but does not render a compass
// heading. Add a cone behind its location dot when the device exposes one.
const headingElement = document.createElement('div');
headingElement.className = 'user-heading-cone';
headingElement.setAttribute('aria-hidden', 'true');
const headingMarker = new maplibregl.Marker({
  element: headingElement,
  anchor: 'center',
  rotationAlignment: 'viewport'
});
let userLocation;
let deviceHeading;
let displayedHeading;
let headingAnimationFrame;
let hasCompassHeading = false;

function normalizeHeading(heading) {
  return Number.isFinite(heading) ? (heading % 360 + 360) % 360 : null;
}

function headingDifference(from, to) {
  return ((to - from + 540) % 360) - 180;
}

function renderUserHeading() {
  headingAnimationFrame = undefined;
  if (!userLocation || !Number.isFinite(deviceHeading)) return;
  // Compass readings are inherently noisy. Move partway along the shortest
  // arc per frame rather than snapping to every sensor update.
  displayedHeading = displayedHeading === undefined
    ? deviceHeading
    : normalizeHeading(displayedHeading + headingDifference(displayedHeading, deviceHeading) * 0.14);
  headingMarker
    .setLngLat(userLocation)
    .setRotation(displayedHeading - map.getBearing())
    .addTo(map);
  if (Math.abs(headingDifference(displayedHeading, deviceHeading)) > 0.35) {
    headingAnimationFrame = requestAnimationFrame(renderUserHeading);
  }
}

function updateUserHeading() {
  if (!headingAnimationFrame) headingAnimationFrame = requestAnimationFrame(renderUserHeading);
}

geolocateControl.on('geolocate', position => {
  userLocation = [position.coords.longitude, position.coords.latitude];
  // GPS heading is useful while moving when a compass is unavailable.
  const gpsHeading = normalizeHeading(position.coords.heading);
  if (!hasCompassHeading && gpsHeading !== null) deviceHeading = gpsHeading;
  updateUserHeading();
});

function deviceCompassHeading(event) {
  // iOS provides a magnetic-north compass value directly. Other browsers
  // expose alpha as a clockwise device rotation; offset the Android cone
  // counterclockwise by 90 degrees from the unadjusted heading.
  if (Number.isFinite(event.webkitCompassHeading)) return event.webkitCompassHeading;
  if (!Number.isFinite(event.alpha)) return null;
  const screenAngle = screen.orientation?.angle ?? window.orientation ?? 0;
  return normalizeHeading(360 - event.alpha + screenAngle - 90);
}

function startDeviceHeading() {
  if (startDeviceHeading.started || typeof window.DeviceOrientationEvent === 'undefined') return;
  startDeviceHeading.started = true;
  // `deviceorientationabsolute` is not consistently emitted across browsers;
  // use the broadly supported stream only once to avoid duplicate readings.
  window.addEventListener('deviceorientation', onDeviceOrientation, true);
}

function onDeviceOrientation(event) {
  const heading = deviceCompassHeading(event);
  if (heading === null) return;
  hasCompassHeading = true;
  deviceHeading = heading;
  updateUserHeading();
}

// iOS requires this permission request to happen in the location-button tap.
const geolocateButton = geolocateControl._geolocateButton;
geolocateButton?.addEventListener('click', () => {
  const requestPermission = window.DeviceOrientationEvent?.requestPermission;
  if (typeof requestPermission === 'function') {
    requestPermission.call(window.DeviceOrientationEvent)
      .then(permission => { if (permission === 'granted') startDeviceHeading(); })
      .catch(() => {});
  } else {
    startDeviceHeading();
  }
});
const parcelAdjustmentControl = new ParcelAdjustmentControl(map);
const parcelAdjustmentMapControl = new ParcelAdjustmentMapControl(parcelAdjustmentControl, () => selectedApn);
const { coordinatePinControl, elevationPinControl, distanceMeasureControl, roadDistanceControl, polygonDrawControl, roadTrackerControl } = installMapControls(map, maplibregl, parcelAdjustmentMapControl);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}
function money(value) { return value ? `$${Number(value).toLocaleString()}` : ''; }
const listingData = createListingData(() => ({ saleData, enabledCategories, minimumAcreage, maximumAcreage, minimumPrice, maximumPrice, minimumPricePerAcre, maximumPricePerAcre, enabledPropertyTypes, minimumBeds, minimumBaths, listingKeywords, listedSince, listedBefore }));
const { categories, featureCenter, filteredMappedListings, filteredUnmappedListings, normalizeSearch, saleGeoJson, salePointGeoJson, unmappedGeoJson } = listingData;

let visibleMappedListings = [];
function clearSelectedParcel() {
  septicPopup.remove();
  setSelectedApn('');
  document.querySelector('#details').innerHTML = '<h3>No parcel selected</h3>';
}
const utilityEvidence = createUtilities({ map, Popup: maplibregl.Popup, dataUrl: assetUrl('data/utility-evidence.geojson'), parcelsQueryUrl: PARCELS_QUERY_URL });
const pesticideUse = createPesticideUse({ map, Popup: maplibregl.Popup, dataUrl: assetUrl('data/pesticide-use.json') });
const parcelDetails = createParcelDetails({
  detailsElement: document.querySelector('#details'),
  updateParcelUtilities: utilityEvidence.updateParcel,
  directionsOrigin: DIRECTIONS_ORIGIN,
  featureCenter,
  getApnIndex: () => apnIndex,
  getSaleData: () => saleData,
  municipalZoningUrl: assetUrl('data/raw/municipal_zoning.geojson'),
  map,
  wildfirePerimetersQueryUrl: WILDFIRE_PERIMETERS_QUERY_URL,
  recentWildfirePerimetersQueryUrl: RECENT_WILDFIRE_PERIMETERS_QUERY_URL,
  parcelsQueryUrl: PARCELS_QUERY_URL,
  addressPointsQueryUrl: ADDRESS_POINTS_QUERY_URL,
  onParcelQuest: apn => { selectedResearchApn = apn; document.querySelector('#parcelquest-warning').showModal(); },
  onClose: clearSelectedParcel
});
const { recordCard, showParcelDetails } = parcelDetails;

function updateSelectedParcelUrl(apn) { updateUrlParameter(PARCEL_URL_PARAM, apn); }
buildSoilLegend(document);
let selectedLegendLocation = null;
let clickedSoil = null;
let selectedLandCoverClass = null;
let vegetationLegendRequest = 0;
async function refreshSelectedVegetation() {
  const requestId = ++vegetationLegendRequest;
  highlightVegetationLegend(document, null);
  if (!selectedApn || !selectedLegendLocation || !map.getLayer('vegetation') || map.getLayoutProperty('vegetation', 'visibility') !== 'visible') return;
  try {
    const lng = selectedLegendLocation.lng ?? selectedLegendLocation[0];
    const lat = selectedLegendLocation.lat ?? selectedLegendLocation[1];
    const community = await identifyVegetation({ lng, lat });
    if (requestId !== vegetationLegendRequest || map.getLayoutProperty('vegetation', 'visibility') !== 'visible') return;
    await ensureVegetationLegend();
    if (requestId === vegetationLegendRequest) highlightVegetationLegend(document, community.code);
  } catch { /* Keep parcel selection functional if the image service is down. */ }
}
let landCoverLegendRequest = 0;
async function refreshSelectedLandCover() {
  const requestId = ++landCoverLegendRequest;
  selectedLandCoverClass = null;
  if (!selectedApn || !selectedLegendLocation || !map.getLayer('land-cover') || map.getLayoutProperty('land-cover', 'visibility') !== 'visible') {
    refreshLegendHighlights();
    return;
  }
  try {
    const lng = selectedLegendLocation.lng ?? selectedLegendLocation[0];
    const lat = selectedLegendLocation.lat ?? selectedLegendLocation[1];
    const cover = await identifyLandCover({ lng, lat });
    if (requestId !== landCoverLegendRequest) return;
    selectedLandCoverClass = landCoverLegendClass(cover);
  } catch { /* A failed identify must not prevent selecting the parcel. */ }
  if (requestId === landCoverLegendRequest) refreshLegendHighlights();
}
function refreshLegendHighlights() {
  const listing = selectedApn && visibleMappedListings.find(feature => feature.properties.APN === selectedApn);
  const listingCategories = listing ? categories(listing) : [];
  let features = [];
  if (selectedApn && selectedLegendLocation && layersInitialized && map.isStyleLoaded()) {
    const layers = LEGEND_QUERY_LAYERS.filter(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
    if (layers.length) features = queryLegendFeatures(map, selectedLegendLocation, layers.filter(id => id !== 'waterways' && id !== 'springs'));
    const waterLayers = layers.filter(id => id === 'waterways' || id === 'springs');
    if (waterLayers.length) {
      const parcelLayers = ['parcel-fill', 'sale-fill'].filter(id => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
      const bbox = apnIndex[selectedApn]?.bbox;
      const parcelQuery = bbox ? [map.project([bbox[0], bbox[3]]), map.project([bbox[2], bbox[1]])] : map.project(selectedLegendLocation);
      const parcels = parcelLayers.length ? map.queryRenderedFeatures(parcelQuery, { layers: parcelLayers })
        .filter(feature => feature.properties?.APN === selectedApn) : [];
      features.push(...(parcels.length
        ? queryParcelWaterFeatures(map, parcels, waterLayers)
        : queryLegendFeatures(map, selectedLegendLocation, waterLayers)));
    }
  }
  const matches = legendMatches(features, listingCategories);
  const soilFeature = clickedSoil || (selectedApn && features.find(feature => feature.layer.id === 'soils')?.properties);
  if (soilFeature && map.getLayer('soils') && map.getLayoutProperty('soils', 'visibility') === 'visible') {
    matches.set('soils', new Set([soilFeature.texture_group || 'Not rated']));
    updateSoilLegendValues(document, soilFeature);
  } else updateSoilLegendValues(document, null);
  if (selectedApn && selectedLandCoverClass && map.getLayer('land-cover') && map.getLayoutProperty('land-cover', 'visibility') === 'visible') matches.set('land-cover', new Set([selectedLandCoverClass]));
  updateLegendHighlights(document, matches);
}
function setSelectedApn(apn, { updateUrl = true, location = null } = {}) {
  const nextApn = apn || '';
  if (!location) clickedSoil = null;
  const previousApn = selectedApn;
  selectedLegendLocation = nextApn ? location || (nextApn === selectedApn ? selectedLegendLocation : null) : null;
  if (selectedApn && map.getSource('parcels')) {
    map.removeFeatureState({ source: 'parcels', sourceLayer: 'parcels', id: selectedApn }, 'selected');
  }
  selectedApn = nextApn;
  if (nextApn !== previousApn) parcelAdjustmentControl.deactivate();
  parcelAdjustmentMapControl.update();
  if (selectedApn && map.getSource('parcels')) {
    map.setFeatureState({ source: 'parcels', sourceLayer: 'parcels', id: selectedApn }, { selected: true });
  }
  if (updateUrl) {
    initialParcelRestored = true; // A user selection or reset supersedes a pending deep link.
    updateSelectedParcelUrl(selectedApn);
  }
  refreshSelectedLandCover();
  void refreshSelectedVegetation();
  refreshLegendHighlights();
}
function selectParcel(properties, saleFeature, location) {
  if (!properties?.APN) return;
  setSelectedApn(properties.APN, { location });
  showParcelDetails(properties, saleFeature);
}
let initialParcelRestored = false;
let listingLoadSettled = false;
function restoreInitialSelectedParcel() {
  if (!listingLoadSettled || initialParcelRestored || !initialSelectedApn || !map.getSource('parcels')) return;
  const item = apnIndex[initialSelectedApn];
  if (!item) return;
  initialParcelRestored = true;
  setSelectedApn(initialSelectedApn, { updateUrl: false, location: item.bbox && [(item.bbox[0] + item.bbox[2]) / 2, (item.bbox[1] + item.bbox[3]) / 2] });
  showParcelDetails({ APN: initialSelectedApn, Acres: item.acres });
}
function updateSales() {
  const shown = filteredMappedListings();
  const unmapped = filteredUnmappedListings();
  visibleMappedListings = shown;
  map.getSource('sales')?.setData(saleGeoJson(shown));
  map.getSource('sale-points')?.setData(salePointGeoJson(shown));
  map.getSource('unmapped')?.setData(unmappedGeoJson(unmapped));
  refreshLegendHighlights();
  document.querySelector('#visible-count').textContent = shown.length + unmapped.length;
  document.querySelector('#private-count').textContent = shown.filter(f => [...categories(f)].some(c => c.startsWith('private-'))).length + unmapped.filter(r => r.category.startsWith('private-')).length;
  document.querySelector('#public-count').textContent = shown.filter(f => [...categories(f)].some(c => c.startsWith('public-'))).length + unmapped.filter(r => r.category.startsWith('public-')).length;
}
function addPmtilesSource(id) {
  const url = new URL(`data/generated/${id}.pmtiles`, window.location.href);
  url.searchParams.set('v', new URL(import.meta.url).pathname.split('/').pop());
  if (id === 'parcels') url.searchParams.set('parcel-revision', __PARCEL_BOUNDARIES_REVISION__);
  if (id === 'public_land') url.searchParams.set('public-land-revision', __PUBLIC_LAND_REVISION__);
  if (id === 'wildfire_perimeters') url.searchParams.set('wildfire-revision', 'dated-2018');
  if (id === 'recent_wildfire_perimeters') url.searchParams.set('wildfire-revision', '2019-2025');
  const attributions = {
    flood: '<a href="https://www.fema.gov/flood-maps/national-flood-hazard-layer" target="_blank">FEMA NFHL</a>',
    soils: '<a href="https://sdmdataaccess.nrcs.usda.gov/" target="_blank">USDA NRCS SSURGO</a>',
    farmland: '<a href="https://www.conservation.ca.gov/dlrp/fmmp" target="_blank">California DOC Farmland Mapping and Monitoring Program</a>',
    rcra_sites: '<a href="https://rcrapublic.epa.gov/rcrainfoweb/action/main-menu/view" target="_blank">EPA RCRAInfo hazardous waste handlers</a>',
    fire_hazard: '<a href="https://osfm.fire.ca.gov/what-we-do/community-wildfire-preparedness-and-mitigation/fire-hazard-severity-zones" target="_blank">CAL FIRE FHSZ</a>',
    wildfire_perimeters: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County historic wildfire perimeters</a>',
    railroads: '<a href="https://doi.org/10.21949/1528950" target="_blank">USDOT/FRA North American Rail Network</a>',
    transmission_lines: '<a href="https://www.arcgis.com/home/item.html?id=260b4513acdb4a3a8e4d64e69fc84fee" target="_blank" rel="noopener noreferrer">California Energy Commission transmission lines</a>',
    ifr_routes: '<a href="https://www.arcgis.com/home/item.html?id=acf64966af5f48a1a40fdbcb31238ba7" target="_blank" rel="noopener noreferrer">FAA Aeronautical Information Services ATS routes</a>',
    dams: '<a href="https://nid.sec.usace.army.mil/" target="_blank" rel="noopener noreferrer">USACE National Inventory of Dams</a>',
    bridges: '<a href="https://www.bts.gov/national-transportation-atlas-database" target="_blank" rel="noopener noreferrer">FHWA/BTS National Bridge Inventory</a>',
    power_plants: '<a href="https://www.arcgis.com/home/item.html?id=b3e56d5c29004564830b452356623a86" target="_blank" rel="noopener noreferrer">California Energy Commission power plants</a>',
    landslides: '<a href="https://www.sciencebase.gov/catalog/item/671eef1fd34ed0f827ea9f12" target="_blank" rel="noopener noreferrer">USGS U.S. Landslide Inventory</a>',
    landslide_footprints: '<a href="https://www.sciencebase.gov/catalog/item/671eef1fd34ed0f827ea9f12" target="_blank" rel="noopener noreferrer">USGS U.S. Landslide Inventory polygons</a>',
    forest_roads: '<a href="https://data.fs.usda.gov/geodata/edw/datasets.php?xmlKeyword=Motor+vehicle+Use+Map" target="_blank">USFS Motor Vehicle Use Map</a>',
    waterways: '<a href="https://www.usgs.gov/national-hydrography/national-hydrography-dataset" target="_blank">USGS National Hydrography Dataset</a>',
    springs: '<a href="https://www.usgs.gov/national-hydrography/national-hydrography-dataset" target="_blank">USGS National Hydrography Dataset</a>',
    geology: '<a href="https://mrdata.usgs.gov/geology/state/" target="_blank">USGS State Geologic Map Compilation</a>',
    huc12: '<a href="https://www.usgs.gov/national-hydrography/watershed-boundary-dataset" target="_blank">USGS Watershed Boundary Dataset</a>',
    wetlands: '<a href="https://www.fws.gov/program/national-wetlands-inventory" target="_blank">USFWS National Wetlands Inventory</a>',
    critical_habitat_final: '<a href="https://ecos.fws.gov/ecp/report/table/critical-habitat.html" target="_blank">USFWS Critical Habitat</a>',
    critical_habitat_proposed: '<a href="https://ecos.fws.gov/ecp/report/table/critical-habitat.html" target="_blank">USFWS Critical Habitat</a>',
    cell_att: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County GIS</a>',
    cell_tmobile: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County GIS</a>',
    cell_verizon: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County GIS</a>',
    pct: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County GIS</a>',
    pct_markers: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County GIS</a>',
    groundwater_basins: '<a href="https://data.cnra.ca.gov/dataset/i08-b118-ca-groundwaterbasins" target="_blank">CA DWR Bulletin 118 groundwater basins</a>',
    groundwater_wells: '<a href="https://data.cnra.ca.gov/dataset/well-completion-reports" target="_blank">CA DWR Well Completion Reports</a>',
    incorporated_places: '<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html" target="_blank">U.S. Census Bureau TIGER/Line incorporated places</a>',
    zoning: '<a href="https://open-data-siskiyou.hub.arcgis.com/" target="_blank">Siskiyou County GIS</a> · <a href="https://github.com/OtheringBelonging/CAZoning/tree/main/Data/Siskiyou" target="_blank">municipal zoning-map compilation</a>',
    municipal_zoning: '<a href="https://github.com/OtheringBelonging/CAZoning/tree/main/Data/Siskiyou" target="_blank">Municipal zoning-map compilation</a>'
  };
  map.addSource(id, { type: 'vector', url: `pmtiles://${url.href}`, attribution: attributions[id], ...(id === 'parcels' ? { promoteId: 'APN' } : {}) });
}
const MAP_LAYER_STORAGE_KEY = 'shasta-land-atlas.map-layer-visibility.v1';
const LISTING_TYPE_STORAGE_KEY = 'shasta-land-atlas.listing-type-visibility.v1';
const LISTING_FILTER_STORAGE_KEY = 'shasta-land-atlas.listing-filter-state.v1';
const webcamViewer = createWebcamViewer({ map, Popup: maplibregl.Popup });
const groundwaterViewer = createGroundwaterViewer({ details: document.querySelector('#details'), historyUrl: assetUrl('data/groundwater-monitoring-history.json') });
map.on('remove', () => webcamViewer.close());
const mapLayerInputs = [...document.querySelectorAll('[data-map-layer]')];
const listingTypeInputs = [...document.querySelectorAll('.filter')];
const defaultMapLayerVisibility = Object.fromEntries(mapLayerInputs.map(input => [input.dataset.mapLayer, input.defaultChecked]));
const defaultListingTypeVisibility = Object.fromEntries(listingTypeInputs.map(input => [input.value, input.defaultChecked]));
function loadMapLayerVisibility() {
  try {
    const saved = JSON.parse(localStorage.getItem(MAP_LAYER_STORAGE_KEY));
    if (!saved || typeof saved !== 'object') return;
    for (const input of mapLayerInputs) {
      const id = input.dataset.mapLayer;
      if (typeof saved[id] === 'boolean') input.checked = saved[id];
      else if ((id === 'lake-mountain-names' || id === 'town-names') && typeof saved['place-names'] === 'boolean') input.checked = saved['place-names'];
    }
  } catch { /* Use markup defaults when storage is unavailable or malformed. */ }
}
function saveMapLayerVisibility() {
  try { localStorage.setItem(MAP_LAYER_STORAGE_KEY, JSON.stringify(Object.fromEntries(mapLayerInputs.map(input => [input.dataset.mapLayer, input.checked])))); } catch { /* Storage may be disabled. */ }
}
function loadListingTypeVisibility() {
  try {
    const saved = JSON.parse(localStorage.getItem(LISTING_TYPE_STORAGE_KEY));
    if (saved && typeof saved === 'object') {
      for (const input of listingTypeInputs) if (typeof saved[input.value] === 'boolean') input.checked = saved[input.value];
    }
  } catch { /* Use markup defaults when storage is unavailable or malformed. */ }
  enabledCategories = new Set(listingTypeInputs.filter(input => input.checked).map(input => input.value));
}
function saveListingTypeVisibility() {
  try { localStorage.setItem(LISTING_TYPE_STORAGE_KEY, JSON.stringify(Object.fromEntries(listingTypeInputs.map(input => [input.value, input.checked])))); } catch { /* Storage may be disabled. */ }
}
function loadListingFilterState() {
  try {
    const saved = JSON.parse(localStorage.getItem(LISTING_FILTER_STORAGE_KEY));
    if (!saved || typeof saved !== 'object') return;
    for (const input of document.querySelectorAll('.acreage-filter input, .date-filter input, .price-filter input, .property-filter input, .details-filter input, .details-filter select')) {
      const value = saved[input.id || input.value];
      if (input.type === 'checkbox') { if (typeof value === 'boolean') input.checked = value; }
      else if (typeof value === 'string') input.value = value;
    }
  } catch { /* Use markup defaults when storage is unavailable or malformed. */ }
}
function saveListingFilterState() {
  try {
    const inputs = [...document.querySelectorAll('.acreage-filter input, .date-filter input, .price-filter input, .property-filter input, .details-filter input, .details-filter select')];
    const values = Object.fromEntries(inputs.map(input => [input.id || input.value, input.type === 'checkbox' ? input.checked : input.value]));
    localStorage.setItem(LISTING_FILTER_STORAGE_KEY, JSON.stringify(values));
  } catch { /* Storage may be disabled. */ }
}
function applyMapLayerVisibility() {
  for (const input of mapLayerInputs) toggleLayer(input.dataset.mapLayer, input.checked);
}
loadMapLayerVisibility();
loadListingTypeVisibility();

let vegetationLegendLoaded = false;
async function ensureVegetationLegend() {
  if (vegetationLegendLoaded) return;
  try {
    buildVegetationLegend(document, await loadVegetationLegend());
    vegetationLegendLoaded = true;
  } catch {
    document.querySelector('.vegetation-legend-status').textContent = 'LANDFIRE legend unavailable. Turn this layer off and on to retry.';
  }
}
const septicPopup = new maplibregl.Popup({ closeOnClick: false, focusAfterOpen: false, maxWidth: '300px', offset: 12 });
function toggleLayer(id, visibleValue) {
  if (id === SEPTIC_LAYER_ID && !visibleValue) septicPopup.remove();
  const groupedLayers = {
    'topographic-contours': ['topographic-contours', 'topographic-contour-labels'],
    'usgs-3dep-slope': ['usgs-3dep-slope'],
    roads: ['roads', 'road-labels', 'forest-roads', 'forest-road-labels'],
    railroads: ['railroad-casing', 'railroads', 'railroad-ties', 'railroad-labels'],
    'transmission-lines': ['transmission-lines-casing', 'transmission-lines'],
    'ifr-routes': ['ifr-routes-low', 'ifr-routes-high'],
    dams: ['dams'],
    bridges: ['bridges'],
    'power-plants': ['power-plants'],
    landslides: ['landslide-footprints-fill', 'landslide-footprints-lines', 'landslide-footprints-locators', 'landslides'],
    waterways: ['waterways-casing', 'waterways', 'waterway-labels', 'springs'],
    'lake-mountain-names': ['waterbodies', 'waterbody-labels', 'summits'],
    'town-names': ['towns'],
    'incorporated-places': ['incorporated-places-red', 'incorporated-places-white-dashes'],
    huc12: ['huc12-fill', 'huc12-lines', 'huc12-labels'],
    wetlands: ['wetlands'],
    'critical-habitat': ['critical-habitat-final', 'critical-habitat-proposed'],
    farmland: ['farmland'],
    [PESTICIDE_LAYER_ID]: [PESTICIDE_LAYER_ID, `${PESTICIDE_LAYER_ID}-outline`],
    'rcra-sites': ['rcra-sites'],
    'cell-coverage': ['cell-att', 'cell-tmobile', 'cell-verizon'],
    pct: ['pct-casing', 'pct', 'pct-markers'],
    'groundwater-basins': ['groundwater-basins-fill', 'groundwater-basins-lines', 'groundwater-basins-labels'],
    'wildfire-perimeters': ['wildfire-perimeters-fill', 'wildfire-perimeters-lines', 'recent-wildfire-perimeters-fill', 'recent-wildfire-perimeters-lines'],
    zoning: ['zoning-fill', 'zoning-lines', 'municipal-zoning-fill', 'municipal-zoning-lines']
  };
  const layerIds = UTILITY_LAYER_GROUPS[id] || groupedLayers[id] || [id];
  if (UTILITY_LAYER_GROUPS[id]) utilityEvidence.showLayer(visibleValue);
  if (id === PESTICIDE_LAYER_ID && map.getLayer(id)) pesticideUse.show(visibleValue);
  if (id === 'webcams' && !visibleValue) webcamViewer.close();
  if (id === 'soils' && !visibleValue) clickedSoil = null;
  for (const layerId of layerIds) if (map.getLayer(layerId)) map.setLayoutProperty(layerId, 'visibility', visibleValue ? 'visible' : 'none');
  document.querySelector(`[data-layer-key="${id}"]`)?.classList.toggle('visible', visibleValue);
  if (id === 'vegetation' && visibleValue) void ensureVegetationLegend();
  refreshLegendHighlights();
}
function updateTerrainUrl(enabled) { updateUrlParameter(TERRAIN_URL_PARAM, enabled ? '1' : ''); }
function applyTerrain(enabled, { updateUrl = true, animate = true } = {}) {
  terrainEnabled = enabled;
  map.setTerrain(enabled ? { source: 'terrain', exaggeration: 1.5 } : null);
  if (map.getLayer('terrain-relief')) map.setLayoutProperty('terrain-relief', 'visibility', enabled ? 'visible' : 'none');
  if (animate) map.easeTo({ pitch: enabled ? 60 : 0, bearing: enabled ? -12 : 0, duration: 700 });
  if (updateUrl) updateTerrainUrl(enabled);
  const button = document.querySelector('#terrain-toggle');
  button.classList.toggle('active', enabled);
  button.setAttribute('aria-pressed', String(enabled));
  const label = enabled ? 'Disable 3D terrain' : 'Enable 3D terrain';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.querySelector('span').textContent = '3D';
}
function toggleTerrain(force) {
  const enabled = force ?? !terrainEnabled;
  applyTerrain(enabled);
}

// Near 90°, the camera can cross steep terrain while zooming or panning. Once
// an interaction settles, ease back to a useful above-ground viewing angle.
let recoveringTerrainCamera = false;
map.on('moveend', () => {
  if (!terrainEnabled || recoveringTerrainCamera || map.getPitch() <= MAX_SAFE_TERRAIN_PITCH) return;
  recoveringTerrainCamera = true;
  map.easeTo({ pitch: TERRAIN_RECOVERY_PITCH, duration: 350 });
  map.once('moveend', () => { recoveringTerrainCamera = false; });
});

initializeMobileSheet();

let layersInitialized = false;
function initializeMapLayers() {
  if (layersInitialized || !map.getStyle()) return;
  layersInitialized = true;
  try {
    installMapSourcesAndLayers({ map, addPmtilesSource, COLORS, ZONING_FILL_COLOR, contourDemSource, municipalZoningUrl: assetUrl('data/raw/municipal_zoning.geojson') });
  utilityEvidence.install();
  pesticideUse.install();
  let landCoverClickSerial = 0;
  map.on('click', async event => {
    const clickSerial = ++landCoverClickSerial;
    ++vegetationLegendRequest;
    if (polygonDrawControl.consumeMapClickSuppression() || roadDistanceControl.consumeMapClickSuppression()) return;
    clickedSoil = null;
    if (map.queryRenderedFeatures(event.point, { layers: ['polygon-drawings-labels'] }).length) return;
    if (distanceMeasureControl.isActive() || roadDistanceControl.isActive() || coordinatePinControl.isActive() || elevationPinControl.isActive() || polygonDrawControl.isActive() || roadTrackerControl.isActive()) return;
    const radius = 9;
    const markerHits = map.queryRenderedFeatures([
      [event.point.x - radius, event.point.y - radius],
      [event.point.x + radius, event.point.y + radius]
    ], { layers: ['webcams', 'surveillance', 'fatal-traffic-crashes', 'springs', 'dams', 'power-plants', 'bridges', 'landslides', 'landslide-footprints-locators', 'groundwater-wells', 'groundwater-monitoring', 'rcra-sites', 'unmapped-markers', 'sale-markers'] });
    const lineHits = map.queryRenderedFeatures([
      [event.point.x - 5, event.point.y - 5],
      [event.point.x + 5, event.point.y + 5]
    ], { layers: ['transmission-lines', 'ifr-routes-low', 'ifr-routes-high'] });
    const polygonHits = map.queryRenderedFeatures(event.point, { layers: ['sale-fill', 'parcel-fill', 'soils', 'landslide-footprints-fill', 'geology', 'critical-habitat-final', 'critical-habitat-proposed', 'recent-wildfire-perimeters-fill', 'wildfire-perimeters-fill'] });
    const habitatHits = polygonHits.filter(hit => hit.layer.id === 'critical-habitat-final' || hit.layer.id === 'critical-habitat-proposed');
    const parcelHit = polygonHits.find(hit => hit.layer.id === 'sale-fill') || polygonHits.find(hit => hit.layer.id === 'parcel-fill');
    const inspectOverlay = event.originalEvent?.altKey;
    const utilityHit = utilityEvidence.inspect(event, inspectOverlay || !parcelHit, !markerHits.length || inspectOverlay);
    const pesticideHit = pesticideUse.inspect(event, !utilityHit && !markerHits.length && !lineHits.length);
    if (pesticideHit && (inspectOverlay || !parcelHit)) {
      septicPopup.remove();
      return;
    }
    const septicHit = !pesticideHit && !utilityHit && !markerHits.length && !lineHits.length && map.getLayoutProperty(SEPTIC_LAYER_ID, 'visibility') === 'visible'
      ? map.queryRenderedFeatures(event.point, { layers: [SEPTIC_LAYER_ID] })[0] : null;
    if (septicHit) septicPopup.setLngLat(event.lngLat).setHTML(septicPopupHtml(septicHit.properties)).addTo(map);
    else septicPopup.remove();
    if (utilityHit && (inspectOverlay || !parcelHit)) return;
    const overlayHit = habitatHits[0] || polygonHits.find(hit => hit !== parcelHit && hit.layer.id !== 'parcel-fill' && hit.layer.id !== 'sale-fill' && (inspectOverlay || hit.layer.id !== 'soils'));
    const soilHit = polygonHits.find(hit => hit.layer.id === 'soils');
    // Preserve parcel selection on normal taps; also inspect soil at the tap.
    // Listings, markers, and transmission lines keep their existing priority.
    if (soilHit && map.getLayoutProperty('soils', 'visibility') === 'visible' && !markerHits.length && !lineHits.length) {
      clickedSoil = soilHit.properties;
    }
    refreshLegendHighlights();
    const stationHit = markerHits.find(hit => hit.layer.id === 'groundwater-monitoring');
    const reportHit = markerHits.find(hit => hit.layer.id === 'groundwater-wells');
    const firstMarker = markerHits[0];
    const wellHit = firstMarker && ['groundwater-monitoring', 'groundwater-wells'].includes(firstMarker.layer.id)
      ? (inspectOverlay ? reportHit || stationHit : stationHit || reportHit) : firstMarker;
    const feature = markerHits.find(hit => hit.layer.id === 'webcams') || wellHit || (inspectOverlay ? lineHits[0] || overlayHit || parcelHit : polygonHits.find(hit => hit.layer.id === 'sale-fill') || lineHits[0] || parcelHit || overlayHit || soilHit);
    if ((inspectOverlay || !parcelHit) && (feature?.layer.id === 'parcel-fill' || !feature) && map.getLayoutProperty('vegetation', 'visibility') === 'visible' && !markerHits.length && !lineHits.length && !habitatHits.length && !polygonHits.some(hit => hit.layer.id === 'sale-fill' || hit.layer.id === 'landslide-footprints-fill')) {
      const details = document.querySelector('#details');
      details.innerHTML = '<h3>Mapped vegetation community</h3><p class="meta">Checking LANDFIRE class…</p>';
      try {
        const community = await identifyVegetation(event.lngLat);
        if (clickSerial !== landCoverClickSerial || map.getLayoutProperty('vegetation', 'visibility') !== 'visible') return;
        await ensureVegetationLegend();
        if (clickSerial !== landCoverClickSerial || map.getLayoutProperty('vegetation', 'visibility') !== 'visible') return;
        highlightVegetationLegend(document, community.code);
        details.innerHTML = `<h3>Mapped vegetation community</h3><p class="meta">USGS/USFS LANDFIRE ${VEGETATION_YEAR} EVT · 30 m pixels</p><p><strong>${escapeHtml(community.name)}</strong>${community.physiognomy ? `<br>${escapeHtml(community.physiognomy)}` : ''}${community.lifeform ? ` · ${escapeHtml(community.lifeform)}` : ''}</p><p class="source-note">Modeled ecological system, not a species inventory or a survey of this location. LANDFIRE does not recommend interpreting individual pixels or small groups of pixels as site-level evidence; verify locally.</p>`;
      } catch {
        if (clickSerial === landCoverClickSerial) details.innerHTML = '<h3>Mapped vegetation community</h3><p class="source-note">LANDFIRE is unavailable; try again later.</p>';
      }
      return;
    }
    if ((inspectOverlay || !parcelHit) && map.getLayoutProperty('land-cover', 'visibility') === 'visible' && !markerHits.length && !lineHits.length && !habitatHits.length && !polygonHits.some(hit => hit.layer.id === 'sale-fill' || hit.layer.id === 'landslide-footprints-fill')) {
      const details = document.querySelector('#details');
      details.innerHTML = `<h3>Vegetation &amp; land cover</h3><p class="meta">Checking 2024 map class…</p>`;
      try {
        const cover = await identifyLandCover(event.lngLat);
        if (clickSerial !== landCoverClickSerial || map.getLayoutProperty('land-cover', 'visibility') !== 'visible') return;
        details.innerHTML = `<h3>Vegetation &amp; land cover</h3><p class="meta">Annual NLCD ${LAND_COVER_YEAR} · approximately 30 m resolution</p><p><strong>${cover || 'No mapped class at this point'}</strong></p><p class="source-note">Broad mapped land cover, not a site survey or evidence that particular plants or animals live here. Small streamside habitats may not appear. Compare with waterways and wetlands; verify on the ground.</p>`;
      } catch {
        if (clickSerial === landCoverClickSerial) details.innerHTML = '<h3>Vegetation &amp; land cover</h3><p class="source-note">The land-cover service is unavailable. Try again later or turn off this layer to inspect parcels.</p>';
      }
      return;
    }
    if (!feature) return;
    const props = feature.properties || {};
    if (feature.layer.id === 'ifr-routes-low' || feature.layer.id === 'ifr-routes-high') {
      const value = value => value === null || value === undefined || String(value).trim() === '' ? 'Not reported' : escapeHtml(value);
      const minimum = Number(props.MEA_E_VAL);
      const minText = Number.isFinite(minimum) && minimum > 0 && minimum < 999999 ? `${minimum.toLocaleString()} ${value(props.MEA_E_UOM || 'ft')}` : 'Not reported';
      document.querySelector('#details').innerHTML = `<h3>FAA charted IFR route</h3><p class="meta">${feature.layer.id === 'ifr-routes-low' ? 'Lower-altitude' : 'Upper-altitude'} ATS route · ${value(props.IDENT)}</p><p>Navigation: ${props.TYPE_CODE === 'RNAV' ? 'Area navigation (RNAV)' : props.TYPE_CODE === 'CONV' ? 'Conventional' : value(props.TYPE_CODE)}<br>Published minimum enroute altitude (eastbound): ${minText}</p><p class="source-note">Charted route, not a record of actual flights, traffic frequency, noise, or altitude above this location. Published route altitudes are navigation constraints, not observed aircraft heights. Not for navigation; consult current FAA charts.</p>`;
      return;
    }
    if (feature.layer.id === 'soils') {
      clickedSoil = props;
      refreshLegendHighlights();
      const value = item => item === null || item === undefined || String(item).trim() === '' ? 'Not reported' : escapeHtml(item);
      const percent = item => typeof item === 'number' && Number.isFinite(item) ? `${value(item)}%` : 'Not reported';
      const depth = props.surface_texture && props.texture_top_cm !== '' && props.texture_bottom_cm !== '' ? ` (${value(props.texture_top_cm)}–${value(props.texture_bottom_cm)} cm)` : '';
      document.querySelector('#details').innerHTML = `<h3>Mapped soil component</h3><p class="meta">USDA NRCS SSURGO · map unit ${value(props.mukey)}</p><p><strong>${value(props.dominant_series)}</strong> · estimated dominant component ${value(props.dominant_percent)}%<br>Shallowest classified horizon: ${value(props.surface_texture)}${depth}<br>Sand: ${percent(props.sand_pct)} · Silt: ${percent(props.silt_pct)} · Clay: ${percent(props.clay_pct)}<br>Soil classification: ${value(props.soil_taxonomy)}<br>Map unit: ${value(props.muname)}<br>Drainage: ${value(props.drclassdcd)}</p><p class="source-note">A map unit can contain multiple soils. The dominant component and its representative horizon are not a sample from this point or a parcel-level soil test; verify in the field.</p>`;
      return;
    }
    if (feature.layer.id === 'webcams') {
      webcamViewer.open(feature);
      return;
    }
    if (feature.layer.id === 'surveillance') {
      const value = item => item === null || item === undefined || String(item).trim() === '' ? 'Not reported' : escapeHtml(item);
      const type = { ALPR: 'License-plate reader (ALPR)', camera: 'Surveillance camera', gunshot_detector: 'Gunshot detector' }[props['surveillance:type']] || value(props['surveillance:type'] || 'Surveillance equipment');
      const link = /^\d+$/.test(String(props.id)) ? `<p><a href="https://www.openstreetmap.org/node/${props.id}" target="_blank" rel="noopener noreferrer">View original OpenStreetMap record ↗</a></p>` : '';
      document.querySelector('#details').innerHTML = `<h3>Community-mapped surveillance</h3><p class="meta">© OpenStreetMap contributors · ODbL</p><p><strong>${type}</strong><br>Manufacturer: ${value(props.manufacturer)}<br>Operator: ${value(props.operator)}<br>Mapped zone: ${value(props['surveillance:zone'])}</p>${link}<p class="source-note">Community-mapped equipment, not a verified or complete inventory. Its type, position, or operating status may be wrong or outdated.</p>`;
      return;
    }
    if (feature.layer.id === 'fatal-traffic-crashes') {
      const props = feature.properties;
      const road = [props.road, props.crossRoad].filter(part => part && String(part).trim()).map(escapeHtml).join(' / ') || 'Road not reported';
      const date = `${Number(props.month)}/${Number(props.day)}/${Number(props.year)}`;
      document.querySelector('#details').innerHTML = `<h3>Fatal traffic crash</h3><p class="meta">NHTSA FARS · ${escapeHtml(props.release)} release · Case ${escapeHtml(props.case)}</p><p><strong>${road}</strong><br>Crash date: ${date}</p><p class="source-note">Mapped crash location, not necessarily where anyone died. Coordinates may be approximate or revised. Past fatal crashes alone do not establish current road danger or the safety of a nearby parcel; other crashes are not shown.</p>`;
      return;
    }
    if (feature.layer.id === 'bridges') {
      const value = value => value === null || value === undefined || String(value).trim() === '' ? 'Not reported' : escapeHtml(value);
      const condition = { G: 'Good', F: 'Fair', P: 'Poor' }[String(props.BRIDGE_CONDITION || '')] || value(props.BRIDGE_CONDITION);
      document.querySelector('#details').innerHTML = `<h3>Bridge inventory</h3><p class="meta">FHWA National Bridge Inventory · ${value(props.STRUCTURE_NUMBER_008)}</p><p><strong>${value(props.FACILITY_CARRIED_007)}</strong><br>Crosses: ${value(props.FEATURES_DESC_006A)}<br>Recorded condition: ${condition}<br>Year built: ${value(props.YEAR_BUILT_027)}</p><p class="source-note">Inventory record, not a live closure, inspection report, access right, or passability determination. Verify current conditions and legal access locally.</p>`;
      return;
    }
    if (feature.layer.id === 'power-plants') {
      const value = value => value === null || value === undefined || String(value).trim() === '' ? 'Not reported' : escapeHtml(value);
      const energySource = { WAT: 'Hydroelectric', SOL: 'Solar', WND: 'Wind', NG: 'Natural gas', GAS: 'Natural gas', BIO: 'Biomass', GEO: 'Geothermal' }[String(props.PriEnergySource || '')] || value(props.PriEnergySource);
      const capacity = Number(props.Capacity_Latest);
      const capacityText = props.Capacity_Latest !== null && props.Capacity_Latest !== undefined && Number.isFinite(capacity) ? `${capacity.toLocaleString()} MW` : 'Not reported';
      document.querySelector('#details').innerHTML = `<h3>Electric power plant</h3><p class="meta">California Energy Commission · ${value(props.CECPlantID)} · ${Number(props.Retired_Plant) === 1 ? 'Marked retired' : 'Not marked retired'}</p><p><strong>${value(props.PlantName)}</strong><br>Primary source: ${energySource}<br>Reported capacity: ${capacityText}<br>Operator: ${value(props.OperatorCompanyID)}</p><p class="source-note">Facility inventory, not live generation, available grid capacity, or evidence of a parcel connection. Verify status with the utility and CEC.</p>`;
      return;
    }
    if (feature.layer.id === 'landslides' || feature.layer.id === 'landslide-footprints-fill' || feature.layer.id === 'landslide-footprints-locators') {
      const footprint = feature.layer.id !== 'landslides';
      const value = value => value === null || value === undefined || String(value).trim() === '' ? 'Not reported' : escapeHtml(value);
      const date = date => /^\d{4}\/\d{2}\/\d{2}/.test(String(date || '')) ? escapeHtml(String(date).slice(0, 10)) : '';
      const from = date(props.Date_Min), to = date(props.Date_Max);
      const dateRange = from && to && from !== to ? `${from} – ${to}` : from || to || 'Not reported';
      const inventoryLink = /^https:\/\//i.test(String(props.Inv_URL || '')) ? `<p><a href="${escapeHtml(props.Inv_URL)}" target="_blank" rel="noopener noreferrer">Original inventory ↗</a></p>` : '';
      document.querySelector('#details').innerHTML = `<h3>${footprint ? 'Mapped landslide footprint' : 'Recorded landslide point'}</h3><p class="meta">USGS inventory · ${value(props.USGS_ID)}</p><p><strong>${value(props.LS_Type)}</strong><br>Recorded date range: ${dateRange}<br>Compiled inventory: ${value(props.Inventory)}<br>Underlying source: ${value(props.Info_Sourc)}</p>${inventoryLink}<p class="source-note">${footprint ? 'Historical mapped footprint; boundaries and dates vary in accuracy across contributing inventories.' : 'Historical inventory point, not an exact landslide boundary.'} Neither is a parcel-level hazard assessment. Coverage is incomplete; absence of a record does not imply stable ground.</p>`;
      return;
    }
    if (feature.layer.id === 'dams') {
      const value = value => value === null || value === undefined || String(value).trim() === '' ? 'Not reported' : escapeHtml(value);
      const height = Number(props.DAM_HEIGHT);
      const heightText = props.DAM_HEIGHT !== null && props.DAM_HEIGHT !== undefined && Number.isFinite(height) && height > 0 ? `${value(height)} ft` : 'Not reported';
      document.querySelector('#details').innerHTML = `<h3>Inventory dam</h3><p class="meta">USACE National Inventory of Dams · ${value(props.NIDID)}</p><p><strong>${value(props.NAME)}</strong><br>County / state: ${value(props.COUNTYSTATE)}<br>Primary purpose: ${value(props.PRIMARY_PURPOSE)}<br>Reported height: ${heightText}<br>Hazard potential classification: ${value(props.HAZARD_POTENTIAL)}</p><p class="source-note">Inventory point, not an inundation zone or current safety assessment. Hazard potential describes possible downstream consequences of a failure, not the probability of failure. Locations and details may be incomplete or outdated; verify with the responsible authority.</p>`;
      return;
    }
    if (feature.layer.id === 'transmission-lines') {
      const value = value => value === null || value === undefined || String(value).trim() === '' ? 'Not reported' : escapeHtml(value);
      document.querySelector('#details').innerHTML = `<h3>Electric transmission line</h3><p class="meta">California Energy Commission · ${value(props.Status)}</p><p><strong>${value(props.Name)}</strong><br>Reported voltage: ${value(props.kV)} kV<br>Owner: ${value(props.Owner)}<br>Type: ${value(props.Type)}</p><p class="source-note">Mapped route for planning context only. Proximity does not establish electrical service, capacity, connection rights, or an easement. Verify with the utility.</p>`;
      return;
    }
    if (feature.layer.id === 'wildfire-perimeters-fill' || feature.layer.id === 'recent-wildfire-perimeters-fill') {
      const value = value => value === null || value === undefined || value === '' ? 'Not reported' : escapeHtml(value);
      const date = value => { const number = Number(value); return Number.isFinite(number) && number > 0 ? new Date(number).toLocaleDateString() : 'Not reported'; };
      const acres = props.GIS_ACRES || props.REPORT_AC;
      document.querySelector('#details').innerHTML = `<h3>Historic wildfire perimeter</h3><p class="meta">${value(props.YEAR_)} · ${value(props.AGENCY)}${props.UNIT_ID ? ` · Unit ${value(props.UNIT_ID)}` : ''}</p><p><strong>${value(props.FIRE_NAME || 'Unnamed fire')}</strong><br>Alarm date: ${date(props.ALARM_DATE)}<br>Containment date: ${date(props.CONT_DATE)}<br>Mapped area: ${acres ? `${Number(acres).toLocaleString(undefined, { maximumFractionDigits: 1 })} acres` : 'Not reported'}${props.REPORT_AC && props.GIS_ACRES ? `<br>Reported area: ${Number(props.REPORT_AC).toLocaleString()} acres` : ''}</p><p class="source-note">Siskiyou County mapped incident perimeter. It shows a fire footprint, not burn severity, current fuels, damage, evacuation status, or insurance availability.</p>`;
      return;
    }
    if (feature.layer.id === 'critical-habitat-final' || feature.layer.id === 'critical-habitat-proposed') {
      const entries = [...new Map(habitatHits.map(hit => {
        const props = hit.properties || {};
        const designation = hit.layer.id === 'critical-habitat-final' ? 'Final designation' : 'Proposed designation';
        const unit = [props.unitname || props.unit, props.subunitname || props.subunit].filter(Boolean).map(escapeHtml).join(' · ');
        const status = props.status || props.listing_status;
        const name = escapeHtml(props.comname || 'Unnamed species');
        const detail = `${designation}${status ? ` · ${escapeHtml(status)}` : ''}${unit ? ` · Unit: ${unit}` : ''}`;
        return [`${name}|${props.sciname || ''}|${detail}`, `<strong>${name}</strong>${props.sciname ? ` (<em>${escapeHtml(props.sciname)}</em>)` : ''}<br>${detail}`];
      })).values()];
      document.querySelector('#details').innerHTML = `<h3>USFWS critical habitat</h3><p class="meta">${entries.length} intersecting mapped ${entries.length === 1 ? 'designation' : 'designations'}</p><p>${entries.join('<br><br>')}</p><p class="source-note">USFWS screening data. This mapped designation does not determine species presence, project effects, permitting, consultation requirements, or legal obligations; verify with USFWS and the applicable Federal Register notice.</p>`;
      return;
    }
    if (feature.layer.id === 'geology') {
      const detail = value => value ? `<p>${escapeHtml(value)}</p>` : '';
      document.querySelector('#details').innerHTML = `<h3>Surface geology</h3><p class="meta">${escapeHtml(props.material_class || 'Mapped geologic unit')}</p><p><strong>${escapeHtml(props.unit_name || props.sgmc_label || props.orig_label || 'Not labeled')}</strong>${props.unit_age ? `<br>${escapeHtml(props.unit_age)}` : ''}${props.lithology ? `<br>Major lithology: ${escapeHtml(props.lithology)}` : ''}</p>${detail(props.unit_description)}<p class="source-note">Generalized statewide geologic mapping for context only. It does not establish groundwater depth, yield, quality, fractures, or drilling conditions at this site.</p>`;
      return;
    }
    if (feature.layer.id === 'springs') {
      const [longitude, latitude] = feature.geometry?.coordinates || [];
      const coordinates = Number.isFinite(longitude) && Number.isFinite(latitude) ? ` (${longitude.toFixed(5)}, ${latitude.toFixed(5)})` : '';
      document.querySelector('#details').innerHTML = `<h3>Mapped spring</h3><p class="meta">${escapeHtml(props.GNIS_NAME || 'Unnamed NHD spring')}${coordinates}</p><p class="source-note">USGS National Hydrography Dataset mapped spring location. This does not establish current flow, water quality, public access, or water rights.</p>`;
      return;
    }
    if (feature.layer.id === 'groundwater-monitoring') {
      const stations = new Map(markerHits.filter(hit => hit.layer.id === 'groundwater-monitoring' && hit.properties.site !== props.site).map(hit => [hit.properties.site, hit.properties]));
      void groundwaterViewer.openStation(props, [...stations.values()]);
      return;
    }
    if (feature.layer.id === 'groundwater-wells') {
      const reports = new Map(markerHits.filter(hit => hit.layer.id === 'groundwater-wells' && hit.properties.OBJECTID !== props.OBJECTID).map(hit => [hit.properties.OBJECTID, hit.properties]));
      void groundwaterViewer.openCompletion(props, [...reports.values()]);
      return;
    }
    if (feature.layer.id === 'rcra-sites') {
      const value = value => value === null || value === undefined || value === '' ? 'Not reported' : escapeHtml(value);
      const categories = { LQG: 'Large quantity generator', SQG: 'Small quantity generator', VSG: 'Very small quantity generator', Other: 'Other handler / corrective-action site' };
      const status = categories[props.FEDERAL_GENERATOR_STATUS] || value(props.FEDERAL_GENERATOR_STATUS);
      const flags = [props.OPERATING_TSDF === 'Yes' || props.TSDF_YES_NO === 'Yes' ? 'Treatment, storage, or disposal facility' : '', props.IS_CA === 'Yes' ? 'Corrective action' : '', props.PERMITTED_STATUS].filter(Boolean).map(escapeHtml).join(' · ');
      const siteUrl = `https://rcrapublic.epa.gov/rcra-hwip/search/results/site/${encodeURIComponent(props.HANDLER_ID || '')}`;
      const recordLink = props.HANDLER_ID ? `<p><a href="${siteUrl}" target="_blank" rel="noopener noreferrer">View EPA RCRAInfo site record ↗</a></p>` : '';
      document.querySelector('#details').innerHTML = `<h3>RCRA hazardous-waste site</h3><p class="meta">${status}</p><p><strong>${value(props.HANDLER_NAME)}</strong><br>${value(props.LOCATION_ADDRESS)}</p><p>EPA handler ID: ${value(props.HANDLER_ID)}${flags ? `<br>${flags}` : ''}</p>${recordLink}<p class="source-note">EPA RCRAInfo handler location. This record does not by itself establish a contamination boundary, release, cleanup status, or risk at this location. Verify details in EPA RCRAInfo and with relevant regulators.</p>`;
      return;
    }
    if (feature.layer.id === 'unmapped-markers') {
      const mlsCopyAction = props.mlsNumber ? `<div class="unmapped-listing-actions"><button type="button" data-copy-mls="${escapeHtml(props.mlsNumber)}">Copy MLS #</button></div>` : '';
      document.querySelector('#details').innerHTML = `<div class="details-heading"><h3>Unmapped listing</h3><button class="close-parcel" type="button" data-close-details aria-label="Close selected listing" title="Close selected listing">×</button></div><p class="meta">MLS point only — boundary unverified.</p>${recordCard(props)}${mlsCopyAction}`;
      document.querySelector('[data-copy-mls]')?.addEventListener('click', event => navigator.clipboard.writeText(event.currentTarget.dataset.copyMls));
      document.querySelector('[data-close-details]').addEventListener('click', clearSelectedParcel);
      return;
    }
    if (feature.layer.id === 'sale-markers' || feature.layer.id === 'sale-fill') {
      let records = props.records || [];
      let salesHistory = props.salesHistory || [];
      let archivedListings = props.archivedListings || [];
      if (typeof records === 'string') {
        try { records = JSON.parse(records); } catch { records = []; }
      }
      if (typeof salesHistory === 'string') {
        try { salesHistory = JSON.parse(salesHistory); } catch { salesHistory = []; }
      }
      if (typeof archivedListings === 'string') {
        try { archivedListings = JSON.parse(archivedListings); } catch { archivedListings = []; }
      }
      const clickedSale = { type: 'Feature', properties: { ...props, records, salesHistory, archivedListings } };
      selectParcel({ ...props, records, salesHistory, archivedListings }, clickedSale, event.lngLat);
      return;
    }
    selectParcel(props, null, event.lngLat);
  });
  for (const id of ['webcams', 'surveillance', 'fatal-traffic-crashes', 'ifr-routes-low', 'ifr-routes-high', 'bridges', 'power-plants', 'landslide-footprints-fill', 'landslide-footprints-locators', 'landslides', 'dams', 'transmission-lines', 'geology', 'soils', SEPTIC_LAYER_ID, PESTICIDE_LAYER_ID, 'critical-habitat-final', 'critical-habitat-proposed', 'wildfire-perimeters-fill', 'recent-wildfire-perimeters-fill', 'springs', 'groundwater-wells', 'groundwater-monitoring', 'rcra-sites', 'parcel-fill', 'sale-fill', 'sale-markers', 'unmapped-markers']) {
    map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
  }
  map.on('mouseenter', 'polygon-drawings-labels', () => { if (!polygonDrawControl.isActive() && !polygonDrawControl.locked) map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'polygon-drawings-labels', () => { if (!polygonDrawControl.isActive()) map.getCanvas().style.cursor = ''; });
  const rotationHeavyLayers = ['public-land', 'parcel-fill', 'parcel-lines', 'sale-fill', 'sale-lines'];
  let rotationRestoreTimer;
  let rotationVisibility;
  map.on('rotate', () => {
    if (!terrainEnabled) return;
    if (!rotationVisibility) {
      rotationVisibility = new Map(rotationHeavyLayers.filter(id => map.getLayer(id)).map(id => [id, map.getLayoutProperty(id, 'visibility') || 'visible']));
      for (const id of rotationVisibility.keys()) map.setLayoutProperty(id, 'visibility', 'none');
    }
    clearTimeout(rotationRestoreTimer);
    rotationRestoreTimer = setTimeout(() => {
      for (const [id, visibility] of rotationVisibility || []) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility);
      rotationVisibility = null;
    }, 140);
  });
  applyMapLayerVisibility();
  polygonDrawControl.refresh();
  roadTrackerControl.refresh();
  updateSales();
  restoreInitialSelectedParcel();
  map.on('idle', refreshLegendHighlights);
  refreshLegendHighlights();
  document.body.classList.add('map-ready');
  } catch (error) {
    layersInitialized = false;
    document.querySelector('#updated').textContent = `Could not initialize map layers: ${error.message}`;
    console.error(error);
  }
}
map.once('style.load', () => {
  initializeMapLayers();
  if (initialTerrainEnabled) applyTerrain(true, { updateUrl: false, animate: false });
});

document.querySelector('#terrain-toggle').addEventListener('click', () => toggleTerrain());
function listingTypesChanged() {
  enabledCategories = new Set(listingTypeInputs.filter(item => item.checked).map(item => item.value));
  saveListingTypeVisibility();
  updateSales();
}
listingTypeInputs.forEach(input => input.addEventListener('change', listingTypesChanged));
document.querySelector('#listing-types-off').addEventListener('click', () => {
  for (const input of listingTypeInputs) input.checked = false;
  listingTypesChanged();
});
const minimumAcreageInput = document.querySelector('#minimum-acreage');
const maximumAcreageInput = document.querySelector('#maximum-acreage');
function updateAcreageFilter() {
  minimumAcreage = Number(minimumAcreageInput.value) || 0;
  const maximumValue = Number(maximumAcreageInput.value) || 0;
  maximumAcreage = maximumValue === Number(maximumAcreageInput.max) ? 0 : maximumValue;
  if (maximumAcreage && minimumAcreage > maximumAcreage) {
    if (document.activeElement === minimumAcreageInput) maximumAcreageInput.value = minimumAcreage;
    else minimumAcreageInput.value = maximumAcreage;
    minimumAcreage = Number(minimumAcreageInput.value) || 0;
    const adjustedMaximum = Number(maximumAcreageInput.value) || 0;
    maximumAcreage = adjustedMaximum === Number(maximumAcreageInput.max) ? 0 : adjustedMaximum;
  }
  const minimumLabel = minimumAcreage ? `${minimumAcreage.toLocaleString()}+ acres` : 'Any size';
  const maximumLabel = maximumAcreage && maximumAcreage < Number(maximumAcreageInput.max) ? `${maximumAcreage.toLocaleString()} acres` : 'Any size';
  document.querySelector('#minimum-acreage-value').textContent = minimumLabel;
  document.querySelector('#maximum-acreage-value').textContent = maximumLabel;
  minimumAcreageInput.setAttribute('aria-valuetext', minimumLabel);
  maximumAcreageInput.setAttribute('aria-valuetext', maximumLabel);
}
let filterFrame = null;
function onFilterChange(readControls) {
  return () => {
    readControls();
    saveListingFilterState();
    if (filterFrame === null) filterFrame = requestAnimationFrame(() => {
      filterFrame = null;
      updateSales();
    });
  };
}
const acreageChanged = onFilterChange(updateAcreageFilter);
minimumAcreageInput.addEventListener('input', acreageChanged);
maximumAcreageInput.addEventListener('input', acreageChanged);
const listedSinceInput = document.querySelector('#listed-since');
const listedBeforeInput = document.querySelector('#listed-before');
loadListingFilterState();
updateAcreageFilter();
function updateListingDateFilter() {
  listedSince = listedSinceInput.value;
  listedBefore = listedBeforeInput.value;
  if (listedSince && listedBefore && listedSince > listedBefore) {
    if (document.activeElement === listedSinceInput) listedBeforeInput.value = listedSince;
    else listedSinceInput.value = listedBefore;
    listedSince = listedSinceInput.value;
    listedBefore = listedBeforeInput.value;
  }
}
const datesChanged = onFilterChange(updateListingDateFilter);
listedSinceInput.addEventListener('change', datesChanged);
listedBeforeInput.addEventListener('change', datesChanged);
document.querySelector('#clear-listing-dates').addEventListener('click', () => {
  listedSinceInput.value = listedSinceInput.defaultValue;
  listedBeforeInput.value = listedBeforeInput.defaultValue;
  datesChanged();
});
const discoveryFilterInputs = [...document.querySelectorAll('.price-filter input, .property-filter input, .details-filter input, .details-filter select')];
const propertyTypeInputs = [...document.querySelectorAll('.property-type-filter')];
function updateDiscoveryFilters() {
  const number = id => Math.max(0, Number(document.querySelector(id).value) || 0);
  minimumPrice = number('#minimum-price');
  maximumPrice = number('#maximum-price');
  minimumPricePerAcre = number('#minimum-price-per-acre');
  maximumPricePerAcre = number('#maximum-price-per-acre');
  minimumBeds = number('#minimum-beds');
  minimumBaths = number('#minimum-baths');
  listingKeywords = normalizeSearch(document.querySelector('#listing-keywords').value);
  enabledPropertyTypes = new Set(propertyTypeInputs.filter(input => input.checked).map(input => input.value));
}
const discoveryChanged = onFilterChange(updateDiscoveryFilters);
discoveryFilterInputs.forEach(input => input.addEventListener(input.type === 'search' ? 'input' : 'change', discoveryChanged));
updateDiscoveryFilters();
updateListingDateFilter();
updateSales();
mapLayerInputs.forEach(input => input.addEventListener('change', () => {
  toggleLayer(input.dataset.mapLayer, input.checked);
  if (input.dataset.mapLayer === 'land-cover') refreshSelectedLandCover();
  if (input.dataset.mapLayer === 'vegetation') void refreshSelectedVegetation();
  saveMapLayerVisibility();
}));
document.querySelector('#reset-map-layers').addEventListener('click', () => {
  polygonDrawControl.resetDisplay();
  pesticideUse.reset();
  for (const input of mapLayerInputs) input.checked = defaultMapLayerVisibility[input.dataset.mapLayer];
  for (const input of listingTypeInputs) input.checked = defaultListingTypeVisibility[input.value];
  minimumAcreageInput.value = minimumAcreageInput.defaultValue;
  maximumAcreageInput.value = maximumAcreageInput.defaultValue;
  discoveryFilterInputs.forEach(resetFilterControl);
  listedSinceInput.value = listedSinceInput.defaultValue;
  listedBeforeInput.value = listedBeforeInput.defaultValue;
  enabledCategories = new Set(listingTypeInputs.filter(input => input.checked).map(input => input.value));
  updateAcreageFilter();
  updateDiscoveryFilters();
  updateListingDateFilter();
  try {
    localStorage.removeItem(MAP_LAYER_STORAGE_KEY);
    localStorage.removeItem(UTILITY_LIMITS_KEY);
    localStorage.removeItem('shasta-land-atlas.soil-mode.v1');
    localStorage.removeItem(LISTING_TYPE_STORAGE_KEY);
    localStorage.removeItem(LISTING_FILTER_STORAGE_KEY);
  } catch { /* Storage may be disabled. */ }
  applyMapLayerVisibility();
  void refreshSelectedVegetation();
  refreshSelectedLandCover();
  updateSales();
  clearSelectedParcel();
});
document.querySelector('#cancel-parcelquest').addEventListener('click', () => document.querySelector('#parcelquest-warning').close());
document.querySelector('#continue-parcelquest').addEventListener('click', () => {
  void navigator.clipboard?.writeText(selectedResearchApn).catch(() => {});
  const count = incrementParcelQuestUsage();
  const label = document.querySelector('[data-parcelquest-usage]');
  if (label) label.textContent = parcelQuestUsageLabel(count);
  document.querySelector('#parcelquest-warning').close();
  window.open(PARCELQUEST_URL, '_blank', 'noopener,noreferrer');
});

fetch('data/generated/apn-index.json').then(response => {
  if (!response.ok) throw new Error(`parcel index returned ${response.status}`);
  return response.json();
}).then(index => {
  apnIndex = index;
  restoreInitialSelectedParcel();
}).catch(error => {
  const status = document.querySelector('#parcel-index-status');
  status.textContent = `Parcel index unavailable: ${error.message}`;
  status.hidden = false;
});

Promise.all([
  fetch('data/parcels.json').then(response => { if (!response.ok) throw new Error(`sale data returned ${response.status}`); return response.json(); }),
  fetch('data/siskiyou-tax-delinquent.json').then(response => response.ok ? response.json() : { features: [] })
]).then(([sales, delinquent]) => {
  saleData = {
    ...sales,
    features: [...(sales.features || []), ...(delinquent.features || []).map(feature => ({
      ...feature,
      properties: {
        ...feature.properties,
        records: (feature.properties.records || []).map(record => record.kind === 'tax-delinquent' ? { ...record, checkedAt: record.checkedAt || delinquent.generatedAt } : record)
      }
    }))]
  };
  updateSales();
  document.querySelector('#updated').textContent = `Data refreshed ${new Date(sales.generatedAt).toLocaleString()}`;
}).catch(error => { document.querySelector('#updated').textContent = `Could not load map data: ${error.message}`; }).finally(() => {
  listingLoadSettled = true;
  restoreInitialSelectedParcel();
});
