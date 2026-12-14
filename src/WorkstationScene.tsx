import { play } from './sfx';
import { bindHandheld, type Feedback } from './handheld';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  AgXToneMapping,
  BackSide,
  Object3D,
  TextureLoader,
  SRGBColorSpace,
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { animateBus, arrangeDesk, busDuration, busLanding } from './nightDesk';
import { assetUrl } from './assetUrl';
import portfolio from './content/portfolio.json';
import { compact, desktop } from './content/desk-framing.json';
import type { DeskDestination } from './portfolioRoutes';

const cameraPosition = new Vector3().fromArray(desktop.position);
const cameraPoint = new Vector3().fromArray(desktop.target);
const worldUp = new Vector3(0, 1, 0);
const entranceDuration = 1.5;
const wallpaperFadeDuration = .6;
const zoomDuration = 0.85;
const targetGroups: Record<DeskDestination, string> = {
  work: 'Laptop',
  games: 'Handheld',
  experience: 'Notebook',
};

type CornerTriple = [Vector3, Vector3, Vector3];

type CameraPose = {
  pos: Vector3;
  quat: Quaternion;
  fov: number;
};

const lampTarget = new Object3D();
lampTarget.position.set(-.32, 0, .012);
lampTarget.updateMatrixWorld();
const models = [assetUrl(portfolio.desk.model), assetUrl('models/night.glb')];
useLoader.preload(GLTFLoader, models);
const skyUrl = assetUrl('models/suburb.jpg');
useLoader.preload(TextureLoader, skyUrl);

type Props = {
  lampOn: boolean;
  launch: number;
  busButton: RefObject<HTMLButtonElement | null>;
  focus: DeskDestination | null;
  activeDestination: DeskDestination | null;
  renderedDestination: DeskDestination | null;
  projected: boolean;
  entered: boolean;
  entranceSettled: boolean;
  reducedMotion: boolean;
  lockScreen: RefObject<HTMLDivElement | null>;
  phoneScreen: RefObject<HTMLDivElement | null>;
  deviceScreen: RefObject<HTMLDivElement | null>;
  feedback: RefObject<Feedback | null>;
  handheldControls: RefObject<HTMLDivElement | null>;
  onReady: () => void;
  onSettled: () => void;
  onZoomSettled: (destination: DeskDestination | null) => void;
  onFailure: () => void;
};

function measureScreen(el: HTMLDivElement | null) {
  if (!el) return null;
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  return width && height ? { el, width, height } : null;
}

type ScreenSize = NonNullable<ReturnType<typeof measureScreen>>;

