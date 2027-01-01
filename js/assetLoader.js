import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
const decoder = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(decoder);

// Cache in-flight/finished loads per URL (same pattern as gltfChar.js and
// gltfVehicle.js): streamed district placements re-ask for the same .glb
// often, and re-downloading/re-parsing them every time is pure waste on
// mobile data and CPU. Consumers clone gltf.scene before attaching, so a
// shared source scene is safe. Failed loads are evicted so a retry refetches.
const cache = new Map();
export function loadAsset(url) {
  if (!cache.has(url)) {
    cache.set(url, loader.loadAsync(url).catch((error) => {
      cache.delete(url);
      throw error;
    }));
  }
  return cache.get(url);
}
