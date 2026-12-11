import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ASSETS = [
  { id: 'mossy_shale_cliff', x: -5.0, z: -2.2 },
  { id: 'road_milestone_kerb', x: 0.0, z: -2.2 },
  { id: 'stepping_stone_ford', x: 5.0, z: -2.2 },
  { id: 'barrow_flagstones', x: -5.0, z: 2.6 },
  { id: 'ash_mound_wall', x: 0.0, z: 2.6 },
  { id: 'mudbank_boulder_cluster', x: 5.0, z: 2.6 },
];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6d89a8);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 120);
camera.position.set(0, 8.5, 13.5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.7, 0.2);
controls.enableDamping = true;

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 18),
  new THREE.MeshStandardMaterial({ color: 0x3a4834, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(24, 24, 0x6c7a64, 0x4b5844);
grid.position.y = 0.005;
scene.add(grid);

// 1.75m player height reference pillar
const pillar = new THREE.Mesh(
  new THREE.CylinderGeometry(0.14, 0.14, 1.75, 12),
  new THREE.MeshStandardMaterial({ color: 0x35d0e3, emissive: 0x10454d, roughness: 0.4 })
);
pillar.position.set(-2.5, 0.875, 0.2);
scene.add(pillar);

const hemi = new THREE.HemisphereLight(0xdbe8f8, 0x3b4436, 0.9);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff4df, 2.2);
sun.position.set(9, 14, 8);
sun.castShadow = true;
scene.add(sun);

const loader = new GLTFLoader();
const statusEl = document.getElementById('status');
let loaded = 0;

for (const item of ASSETS) {
  loader.load(
    `./${item.id}.glb`,
    (gltf) => {
      gltf.scene.position.set(item.x, 0, item.z);
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      scene.add(gltf.scene);
      loaded += 1;
      statusEl.textContent =
        loaded === ASSETS.length
          ? `Loaded ${loaded}/${ASSETS.length} verified Pack 6 GLBs`
          : `Loading ${loaded}/${ASSETS.length}...`;
    },
    undefined,
    (err) => {
      statusEl.textContent = `Failed loading ${item.id}: ${err.message || err}`;
    }
  );
}

function setMode(mode) {
  const isNight = mode === 'night';
  scene.background = new THREE.Color(isNight ? 0x0b101d : 0x6d89a8);
  hemi.intensity = isNight ? 0.28 : 0.9;
  sun.intensity = isNight ? 0.4 : 2.2;
  sun.color.setHex(isNight ? 0x8aa8e8 : 0xfff4df);
  document.getElementById('btn-day').classList.toggle('active', !isNight);
  document.getElementById('btn-night').classList.toggle('active', isNight);
}

document.getElementById('btn-day').onclick = () => setMode('day');
document.getElementById('btn-night').onclick = () => setMode('night');
document.getElementById('btn-game-cam').onclick = () => {
  camera.position.set(0, 8.5, 13.5);
  controls.target.set(0, 0.7, 0.2);
  document.getElementById('btn-game-cam').classList.add('active');
  document.getElementById('btn-close-cam').classList.remove('active');
};
document.getElementById('btn-close-cam').onclick = () => {
  camera.position.set(0, 2.8, 6.2);
  controls.target.set(0, 0.6, 0.2);
  document.getElementById('btn-close-cam').classList.add('active');
  document.getElementById('btn-game-cam').classList.remove('active');
};

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
