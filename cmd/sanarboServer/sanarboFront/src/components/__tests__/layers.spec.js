import { describe, it, expect } from 'vitest';
import OlFormatWMTSCapabilities from 'ol/format/WMTSCapabilities';
import { getWmtsSource } from '../layers.js';

// minimal extract of https://wmts.geo.admin.ch/EPSG/2056/1.0.0/WMTSCapabilities.xml
const capabilities = `<?xml version="1.0" encoding="UTF-8"?>
<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1" version="1.0.0">
  <Contents>
    <Layer>
      <ows:Title>SWISSIMAGE Voyage dans le temps</ows:Title>
      <ows:Identifier>ch.swisstopo.swissimage-product</ows:Identifier>
      <Style><ows:Identifier>default</ows:Identifier></Style>
      <Format>image/png</Format>
      <Dimension>
        <ows:Identifier>Time</ows:Identifier>
        <Default>current</Default>
        <Value>current</Value>
        <Value>2020</Value>
      </Dimension>
      <TileMatrixSetLink><TileMatrixSet>2056_27</TileMatrixSet></TileMatrixSetLink>
      <ResourceURL format="image/png" resourceType="tile"
        template="https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage-product/default/{Time}/2056/{TileMatrix}/{TileCol}/{TileRow}.png"/>
    </Layer>
    <TileMatrixSet>
      <ows:Identifier>2056_27</ows:Identifier>
      <ows:SupportedCRS>urn:ogc:def:crs:EPSG:2056</ows:SupportedCRS>
      <TileMatrix>
        <ows:Identifier>0</ows:Identifier>
        <ScaleDenominator>14285714.2857</ScaleDenominator>
        <TopLeftCorner>2420000.0 1350000.0</TopLeftCorner>
        <TileWidth>256</TileWidth>
        <TileHeight>256</TileHeight>
        <MatrixWidth>1</MatrixWidth>
        <MatrixHeight>1</MatrixHeight>
      </TileMatrix>
    </TileMatrixSet>
  </Contents>
</Capabilities>`;

const parsed = new OlFormatWMTSCapabilities().read(capabilities);

describe('getWmtsSource', () => {
  it('uses the default Time of the capabilities without a year', () => {
    const source = getWmtsSource(parsed, 'ch.swisstopo.swissimage-product');

    expect(source.getLayer()).toBe('ch.swisstopo.swissimage-product');
    expect(source.getDimensions().Time).toBe('current');
  });

  it('asks for the tiles of the given year', () => {
    const source = getWmtsSource(parsed, 'ch.swisstopo.swissimage-product', 2020);

    expect(source.getDimensions().Time).toBe('2020');
    const url = source.getTileUrlFunction()([0, 0, 0]);
    expect(url).toContain('/ch.swisstopo.swissimage-product/default/2020/2056/');
  });
});
