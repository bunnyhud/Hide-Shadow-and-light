import * as THREE from 'three';
import {
  BEAM_TINT_HEX,
  type HidingSpot,
  type PlayerSkin,
} from '../shared/types';
import type { ProceduralTextureSet } from './textures';

/**
 * Custom additive Fresnel volumetric cone for flashlight beams.
 * Cheap on Android & iOS while creating rich atmospheric light shafts in fog.
 */
export function createFlashlightBeamMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.34 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edge = pow(abs(dot(vNormal, viewDir)), 1.45);
        float along = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float alpha = edge * along * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  flashlightGroup: THREE.Group;
  beamMesh: THREE.Mesh;
  beamMat: THREE.ShaderMaterial;
  lensMat: THREE.MeshStandardMaterial;
  speakingRing: THREE.Mesh;
  skinKey: string;
}

export function buildCharacterRig(
  skin: PlayerSkin,
  textures: ProceduralTextureSet,
  isSeeker = false,
): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isSeeker ? '#6a2328' : skin.primaryColor),
    roughness: 0.78,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isSeeker ? '#e8584b' : skin.accentColor),
    roughness: 0.42,
    metalness: 0.35,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1c212c,
    roughness: 0.55,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9b89c,
    roughness: 0.72,
    metalness: 0.02,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isSeeker ? '#ff7c6e' : skin.visorColor),
    emissive: new THREE.Color(isSeeker ? '#ff4a3a' : skin.visorColor),
    emissiveIntensity: isSeeker ? 1.15 : 0.35,
    roughness: 0.16,
    metalness: 0.75,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xb0bccb,
    roughness: 0.24,
    metalness: 0.88,
  });

  // Ground contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.62, 18);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Subtle floor ring when speaking over proximity voice
  const speakingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.54, 0.66, 24),
    new THREE.MeshBasicMaterial({
      color: 0x7cc4e8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  speakingRing.rotation.x = -Math.PI / 2;
  speakingRing.position.y = 0.035;
  speakingRing.visible = false;
  root.add(speakingRing);

  // Legs (articulated at hips)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.78, 0);

  const legGeo = new THREE.CapsuleGeometry(0.11, 0.44, 6, 10);
  const bootGeo = new THREE.BoxGeometry(0.22, 0.14, 0.32);

  for (const leg of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(legGeo, darkTrimMat);
    thigh.position.y = -0.34;
    thigh.castShadow = true;
    leg.add(thigh);
    const boot = new THREE.Mesh(bootGeo, accentMat);
    boot.position.set(0, -0.71, -0.05);
    boot.castShadow = true;
    leg.add(boot);
    bodyGroup.add(leg);
  }

  // Torso jacket + belt + chest collar
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.34), primaryMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.1, 0.37), darkTrimMat);
  belt.position.y = 0.83;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.06), metalMat);
  buckle.position.set(0, 0.83, -0.18);
  bodyGroup.add(buckle);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 12), accentMat);
  collar.position.y = 1.42;
  bodyGroup.add(collar);

  // Head & expressive visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.14), visorMat);
  visor.position.set(0, 0.02, -0.19);
  headGroup.add(visor);

  // Headgear variants
  if (skin.headgear === 'hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), primaryMat);
    hood.position.set(0, 0.03, 0.02);
    hood.rotation.x = 0.28;
    hood.castShadow = true;
    headGroup.add(hood);
  } else if (skin.headgear === 'beanie') {
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), accentMat);
    beanie.position.y = 0.04;
    headGroup.add(beanie);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), primaryMat);
    pom.position.y = 0.28;
    headGroup.add(pom);
  } else if (skin.headgear === 'cap') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.14, 12), accentMat);
    crown.position.y = 0.16;
    headGroup.add(crown);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.22), darkTrimMat);
    brim.position.set(0, 0.11, -0.22);
    headGroup.add(brim);
  } else if (skin.headgear === 'helmet') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), metalMat);
    dome.position.y = 0.05;
    headGroup.add(dome);
    const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.08, 10), new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffc86b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }));
    headlamp.rotation.x = Math.PI / 2;
    headlamp.position.set(0, 0.18, -0.24);
    headGroup.add(headlamp);
  } else if (skin.headgear === 'mask') {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.22, 12), darkTrimMat);
    shell.position.set(0, -0.05, -0.05);
    headGroup.add(shell);
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10), accentMat);
    filter.rotation.x = Math.PI / 2;
    filter.position.set(0, -0.1, -0.26);
    headGroup.add(filter);
  } else if (skin.headgear === 'ears') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 6, 16, Math.PI), darkTrimMat);
    band.position.y = 0.04;
    headGroup.add(band);
    for (const sx of [-0.14, 0.14]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), accentMat);
      ear.position.set(sx, 0.28, 0);
      ear.rotation.z = sx < 0 ? 0.2 : -0.2;
      headGroup.add(ear);
    }
  }

  // Backpack variants
  if (skin.backpack === 'pack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.22), darkTrimMat);
    pack.position.set(0, 1.12, 0.24);
    pack.castShadow = true;
    bodyGroup.add(pack);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.05), accentMat);
    stripe.position.set(0, 1.24, 0.35);
    bodyGroup.add(stripe);
  } else if (skin.backpack === 'radio') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.2), darkTrimMat);
    pack.position.set(0, 1.14, 0.23);
    bodyGroup.add(pack);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.56, 6), metalMat);
    antenna.position.set(0.12, 1.56, 0.26);
    bodyGroup.add(antenna);
  } else if (skin.backpack === 'cape') {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.06), accentMat);
    cape.position.set(0, 1.02, 0.21);
    cape.rotation.x = 0.14;
    bodyGroup.add(cape);
  } else if (skin.backpack === 'lantern') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.2), darkTrimMat);
    pack.position.set(0, 1.1, 0.22);
    bodyGroup.add(pack);
    const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), new THREE.MeshStandardMaterial({
      color: 0xffdc9a,
      emissive: 0xffb347,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    }));
    glowOrb.position.set(0, 1.38, 0.31);
    bodyGroup.add(glowOrb);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.32, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.35, 1.32, 0);

  const armGeo = new THREE.CapsuleGeometry(0.085, 0.36, 6, 8);
  const lMesh = new THREE.Mesh(armGeo, primaryMat);
  lMesh.position.y = -0.24;
  lMesh.castShadow = true;
  leftArm.add(lMesh);
  bodyGroup.add(leftArm);

  const rMesh = new THREE.Mesh(armGeo, primaryMat);
  rMesh.position.y = -0.24;
  rMesh.castShadow = true;
  rightArm.add(rMesh);
  rightArm.rotation.x = Math.PI * 0.44;
  bodyGroup.add(rightArm);

  // Held 3D Flashlight (mounted on right hand pointing forward along -Z)
  const flashlightGroup = new THREE.Group();
  flashlightGroup.position.set(0.35, 1.24, -0.45);
  bodyGroup.add(flashlightGroup);

  const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 10), metalMat);
  torchBody.rotation.x = Math.PI / 2;
  flashlightGroup.add(torchBody);

  const torchHead = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.045, 0.1, 10), darkTrimMat);
  torchHead.rotation.x = Math.PI / 2;
  torchHead.position.z = -0.15;
  flashlightGroup.add(torchHead);

  const beamColor = isSeeker ? 0xffcfc0 : BEAM_TINT_HEX[skin.beamTint];
  const lensMat = new THREE.MeshStandardMaterial({
    color: beamColor,
    emissive: beamColor,
    emissiveIntensity: 2.2,
    roughness: 0.1,
    metalness: 0.1,
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 12), lensMat);
  lens.rotation.y = Math.PI;
  lens.position.z = -0.205;
  flashlightGroup.add(lens);

  // Volumetric cone extending forward along -Z
  const beamLength = 13.5;
  const beamGeo = new THREE.ConeGeometry(3.2, beamLength, 20, 1, true);
  // Rotate so cone apex sits at origin and flares out toward -Z
  beamGeo.translate(0, -beamLength * 0.5, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = createFlashlightBeamMaterial(beamColor);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.z = -0.2;
  beamMesh.renderOrder = 3;
  flashlightGroup.add(beamMesh);

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    flashlightGroup,
    beamMesh,
    beamMat,
    lensMat,
    speakingRing,
    skinKey: JSON.stringify({ ...skin, isSeeker }),
  };
}

