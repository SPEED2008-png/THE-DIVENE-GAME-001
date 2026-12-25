import * as THREE from 'three';
import type { AvatarAppearance } from '../../Shared/Models/AvatarModels.js';

export interface HumanAvatarRig {
  root: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  animate: (timeSec: number, state: string) => void;
}

/**
 * Builds an original, articulated 3D human adventurer mesh (Male Hero or Female Heroine).
 * Strictly human proportions and animations — no supernatural effects.
 */
export function buildHumanAvatarRig(appearance: AvatarAppearance): HumanAvatarRig {
  const root = new THREE.Group();
  const isFemale = appearance.gender === 'FEMALE_HEROINE';

  const bodyWidthMul =
    appearance.bodyType === 'muscular'
      ? 1.15
      : appearance.bodyType === 'slim'
        ? 0.88
        : appearance.bodyType === 'athletic'
          ? 1.02
          : 1.0;

  const shoulderWidth = (isFemale ? 0.42 : 0.5) * bodyWidthMul;
  const waistWidth = (isFemale ? 0.3 : 0.38) * bodyWidthMul;

  const skinMat = new THREE.MeshStandardMaterial({ color: appearance.skinTone, roughness: 0.65 });
  const primaryMat = new THREE.MeshStandardMaterial({ color: appearance.outfitPrimaryColor, roughness: 0.72 });
  const secondaryMat = new THREE.MeshStandardMaterial({ color: appearance.outfitSecondaryColor, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: appearance.hairColor, roughness: 0.6 });
  const bootMat = new THREE.MeshStandardMaterial({ color: appearance.footwearColor, roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: appearance.eyeColor, roughness: 0.2 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.3 });

  // Torso group (pivoted at hips)
  const torso = new THREE.Group();
  torso.position.y = 0.96;
  root.add(torso);

  // Chest & tunic
  const chestGeo = new THREE.CylinderGeometry(shoulderWidth * 0.52, waistWidth * 0.52, 0.58, 12);
  const chest = new THREE.Mesh(chestGeo, primaryMat);
  chest.position.y = 0.29;
  chest.castShadow = true;
  torso.add(chest);

  // Outfit collar / scarf / accent trim
  const trimGeo = new THREE.CylinderGeometry(shoulderWidth * 0.54, shoulderWidth * 0.44, 0.14, 12);
  const trim = new THREE.Mesh(trimGeo, secondaryMat);
  trim.position.y = 0.52;
  torso.add(trim);

  // Utility belt
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(waistWidth * 0.56, waistWidth * 0.56, 0.09, 12), bootMat);
  belt.position.y = 0.03;
  torso.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.05), secondaryMat);
  buckle.position.set(0, 0.03, waistWidth * 0.54);
  torso.add(buckle);

  // Optional Expedition Backpack
  if (appearance.accessoryId === 'expedition_backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), bootMat);
    pack.position.set(0, 0.32, -0.22);
    pack.castShadow = true;
    torso.add(pack);
    const packStrap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.2), secondaryMat);
    packStrap.position.set(0, 0.44, -0.22);
    torso.add(packStrap);
  }

  // Head group
  const head = new THREE.Group();
  head.position.y = 0.66;
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const headScaleX = appearance.faceShape === 'square' ? 1.04 : appearance.faceShape === 'heart' ? 0.96 : 1.0;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 16), skinMat);
  headMesh.scale.set(headScaleX, 1.08, 0.98);
  headMesh.position.y = 0.18;
  headMesh.castShadow = true;
  head.add(headMesh);

  // Eyes
  for (const side of [-1, 1]) {
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), scleraMat);
    eyeWhite.position.set(side * 0.055, 0.2, 0.145);
    head.add(eyeWhite);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), eyeMat);
    iris.position.set(side * 0.055, 0.2, 0.162);
    head.add(iris);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.015), hairMat);
    brow.position.set(side * 0.055, 0.235, 0.155);
    brow.rotation.z = appearance.eyebrowStyle === 'angled' ? side * -0.14 : 0;
    head.add(brow);
  }

  // Hair styles
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.178, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.y = 0.195;
  head.add(hairCap);

  if (appearance.hairstyle === 'braided_ponytail' || appearance.hairstyle === 'layered_wave') {
    const ponytail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.34, 8), hairMat);
    ponytail.position.set(0, 0.06, -0.17);
    ponytail.rotation.x = 0.32;
    head.add(ponytail);
  } else if (appearance.hairstyle === 'tactical_bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), hairMat);
    bun.position.set(0, 0.27, -0.15);
    head.add(bun);
  } else if (appearance.hairstyle === 'swept_back' || appearance.hairstyle === 'windswept') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.22), hairMat);
    crest.position.set(0, 0.34, -0.02);
    head.add(crest);
  }

  // Optional Facial Hair (for Male Hero)
  if (!isFemale && appearance.facialHair !== 'none') {
    const beardHeight = appearance.facialHair === 'trimmed_beard' ? 0.09 : 0.05;
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, beardHeight, 10), hairMat);
    beard.position.set(0, 0.08, 0.06);
    head.add(beard);
  }

  // Articulated Arms
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * (shoulderWidth * 0.58), 0.52, 0);
    torso.add(armGroup);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.3, 10), primaryMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    armGroup.add(upper);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.28, 10), skinMat);
    forearm.position.y = -0.42;
    forearm.castShadow = true;
    armGroup.add(forearm);

    const handMat = appearance.accessoryId === 'leather_gloves' ? bootMat : skinMat;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), handMat);
    hand.position.y = -0.58;
    armGroup.add(hand);

    if (side === 1 && appearance.accessoryId === 'compass_wristband') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.05, 10), secondaryMat);
      band.position.y = -0.51;
      armGroup.add(band);
    }

    return armGroup;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated Legs
  const trouserMat = new THREE.MeshStandardMaterial({ color: '#262933', roughness: 0.85 });
  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * (waistWidth * 0.28), 0.94, 0);
    root.add(legGroup);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.44, 10), trouserMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.42, 10), trouserMat);
    shin.position.y = -0.64;
    shin.castShadow = true;
    legGroup.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.22), bootMat);
    boot.position.set(0, -0.88, 0.04);
    boot.castShadow = true;
    legGroup.add(boot);

    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  root.scale.setScalar(appearance.heightScale);

  const animate = (timeSec: number, state: string) => {
    if (state === 'WALKING' || state === 'RUNNING' || state === 'SPRINTING') {
      const freq = state === 'SPRINTING' ? 12 : state === 'RUNNING' ? 9 : 6;
      const amp = state === 'SPRINTING' ? 0.75 : state === 'RUNNING' ? 0.55 : 0.35;
      const swing = Math.sin(timeSec * freq) * amp;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.85;
      rightArm.rotation.x = swing * 0.85;
      torso.position.y = 0.96 + Math.abs(Math.sin(timeSec * freq)) * 0.035;
      torso.rotation.x = state === 'SPRINTING' ? 0.14 : 0.06;
    } else if (state === 'JUMPING' || state === 'FALLING') {
      leftLeg.rotation.x = -0.35;
      rightLeg.rotation.x = 0.25;
      leftArm.rotation.x = -0.8;
      rightArm.rotation.x = -0.8;
      torso.position.y = 0.96;
      torso.rotation.x = 0.05;
    } else if (state === 'CROUCHING') {
      leftLeg.rotation.x = -0.5;
      rightLeg.rotation.x = -0.5;
      leftArm.rotation.x = 0.2;
      rightArm.rotation.x = 0.2;
      torso.position.y = 0.72;
      torso.rotation.x = 0.22;
    } else if (state === 'VICTORY') {
      leftArm.rotation.x = -2.6;
      rightArm.rotation.x = -2.6;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      torso.position.y = 0.96 + Math.sin(timeSec * 4) * 0.03;
      torso.rotation.x = 0;
    } else {
      // Natural human breathing idle
      const breathe = Math.sin(timeSec * 2.2) * 0.012;
      torso.position.y = 0.96 + breathe;
      torso.rotation.x = 0;
      leftLeg.rotation.x *= 0.85;
      rightLeg.rotation.x *= 0.85;
      leftArm.rotation.x = Math.sin(timeSec * 1.4) * 0.04;
      rightArm.rotation.x = -Math.sin(timeSec * 1.4) * 0.04;
    }
  };

  return { root, head, torso, leftArm, rightArm, leftLeg, rightLeg, animate };
}
