import * as T from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { group, makeCanvasTexture, placard, habo } from './model.js';

// De HABO GWW-bouwkeet staat langs het noordhek van de werf.
// Afmetingen van het model: ca. 6,24 m lang, 2,57 m diep en 2,41 m hoog.
export const BOUWKEET = { x: 16.2, z: 20.6, halfWidth: 3.3, halfLength: 1.45, top: 2.6 };

// Kleurstelling zoals de echte keet: wit boven, rode bies, petrol onder.
const FLOOR = 0.6,
  STRIPE_LOW = 0.97,
  STRIPE_HIGH = 1.07;

function livery(material, base) {
  const original = new T.Color(material.color ?? '#ffffff');
  const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, metalness: 0.18 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vKeetY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKeetY = (modelMatrix * vec4(transformed, 1.0)).y - ${base.toFixed(3)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKeetY;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 keetWit = vec3(${new T.Color(habo.wit).toArray().join(',')});
        vec3 keetRood = vec3(${new T.Color('#c8202c').toArray().join(',')});
        vec3 keetPetrol = vec3(${new T.Color('#0f6f78').toArray().join(',')});
        vec3 keetOrigineel = vec3(${original.toArray().join(',')});
        diffuseColor.rgb = vKeetY < ${FLOOR} ? keetOrigineel : vKeetY < ${STRIPE_LOW} ? keetPetrol : vKeetY < ${STRIPE_HIGH} ? keetRood : keetWit;`
      );
  };
  m.name = material.name + ' (HABO)';
  return m;
}

const komKletsen = makeCanvasTexture(512, 512, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(Math.PI / 4);
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#c8202c';
  c.lineWidth = 16;
  c.fillRect(-170, -170, 340, 340);
  c.strokeRect(-170, -170, 340, 340);
  c.restore();
  c.fillStyle = '#004e59';
  c.textAlign = 'center';
  c.font = 'bold 50px Arial';
  c.fillText('KOM KLETSEN', w / 2, h / 2 - 8);
  c.fillStyle = '#c8202c';
  c.fillRect(w / 2 - 120, h / 2 + 14, 240, 6);
  c.fillStyle = '#004e59';
  c.font = 'italic 29px Arial';
  c.fillText('we staan voor je klaar', w / 2, h / 2 + 62);
});
const naambord = makeCanvasTexture(384, 512, (c, w, h) => {
  c.fillStyle = '#f4f6f5';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#004e59';
  c.font = 'bold 54px Arial';
  c.textAlign = 'center';
  c.fillText('HABO', w / 2 - 70, 76);
  c.fillStyle = '#92b5b8';
  c.fillText('GWW', w / 2 + 92, 76);
  c.fillStyle = '#f7323f';
  c.fillRect(w / 2 + 18, 36, 4, 48);
  const regels = ['Grondwerk', 'Wegenbouw', 'Waterbouw', 'Rioolwerk'];
  regels.forEach((tekst, i) => {
    const y = 150 + i * 92;
    c.save();
    c.translate(70, y);
    c.rotate(Math.PI / 4);
    c.fillStyle = '#004e59';
    c.fillRect(-24, -24, 48, 48);
    c.restore();
    c.fillStyle = '#004e59';
    c.textAlign = 'left';
    c.font = 'bold 34px Arial';
    c.fillText(tekst.toUpperCase(), 120, y + 12);
  });
});

export function makeBouwkeet(scene, terrain) {
  const root = group(scene, BOUWKEET.x, terrain.height(BOUWKEET.x, BOUWKEET.z), BOUWKEET.z);
  root.name = 'Bouwkeet';
  // Ramen en deur kijken naar het zuiden, de werf in.
  root.rotation.y = 0;
  new GLTFLoader().load('./assets/bouwkeet.glb', (gltf) => {
    const keet = gltf.scene;
    const painted = new Map();
    keet.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const swap = (m) => {
        if (!/^(FrontColor|Color_000|_Color_007_1|Metal_Steel)/.test(m.name)) return m;
        if (!painted.has(m)) painted.set(m, livery(m, root.position.y));
        return painted.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    root.add(keet);
  });
  // Borden op de lange zijde die naar de werf kijkt (lokale -z).
  placard(root, -0.2, 1.72, -1.105, 0.95, 0.95, komKletsen, Math.PI);
  placard(root, -1.55, 1.74, -1.105, 0.66, 0.88, naambord, Math.PI);
  return root;
}