/**
 * Composite 3-12 part hiding spot props grounded at y=0.
 */
export function buildHidingSpotMesh(
  spot: HidingSpot,
  textures: ProceduralTextureSet,
  ghost = false,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.yaw;

  const baseColor = new THREE.Color(spot.color);
  const spotMap =
    spot.kind === 'bush'
      ? textures.hedgeMap
      : spot.kind === 'wardrobe' || spot.kind === 'crate'
        ? textures.woodMap
        : null;
  const primaryMat = new THREE.MeshStandardMaterial({
    color: spot.kind === 'bush' ? 0xffffff : baseColor,
    roughness: spot.kind === 'barrel' ? 0.38 : 0.85,
    metalness: spot.kind === 'barrel' ? 0.65 : 0.06,
    transparent: ghost,
    opacity: ghost ? 0.52 : 1,
  });
  if (spotMap) {
    primaryMat.map = spotMap;
    primaryMat.needsUpdate = true;
  }
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x262b35,
    roughness: 0.45,
    metalness: 0.55,
    transparent: ghost,
    opacity: ghost ? 0.52 : 1,
  });

  if (spot.kind === 'wardrobe') {
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.25, 1.0), primaryMat);
    cabinet.position.y = 1.125;
    cabinet.castShadow = !ghost;
    cabinet.receiveShadow = !ghost;
    group.add(cabinet);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.12), trimMat);
    cornice.position.y = 2.28;
    group.add(cornice);
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 1.08), trimMat);
    basePlinth.position.y = 0.06;
    group.add(basePlinth);
    // Door seam & brass handles
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.03), trimMat);
    seam.position.set(0, 1.12, 0.51);
    group.add(seam);
    for (const sx of [-0.14, 0.14]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.08), new THREE.MeshStandardMaterial({
        color: 0xd4a45c, roughness: 0.25, metalness: 0.85, transparent: ghost, opacity: ghost ? 0.5 : 1,
      }));
      handle.position.set(sx, 1.18, 0.54);
      group.add(handle);
    }
  } else if (spot.kind === 'crate') {
    const mainCrate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.48, 1.6), primaryMat);
    mainCrate.position.y = 0.74;
    mainCrate.castShadow = !ghost;
    mainCrate.receiveShadow = !ghost;
    group.add(mainCrate);
    const topCrate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.65, 1.05), primaryMat);
    topCrate.position.set(0.18, 1.78, -0.1);
    topCrate.rotation.y = 0.35;
    topCrate.castShadow = !ghost;
    group.add(topCrate);
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, 1.66), trimMat);
    band1.position.y = 0.24;
    group.add(band1);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.09, 1.66), trimMat);
    band2.position.y = 1.24;
    group.add(band2);
  } else if (spot.kind === 'barrel') {
    const offsets: Array<[number, number, number]> = [
      [-0.44, 0.68, -0.25],
      [0.44, 0.68, -0.18],
      [0, 0.68, 0.45],
    ];
    for (const [ox, oy, oz] of offsets) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.36, 14), primaryMat);
      barrel.position.set(ox, oy, oz);
      barrel.castShadow = !ghost;
      barrel.receiveShadow = !ghost;
      group.add(barrel);
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.028, 6, 16), trimMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(ox, 0.95, oz);
      group.add(rib);
    }
  } else if (spot.kind === 'tarp') {
    const mound = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.32, 1.55), primaryMat);
    mound.position.y = 0.66;
    mound.castShadow = !ghost;
    mound.receiveShadow = !ghost;
    group.add(mound);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.22, 0.9, 6), primaryMat);
    drape.position.y = 0.85;
    drape.rotation.y = Math.PI / 6;
    group.add(drape);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 6, 16), trimMat);
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 0.52;
    group.add(rope);
  } else {
    // Lush shrub hiding bush
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.36, 1.7), new THREE.MeshStandardMaterial({
      color: 0x3b3f4a, map: textures.stoneMap, roughness: 0.9, transparent: ghost, opacity: ghost ? 0.5 : 1,
    }));
    base.position.y = 0.18;
    group.add(base);
    const clusters: Array<[number, number, number, number]> = [
      [0, 0.95, 0, 0.85],
      [-0.48, 0.82, 0.25, 0.62],
      [0.48, 0.85, -0.22, 0.64],
      [0.12, 1.35, 0.14, 0.58],
    ];
    for (const [cx, cy, cz, r] of clusters) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), primaryMat);
      puff.position.set(cx, cy, cz);
      puff.castShadow = !ghost;
      group.add(puff);
    }
  }

  return group;
}

