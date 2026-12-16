import { raster, type TerrainData } from './terrain'

// Only the binary relief layer crosses the boundary. Never clone the population.
self.onmessage = ({ data }: MessageEvent<TerrainData & { id: number }>) => {
  const map = raster(data)
  self.postMessage(
    { id: data.id, map },
    { transfer: [map.pixels, map.beach.buffer, map.ocean.buffer] },
  )
}
