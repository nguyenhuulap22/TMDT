import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const root = process.cwd();
const accessoryDirectory = path.join(root, 'public', 'models', 'accessories');
const previewDirectory = path.join(accessoryDirectory, 'previews');

globalThis.ProgressEvent ||= class ProgressEvent {
  constructor(type, init = {}) {
    this.type = type;
    Object.assign(this, init);
  }
};

globalThis.FileReader ||= class FileReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => {
      this.result = result;
      this.onloadend?.({ target: this });
    }).catch(error => this.onerror?.(error));
  }

  readAsDataURL(blob) {
    blob.arrayBuffer().then(result => {
      this.result = `data:${blob.type};base64,${Buffer.from(result).toString('base64')}`;
      this.onloadend?.({ target: this });
    }).catch(error => this.onerror?.(error));
  }
};

function createBowLobe(mirror) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.06, 0.24, 0.52, 0.35, 0.52, 0.12);
  shape.bezierCurveTo(0.52, -0.06, 0.22, -0.14, 0, 0);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025
  });
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    name: 'Bow fabric',
    color: '#4ca8c8',
    roughness: 0.62
  }));
  mesh.scale.x = mirror;
  mesh.position.z = 0.04;
  mesh.castShadow = true;
  return mesh;
}

function createBowTail(mirror) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.2, -0.35);
  shape.lineTo(0.02, -0.27);
  shape.lineTo(-0.08, -0.42);
  shape.lineTo(-0.08, -0.04);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015
  });
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    name: 'Bow fabric',
    color: '#4ca8c8',
    roughness: 0.62
  }));
  mesh.scale.x = mirror;
  mesh.position.set(0, -0.08, 0.02);
  mesh.castShadow = true;
  return mesh;
}

function createBlueFishBow() {
  const group = new THREE.Group();
  group.name = 'ACC_BlueFish_Bow';
  group.add(createBowLobe(1), createBowLobe(-1), createBowTail(1), createBowTail(-1));
  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 18, 14),
    new THREE.MeshStandardMaterial({ name: 'Bow knot', color: '#f5d477', roughness: 0.48 })
  );
  knot.scale.set(1, 0.78, 0.72);
  knot.position.set(0, 0, 0.13);
  knot.castShadow = true;
  group.add(knot);
  return group;
}

function createBlueFishHat() {
  const group = new THREE.Group();
  group.name = 'ACC_BlueFish_Hat';
  const fabric = new THREE.MeshStandardMaterial({
    name: 'Hat fabric',
    color: '#4ca8c8',
    roughness: 0.68
  });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.1, 48, 1), fabric);
  brim.position.y = 0.04;
  brim.castShadow = true;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.59, 0.48, 40, 1), fabric);
  crown.position.y = 0.31;
  crown.castShadow = true;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.595, 0.6, 0.11, 40, 1),
    new THREE.MeshStandardMaterial({ name: 'Hat band', color: '#f5d477', roughness: 0.52 })
  );
  band.position.y = 0.17;
  group.add(brim, crown, band);
  return group;
}

async function writeGlb(name, model) {
  const scene = new THREE.Scene();
  scene.add(model);
  const data = await new GLTFExporter().parseAsync(scene, { binary: true });
  await fs.writeFile(path.join(accessoryDirectory, name), Buffer.from(data));
}

function parseGlb(filePath) {
  return fs.readFile(filePath).then(buffer => new Promise((resolve, reject) => {
    const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    new GLTFLoader().parse(bytes, '', resolve, reject);
  }));
}

function colorHex(material, shade) {
  const color = material?.color?.clone() || new THREE.Color('#a78da0');
  color.multiplyScalar(shade);
  color.r = Math.min(color.r, 1);
  color.g = Math.min(color.g, 1);
  color.b = Math.min(color.b, 1);
  return `#${color.getHexString()}`;
}

function previewTriangles(scene) {
  scene.updateMatrixWorld(true);
  const triangles = [];
  scene.traverse(object => {
    if (!object.isMesh) return;
    const geometry = object.geometry;
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    const total = Math.floor(count / 3);
    const step = Math.max(1, Math.ceil(total / 1800));
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const groups = geometry.groups || [];
    for (let triangle = 0; triangle < total; triangle += step) {
      const offset = triangle * 3;
      const indices = [0, 1, 2].map(vertex => index ? index.getX(offset + vertex) : offset + vertex);
      const points = indices.map(vertex => new THREE.Vector3(
        position.getX(vertex),
        position.getY(vertex),
        position.getZ(vertex)
      ).applyMatrix4(object.matrixWorld));
      const normal = points[1].clone().sub(points[0])
        .cross(points[2].clone().sub(points[0])).normalize();
      const light = new THREE.Vector3(0.35, 0.78, 0.52).normalize();
      const shade = 0.74 + Math.max(0, normal.dot(light)) * 0.28;
      const materialOffset = offset;
      const group = groups.find(item => (
        materialOffset >= item.start && materialOffset < item.start + item.count
      ));
      const material = materials[group?.materialIndex || 0] || materials[0];
      const projected = points.map(point => ({
        x: point.x * 0.82 - point.z * 0.57,
        y: -point.y + point.x * 0.26 + point.z * 0.26,
        depth: point.x * 0.48 + point.z * 0.48 - point.y * 0.12
      }));
      triangles.push({
        points: projected,
        depth: projected.reduce((sum, point) => sum + point.depth, 0) / 3,
        color: colorHex(material, shade)
      });
    }
  });
  triangles.sort((a, b) => a.depth - b.depth);
  return triangles;
}

async function writePreview(filePath, outputPath) {
  const gltf = await parseGlb(filePath);
  const triangles = previewTriangles(gltf.scene);
  if (!triangles.length) throw new Error(`Không tìm thấy mesh 3D trong ${filePath}.`);
  const allPoints = triangles.flatMap(triangle => triangle.points);
  const minX = Math.min(...allPoints.map(point => point.x));
  const maxX = Math.max(...allPoints.map(point => point.x));
  const minY = Math.min(...allPoints.map(point => point.y));
  const maxY = Math.max(...allPoints.map(point => point.y));
  const width = maxX - minX || 1;
  const height = maxY - minY || 1;
  const scale = Math.min(300 / width, 300 / height);
  const offsetX = (400 - width * scale) / 2 - minX * scale;
  const offsetY = (400 - height * scale) / 2 - minY * scale;
  const polygons = triangles.map(triangle => {
    const points = triangle.points.map(point => (
      `${(point.x * scale + offsetX).toFixed(1)},${(point.y * scale + offsetY).toFixed(1)}`
    )).join(' ');
    return `<polygon points="${points}" fill="${triangle.color}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" rx="28" fill="#fbf8fb"/><ellipse cx="200" cy="342" rx="112" ry="15" fill="#d9ced9" opacity=".4"/>${polygons}</svg>`;
  await fs.writeFile(outputPath, svg, 'utf8');
}

await fs.mkdir(previewDirectory, { recursive: true });
await writeGlb('IDOLMATE_BlueFish_ACC_Bow.glb', createBlueFishBow());
await writeGlb('IDOLMATE_BlueFish_ACC_Hat.glb', createBlueFishHat());

const models = (await fs.readdir(accessoryDirectory))
  .filter(file => file.toLowerCase().endsWith('.glb'));
for (const model of models) {
  const source = path.join(accessoryDirectory, model);
  const preview = path.join(previewDirectory, model.replace(/\.glb$/i, '.svg'));
  await writePreview(source, preview);
  console.log(`Created ${path.relative(root, preview)}`);
}