/**
 * Iconic central Clock Tower landmark visible from spawn plaza.
 */
export function buildClockTowerLandmark(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, -18);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.06,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x26383a,
    roughness: 0.42,
    metalness: 0.58,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfa055,
    roughness: 0.28,
    metalness: 0.86,
  });
  const clockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.clockFace,
    emissive: 0xffbe66,
    emissiveMap: textures.clockFace,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });

  // Upper lintel joining the 4 corner pillars (which live in MAP_WALLS)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.1, 8.4), stoneMat);
  deck.position.y = 5.4;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Main shaft
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.6, 6.8), stoneMat);
  shaft.position.y = 9.7;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // Cornice collar
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.75, 8.0), stoneMat);
  cornice.position.y = 13.8;
  group.add(cornice);

  // 4 warm glowing clock dials
  const dialGeo = new THREE.CircleGeometry(1.75, 24);
  const dirs: Array<[number, number, number, number]> = [
    [0, 11.4, 3.45, 0],
    [0, 11.4, -3.45, Math.PI],
    [3.45, 11.4, 0, Math.PI / 2],
    [-3.45, 11.4, 0, -Math.PI / 2],
  ];
  for (const [dx, dy, dz, ry] of dirs) {
    const dial = new THREE.Mesh(dialGeo, clockMat);
    dial.position.set(dx, dy, dz);
    dial.rotation.y = ry;
    group.add(dial);
  }

  // Stepped copper pyramid spire
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 7.5, 4), roofMat);
  roof.position.y = 17.8;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  // Brass spire finial
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.8, 8), brassMat);
  rod.position.y = 22.4;
  group.add(rod);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffae47,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  }));
  orb.position.y = 23.8;
  group.add(orb);

  return group;
}

/**
 * Multi-tier pine/cypress courtyard tree grounded at y=0.
 */
export function buildTreeMesh(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1d2e23, roughness: 0.88 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 3.2, 7), trunkMat);
  trunk.position.y = 1.6;
  trunk.castShadow = true;
  g.add(trunk);

  const tiers: Array<[number, number, number]> = [
    [2.6, 2.1, 3.4],
    [4.1, 1.65, 3.0],
    [5.4, 1.18, 2.4],
  ];
  for (const [y, r, h] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), leafMat);
    cone.position.y = y;
    cone.castShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}
