import * as THREE from 'three';
import type { LevelDefinition, TrapDefinition } from '../../Shared/Catalogs/CampaignCatalog.js';
import type { AvatarAppearance } from '../../Shared/Models/AvatarModels.js';
import type { PlayerMovementState, TrapState } from '../../Shared/Enums/GameEnums.js';
import { buildHumanAvatarRig, type HumanAvatarRig } from '../Characters/HumanAvatarMeshBuilder.js';
import { audioEngine } from '../Audio/AudioEngine.js';

export interface NearbyInteraction {
  kind: 'CLUE' | 'PUZZLE' | 'EXIT';
  id: string;
  label: string;
}

export interface EngineHudSnapshot {
  health: number;
  stamina: number;
  movementState: PlayerMovementState;
  nearby: NearbyInteraction | null;
  activeTrapWarning: string | null;
  playerPos: { x: number; y: number; z: number; rotY: number };
}

export interface RemotePlayerData {
  userId: string;
  username: string;
  position: { x: number; y: number; z: number; rotY: number };
  state: string;
  avatar: AvatarAppearance | null;
}

interface RuntimeTrap {
  def: TrapDefinition;
  state: TrapState;
  timer: number;
  mesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

export class GameEngine3D {
  private container: HTMLElement;
  private level: LevelDefinition;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playerRig: HumanAvatarRig;
  private remoteRigs = new Map<string, HumanAvatarRig>();

  private keys = new Set<string>();
  private virtualInput = { x: 0, y: 0, sprint: false, jump: false };
  private cameraYaw = 0;
  private cameraPitch = 0.32;
  private cameraDistance = 6.5;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };

  private velocityY = 0;
  private isGrounded = true;
  private health = 100;
  private stamina = 100;
  private movementState: PlayerMovementState = 'IDLE';

  private traps: RuntimeTrap[] = [];
  private exitGateMesh: THREE.Mesh | null = null;
  private exitUnlocked = false;
  private waterMesh: THREE.Mesh | null = null;
  private rotatingAccent: THREE.Object3D | null = null;
  private clueMeshes = new Map<string, THREE.Mesh>();

  private rafId = 0;
  private clock = new THREE.Clock();
  private lastHudEmit = 0;
  private lastNetworkEmit = 0;
  private destroyed = false;

  private callbacks: {
    onHudUpdate: (snap: EngineHudSnapshot) => void;
    onInteract: (interaction: NearbyInteraction) => void;
    onTrapOutcome: (trapId: string, outcome: 'SURVIVED' | 'FAILED') => void;
    onMoveBroadcast?: (pos: { x: number; y: number; z: number; rotY: number }, state: PlayerMovementState) => void;
  };

  constructor(
    container: HTMLElement,
    level: LevelDefinition,
    avatar: AvatarAppearance,
    exitAlreadyUnlocked: boolean,
    callbacks: GameEngine3D['callbacks'],
  ) {
    this.container = container;
    this.level = level;
    this.exitUnlocked = exitAlreadyUnlocked;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(level.fogColor);
    this.scene.fog = new THREE.FogExp2(level.fogColor, 0.022);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 140);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.buildEnvironment();

    this.playerRig = buildHumanAvatarRig(avatar);
    this.playerRig.root.position.set(level.spawnPoint.x, level.spawnPoint.y, level.spawnPoint.z);
    this.scene.add(this.playerRig.root);

