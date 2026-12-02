import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, Hand, Orbit, Lock, Unlock } from 'lucide-react';
import type { FaceKey, InteractionMode, MoveNotation } from '../types/cube';
import { FACE_COLORS, MOVE_SPECS } from '../utils/cubeLogic';
import { soundEngine } from '../utils/sound';

export interface Cube3DHandle {
  enqueueMoves: (
    moves: MoveNotation[],
    options?: {
      speed?: number;
      silent?: boolean;
      onEachMoveDone?: (move: MoveNotation, index: number) => void;
      onComplete?: () => void;
    }
  ) => void;
  applyInstantMoves: (moves: MoveNotation[]) => void;
  resetCube: () => void;
  resetCamera: () => void;
  isSolved: () => boolean;
  isAnimating: () => boolean;
  clearQueue: () => void;
  touchIdleTimer: () => void;
}

interface Cube3DCanvasProps {
  interactionMode: InteractionMode;
  onChangeInteractionMode: (mode: InteractionMode) => void;
  previewMove: MoveNotation | null;
  onUserSwipeMove: (move: MoveNotation) => void;
  onAnimationStateChange?: (animating: boolean) => void;
  disabled?: boolean;
  timerLabel?: string;
  movesLabel?: string;
}

interface QueuedMove {
  move: MoveNotation;
  speed: number;
  silent: boolean;
  index: number;
  onEachMoveDone?: (move: MoveNotation, index: number) => void;
  onComplete?: () => void;
  isLastInBatch: boolean;
}

interface CubieData {
  gridPos: { x: -1 | 0 | 1; y: -1 | 0 | 1; z: -1 | 0 | 1 };
}

interface StickerMeta {
  isSticker: true;
  colorKey: FaceKey;
  localNormal: THREE.Vector3;
}

const CUBIE_SPACING = 1.025;
const DEFAULT_CAM_POS = new THREE.Vector3(4.55, 3.75, 5.15);
const IDLE_ROTATE_DELAY_MS = 10_000;

// Pre-allocated math helpers (zero GC inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _axisVec = new THREE.Vector3();
const _mat3 = new THREE.Matrix3();

