import * as THREE from '../woodland-shrine/vendor/three.module.js';
import { OrbitControls } from '../woodland-shrine/vendor/addons/controls/OrbitControls.js';
import { GLTFLoader } from '../woodland-shrine/vendor/addons/loaders/GLTFLoader.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8aa6c4);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 7.5, 13.5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;

// 1m tile grid + ground plane
const grid = new THREE.GridHelper(24, 24, 0x3b4859, 0x26303d);
scene.add(grid);

// 1.75m player-height reference pillar
const refGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.75, 12);
const refMat = new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.7 });
const refPillar = new THREE.Mesh(refGeo, refMat);
refPillar.position.set(-7.2, 1.75 / 2, 0);
scene.add(refPillar);

const hemi = new THREE.HemisphereLight(0xdce8f8, 0x384232, 0.9);
scene.add(hemi);

const dirLight = new THREE.DirectionalLight(0xfff4de, 2.2);
dirLight.position.set(8, 14, 10);
scene.add(dirLight);

let isNight = false;
let isCloseUp = false;

document.getElementById('toggleLight').addEventListener('click', () => {
  isNight = !isNight;
  if (isNight) {
    scene.background = new THREE.Color(0x0d1322);
    hemi.intensity = 0.25;
    dirLight.color.setHex(0x88a8ff);
    dirLight.intensity = 0.85;
  } else {
    scene.background = new THREE.Color(0x8aa6c4);
    hemi.intensity = 0.9;
    dirLight.color.setHex(0xfff4de);
    dirLight.intensity = 2.2;
  }
});

document.getElementById('toggleCam').addEventListener('click', () => {
  isCloseUp = !isCloseUp;
  if (isCloseUp) {
    camera.position.set(0, 3.2, 6.2);
    controls.target.set(0, 1.0, 0);
  } else {
    camera.position.set(0, 7.5, 13.5);
    controls.target.set(0, 1.2, 0);
  }
});

const loader = new GLTFLoader();
const manifest = await fetch('./manifest.json').then((r) => r.json());
const spacing = 3.2;
const startX = -((manifest.assets.length - 1) * spacing) / 2;

let loaded = 0;
for (let i = 0; i < manifest.assets.length; i++) {
  const item = manifest.assets[i];
  loader.load(`./${item.file}`, (gltf) => {
    const root = gltf.scene;
    root.position.set(startX + i * spacing, 0, 0);
    scene.add(root);
    loaded++;
    document.getElementById('status').textContent =
      `Loaded ${loaded}/${manifest.assets.length} GLBs (1.75m ref pillar on left)`;
  });
}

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