function projectPlaneToElement(
  screen: ScreenSize,
  corners: CornerTriple,
  camera: PerspectiveCamera,
  width: number,
  height: number,
  projected: [Vector4, Vector4, Vector4],
) {
  for (let i = 0; i < 3; i++) {
    const corner = corners[i];
    const point = projected[i];
    point.set(corner.x, corner.y, corner.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    point.x = (point.x + point.w) * width / 2;
    point.y = (point.w - point.y) * height / 2;
  }
  const [origin, right, bottom] = projected;
  if (origin.w <= 0.0001) return;
  // Keep the homogeneous w component so the HTML follows the glass in perspective.
  const { el } = screen;
  right.sub(origin).divideScalar(screen.width * origin.w);
  bottom.sub(origin).divideScalar(screen.height * origin.w);
  el.style.transform = `matrix3d(${right.x},${right.y},0,${right.w},${bottom.x},${bottom.y},0,${bottom.w},0,0,1,0,${origin.x / origin.w},${origin.y / origin.w},0,1)`;
}

function getMeshDisplayCorners(mesh: Mesh): CornerTriple {
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!;
  return [
    new Vector3(box.min.x, box.max.y, box.min.z).applyMatrix4(mesh.matrixWorld),
    new Vector3(box.max.x, box.max.y, box.min.z).applyMatrix4(mesh.matrixWorld),
    new Vector3(box.min.x, box.max.y, box.max.z).applyMatrix4(mesh.matrixWorld),
  ];
}

function basisToQuaternion(right: Vector3, up: Vector3, normal: Vector3, target: Quaternion, mat: Matrix4) {
  mat.makeBasis(right, up, normal);
  target.setFromRotationMatrix(mat);
}

function Desk({
  lampOn,
  launch,
  busButton,
  focus,
  activeDestination,
  renderedDestination,
  projected,
  entered,
  entranceSettled,
  reducedMotion,
  lockScreen,
  phoneScreen,
  deviceScreen,
  feedback,
  handheldControls,
  onReady,
  onSettled,
  onZoomSettled,
  onFailure,
}: Props) {
  const [{ scene }, { scene: props }] = useLoader(GLTFLoader, models);
  const sky = useLoader(TextureLoader, skyUrl);
  sky.colorSpace = SRGBColorSpace;
  sky.repeat.y = 6; // Clamp the upper sky above the skyline on portrait screens.
  const night = useMemo(() => arrangeDesk(scene, props), [scene, props]);
  const busStart = useRef(-Infinity);
  const impactPending = useRef(false);
  const lastLaunch = useRef(launch);
  const { camera, size, gl, scene: threeScene, invalidate, setDpr } = useThree();
  useLayoutEffect(() => {
    if (!projected || activeDestination !== 'games') return;
    const hardware = bindHandheld(scene, invalidate, reducedMotion);
    feedback.current = hardware.feedback;
    return () => {
      feedback.current = null;
      hardware.dispose();
      invalidate();
    };
  }, [scene, feedback, invalidate, projected, activeDestination, reducedMotion]);

  useLayoutEffect(() => {
    threeScene.environmentIntensity = lampOn ? .85 : .58;
    // Respond immediately even when the scene is waiting on the next vapor tick.
    invalidate();
  }, [launch, lampOn, threeScene, invalidate, entered]);
  const framing = size.width < 840 ? compact : desktop;

  const compiled = useRef(false);
  const started = useRef(false);
  const settled = useRef(false);
  const elapsed = useRef(activeDestination !== null ? entranceDuration : 0);
  const projectionKey = useRef('');
  const readyFrame = useRef(0);
  const wallpaperStart = useRef<number | null>(null);
  const outlineTarget = useRef<DeskDestination | null>(null);
  const outlineOpacity = useRef(0);

  const zoomTarget = useRef<DeskDestination | null>(activeDestination);
  const zoomT = useRef(1);
  const zoomNotified = useRef(activeDestination === null);
  const notebookOpen = useRef(activeDestination === 'experience' ? 1 : 0);
  const isInitialMount = useRef(true);

  const fromPose = useRef<CameraPose>({
    pos: cameraPosition.clone(),
    quat: new Quaternion(),
    fov: desktop.fov,
  });
  const ambientTime = useRef(0);
  const ambientTimer = useRef<number | null>(null);

  const ambientEffects = useMemo(() => {
    // 1. Subtle warm floating dust motes inside the lamp light cone
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const count = 38;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4);
    const coneTop = new Vector3(-.454, .242, -.148);
    const coneBottom = new Vector3(-.315, .028, -.014);
    const axisDir = coneBottom.clone().sub(coneTop).normalize();
    const axisU = new Vector3().crossVectors(axisDir, new Vector3(0, 0, 1)).normalize();
    const axisV = new Vector3().crossVectors(axisDir, axisU).normalize();
    const pt = new Vector3();

    for (let i = 0; i < count; i++) {
      const t = 0.08 + 0.88 * rand();
      const maxR = MathUtils.lerp(0.03, 0.155, t);
      const r = maxR * Math.sqrt(rand());
      const angle = rand() * Math.PI * 2;
      pt.lerpVectors(coneTop, coneBottom, t)
        .addScaledVector(axisU, Math.cos(angle) * r)
        .addScaledVector(axisV, Math.sin(angle) * r);
      positions[i * 3] = pt.x;
      positions[i * 3 + 1] = pt.y;
      positions[i * 3 + 2] = pt.z;

      const edgeWeight = Math.sin(Math.PI * t) * (1 - 0.35 * (r / maxR));
      seeds[i * 4] = rand();
      seeds[i * 4 + 1] = 0.28 + 0.27 * rand();
      seeds[i * 4 + 2] = 12 + 12 * rand();
      seeds[i * 4 + 3] = edgeWeight;
    }

    const dustGeo = new BufferGeometry();
    dustGeo.setAttribute('position', new Float32BufferAttribute(positions, 3));
    dustGeo.setAttribute('aSeed', new Float32BufferAttribute(seeds, 4));
    const dustMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float drift = uTime * aSeed.y + aSeed.x * 6.28318;
          p.x += sin(drift) * 0.012;
          p.y += cos(drift * 0.8 + aSeed.x * 3.1) * 0.008;
          p.z += sin(drift * 1.15 + 1.7) * 0.012;

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(aSeed.z * uPixelRatio / max(0.25, -mvPos.z), 1.8, 5.4);
          vAlpha = aSeed.w * (0.30 + 0.70 * (0.5 + 0.5 * sin(uTime * (0.7 + aSeed.y) + aSeed.x * 6.28318)));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;

        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.0, d);
          float glow = core * core;
          vec3 col = mix(vec3(1.0, 0.74, 0.36), vec3(1.0, 0.95, 0.84), smoothstep(0.32, 0.0, d));
          float a = glow * vAlpha * 0.58 * uOpacity;
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const dustPoints = new Points(dustGeo, dustMat);
    dustPoints.renderOrder = 2;
    dustPoints.frustumCulled = false;

    // 2. Lightweight procedural wavy silk coffee vapor filaments (2-triangle billboard)
    const steamGeo = new PlaneGeometry(0.115, 0.165, 1, 1);
    steamGeo.translate(0, 0.0825, 0);
    const steamMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: DoubleSide,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;

        void main() {
          vUv = uv;
          const vec3 anchor = vec3(-.285, .073, -.061);
          vec3 plumeUp = normalize(vec3(-0.07, 0.91, -0.40));
          vec3 toCam = normalize(cameraPosition - anchor);
          vec3 right = normalize(cross(plumeUp, toCam));
          vec3 worldPos = anchor + right * position.x + plumeUp * position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          return noise(p) * 0.55
            + noise(p * 2.07 + vec2(3.1, 5.7)) * 0.30
            + noise(p * 4.31 + vec2(7.4, 1.9)) * 0.15;
        }

        void main() {
          float y = vUv.y;
          float t = uTime * 0.42;
          float warpAmp = smoothstep(0.04, 0.68, y);

          vec2 q = vec2(
            fbm(vUv * vec2(2.2, 2.0) - vec2(0.0, t * 0.42)) - 0.5,
            fbm(vUv * vec2(2.2, 2.0) + vec2(4.3, 1.7 - t * 0.36)) - 0.5
          );
          vec2 r = vec2(
            fbm(vUv * vec2(3.1, 2.8) + q * 1.9 - vec2(0.0, t * 0.58)) - 0.5,
            fbm(vUv * vec2(3.1, 2.8) + q * 1.9 + vec2(2.9, 5.1 - t * 0.50)) - 0.5
          );

          // Main curling plume
          float cx = 0.45 + sin(y * 5.6 - t * 1.15) * 0.052 * y + q.x * 0.25 * warpAmp;
          float dx = vUv.x - cx;

          float s1 = exp(-pow((dx + (q.x * 0.09 + r.x * 0.04) * warpAmp + 0.014 * sin(y * 8.5 - t * 1.35)) / mix(0.011, 0.029, y), 2.0));
          float s2 = exp(-pow((dx + (q.x * 0.12 - r.y * 0.045) * warpAmp - 0.016 * cos(y * 7.2 - t * 1.05)) / mix(0.009, 0.027, y), 2.0));
          float s3 = exp(-pow((dx + (r.x * 0.07 + q.y * 0.05) * warpAmp) / mix(0.013, 0.032, y), 2.0));
          float strands = s1 * 0.65 + s2 * 0.55 + s3 * 0.45;

          float spread = mix(0.045, 0.22, smoothstep(0.0, 0.85, y));
          float env = exp(-(dx * dx) / (spread * spread));
          float wavePhase = dx * 28.0 + r.x * 5.4 + q.y * 3.4 + sin(y * 7.5 - t * 0.9) * 1.1;
          float fold = pow(0.5 + 0.5 * cos(wavePhase), 6.0);
          float veil = pow(0.5 + 0.5 * cos(wavePhase * 0.55 + 1.2), 3.0) * 0.25;
          float ribbons = env * (fold * 1.05 + veil) * smoothstep(0.14, 0.44, y);

          // Delicate secondary curl to the right (emerging from inside the cup)
          float cx2 = 0.61 + sin(y * 7.0 - t * 1.25 + 1.4) * 0.032 * y + r.y * 0.14 * warpAmp;
          float dx2 = vUv.x - cx2;
          float env2 = exp(-(dx2 * dx2) / pow(mix(0.018, 0.085, y), 2.0));
          float fold2 = pow(0.5 + 0.5 * cos(dx2 * 32.0 + r.x * 4.4 - q.x * 2.2), 5.0);
          float wisp2 = env2 * (fold2 * 0.85 + 0.14) * smoothstep(0.06, 0.24, y) * smoothstep(0.68, 0.28, y);

          float vMask = smoothstep(0.0, 0.10, y) * smoothstep(1.0, 0.28, y);
          float hMask = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float ridge = (strands * smoothstep(0.72, 0.15, y) * 0.85 + ribbons + wisp2 * 0.72) * vMask * hMask;
          float a = clamp(ridge * 0.46, 0.0, 0.50) * uOpacity;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vec3(0.96, 0.94, 0.91), a);
        }
      `,
    });
    const steamMesh = new Mesh(steamGeo, steamMat);
    steamMesh.renderOrder = 2;
    steamMesh.frustumCulled = false;

    return { dustGeo, dustMat, dustPoints, steamGeo, steamMat, steamMesh };
  }, []);

  useEffect(() => () => {
    ambientEffects.dustGeo.dispose();
    ambientEffects.dustMat.dispose();
    ambientEffects.steamGeo.dispose();
    ambientEffects.steamMat.dispose();
  }, [ambientEffects]);

  useEffect(() => {
    const clearTick = () => {
      if (ambientTimer.current !== null) {
        window.clearTimeout(ambientTimer.current);
        ambientTimer.current = null;
      }
    };
    const onVisibility = () => {
      if (document.hidden) clearTick();
      else if (activeDestination === null && !reducedMotion) invalidate();
    };
    if (activeDestination !== null || reducedMotion) clearTick();
    else invalidate();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTick();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeDestination, reducedMotion, invalidate]);

  const sceneNodes = useMemo(() => {
    scene.updateMatrixWorld(true);

    const phoneDisplay = scene.getObjectByName('Phone_Display');
    if (!(phoneDisplay instanceof Mesh)) throw Error('Missing phone display mesh');
    const screenCorners = getMeshDisplayCorners(phoneDisplay);

    const handheldNode = scene.getObjectByName('Handheld');
    const handheldDisplay = scene.getObjectByName('Handheld_Display');
    if (!handheldNode || !(handheldDisplay instanceof Mesh)) throw Error('Missing Handheld display mesh');
    const handheldScreenCorners = getMeshDisplayCorners(handheldDisplay);
    const right = handheldScreenCorners[1].clone().sub(handheldScreenCorners[0]).normalize();
    const up = handheldScreenCorners[0].clone().sub(handheldScreenCorners[2]).normalize();
    const center = handheldScreenCorners[1].clone().lerp(handheldScreenCorners[2], .5);
    const faceCorner = (x: number, y: number) => center.clone().addScaledVector(right, x).addScaledVector(up, y);
    const handheldFaceCorners: CornerTriple = [
      faceCorner(-.118, .051), faceCorner(.118, .051), faceCorner(-.118, -.051),
    ];
    const handheldPoseBase = {
      center, right, up,
      normal: new Vector3().crossVectors(right, up),
      fitW: .255,
      fitH: .125,
    };

    const wallpaper = scene.getObjectByName('Laptop_Wallpaper');
    if (!(wallpaper instanceof Mesh)) throw Error('Missing laptop wallpaper');
    wallpaper.geometry.computeBoundingBox();
    const { min, max } = wallpaper.geometry.boundingBox!;
    const laptopScreenCorners: CornerTriple = [
      new Vector3(min.x, max.y, 0), new Vector3(max.x, max.y, 0), new Vector3(min.x, min.y, 0),
    ];
    for (const corner of laptopScreenCorners) corner.applyMatrix4(wallpaper.matrixWorld);
    const laptopRight = laptopScreenCorners[1].clone().sub(laptopScreenCorners[0]).normalize();
    const laptopDown = laptopScreenCorners[2].clone().sub(laptopScreenCorners[0]).normalize();
    const laptopUp = laptopDown.clone().negate();
    const laptopNormal = new Vector3().crossVectors(laptopRight, laptopUp).normalize();
    const laptopCenter = laptopScreenCorners[1].clone().add(laptopScreenCorners[2]).multiplyScalar(0.5);
    const laptopPoseBase = {
      center: laptopCenter,
      right: laptopRight,
      up: laptopUp,
      normal: laptopNormal,
      fitW: .46,
      fitH: .27,
    };

    const notebookNode = scene.getObjectByName('Notebook');
    const notebookFrontCover = scene.getObjectByName('Notebook_FrontCover');
    const notebookPages = scene.getObjectByName('Notebook_Pages');
    const notebookStrap = scene.getObjectByName('Notebook_Strap');
    if (!notebookNode || !notebookFrontCover || !(notebookPages instanceof Mesh) || !notebookStrap) {
      throw Error('Missing Notebook nodes');
    }
    const notebookPoseBase = {
      center: new Vector3(-.046, .0195, 0).applyQuaternion(night.opened).add(night.reading),
      right: new Vector3(1, 0, 0),
      up: new Vector3(0, 1, 0),
      normal: new Vector3(0, 0, 1),
      fitW: 0.344,
      fitH: 0.22,
    };

    return {
      screenCorners,
      handheldScreenCorners,
      handheldFaceCorners,
      handheldPoseBase,
      laptopScreenCorners,
      laptopPoseBase,
      notebookNode,
      notebookFrontCover,
      notebookPages,
      notebookStrap,
      notebookPoseBase,
      notebookLocalCorners: [
        new Vector3(-0.207, 0.0195, -0.099),
        new Vector3(0.073, 0.0195, -0.099),
        new Vector3(-0.207, 0.0195, 0.099),
      ] as CornerTriple,
    };
  }, [scene]);

  // Crop the wallpaper to the viewport aspect. This same rectangle defines
  // both the opening camera frustum and the projection of the loading HTML.
  const lock = useMemo(() => {
    const { laptopScreenCorners: corners, laptopPoseBase: pose } = sceneNodes;
    const aspect = size.width / size.height;
    const displayWidth = corners[0].distanceTo(corners[1]);
    const displayHeight = corners[0].distanceTo(corners[2]);
    const height = Math.min(displayHeight, displayWidth / aspect);
    const corner = (x: number, y: number) => pose.center.clone()
      .addScaledVector(pose.right, x * height * aspect).addScaledVector(pose.up, y * height);
    const distance = height / (2 * Math.tan(MathUtils.degToRad(desktop.fov / 2)));
    return {
      displayAspect: displayWidth / displayHeight,
      corners: [corner(-.5, .5), corner(.5, .5), corner(-.5, -.5)] as CornerTriple,
      position: pose.center.clone().addScaledVector(pose.normal, distance),
      rotation: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(pose.right, pose.up, pose.normal)),
    };
  }, [sceneNodes, size.width, size.height]);

  const scratch = useMemo(() => ({
    phoneProjected: [new Vector4(), new Vector4(), new Vector4()] as [Vector4, Vector4, Vector4],
    screenProjected: [new Vector4(), new Vector4(), new Vector4()] as [Vector4, Vector4, Vector4],
    controlsProjected: [new Vector4(), new Vector4(), new Vector4()] as [Vector4, Vector4, Vector4],
    notebookWorldCorners: [new Vector3(), new Vector3(), new Vector3()] as CornerTriple,
    restPos: new Vector3(),
    lookTarget: new Vector3(),
    restNormal: new Vector3(),
    restRight: new Vector3(),
    restUp: new Vector3(),
    restQuat: new Quaternion(),
    targetPos: new Vector3(),
    targetQuat: new Quaternion(),
    basisMat: new Matrix4(),
  }), []);

  // Only the viewport and mounted device change these border boxes. Read all
  // of them together, before the frame loop writes any projected transforms.
  const screens = useRef<Record<'intro' | 'phone' | 'device' | 'controls', ScreenSize | null>>({
    intro: null, phone: null, device: null, controls: null,
  });
  useLayoutEffect(() => {
    const intro = measureScreen(lockScreen.current);
    screens.current = {
      intro,
      phone: measureScreen(phoneScreen.current),
      device: projected ? measureScreen(deviceScreen.current) : null,
      controls: projected ? measureScreen(handheldControls.current) : null,
    };
    intro?.el.style.setProperty('--display-aspect', String(lock.displayAspect));
    projectionKey.current = '';
    invalidate();
  }, [lock, projected, renderedDestination, lockScreen, phoneScreen, deviceScreen, handheldControls, invalidate]);

  useEffect(() => {
    const innerPageGeo = new BoxGeometry(0.14, 0.0024, 0.198);
    const innerPage = new Mesh(innerPageGeo, sceneNodes.notebookPages.material);
    innerPage.position.set(0.07, -0.0025, 0);
    innerPage.visible = false;
    sceneNodes.notebookFrontCover.add(innerPage);

    return () => {
      sceneNodes.notebookFrontCover.remove(innerPage);
      innerPageGeo.dispose();
      sceneNodes.notebookNode.position.copy(night.rest);
      sceneNodes.notebookFrontCover.rotation.z = 0;
      sceneNodes.notebookStrap.visible = true;
    };
  }, [sceneNodes]);

  const outlineResources = useMemo(() => {
    const maskMaterial = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const maskRT = new WebGLRenderTarget(1, 1, {
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    const overlayScene = new Scene();
    const overlayCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new PlaneGeometry(2, 2);
    const quadMat = new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uMask: { value: maskRT.texture },
        uTexel: { value: new Vector2(1, 1) },
        uOpacity: { value: 0 },
        uScale: { value: 1 },
        uFrame: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMask;
        uniform vec2 uTexel;
        uniform float uOpacity;
        uniform float uScale;
        uniform float uFrame;
        varying vec2 vUv;

        float ringMax(float radius, int steps) {
          float m = 0.0;
          float stepAngle = 6.28318530718 / float(steps);
          for (int i = 0; i < 16; i++) {
            if (i >= steps) break;
            float a = float(i) * stepAngle;
            vec2 offset = vec2(cos(a), sin(a)) * radius * uTexel;
            m = max(m, texture2D(uMask, vUv + offset).r);
          }
          return m;
        }

        float ringAvg(float radius, int steps) {
          float sum = 0.0;
          float stepAngle = 6.28318530718 / float(steps);
          for (int i = 0; i < 16; i++) {
            if (i >= steps) break;
            float a = float(i) * stepAngle;
            vec2 offset = vec2(cos(a), sin(a)) * radius * uTexel;
            sum += texture2D(uMask, vUv + offset).r;
          }
          return sum / float(steps);
        }

        void main() {
          float center = texture2D(uMask, vUv).r;
          if (center > 0.5) discard;

          vec2 pixel = vUv / uTexel;
          vec2 wobble = vec2(
            sin(pixel.y * 0.045 + uFrame * 2.1),
            sin(pixel.x * 0.052 + uFrame * 2.7)
          ) * 0.65 * uScale * uTexel;
          float inkCenter = texture2D(uMask, vUv + wobble).r;
          float r1 = ringMax(1.0 * uScale, 8);
          float rim = max(r1, ringMax((1.8 + 0.22 * sin(uFrame * 2.1 + pixel.x * 0.04 + pixel.y * 0.035)) * uScale, 16) * 0.9);
          float alpha = clamp(max(rim - inkCenter, 0.0), 0.0, 1.0) * uOpacity;
          if (alpha <= 0.002) discard;
          gl_FragColor = vec4(vec3(1.0), alpha);
        }
      `,
    });
    const quad = new Mesh(quadGeo, quadMat);
    quad.frustumCulled = false;
    overlayScene.add(quad);
    return {
      maskMaterial,
      maskRT,
      overlayScene,
      overlayCamera,
      quadGeo,
      quadMat,
      tmpSize: new Vector2(),
      tmpColor: new Color(),
    };
  }, []);

  useEffect(() => () => {
    outlineResources.maskMaterial.dispose();
    outlineResources.maskRT.dispose();
    outlineResources.quadGeo.dispose();
    outlineResources.quadMat.dispose();
  }, [outlineResources]);

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !size.width || !size.height) return;
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    setDpr(Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(3_200_000 / (size.width * size.height))));
    invalidate();
  }, [camera, size.width, size.height, invalidate, setDpr]);

  useEffect(() => {
    if (focus && !activeDestination) outlineTarget.current = focus;
    invalidate();
  }, [focus, activeDestination, projected, renderedDestination, invalidate]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      zoomTarget.current = activeDestination;
      if (activeDestination !== null) {
        elapsed.current = entranceDuration;
        zoomT.current = 1;
        zoomNotified.current = false;
        notebookOpen.current = activeDestination === 'experience' ? 1 : 0;
      }
      invalidate();
      return;
    }

    if (camera instanceof PerspectiveCamera) {
      fromPose.current.pos.copy(camera.position);
      fromPose.current.quat.copy(camera.quaternion);
      fromPose.current.fov = camera.fov;
    }
    if (activeDestination !== null && elapsed.current < entranceDuration) {
      elapsed.current = entranceDuration;
    }
    zoomTarget.current = activeDestination;
    zoomT.current = reducedMotion ? 1 : 0;
    zoomNotified.current = false;
    invalidate();
  }, [activeDestination, camera, invalidate, reducedMotion]);

  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const envScene = new Scene();
    const roomGeo = new SphereGeometry(4, 16, 12);
    const roomMat = new MeshBasicMaterial({ color: '#1a0e08', side: BackSide });
    const cardGeo = new PlaneGeometry(1, 1);
    const topMat = new MeshBasicMaterial({ color: '#ffe2bf' });
    const lampMat = new MeshBasicMaterial({ color: '#ffad54' });
    const coolMat = new MeshBasicMaterial({ color: '#9cb4db' });

    const room = new Mesh(roomGeo, roomMat);
    const topCard = new Mesh(cardGeo, topMat);
    topCard.position.set(-0.2, 2.2, 0.3);
    topCard.rotation.x = Math.PI / 2;
    topCard.scale.set(3.2, 2.2, 1);

    const lampCard = new Mesh(cardGeo, lampMat);
    lampCard.position.set(-1.3, 1.4, -0.5);
    lampCard.lookAt(0, 0, 0);
    lampCard.scale.set(1.5, 1.5, 1);

    const coolCard = new Mesh(cardGeo, coolMat);
    coolCard.position.set(1.6, 1.3, -0.8);
    coolCard.lookAt(0, 0, 0);
    coolCard.scale.set(1.4, 1.4, 1);

    envScene.add(room, topCard, lampCard, coolCard);
    const envTarget = pmrem.fromScene(envScene, 0.04);
    threeScene.environment = envTarget.texture;
    invalidate();

    return () => {
      threeScene.environment = null;
      envTarget.dispose();
      pmrem.dispose();
      roomGeo.dispose();
      cardGeo.dispose();
      roomMat.dispose();
      topMat.dispose();
      lampMat.dispose();
      coolMat.dispose();
    };
  }, [gl, threeScene, invalidate]);

  // Compile after the environment and lights are installed. Keep the loading
  // prompt active until the prepared scene has also rendered its opening pose.
  useEffect(() => {
    let cancelled = false;
    gl.compileAsync(threeScene, camera).then(() => {
      if (cancelled) return;
      compiled.current = true;
      invalidate();
    }).catch(() => {
      if (!cancelled) onFailure();
    });
    return () => {
      cancelled = true;
      compiled.current = false;
    };
  }, [gl, threeScene, camera, invalidate, onFailure]);

  useEffect(() => {
    if (!entranceSettled) return;
    const screen = night.handheldScreen;
    let cancelled = false;
    const texture = new TextureLoader().load(assetUrl('images/handheld.svg'), image => {
      if (cancelled) return;
      image.colorSpace = SRGBColorSpace;
      image.flipY = false;
      screen.wallpaper.value = image;
      invalidate();
    });
    return () => {
      cancelled = true;
      screen.wallpaper.value = null;
      screen.reveal.value = 0;
      wallpaperStart.current = null;
      texture.dispose();
    };
  }, [entranceSettled, night, invalidate]);

  useEffect(() => {
    const onContextLost = (event: Event) => {
      event.preventDefault();
      onFailure();
    };
    gl.domElement.addEventListener('webglcontextlost', onContextLost);
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(readyFrame.current);
    };
  }, [gl, onFailure]);

  useFrame((_, delta) => {
    if (!compiled.current || !(camera instanceof PerspectiveCamera) || !size.width || !size.height) return;

    const now = performance.now() / 1000;
    const screen = night.handheldScreen;
    if (screen.wallpaper.value && screen.reveal.value < 1) {
      wallpaperStart.current ??= now;
      screen.reveal.value = reducedMotion ? 1 : MathUtils.smoothstep(now - wallpaperStart.current, 0, wallpaperFadeDuration);
    }
    const fadingWallpaper = screen.wallpaper.value !== null && screen.reveal.value < 1;
    const duration = reducedMotion ? .25 : busDuration;
    if (lastLaunch.current !== launch) {
      lastLaunch.current = launch;
      if (now - busStart.current >= duration) {
        busStart.current = now;
        impactPending.current = !reducedMotion;
      }
    }
    if (zoomTarget.current) busStart.current = -Infinity;
    const elapsedBus = now - busStart.current;
    // The first impact in fall_down.mp3 is about 50 ms into the clip.
    if (impactPending.current && elapsedBus >= busLanding - .05) {
      impactPending.current = false;
      if (!reducedMotion && elapsedBus < duration) play('fall');
    }
    const running = animateBus(night.camper, night.busContact, elapsedBus, size.width / size.height, reducedMotion);
    const button = busButton.current;
    if (button && button.disabled !== (elapsedBus < duration)) button.disabled = elapsedBus < duration;
    night.glow.visible = lampOn;
    night.bulb.emissiveIntensity = lampOn ? 5 : 0;
    const dt = Math.min(delta, .05);
    if (entered && zoomTarget.current === null) {
      elapsed.current = reducedMotion ? entranceDuration : Math.min(entranceDuration, elapsed.current + dt);
    }

    const aspect = size.width / size.height;
    const fit = Math.max(1, framing.aspect / aspect);
    const halfAngle = MathUtils.degToRad(desktop.fov / 2);
    const restFov = MathUtils.radToDeg(2 * Math.atan(Math.tan(halfAngle) * fit));

    const progress = MathUtils.smootherstep(elapsed.current, 0, entranceDuration);
    scratch.restPos.copy(cameraPosition);
    scratch.restPos.x += framing.offsetX;
    scratch.lookTarget.set(cameraPoint.x + framing.offsetX, cameraPoint.y, cameraPoint.z);
    scratch.restNormal.subVectors(scratch.restPos, scratch.lookTarget).normalize();
    scratch.restRight.crossVectors(worldUp, scratch.restNormal).normalize();
    scratch.restUp.crossVectors(scratch.restNormal, scratch.restRight).normalize();
    basisToQuaternion(scratch.restRight, scratch.restUp, scratch.restNormal, scratch.restQuat, scratch.basisMat);

    if (!started.current) {
      // Warm first-use GPU resources in the real framebuffer while it is hidden.
      // The opening pose below replaces this view before the browser can paint.
      camera.position.copy(scratch.restPos);
      camera.quaternion.copy(scratch.restQuat);
      camera.fov = restFov;
      camera.updateProjectionMatrix();
      gl.render(threeScene, camera);
    }

    const activeZoom = zoomTarget.current;
    if (reducedMotion) zoomT.current = 1;
    else if (zoomT.current < 1) zoomT.current = Math.min(1, zoomT.current + dt / zoomDuration);
    const zoomEased = MathUtils.smootherstep(zoomT.current, 0, 1);

    if (activeZoom !== null) {
      const poseBase =
        activeZoom === 'games'
          ? sceneNodes.handheldPoseBase
          : activeZoom === 'work'
            ? sceneNodes.laptopPoseBase
            : sceneNodes.notebookPoseBase;
      const tanHalf = Math.tan(halfAngle);
      const distance = Math.max(poseBase.fitH / (2 * tanHalf), poseBase.fitW / (2 * tanHalf * aspect));
      scratch.targetPos.copy(poseBase.center).addScaledVector(poseBase.normal, distance);
      basisToQuaternion(poseBase.right, poseBase.up, poseBase.normal, scratch.targetQuat, scratch.basisMat);

      if (zoomT.current >= 1) {
        camera.position.copy(scratch.targetPos);
        camera.quaternion.copy(scratch.targetQuat);
        camera.fov = desktop.fov;
      } else {
        camera.position.lerpVectors(fromPose.current.pos, scratch.targetPos, zoomEased);
        camera.quaternion.slerpQuaternions(fromPose.current.quat, scratch.targetQuat, zoomEased);
        camera.fov = MathUtils.lerp(fromPose.current.fov, desktop.fov, zoomEased);
      }
    } else if (progress < 1) {
      camera.position.lerpVectors(lock.position, scratch.restPos, progress);
      camera.quaternion.slerpQuaternions(lock.rotation, scratch.restQuat, progress);
      camera.fov = MathUtils.lerp(desktop.fov, restFov, progress);
    } else if (zoomT.current >= 1) {
      camera.position.copy(scratch.restPos);
      camera.quaternion.copy(scratch.restQuat);
      camera.fov = restFov;
    } else {
      camera.position.lerpVectors(fromPose.current.pos, scratch.restPos, zoomEased);
      camera.quaternion.slerpQuaternions(fromPose.current.quat, scratch.restQuat, zoomEased);
      camera.fov = MathUtils.lerp(fromPose.current.fov, restFov, zoomEased);
    }

    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const nbTarget = activeZoom === 'experience' ? 1 : 0;
    if (reducedMotion) notebookOpen.current = nbTarget;
    else if (notebookOpen.current < nbTarget) notebookOpen.current = Math.min(nbTarget, notebookOpen.current + dt * 1.15);
    else if (notebookOpen.current > nbTarget) notebookOpen.current = Math.max(nbTarget, notebookOpen.current - dt * 1.35);

    const openEased = MathUtils.smootherstep(notebookOpen.current, 0, 1);
    const lift = MathUtils.smoothstep(openEased, 0, .65);
    sceneNodes.notebookNode.position.lerpVectors(night.rest, night.reading, lift);
    sceneNodes.notebookNode.scale.y = MathUtils.lerp(1.82, 1, lift);
    sceneNodes.notebookNode.quaternion.slerpQuaternions(night.closed, night.opened, MathUtils.smoothstep(lift, .46, 1));
    sceneNodes.notebookFrontCover.rotation.z = MathUtils.degToRad(177) * MathUtils.smoothstep(openEased, .42, 1);
    sceneNodes.notebookStrap.visible = openEased < 0.12;
    const innerPage = sceneNodes.notebookFrontCover.children[sceneNodes.notebookFrontCover.children.length - 1];
    if (innerPage) innerPage.visible = openEased > 0.01;
    sceneNodes.notebookNode.updateMatrixWorld(true);

    let screenOpacity = 0;
    if (activeZoom !== null) {
      if (reducedMotion) screenOpacity = 1;
      else if (activeZoom === 'experience') screenOpacity = MathUtils.smoothstep(openEased, 0.55, 0.95);
      else screenOpacity = MathUtils.smoothstep(zoomEased, 0.35, 0.85);
    } else if (renderedDestination !== null) {
      screenOpacity = reducedMotion ? 0 : 1 - MathUtils.smoothstep(zoomEased, 0, 0.42);
    }

    const { intro, phone, device, controls } = screens.current;
    // Avoid DOM writes during idle vapor frames.
    const frameKey = progress === 1 && zoomT.current === 1 ? size.width + 'x' + size.height + activeZoom : '';
    if (!frameKey || frameKey !== projectionKey.current) {
      projectionKey.current = frameKey;
      if (intro) {
        projectPlaneToElement(intro, lock.corners, camera, size.width, size.height, scratch.screenProjected);
        // Let the name fill the newly revealed width on portrait screens.
        const style = intro.el.style;
        const titleScale = String(MathUtils.lerp(1, Math.max(1, 1 / aspect), progress));
        const details = String(1 - MathUtils.smoothstep(progress, .12, .65));
        if (style.getPropertyValue('--title-scale') !== titleScale) style.setProperty('--title-scale', titleScale);
        if (style.getPropertyValue('--details') !== details) style.setProperty('--details', details);
      }
      // Let the browser rasterize the phone behind the opaque laptop wallpaper
      // before moving its layer offscreen for the first part of the zoom.
      if (phone && (entered || !phone.el.hasAttribute('data-preparing'))) {
        projectPlaneToElement(phone, sceneNodes.screenCorners, camera, size.width, size.height, scratch.phoneProjected);
      }
    }

    if (projected && renderedDestination !== null && device) {
      let corners: CornerTriple;
      if (renderedDestination === 'games') corners = sceneNodes.handheldScreenCorners;
      else if (renderedDestination === 'work') corners = sceneNodes.laptopScreenCorners;
      else {
        for (let i = 0; i < 3; i++) {
          scratch.notebookWorldCorners[i].copy(sceneNodes.notebookLocalCorners[i]).applyMatrix4(sceneNodes.notebookNode.matrixWorld);
        }
        corners = scratch.notebookWorldCorners;
      }
      projectPlaneToElement(device, corners, camera, size.width, size.height, scratch.screenProjected);
      device.el.style.opacity = String(screenOpacity);
      device.el.style.pointerEvents = screenOpacity > 0.5 ? 'auto' : 'none';

      if (renderedDestination === 'games' && controls) {
        projectPlaneToElement(controls, sceneNodes.handheldFaceCorners, camera, size.width, size.height, scratch.controlsProjected);
        controls.el.style.opacity = String(screenOpacity);
        controls.el.inert = screenOpacity < .5 || activeDestination !== 'games';
      }
    }

    if (!reducedMotion) ambientTime.current += Math.min(delta, 0.1);
    const ambientFade = reducedMotion
      ? 0
      : activeZoom !== null
        ? 1 - MathUtils.smoothstep(zoomEased, 0.0, 0.55)
        : renderedDestination !== null
          ? MathUtils.smoothstep(zoomEased, 0.45, 1.0)
          : progress;

    ambientEffects.dustMat.uniforms.uTime.value = ambientTime.current;
    ambientEffects.dustMat.uniforms.uPixelRatio.value = gl.getPixelRatio();
    ambientEffects.dustMat.uniforms.uOpacity.value = lampOn ? ambientFade : 0;
    ambientEffects.steamMat.uniforms.uTime.value = ambientTime.current;
    ambientEffects.steamMat.uniforms.uOpacity.value = ambientFade;

    const wantOutline = focus && !activeZoom ? 1 : 0;
    const fadeFactor = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.06) * 14);
    outlineOpacity.current = MathUtils.lerp(outlineOpacity.current, wantOutline, fadeFactor);
    if (Math.abs(outlineOpacity.current - wantOutline) <= 0.002) outlineOpacity.current = wantOutline;
    if (outlineOpacity.current === 0 && (!focus || activeZoom)) outlineTarget.current = null;

    gl.setRenderTarget(null);
    gl.autoClear = true;
    gl.render(threeScene, camera);

    const activeOutline = outlineTarget.current;
    const group = activeOutline && outlineOpacity.current > 0.002 ? scene.getObjectByName(targetGroups[activeOutline]) : undefined;
    if (group) {
      const { maskMaterial, maskRT, overlayScene, overlayCamera, quadMat, tmpSize, tmpColor } = outlineResources;
      gl.getDrawingBufferSize(tmpSize);
      const bufW = Math.max(1, tmpSize.x);
      const bufH = Math.max(1, tmpSize.y);
      if (maskRT.width !== bufW || maskRT.height !== bufH) maskRT.setSize(bufW, bufH);

      const meshes: Mesh[] = [];
      group.traverse(object => {
        if (object instanceof Mesh) {
          object.layers.enable(1);
          meshes.push(object);
        }
      });

      const prevBg = threeScene.background;
      const prevOverride = threeScene.overrideMaterial;
      const prevClearColor = gl.getClearColor(tmpColor);
      const prevClearAlpha = gl.getClearAlpha();

      try {
        camera.layers.set(1);
        threeScene.background = null;
        threeScene.overrideMaterial = maskMaterial;
        gl.setRenderTarget(maskRT);
        gl.setClearColor(0x000000, 0);
        gl.clear();
        gl.render(threeScene, camera);
      } finally {
        for (const mesh of meshes) mesh.layers.disable(1);
        camera.layers.set(0);
        threeScene.background = prevBg;
        threeScene.overrideMaterial = prevOverride;
        gl.setClearColor(prevClearColor, prevClearAlpha);
      }

      quadMat.uniforms.uTexel.value.set(1 / bufW, 1 / bufH);
      quadMat.uniforms.uOpacity.value = outlineOpacity.current;
      quadMat.uniforms.uScale.value = gl.getPixelRatio();
      quadMat.uniforms.uFrame.value = reducedMotion ? 0 : Math.floor(ambientTime.current / 0.16) % 3;
      gl.setRenderTarget(null);
      gl.autoClear = false;
      gl.render(overlayScene, overlayCamera);
      gl.autoClear = true;
    }

    if (!started.current) {
      started.current = true;
      readyFrame.current = requestAnimationFrame(onReady);
    }
    if (!settled.current && progress === 1) {
      settled.current = true;
      onSettled();
    }
    const zoomSettledNow = zoomT.current === 1 && notebookOpen.current === nbTarget;
    if (zoomSettledNow && !zoomNotified.current) {
      zoomNotified.current = true;
      onZoomSettled(activeZoom);
    }
    if (running || fadingWallpaper || (entered && progress < 1) || !zoomSettledNow || Math.abs(outlineOpacity.current - wantOutline) > 0.002) {
      if (ambientTimer.current !== null) {
        window.clearTimeout(ambientTimer.current);
        ambientTimer.current = null;
      }
      invalidate();
    } else if (progress === 1 && activeZoom === null && !reducedMotion && !document.hidden && ambientTimer.current === null) {
      ambientTimer.current = window.setTimeout(() => {
        ambientTimer.current = null;
        invalidate();
      }, 33);
    }
  }, 1);

  // The GLB stays cached across resize and focus changes.
  return (
    <>
      {/* Mount with the loaded meshes so the cached shadow includes every static caster. */}
      <spotLight target={lampTarget} color="#ffac52" position={[-.447, .238, -.146]} angle={1.08} penumbra={.7}
        intensity={lampOn ? 1.2 : 0} distance={1.15} castShadow shadow-mapSize={[512, 512]}
        shadow-camera-near={.02} shadow-camera-far={1.2} shadow-bias={-.0006}
        shadow-autoUpdate={false} shadow-needsUpdate />
      <primitive object={scene} />
      <primitive object={props} />
      <mesh position={[0, 1.904, -.51]}>
        <planeGeometry args={[1.84, 3.636]} />
        <meshBasicMaterial map={sky} toneMapped={false} />
      </mesh>
      <primitive object={ambientEffects.dustPoints} />
      <primitive object={ambientEffects.steamMesh} />
    </>
  );
}

export default function WorkstationScene(props: Props) {
  return (
    <Canvas
      style={{ pointerEvents: 'none' }}
      shadows="percentage"
      frameloop="demand"
      camera={{ position: cameraPosition, fov: desktop.fov, near: 0.01, far: 8 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => {
        gl.toneMapping = AgXToneMapping;
        gl.toneMappingExposure = 1.04;
      }}
    >
      <color attach="background" args={['#140b06']} />
      <hemisphereLight args={['#b9ccff', '#674b57']} intensity={props.lampOn ? 1 : .68} />
      <directionalLight color="#ffdebd" position={[-.15, 1.15, .48]} intensity={props.lampOn ? .83 : .15} />
      <directionalLight color="#99baff" position={[.55, .67, -.32]} intensity={props.lampOn ? 1.25 : 1} />
      <Suspense fallback={null}>
        <Desk {...props} />
      </Suspense>
    </Canvas>
  );
}