function createRoundedRectShape(size: number, radius: number): THREE.Shape {
  const half = size / 2;
  const r = Math.min(radius, half * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  return shape;
}

function createStickerSheenTexture(
  hexColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(hexColor);
  const bright = base.clone().offsetHSL(0, 0.02, 0.04);
  const edge = base.clone().offsetHSL(0, 0.04, -0.06);

  const grad = ctx.createRadialGradient(128, 112, 18, 128, 128, 170);
  grad.addColorStop(0, `#${bright.getHexString()}`);
  grad.addColorStop(0.7, `#${base.getHexString()}`);
  grad.addColorStop(1, `#${edge.getHexString()}`);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStudioFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Soft contact shadow + subtle emerald/sky studio rim glow
  const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 250);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.85)');
  grad.addColorStop(0.42, 'rgba(2, 6, 23, 0.45)');
  grad.addColorStop(0.62, 'rgba(16, 185, 129, 0.09)');
  grad.addColorStop(0.78, 'rgba(56, 189, 248, 0.05)');
  grad.addColorStop(1, 'rgba(7, 11, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp subtle studio ring
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 168, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function snapGridCoord(val: number): -1 | 0 | 1 {
  const rounded = Math.round(val / CUBIE_SPACING);
  if (rounded >= 1) return 1;
  if (rounded <= -1) return -1;
  return 0;
}

function snapQuaternionTo90(q: THREE.Quaternion) {
  const mat = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const e = mat.elements;
  for (let col = 0; col < 3; col++) {
    const offset = col * 4;
    const ax = Math.abs(e[offset]);
    const ay = Math.abs(e[offset + 1]);
    const az = Math.abs(e[offset + 2]);
    if (ax >= ay && ax >= az) {
      e[offset] = Math.sign(e[offset]) || 1;
      e[offset + 1] = 0;
      e[offset + 2] = 0;
    } else if (ay >= ax && ay >= az) {
      e[offset] = 0;
      e[offset + 1] = Math.sign(e[offset + 1]) || 1;
      e[offset + 2] = 0;
    } else {
      e[offset] = 0;
      e[offset + 1] = 0;
      e[offset + 2] = Math.sign(e[offset + 2]) || 1;
    }
  }
  q.setFromRotationMatrix(mat).normalize();
}

export const Cube3DCanvas = forwardRef<Cube3DHandle, Cube3DCanvasProps>(
  function Cube3DCanvas(
    {
      interactionMode,
      onChangeInteractionMode,
      previewMove,
      onUserSwipeMove,
      onAnimationStateChange,
      disabled = false,
      timerLabel,
      movesLabel,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [isViewLocked, setIsViewLocked] = useState(false);

    const viewLockedRef = useRef(false);
    viewLockedRef.current = isViewLocked;

    const interactionModeRef = useRef(interactionMode);
    interactionModeRef.current = interactionMode;

    const disabledRef = useRef(disabled);
    disabledRef.current = disabled;

    const onUserSwipeMoveRef = useRef(onUserSwipeMove);
    onUserSwipeMoveRef.current = onUserSwipeMove;

    const onAnimChangeRef = useRef(onAnimationStateChange);
    onAnimChangeRef.current = onAnimationStateChange;

    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      cubeRoot: THREE.Group;
      pivotGroup: THREE.Group;
      cubies: THREE.Group[];
      previewGroup: THREE.Group;
      moveQueue: QueuedMove[];
      activeTurn: {
        spec: (typeof MOVE_SPECS)[MoveNotation];
        item: QueuedMove;
        progress: number;
        duration: number;
        cubiesInLayer: THREE.Group[];
      } | null;
      cameraResetTarget: THREE.Vector3 | null;
      lastActivityAt: number;
      isPointerDragging: boolean;
      requestRender: () => void;
      updatePreview: (move: MoveNotation | null) => void;
      applyInstantMove: (move: MoveNotation) => void;
      resetAllCubies: () => void;
      checkIsSolved: () => boolean;
      touchIdle: () => void;
    } | null>(null);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        try {
          const testCanvas = document.createElement('canvas');
          const gl = testCanvas.getContext('webgl2');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
            gpu
          );
        } catch {
          return true;
        }
      })();

      const width = container.clientWidth || 640;
      const height = container.clientHeight || 520;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070b14);
      scene.fog = new THREE.FogExp2(0x070b14, 0.028);

      const camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 100);
      camera.position.copy(DEFAULT_CAM_POS);
      camera.lookAt(0, 0, 0);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      // NeutralToneMapping keeps competition Rubik's Cube pigments pure & vibrant
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
      );
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Studio environment reflections
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(
        new RoomEnvironment(),
        0.04
      ).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      // Balanced 4-point Studio Lighting Rig (keeps shaded faces rich, never muddy)
      const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.95);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.75);
      keyLight.position.set(5.5, 8.5, 6.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -3.8;
      keyLight.shadow.camera.right = 3.8;
      keyLight.shadow.camera.top = 3.8;
      keyLight.shadow.camera.bottom = -3.8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xbae6fd, 1.15);
      rimLight.position.set(-6, 2.5, -6);
      scene.add(rimLight);

      const bounceLight = new THREE.DirectionalLight(0xf1f5f9, 0.55);
      bounceLight.position.set(-2, -7.5, 4.5);
      scene.add(bounceLight);

      // Studio Pedestal Halo & Contact Shadow Plane
      const floorTex = createStudioFloorTexture();
      const shadowGeo = new THREE.PlaneGeometry(6.4, 6.4);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: floorTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -2.28;
      scene.add(shadowPlane);

      // OrbitControls
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = 5.4;
      controls.maxDistance = 13;
      controls.rotateSpeed = 0.85;
      controls.autoRotate = false;
      controls.autoRotateSpeed = 1.9;

      // Cube Geometries & Materials
      const bodyShape = createRoundedRectShape(0.88, 0.095);
      const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
        depth: 0.88,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 3,
        curveSegments: 8,
      });
      bodyGeo.center();

      const stickerShape = createRoundedRectShape(0.76, 0.085);
      const stickerGeo = new THREE.ExtrudeGeometry(stickerShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
        curveSegments: 6,
      });
      stickerGeo.center();
      // Normalize UVs cleanly across sticker front face [0..1] for radial sheen texture
      stickerGeo.computeBoundingBox();
      const sBox = stickerGeo.boundingBox!;
      const uvAttr = stickerGeo.attributes.uv;
      const posAttr = stickerGeo.attributes.position;
      const spanX = sBox.max.x - sBox.min.x || 1;
      const spanY = sBox.max.y - sBox.min.y || 1;
      for (let i = 0; i < uvAttr.count; i++) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        uvAttr.setXY(i, (px - sBox.min.x) / spanX, (py - sBox.min.y) / spanY);
      }
      uvAttr.needsUpdate = true;

      const plasticMat = new THREE.MeshStandardMaterial({
        color: 0x0b101b,
        roughness: 0.34,
        metalness: 0.14,
        envMapIntensity: 0.9,
      });

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const stickerTextures: Record<FaceKey, THREE.CanvasTexture> = {
        U: createStickerSheenTexture(FACE_COLORS.U, maxAniso),
        D: createStickerSheenTexture(FACE_COLORS.D, maxAniso),
        F: createStickerSheenTexture(FACE_COLORS.F, maxAniso),
        B: createStickerSheenTexture(FACE_COLORS.B, maxAniso),
        L: createStickerSheenTexture(FACE_COLORS.L, maxAniso),
        R: createStickerSheenTexture(FACE_COLORS.R, maxAniso),
      };

      const stickerMaterials: Record<FaceKey, THREE.MeshPhysicalMaterial> = {
        U: new THREE.MeshPhysicalMaterial({
          map: stickerTextures.U,
          color: 0xffffff,
          roughness: 0.11,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.52,
          envMapIntensity: 0.52,
        }),
        D: new THREE.MeshPhysicalMaterial({
          map: stickerTextures.D,
          color: 0xffffff,
          roughness: 0.11,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.52,
          envMapIntensity: 0.56,
        }),
        F: new THREE.MeshPhysicalMaterial({
          map: stickerTextures.F,
          color: 0xffffff,
          roughness: 0.11,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.52,
          envMapIntensity: 0.56,
        }),
        B: new THREE.MeshPhysicalMaterial({
          map: stickerTextures.B,
          color: 0xffffff,
          roughness: 0.11,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.52,
          envMapIntensity: 0.58,
        }),
        L: new THREE.MeshPhysicalMaterial({
          map: stickerTextures.L,
          color: 0xffffff,
          roughness: 0.11,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.52,
          envMapIntensity: 0.56,
        }),
        R: new THREE.MeshPhysicalMaterial({
          map: stickerTextures.R,
          color: 0xffffff,
          roughness: 0.11,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.52,
          envMapIntensity: 0.56,
        }),
      };

      const cubeRoot = new THREE.Group();
      scene.add(cubeRoot);

      // Internal mechanical speedcube core sphere (prevents empty hollow gaps mid-turn)
      const coreGeo = new THREE.SphereGeometry(1.16, 24, 24);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x070a12,
        roughness: 0.6,
        metalness: 0.2,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      cubeRoot.add(coreMesh);

      const pivotGroup = new THREE.Group();
      cubeRoot.add(pivotGroup);

      // Build 27 cubies
      const cubies: THREE.Group[] = [];
      const raycastTargets: THREE.Object3D[] = [];

      const STICKER_OFFSET = 0.495;
      const FACE_DEFS: Array<{
        key: FaceKey;
        check: (x: number, y: number, z: number) => boolean;
        pos: [number, number, number];
        rot: [number, number, number];
        normal: [number, number, number];
      }> = [
        {
          key: 'U',
          check: (_x, y) => y === 1,
          pos: [0, STICKER_OFFSET, 0],
          rot: [-Math.PI / 2, 0, 0],
          normal: [0, 1, 0],
        },
        {
          key: 'D',
          check: (_x, y) => y === -1,
          pos: [0, -STICKER_OFFSET, 0],
          rot: [Math.PI / 2, 0, 0],
          normal: [0, -1, 0],
        },
        {
          key: 'F',
          check: (_x, _y, z) => z === 1,
          pos: [0, 0, STICKER_OFFSET],
          rot: [0, 0, 0],
          normal: [0, 0, 1],
        },
        {
          key: 'B',
          check: (_x, _y, z) => z === -1,
          pos: [0, 0, -STICKER_OFFSET],
          rot: [0, Math.PI, 0],
          normal: [0, 0, -1],
        },
        {
          key: 'R',
          check: (x) => x === 1,
          pos: [STICKER_OFFSET, 0, 0],
          rot: [0, Math.PI / 2, 0],
          normal: [1, 0, 0],
        },
        {
          key: 'L',
          check: (x) => x === -1,
          pos: [-STICKER_OFFSET, 0, 0],
          rot: [0, -Math.PI / 2, 0],
          normal: [-1, 0, 0],
        },
      ];

      for (const x of [-1, 0, 1] as const) {
        for (const y of [-1, 0, 1] as const) {
          for (const z of [-1, 0, 1] as const) {
            const cubie = new THREE.Group();
            cubie.position.set(
              x * CUBIE_SPACING,
              y * CUBIE_SPACING,
              z * CUBIE_SPACING
            );
            cubie.userData = {
              gridPos: { x, y, z },
              initialGridPos: { x, y, z },
            };

            const bodyMesh = new THREE.Mesh(bodyGeo, plasticMat);
            bodyMesh.castShadow = !isSoftwareGl;
            bodyMesh.receiveShadow = !isSoftwareGl;
            cubie.add(bodyMesh);
            raycastTargets.push(bodyMesh);

            for (const f of FACE_DEFS) {
              if (f.check(x, y, z)) {
                const sticker = new THREE.Mesh(
                  stickerGeo,
                  stickerMaterials[f.key]
                );
                sticker.position.set(...f.pos);
                sticker.rotation.set(...f.rot);
                const meta: StickerMeta = {
                  isSticker: true,
                  colorKey: f.key,
                  localNormal: new THREE.Vector3(...f.normal),
                };
                sticker.userData = meta;
                cubie.add(sticker);
                raycastTargets.push(sticker);
              }
            }

            cubeRoot.add(cubie);
            cubies.push(cubie);
          }
        }
      }

      // 3D Layer Hover Preview & Curved Directional Arrow Group
      const previewGroup = new THREE.Group();
      previewGroup.visible = false;
      scene.add(previewGroup);

      const previewDisposables: Array<{ dispose: () => void }> = [];

      function clearPreviewMeshes() {
        while (previewGroup.children.length > 0) {
          previewGroup.remove(previewGroup.children[0]);
        }
        while (previewDisposables.length > 0) {
          previewDisposables.pop()?.dispose();
        }
      }

      function updatePreview(move: MoveNotation | null) {
        clearPreviewMeshes();
        if (!move) {
          previewGroup.visible = false;
          requestRender();
          return;
        }

        engine.touchIdle();

        const spec = MOVE_SPECS[move];
        const color = new THREE.Color(spec.colorHex);
        const highlightColor =
          spec.face === 'U' ? new THREE.Color('#38bdf8') : color;

        const w = spec.axis === 'x' ? 1.06 : 3.22;
        const h = spec.axis === 'y' ? 1.06 : 3.22;
        const d = spec.axis === 'z' ? 1.06 : 3.22;

        const boxGeo = new THREE.BoxGeometry(w, h, d);
        const boxMat = new THREE.MeshBasicMaterial({
          color: highlightColor,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
        const boxMesh = new THREE.Mesh(boxGeo, boxMat);

        const edgesGeo = new THREE.EdgesGeometry(boxGeo);
        const edgesMat = new THREE.LineBasicMaterial({
          color: highlightColor,
          transparent: true,
          opacity: 0.95,
        });
        const edgesMesh = new THREE.LineSegments(edgesGeo, edgesMat);

        const layerOffset = spec.layerCoord * CUBIE_SPACING;
        const framePos = new THREE.Vector3(
          spec.axis === 'x' ? layerOffset : 0,
          spec.axis === 'y' ? layerOffset : 0,
          spec.axis === 'z' ? layerOffset : 0
        );
        boxMesh.position.copy(framePos);
        edgesMesh.position.copy(framePos);

        previewGroup.add(boxMesh, edgesMesh);
        previewDisposables.push(boxGeo, boxMat, edgesGeo, edgesMat);

        const uAxis = new THREE.Vector3(
          spec.axis === 'x' ? 1 : 0,
          spec.axis === 'y' ? 1 : 0,
          spec.axis === 'z' ? 1 : 0
        );
        const e1 =
          spec.axis === 'x'
            ? new THREE.Vector3(0, 1, 0)
            : spec.axis === 'y'
              ? new THREE.Vector3(0, 0, 1)
              : new THREE.Vector3(1, 0, 0);
        const e2 = new THREE.Vector3().crossVectors(uAxis, e1).normalize();

        const sign = Math.sign(spec.angle);
        const arcRadius = 2.04;
        const arcSpan = Math.PI * 0.48;

        const arrowMat = new THREE.MeshStandardMaterial({
          color: highlightColor,
          emissive: highlightColor,
          emissiveIntensity: 0.72,
          roughness: 0.22,
          metalness: 0.1,
        });
        previewDisposables.push(arrowMat);

        for (const basePhi of [Math.PI * 0.15, Math.PI * 1.15]) {
          const pts: THREE.Vector3[] = [];
          const segments = 20;
          for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            const phi = basePhi + sign * arcSpan * t;
            const p = new THREE.Vector3()
              .copy(framePos)
              .addScaledVector(e1, Math.cos(phi) * arcRadius)
              .addScaledVector(e2, Math.sin(phi) * arcRadius);
            pts.push(p);
          }

          const curve = new THREE.CatmullRomCurve3(pts);
          const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.055, 8, false);
          const tubeMesh = new THREE.Mesh(tubeGeo, arrowMat);

          const endPoint = pts[pts.length - 1];
          const prevPoint = pts[pts.length - 2];
          const tangent = new THREE.Vector3()
            .subVectors(endPoint, prevPoint)
            .normalize();

          const coneGeo = new THREE.ConeGeometry(0.14, 0.34, 14);
          const coneMesh = new THREE.Mesh(coneGeo, arrowMat);
          coneMesh.position.copy(endPoint).addScaledVector(tangent, 0.08);
          coneMesh.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            tangent
          );

          previewGroup.add(tubeMesh, coneMesh);
          previewDisposables.push(tubeGeo, coneGeo);
        }

        previewGroup.visible = true;
        requestRender();
      }

      // Layer rotation helpers
      function getCubiesInLayer(
        axis: 'x' | 'y' | 'z',
        layerCoord: -1 | 1
      ): THREE.Group[] {
        return cubies.filter(
          (c) => (c.userData as CubieData).gridPos[axis] === layerCoord
        );
      }

      function finalizeTurn(
        spec: (typeof MOVE_SPECS)[MoveNotation],
        cubiesInLayer: THREE.Group[]
      ) {
        _axisVec.set(
          spec.axis === 'x' ? 1 : 0,
          spec.axis === 'y' ? 1 : 0,
          spec.axis === 'z' ? 1 : 0
        );
        pivotGroup.quaternion.setFromAxisAngle(_axisVec, spec.angle);
        pivotGroup.updateMatrixWorld(true);

        for (const cubie of cubiesInLayer) {
          cubeRoot.attach(cubie);
          cubie.position.x = snapGridCoord(cubie.position.x) * CUBIE_SPACING;
          cubie.position.y = snapGridCoord(cubie.position.y) * CUBIE_SPACING;
          cubie.position.z = snapGridCoord(cubie.position.z) * CUBIE_SPACING;
          snapQuaternionTo90(cubie.quaternion);

          const gx = snapGridCoord(cubie.position.x);
          const gy = snapGridCoord(cubie.position.y);
          const gz = snapGridCoord(cubie.position.z);
          (cubie.userData as CubieData).gridPos = { x: gx, y: gy, z: gz };
        }
        pivotGroup.quaternion.identity();
        pivotGroup.updateMatrixWorld(true);
      }

      function applyInstantMove(move: MoveNotation) {
        engine.touchIdle();
        const spec = MOVE_SPECS[move];
        const layerCubies = getCubiesInLayer(spec.axis, spec.layerCoord);
        for (const c of layerCubies) {
          pivotGroup.attach(c);
        }
        finalizeTurn(spec, layerCubies);
        requestRender();
      }

      function resetAllCubies() {
        engine.touchIdle();
        engine.moveQueue.length = 0;
        engine.activeTurn = null;
        pivotGroup.quaternion.identity();
        for (const cubie of cubies) {
          cubeRoot.attach(cubie);
          const init = cubie.userData.initialGridPos as {
            x: -1 | 0 | 1;
            y: -1 | 0 | 1;
            z: -1 | 0 | 1;
          };
          cubie.position.set(
            init.x * CUBIE_SPACING,
            init.y * CUBIE_SPACING,
            init.z * CUBIE_SPACING
          );
          cubie.quaternion.identity();
          (cubie.userData as CubieData).gridPos = { ...init };
        }
        onAnimChangeRef.current?.(false);
        requestRender();
      }

      function checkIsSolved(): boolean {
        const facesToCheck: Array<{
          axis: 'x' | 'y' | 'z';
          coord: -1 | 1;
          worldDir: THREE.Vector3;
        }> = [
          { axis: 'y', coord: 1, worldDir: new THREE.Vector3(0, 1, 0) },
          { axis: 'y', coord: -1, worldDir: new THREE.Vector3(0, -1, 0) },
          { axis: 'x', coord: 1, worldDir: new THREE.Vector3(1, 0, 0) },
          { axis: 'x', coord: -1, worldDir: new THREE.Vector3(-1, 0, 0) },
          { axis: 'z', coord: 1, worldDir: new THREE.Vector3(0, 0, 1) },
          { axis: 'z', coord: -1, worldDir: new THREE.Vector3(0, 0, -1) },
        ];

        const seenColors = new Set<string>();
        for (const f of facesToCheck) {
          const layerCubies = getCubiesInLayer(f.axis, f.coord);
          let faceColor: string | null = null;
          for (const cubie of layerCubies) {
            let matchedColor: string | null = null;
            for (const child of cubie.children) {
              const meta = child.userData as Partial<StickerMeta>;
              if (!meta.isSticker || !meta.localNormal) continue;
              _vecA.copy(meta.localNormal).applyQuaternion(cubie.quaternion);
              if (_vecA.dot(f.worldDir) > 0.9) {
                matchedColor = meta.colorKey!;
                break;
              }
            }
            if (!matchedColor) return false;
            if (faceColor === null) faceColor = matchedColor;
            else if (faceColor !== matchedColor) return false;
          }
          if (!faceColor || seenColors.has(faceColor)) return false;
          seenColors.add(faceColor);
        }
        return true;
      }

      // Render-on-demand + smooth animation + 10s idle auto-rotation
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let lastTimestamp = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function stepSimulation(dt: number, now: number): boolean {
        let keepAnimating = false;

        // Smooth camera reset damping
        if (engine.cameraResetTarget) {
          const target = engine.cameraResetTarget;
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            target.x,
            8,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            target.y,
            8,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            target.z,
            8,
            dt
          );
          controls.target.set(0, 0, 0);
          if (camera.position.distanceTo(target) < 0.02) {
            camera.position.copy(target);
            engine.cameraResetTarget = null;
          } else {
            keepAnimating = true;
          }
        }

        // Start next queued turn if idle
        if (!engine.activeTurn && engine.moveQueue.length > 0) {
          engine.touchIdle();
          const next = engine.moveQueue.shift()!;
          const spec = MOVE_SPECS[next.move];
          const layerCubies = getCubiesInLayer(spec.axis, spec.layerCoord);
          for (const c of layerCubies) {
            pivotGroup.attach(c);
          }
          if (!next.silent) {
            soundEngine.playTurn(next.speed);
          }
          engine.activeTurn = {
            spec,
            item: next,
            progress: 0,
            duration: Math.max(0.065, 0.24 / next.speed),
            cubiesInLayer: layerCubies,
          };
          onAnimChangeRef.current?.(true);
        }

        // Advance active turn
        if (engine.activeTurn) {
          keepAnimating = true;
          const turn = engine.activeTurn;
          turn.progress = Math.min(1, turn.progress + dt / turn.duration);
          const t = turn.progress;
          const eased =
            t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

          _axisVec.set(
            turn.spec.axis === 'x' ? 1 : 0,
            turn.spec.axis === 'y' ? 1 : 0,
            turn.spec.axis === 'z' ? 1 : 0
          );
          pivotGroup.quaternion.setFromAxisAngle(
            _axisVec,
            turn.spec.angle * eased
          );

          if (turn.progress >= 1) {
            finalizeTurn(turn.spec, turn.cubiesInLayer);
            const finishedItem = turn.item;
            engine.activeTurn = null;
            engine.lastActivityAt = now;
            finishedItem.onEachMoveDone?.(
              finishedItem.move,
              finishedItem.index
            );
            if (finishedItem.isLastInBatch) {
              finishedItem.onComplete?.();
            }
            if (engine.moveQueue.length === 0) {
              onAnimChangeRef.current?.(false);
            } else {
              keepAnimating = true;
            }
          }
        }

        // 10-second idle auto-rotation showcase (disabled when view is locked)
        const idleElapsed = now - engine.lastActivityAt;
        const canAutoRotate =
          !viewLockedRef.current &&
          idleElapsed >= IDLE_ROTATE_DELAY_MS &&
          !engine.activeTurn &&
          engine.moveQueue.length === 0 &&
          !engine.isPointerDragging &&
          !engine.cameraResetTarget &&
          !previewGroup.visible;

        if (canAutoRotate) {
          controls.autoRotate = true;
          keepAnimating = true;
        } else if (controls.autoRotate) {
          controls.autoRotate = false;
        }

        if (previewGroup.visible) {
          keepAnimating = true;
        }

        return keepAnimating;
      }

      function requestRender() {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame((now) => {
          const dt = Math.min(
            0.05,
            Math.max(0.001, (now - lastTimestamp) / 1000)
          );
          lastTimestamp = now;
          renderDirty = false;

          const simActive = stepSimulation(dt, now);
          const controlsMoved = controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty || simActive || controlsMoved) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      const engine = {
        scene,
        camera,
        controls,
        cubeRoot,
        pivotGroup,
        cubies,
        previewGroup,
        moveQueue: [] as QueuedMove[],
        activeTurn: null as {
          spec: (typeof MOVE_SPECS)[MoveNotation];
          item: QueuedMove;
          progress: number;
          duration: number;
          cubiesInLayer: THREE.Group[];
        } | null,
        cameraResetTarget: null as THREE.Vector3 | null,
        lastActivityAt: performance.now(),
        isPointerDragging: false,
        requestRender,
        updatePreview,
        applyInstantMove,
        resetAllCubies,
        checkIsSolved,
        touchIdle() {
          engine.lastActivityAt = performance.now();
          if (controls.autoRotate) {
            controls.autoRotate = false;
          }
        },
      };
      engineRef.current = engine;

      // Wake up idle auto-rotation after 10s of stillness
      const idleCheckTimer = window.setInterval(() => {
        if (
          !viewLockedRef.current &&
          !controls.autoRotate &&
          !engine.activeTurn &&
          engine.moveQueue.length === 0 &&
          !engine.isPointerDragging &&
          !previewGroup.visible &&
          performance.now() - engine.lastActivityAt >= IDLE_ROTATE_DELAY_MS
        ) {
          requestRender();
        }
      }, 500);

      const onControlsStart = () => {
        engine.cameraResetTarget = null;
        engine.isPointerDragging = true;
        engine.touchIdle();
      };
      const onControlsEnd = () => {
        engine.isPointerDragging = false;
        engine.touchIdle();
      };
      const onControlsChange = () => {
        requestRender();
      };
      controls.addEventListener('start', onControlsStart);
      controls.addEventListener('end', onControlsEnd);
      controls.addEventListener('change', onControlsChange);

      // Raycasting for Direct 3D Face Swipe
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let activeDrag: {
        startX: number;
        startY: number;
        hitPoint: THREE.Vector3;
        worldNormal: THREE.Vector3;
        gridPos: { x: -1 | 0 | 1; y: -1 | 0 | 1; z: -1 | 0 | 1 };
        consumed: boolean;
      } | null = null;

      function getCanvasNdc(clientX: number, clientY: number) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      }

      function snapNormalToCardinal(v: THREE.Vector3) {
        const ax = Math.abs(v.x);
        const ay = Math.abs(v.y);
        const az = Math.abs(v.z);
        if (ax >= ay && ax >= az) v.set(Math.sign(v.x) || 1, 0, 0);
        else if (ay >= ax && ay >= az) v.set(0, Math.sign(v.y) || 1, 0);
        else v.set(0, 0, Math.sign(v.z) || 1);
      }

      let orbitSuspendedForSwipe = false;

      function onPointerDown(e: PointerEvent) {
        engine.touchIdle();

        if (viewLockedRef.current) {
          controls.enabled = false;
        }

        if (disabledRef.current || interactionModeRef.current !== 'swipe') {
          return;
        }

        getCanvasNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(raycastTargets, false);
        if (hits.length > 0) {
          // Disable OrbitControls in capture phase before OrbitControls sees this pointerdown
          controls.enabled = false;
          orbitSuspendedForSwipe = true;
          engine.isPointerDragging = true;

          if (engine.activeTurn || engine.moveQueue.length > 0) {
            return;
          }

          const hit = hits[0];
          const hitFace = hit.face;
          if (!hitFace) return;
          const cubie = hit.object.parent as THREE.Group | null;
          if (!cubie || !cubie.userData?.gridPos) return;

          _mat3.getNormalMatrix(hit.object.matrixWorld);
          const worldNormal = hitFace.normal
            .clone()
            .applyMatrix3(_mat3)
            .normalize();
          snapNormalToCardinal(worldNormal);

          activeDrag = {
            startX: e.clientX,
            startY: e.clientY,
            hitPoint: hit.point.clone(),
            worldNormal,
            gridPos: { ...(cubie.userData as CubieData).gridPos },
            consumed: false,
          };
        }
      }

      function projectToScreen(point: THREE.Vector3): { x: number; y: number } {
        const rect = renderer.domElement.getBoundingClientRect();
        _vecB.copy(point).project(camera);
        return {
          x: ((_vecB.x + 1) / 2) * rect.width,
          y: ((-_vecB.y + 1) / 2) * rect.height,
        };
      }

      function onPointerMove(e: PointerEvent) {
        if (!activeDrag || activeDrag.consumed) return;
        engine.touchIdle();
        const dx = e.clientX - activeDrag.startX;
        const dy = e.clientY - activeDrag.startY;
        const dist = Math.hypot(dx, dy);
        if (dist < 16) return;

        const drag2D = new THREE.Vector2(dx / dist, dy / dist);
        const n = activeDrag.worldNormal;

        const t1 =
          Math.abs(n.x) > 0.5
            ? new THREE.Vector3(0, 1, 0)
            : new THREE.Vector3(1, 0, 0);
        const t2 = new THREE.Vector3().crossVectors(n, t1).normalize();

        const p0 = projectToScreen(activeDrag.hitPoint);
        const p1 = projectToScreen(_vecC.copy(activeDrag.hitPoint).add(t1));
        const p2 = projectToScreen(_vecC.copy(activeDrag.hitPoint).add(t2));

        const s1 = new THREE.Vector2(p1.x - p0.x, p1.y - p0.y).normalize();
        const s2 = new THREE.Vector2(p2.x - p0.x, p2.y - p0.y).normalize();

        const dot1 = drag2D.dot(s1);
        const dot2 = drag2D.dot(s2);

        const chosenTangent =
          Math.abs(dot1) >= Math.abs(dot2)
            ? t1.clone().multiplyScalar(Math.sign(dot1) || 1)
            : t2.clone().multiplyScalar(Math.sign(dot2) || 1);

        const rotAxis = new THREE.Vector3().crossVectors(n, chosenTangent);
        snapNormalToCardinal(rotAxis);

        let axisName: 'x' | 'y' | 'z' = 'y';
        if (Math.abs(rotAxis.x) > 0.5) axisName = 'x';
        else if (Math.abs(rotAxis.z) > 0.5) axisName = 'z';

        let coord = activeDrag.gridPos[axisName];
        if (coord === 0) {
          coord = camera.position[axisName] >= 0 ? 1 : -1;
        }

        const desiredAngleSign = Math.sign(rotAxis[axisName]);
        const matched = (
          Object.values(MOVE_SPECS) as Array<(typeof MOVE_SPECS)[MoveNotation]>
        ).find(
          (spec) =>
            spec.axis === axisName &&
            spec.layerCoord === coord &&
            Math.sign(spec.angle) === desiredAngleSign
        );

        activeDrag.consumed = true;
        activeDrag = null;

        if (matched) {
          onUserSwipeMoveRef.current(matched.notation);
        }
      }

      function onPointerUp() {
        if (activeDrag || orbitSuspendedForSwipe) {
          activeDrag = null;
          orbitSuspendedForSwipe = false;
          engine.isPointerDragging = false;
          controls.enabled = !viewLockedRef.current;
          engine.touchIdle();
        }
      }

      const canvas = renderer.domElement;
      canvas.addEventListener('pointerdown', onPointerDown, true);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const cw = entry.contentRect.width;
          const ch = entry.contentRect.height;
          if (cw > 0 && ch > 0) {
            camera.aspect = cw / ch;
            camera.updateProjectionMatrix();
            renderer.setSize(cw, ch);
            requestRender();
          }
        }
      });
      resizeObserver.observe(container);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();

      return () => {
        window.clearInterval(idleCheckTimer);
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlsStart);
        controls.removeEventListener('end', onControlsEnd);
        controls.removeEventListener('change', onControlsChange);
        canvas.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);

        controls.dispose();
        clearPreviewMeshes();
        coreGeo.dispose();
        coreMat.dispose();
        bodyGeo.dispose();
        stickerGeo.dispose();
        plasticMat.dispose();
        Object.values(stickerTextures).forEach((t) => t.dispose());
        Object.values(stickerMaterials).forEach((m) => m.dispose());
        shadowGeo.dispose();
        shadowMat.dispose();
        floorTex.dispose();
        envTexture.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    useEffect(() => {
      engineRef.current?.updatePreview(previewMove);
    }, [previewMove]);

    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.controls.enabled = !isViewLocked;
      if (isViewLocked) {
        eng.controls.autoRotate = false;
        eng.isPointerDragging = false;
      } else {
        eng.touchIdle();
      }
      eng.requestRender();
    }, [isViewLocked]);

    useImperativeHandle(ref, () => ({
      enqueueMoves(moves, options) {
        const eng = engineRef.current;
        if (!eng || moves.length === 0) {
          options?.onComplete?.();
          return;
        }
        eng.touchIdle();
        const speed = options?.speed ?? 1;
        const silent = options?.silent ?? false;
        moves.forEach((move, idx) => {
          eng.moveQueue.push({
            move,
            speed,
            silent,
            index: idx,
            onEachMoveDone: options?.onEachMoveDone,
            onComplete: options?.onComplete,
            isLastInBatch: idx === moves.length - 1,
          });
        });
        eng.requestRender();
      },
      applyInstantMoves(moves) {
        const eng = engineRef.current;
        if (!eng) return;
        for (const m of moves) {
          eng.applyInstantMove(m);
        }
      },
      resetCube() {
        engineRef.current?.resetAllCubies();
      },
      resetCamera() {
        const eng = engineRef.current;
        if (!eng) return;
        eng.touchIdle();
        eng.cameraResetTarget = DEFAULT_CAM_POS.clone();
        eng.requestRender();
      },
      isSolved() {
        return engineRef.current?.checkIsSolved() ?? true;
      },
      isAnimating() {
        const eng = engineRef.current;
        if (!eng) return false;
        return Boolean(eng.activeTurn || eng.moveQueue.length > 0);
      },
      clearQueue() {
        const eng = engineRef.current;
        if (!eng) return;
        eng.moveQueue.length = 0;
      },
      touchIdleTimer() {
        engineRef.current?.touchIdle();
      },
    }));

    return (
      <div className="relative w-full h-full overflow-hidden rounded-2xl border border-white/10 bg-[#070b14] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]">
        {/* Isolated WebGL mount container */}
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />

        {contextLost && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
            <p className="text-base font-semibold text-slate-100">
              3D Graphics Context Paused
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Restoring WebGL canvas automatically...
            </p>
          </div>
        )}

        {/* Top Canvas Controls: Swipe/Orbit toggle on left, Timer/Moves + Reset View on right */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 sm:top-3.5 sm:left-3.5 sm:right-3.5 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0d1424]/95 p-1 shadow-[0_10px_28px_rgba(0,0,0,0.65)]">
            <button
              type="button"
              onClick={() => {
                engineRef.current?.touchIdle();
                onChangeInteractionMode('swipe');
              }}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold transition-all active:translate-y-[1px] ${
                interactionMode === 'swipe'
                  ? 'bg-emerald-500 text-slate-950 shadow-[0_4px_14px_rgba(16,185,129,0.45)]'
                  : 'text-slate-300 shadow-sm hover:bg-slate-800 hover:text-white'
              }`}
              title="Drag directly on a cube face to rotate its layer"
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Swipe Layer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.touchIdle();
                setIsViewLocked(false);
                onChangeInteractionMode('orbit');
              }}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold transition-all active:translate-y-[1px] ${
                interactionMode === 'orbit'
                  ? 'bg-sky-500 text-slate-950 shadow-[0_4px_14px_rgba(14,165,233,0.45)]'
                  : 'text-slate-300 shadow-sm hover:bg-slate-800 hover:text-white'
              }`}
              title="Orbit camera 360° around the cube"
            >
              <Orbit className="h-3.5 w-3.5" />
              <span>Orbit Camera</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {timerLabel && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0d1424]/90 px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs shadow-[0_6px_18px_rgba(0,0,0,0.5)]">
                <span className="font-mono font-bold text-white tabular-nums">
                  {timerLabel}
                </span>
                {movesLabel && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                      {movesLabel}
                    </span>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const eng = engineRef.current;
                if (!eng) return;
                eng.touchIdle();
                eng.cameraResetTarget = DEFAULT_CAM_POS.clone();
                eng.requestRender();
              }}
              className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-white/15 bg-[#0d1424]/95 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-slate-200 shadow-[0_6px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.1)] transition-all hover:bg-slate-800 hover:text-white active:translate-y-[1px]"
              title="Reset camera angle"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset View</span>
            </button>
          </div>
        </div>

        {/* Bottom-Left subtle gesture & keyboard guide */}
        <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 hidden sm:flex items-center gap-2 rounded-lg border border-white/10 bg-[#0d1424]/90 px-3 py-1.5 text-xs text-slate-300 shadow-[0_8px_20px_rgba(0,0,0,0.5)]">
          <span>
            {isViewLocked
              ? 'View locked · Swipe any face to turn'
              : interactionMode === 'swipe'
                ? 'Drag face to turn · Drag backdrop to orbit'
                : 'Drag anywhere to orbit 360° · Scroll to zoom'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-emerald-300">Keys: U D L R F B</span>
        </div>

        {/* Bottom-Right View Lock Button right beside the 3D Cube */}
        <button
          type="button"
          onClick={() => {
            setIsViewLocked((prev) => {
              const next = !prev;
              if (next && interactionMode === 'orbit') {
                onChangeInteractionMode('swipe');
              }
              return next;
            });
          }}
          aria-pressed={isViewLocked}
          title={
            isViewLocked
              ? 'Unlock cube angle so you can orbit again'
              : 'Lock current cube angle for steady layer swiping'
          }
          className={`absolute bottom-2.5 right-2.5 sm:bottom-3.5 sm:right-3.5 z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-semibold transition-all active:translate-y-[1px] ${
            isViewLocked
              ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 shadow-[0_8px_22px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-amber-500/30'
              : 'border-white/15 bg-[#0d1424]/95 text-slate-200 shadow-[0_6px_18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.1)] hover:bg-slate-800 hover:text-white'
          }`}
        >
          {isViewLocked ? (
            <>
              <Lock className="h-3.5 w-3.5 text-amber-300" />
              <span>Locked</span>
            </>
          ) : (
            <>
              <Unlock className="h-3.5 w-3.5 text-slate-300" />
              <span>Lock</span>
            </>
          )}
        </button>
      </div>
    );
  }
);