    this.bindEvents();
    this.loop();
  }

  private buildEnvironment(): void {
    const lvl = this.level;
    const { width, length, height } = lvl.chamberSize;

    // Ambient + directional + ancient torch lights
    this.scene.add(new THREE.AmbientLight(lvl.ambientColor, 1.35));
    const dirLight = new THREE.DirectionalLight('#fff2d6', 1.25);
    dirLight.position.set(10, 18, 10);
    dirLight.castShadow = true;
    this.scene.add(dirLight);

    const accentLight1 = new THREE.PointLight(lvl.accentColor, 2.5, 34);
    accentLight1.position.set(-10, 5, 5);
    this.scene.add(accentLight1);

    const accentLight2 = new THREE.PointLight(lvl.accentColor, 2.5, 34);
    accentLight2.position.set(10, 5, -8);
    this.scene.add(accentLight2);

    // Ancient stone floor
    const floorMat = new THREE.MeshStandardMaterial({ color: lvl.floorColor, roughness: 0.88 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.6, length), floorMat);
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Chamber walls
    const wallMat = new THREE.MeshStandardMaterial({ color: lvl.wallColor, roughness: 0.92 });
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 1.2), wallMat);
    northWall.position.set(0, height / 2, -length / 2);
    this.scene.add(northWall);

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 1.2), wallMat);
    southWall.position.set(0, height / 2, length / 2);
    this.scene.add(southWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, height, length), wallMat);
    westWall.position.set(-width / 2, height / 2, 0);
    this.scene.add(westWall);

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(1.2, height, length), wallMat);
    eastWall.position.set(width / 2, height / 2, 0);
    this.scene.add(eastWall);

    // Ancient architectural pillars along colonnade
    const pillarGeo = new THREE.CylinderGeometry(0.65, 0.78, height, 10);
    for (const side of [-1, 1]) {
      for (let z = -12; z <= 12; z += 8) {
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(side * (width / 2 - 2.6), height / 2, z);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        this.scene.add(pillar);
      }
    }

    // Level-specific iconic 3D structures
    if (lvl.hasWater) {
      const waterMat = new THREE.MeshStandardMaterial({
        color: lvl.id === 'L03' ? '#2c3d22' : '#1b6d85',
        transparent: true,
        opacity: 0.68,
        roughness: 0.2,
      });
      this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(width - 2, length - 2), waterMat);
      this.waterMesh.rotation.x = -Math.PI / 2;
      this.waterMesh.position.y = lvl.waterBaseHeight;
      this.scene.add(this.waterMesh);
    }

    if (lvl.id === 'L05' || lvl.id === 'L10') {
      const ringGeo = new THREE.TorusGeometry(4.2, 0.35, 12, 36);
      const ringMat = new THREE.MeshStandardMaterial({
        color: lvl.accentColor,
        metalness: 0.55,
        roughness: 0.35,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, lvl.id === 'L10' ? 3.5 : 0.4, -2);
      this.scene.add(ring);
      this.rotatingAccent = ring;
    }

    if (lvl.id === 'L10') {
      // The Ancient Protective Weapon Relic (suspended above the sanctuary altar)
      const relicGroup = new THREE.Group();
      relicGroup.position.set(0, 3.5, -14);
      const disc = new THREE.Mesh(
        new THREE.TorusGeometry(1.1, 0.14, 12, 24),
        new THREE.MeshStandardMaterial({ color: '#ffd466', emissive: '#b57a12', metalness: 0.85, roughness: 0.2 }),
      );
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45),
        new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd466', roughness: 0.1 }),
      );
      relicGroup.add(disc, core);
      this.scene.add(relicGroup);
    }

    // Clue Pillars / Tablets (subtle ambient shimmer — NO giant spoiler beacons)
    for (const clue of lvl.clues) {
      const tablet = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.8, 0.35),
        new THREE.MeshStandardMaterial({
          color: '#6b5b47',
          emissive: lvl.accentColor,
          emissiveIntensity: 0.14,
          roughness: 0.7,
        }),
      );
      tablet.position.set(clue.position.x, Math.max(0.9, clue.position.y), clue.position.z);
      tablet.castShadow = true;
      this.scene.add(tablet);
      this.clueMeshes.set(clue.id, tablet);
    }

    // Puzzle Consoles
    for (const puzzle of lvl.puzzles) {
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 1.1, 1.25, 8),
        new THREE.MeshStandardMaterial({
          color: '#3a342c',
          emissive: lvl.accentColor,
          emissiveIntensity: 0.28,
          metalness: 0.4,
          roughness: 0.45,
        }),
      );
      pedestal.position.set(puzzle.position.x, 0.62, puzzle.position.z);
      pedestal.castShadow = true;
      this.scene.add(pedestal);
    }

    // Interactive Traps
    for (const trapDef of lvl.traps) {
      const trapMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(trapDef.radius, trapDef.radius, 0.14, 24),
        new THREE.MeshStandardMaterial({ color: '#5c3b28', roughness: 0.8 }),
      );
      trapMesh.position.set(trapDef.position.x, 0.07, trapDef.position.z);
      this.scene.add(trapMesh);

      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(trapDef.radius - 0.18, trapDef.radius, 28),
        new THREE.MeshBasicMaterial({ color: '#d97706', side: THREE.DoubleSide, transparent: true, opacity: 0.35 }),
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(trapDef.position.x, 0.16, trapDef.position.z);
      this.scene.add(ringMesh);

      this.traps.push({
        def: trapDef,
        state: 'IDLE',
        timer: 0,
        mesh: trapMesh,
        ringMesh,
      });
    }

    // Ancient Exit Gate
    const gateMat = new THREE.MeshStandardMaterial({
      color: this.exitUnlocked ? '#2f855a' : '#4a3d31',
      emissive: this.exitUnlocked ? '#38a169' : '#000000',
      emissiveIntensity: this.exitUnlocked ? 0.5 : 0,
      roughness: 0.7,
    });
    this.exitGateMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.2, 0.7), gateMat);
    this.exitGateMesh.position.set(lvl.exitPoint.x, this.exitUnlocked ? 5.6 : 2.6, lvl.exitPoint.z);
    this.scene.add(this.exitGateMesh);
  }

  public unlockExit(): void {
    this.exitUnlocked = true;
    if (this.exitGateMesh) {
      const mat = this.exitGateMesh.material as THREE.MeshStandardMaterial;
      mat.color.set('#2f855a');
      mat.emissive.set('#38a169');
      mat.emissiveIntensity = 0.5;
    }
  }

  public markClueDiscovered(clueId: string): void {
    const mesh = this.clueMeshes.get(clueId);
    if (mesh) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.set('#4ade80');
      mat.emissiveIntensity = 0.35;
    }
  }

  public setVirtualInput(x: number, y: number, sprint: boolean, jump: boolean): void {
    this.virtualInput = { x, y, sprint, jump };
  }

  public triggerInteract(): void {
    const nearby = this.findNearbyInteraction();
    if (nearby) this.callbacks.onInteract(nearby);
  }

  public syncRemotePlayer(remote: RemotePlayerData): void {
    let rig = this.remoteRigs.get(remote.userId);
    if (!rig && remote.avatar) {
      rig = buildHumanAvatarRig(remote.avatar);
      this.scene.add(rig.root);
      this.remoteRigs.set(remote.userId, rig);
    }
    if (rig) {
      rig.root.position.set(remote.position.x, remote.position.y, remote.position.z);
      rig.root.rotation.y = remote.position.rotY;
      rig.animate(this.clock.getElapsedTime(), remote.state);
    }
  }

  public removeRemotePlayer(userId: string): void {
    const rig = this.remoteRigs.get(userId);
    if (rig) {
      this.scene.remove(rig.root);
      this.remoteRigs.delete(userId);
    }
  }

  private findNearbyInteraction(): NearbyInteraction | null {
    const pos = this.playerRig.root.position;

    for (const clue of this.level.clues) {
      const dist = Math.hypot(pos.x - clue.position.x, pos.z - clue.position.z);
      if (dist < 3.0) {
        return { kind: 'CLUE', id: clue.id, label: `Inspect ${clue.title}` };
      }
    }

    for (const puzzle of this.level.puzzles) {
      const dist = Math.hypot(pos.x - puzzle.position.x, pos.z - puzzle.position.z);
      if (dist < 3.2) {
        return { kind: 'PUZZLE', id: puzzle.id, label: `Examine ${puzzle.title}` };
      }
    }

    const exitDist = Math.hypot(pos.x - this.level.exitPoint.x, pos.z - this.level.exitPoint.z);
    if (exitDist < 3.6 && this.exitUnlocked) {
      return { kind: 'EXIT', id: this.level.id, label: 'Proceed Through Unsealed Gate' };
    }

    return null;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    this.keys.add(e.code);
    if (e.code === 'KeyE') {
      this.triggerInteract();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.cameraYaw -= dx * 0.006;
    this.cameraPitch = Math.max(0.12, Math.min(1.05, this.cameraPitch + dy * 0.005));
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  private onResize = () => {
    if (this.destroyed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private loop = () => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.getElapsedTime();

    this.updatePlayerMovement(dt, elapsed);
    const trapWarning = this.updateTraps(dt, elapsed);

    if (this.exitUnlocked && this.exitGateMesh && this.exitGateMesh.position.y < 6.4) {
      this.exitGateMesh.position.y += dt * 2.2;
    }

    if (this.rotatingAccent) {
      this.rotatingAccent.rotation.z += dt * 0.45;
    }

    if (this.waterMesh) {
      this.waterMesh.position.y = this.level.waterBaseHeight + Math.sin(elapsed * 1.4) * 0.08;
    }

    this.updateCamera();
    this.renderer.render(this.scene, this.camera);

    if (elapsed - this.lastHudEmit > 0.1) {
      this.lastHudEmit = elapsed;
      const p = this.playerRig.root.position;
      this.callbacks.onHudUpdate({
        health: Math.round(this.health),
        stamina: Math.round(this.stamina),
        movementState: this.movementState,
        nearby: this.findNearbyInteraction(),
        activeTrapWarning: trapWarning,
        playerPos: { x: p.x, y: p.y, z: p.z, rotY: this.playerRig.root.rotation.y },
      });
    }

    if (this.callbacks.onMoveBroadcast && elapsed - this.lastNetworkEmit > 0.12) {
      this.lastNetworkEmit = elapsed;
      const p = this.playerRig.root.position;
      this.callbacks.onMoveBroadcast(
        { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)), rotY: Number(this.playerRig.root.rotation.y.toFixed(2)) },
        this.movementState,
      );
    }
  };

  private updatePlayerMovement(dt: number, elapsed: number): void {
    let moveX = this.virtualInput.x;
    let moveZ = this.virtualInput.y;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const crouching = this.keys.has('KeyC');
    const wantsSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualInput.sprint) && this.stamina > 8 && !crouching;
    const wantsJump = this.keys.has('Space') || this.virtualInput.jump;

    const inputLen = Math.hypot(moveX, moveZ);
    let speed = 4.6; // realistic human brisk walk/jog (m/s)
    if (crouching) speed = 2.4;
    else if (wantsSprint && inputLen > 0.1) {
      speed = 7.4; // realistic human sprint
      this.stamina = Math.max(0, this.stamina - 24 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 16 * dt);
    }

    if (inputLen > 0.05) {
      moveX /= inputLen;
      moveZ /= inputLen;

      // Move relative to camera yaw
      const sin = Math.sin(this.cameraYaw);
      const cos = Math.cos(this.cameraYaw);
      const worldX = moveX * cos + moveZ * sin;
      const worldZ = -moveX * sin + moveZ * cos;

      this.playerRig.root.position.x += worldX * speed * dt;
      this.playerRig.root.position.z += worldZ * speed * dt;
      this.playerRig.root.rotation.y = Math.atan2(worldX, worldZ);

      this.movementState = !this.isGrounded
        ? 'JUMPING'
        : crouching
          ? 'CROUCHING'
          : wantsSprint
            ? 'SPRINTING'
            : 'RUNNING';
    } else {
      this.movementState = !this.isGrounded ? 'JUMPING' : crouching ? 'CROUCHING' : 'IDLE';
    }

    // Human jump physics (gravity -18 m/s^2)
    if (wantsJump && this.isGrounded && this.stamina > 10) {
      this.velocityY = 6.8;
      this.isGrounded = false;
      this.stamina = Math.max(0, this.stamina - 10);
    }

    this.velocityY -= 18 * dt;
    this.playerRig.root.position.y += this.velocityY * dt;
    if (this.playerRig.root.position.y <= 0) {
      this.playerRig.root.position.y = 0;
      this.velocityY = 0;
      this.isGrounded = true;
    }

    // Clamp to chamber bounds
    const halfW = this.level.chamberSize.width / 2 - 1.5;
    const halfL = this.level.chamberSize.length / 2 - 1.5;
    this.playerRig.root.position.x = Math.max(-halfW, Math.min(halfW, this.playerRig.root.position.x));
    this.playerRig.root.position.z = Math.max(-halfL, Math.min(halfL, this.playerRig.root.position.z));

    this.playerRig.animate(elapsed, this.movementState);
  }

  private updateTraps(dt: number, elapsed: number): string | null {
    const p = this.playerRig.root.position;
    let warningText: string | null = null;

    for (const trap of this.traps) {
      const dist = Math.hypot(p.x - trap.def.position.x, p.z - trap.def.position.z);
      const inside = dist <= trap.def.radius;
      const ringMat = trap.ringMesh.material as THREE.MeshBasicMaterial;
      const meshMat = trap.mesh.material as THREE.MeshStandardMaterial;

      if (trap.state === 'IDLE') {
        if (inside) {
          trap.state = 'WARNING';
          trap.timer = trap.def.warningDurationSec;
          audioEngine.playTrapWarning();
        }
      } else if (trap.state === 'WARNING') {
        warningText = trap.def.warningMessage;
        trap.timer -= dt;
        ringMat.color.set('#f59e0b');
        ringMat.opacity = 0.55 + Math.sin(elapsed * 18) * 0.35;
        if (trap.timer <= 0) {
          trap.state = 'ACTIVE';
          trap.timer = trap.def.activeDurationSec;
        }
      } else if (trap.state === 'ACTIVE') {
        warningText = `HAZARD ACTIVE: ${trap.def.name}!`;
        trap.timer -= dt;
        ringMat.color.set('#ef4444');
        ringMat.opacity = 0.9;
        meshMat.emissive.set('#991b1b');
        meshMat.emissiveIntensity = 0.7;

        if (inside && p.y < 0.8) {
          this.health = Math.max(0, this.health - 34 * dt);
          if (this.health <= 0) {
            // Fair checkpoint recovery to chamber entrance
            this.health = 100;
            this.stamina = 100;
            this.playerRig.root.position.set(
              this.level.spawnPoint.x,
              this.level.spawnPoint.y,
              this.level.spawnPoint.z,
            );
            audioEngine.playError();
            this.callbacks.onTrapOutcome(trap.def.id, 'FAILED');
          }
        }

        if (trap.timer <= 0) {
          trap.state = 'COOLDOWN';
          trap.timer = trap.def.cooldownSec;
          meshMat.emissive.set('#000000');
          meshMat.emissiveIntensity = 0;
          if (!inside) {
            this.callbacks.onTrapOutcome(trap.def.id, 'SURVIVED');
          }
        }
      } else if (trap.state === 'COOLDOWN') {
        trap.timer -= dt;
        ringMat.color.set('#64748b');
        ringMat.opacity = 0.25;
        if (trap.timer <= 0) {
          trap.state = 'IDLE';
          ringMat.color.set('#d97706');
          ringMat.opacity = 0.35;
        }
      }
    }

    return warningText;
  }

  private updateCamera(): void {
    const target = this.playerRig.root.position;
    const horiz = Math.cos(this.cameraPitch) * this.cameraDistance;
    const vert = Math.sin(this.cameraPitch) * this.cameraDistance;
    const camX = target.x + Math.sin(this.cameraYaw) * horiz;
    const camZ = target.z + Math.cos(this.cameraYaw) * horiz;
    const camY = Math.max(1.2, target.y + 1.5 + vert);

    const halfW = this.level.chamberSize.width / 2 - 1.0;
    const halfL = this.level.chamberSize.length / 2 - 1.0;
    this.camera.position.set(
      Math.max(-halfW, Math.min(halfW, camX)),
      camY,
      Math.max(-halfL, Math.min(halfL, camZ)),
    );
    this.camera.lookAt(target.x, target.y + 1.25, target.z);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.dispose();
  }
}
