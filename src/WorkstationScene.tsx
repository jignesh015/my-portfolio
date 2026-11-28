import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import {
  AgXToneMapping,
  BackSide,
  Box3,
  BoxGeometry,
  Color,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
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
import { assetUrl } from './assetUrl';
import portfolio from './content/portfolio.json';
import { compact, desktop } from './content/desk-framing.json';
import type { DeskDestination } from './portfolioRoutes';

const cameraPosition = new Vector3().fromArray(desktop.position);
const cameraPoint = new Vector3().fromArray(desktop.target);
const overheadPosition = new Vector3(cameraPoint.x, 2.15, cameraPoint.z + 0.08);
const worldUp = new Vector3(0, 1, 0);
const entranceDuration = 1.5;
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

type Props = {
  focus: DeskDestination | null;
  activeDestination: DeskDestination | null;
  renderedDestination: DeskDestination | null;
  projected: boolean;
  reducedMotion: boolean;
  phoneScreen: RefObject<HTMLDivElement | null>;
  deviceScreen: RefObject<HTMLDivElement | null>;
  handheldControls: RefObject<HTMLDivElement | null>;
  onReady: () => void;
  onSettled: () => void;
  onZoomSettled: (destination: DeskDestination | null) => void;
  onFailure: () => void;
};

function projectPlaneToElement(
  el: HTMLDivElement,
  corners: CornerTriple,
  camera: PerspectiveCamera,
  width: number,
  height: number,
  projected: [Vector4, Vector4, Vector4],
) {
  if (!el.offsetWidth || !el.offsetHeight) return;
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
  right.sub(origin).divideScalar(el.offsetWidth * origin.w);
  bottom.sub(origin).divideScalar(el.offsetHeight * origin.w);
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
  focus,
  activeDestination,
  renderedDestination,
  projected,
  reducedMotion,
  phoneScreen,
  deviceScreen,
  handheldControls,
  onReady,
  onSettled,
  onZoomSettled,
  onFailure,
}: Props) {
  const { scene } = useLoader(GLTFLoader, assetUrl(portfolio.desk.model));
  const { camera, size, gl, scene: threeScene, invalidate, setDpr } = useThree();
  const framing = size.width < 840 ? compact : desktop;

  const started = useRef(false);
  const settled = useRef(false);
  const elapsed = useRef(activeDestination !== null ? entranceDuration : 0);
  const readyFrame = useRef(0);
  const outlineTarget = useRef<DeskDestination | null>(null);
  const outlineOpacity = useRef(0);

  const zoomTarget = useRef<DeskDestination | null>(activeDestination);
  const zoomT = useRef(1);
  const zoomNotified = useRef(activeDestination === null);
  const notebookOpen = useRef(activeDestination === 'experience' ? 1 : 0);
  const isInitialMount = useRef(true);

  const fromPose = useRef<CameraPose>({
    pos: overheadPosition.clone(),
    quat: new Quaternion(),
    fov: desktop.fov,
  });

  const sceneNodes = useMemo(() => {
    scene.updateMatrixWorld(true);

    const phoneNode = scene.getObjectByName('Phone');
    if (!phoneNode) throw Error('Missing Phone node');
    const screenCorners: CornerTriple = [
      new Vector3(-0.0462, 0.0111, -0.0868).applyMatrix4(phoneNode.matrixWorld),
      new Vector3(0.0462, 0.0111, -0.0868).applyMatrix4(phoneNode.matrixWorld),
      new Vector3(-0.0462, 0.0111, 0.0868).applyMatrix4(phoneNode.matrixWorld),
    ];

    const handheldNode = scene.getObjectByName('Handheld');
    const handheldDisplay = scene.getObjectByName('Handheld_Display');
    if (!handheldNode || !(handheldDisplay instanceof Mesh)) throw Error('Missing Handheld display mesh');
    const handheldScreenCorners = getMeshDisplayCorners(handheldDisplay);
    const handheldBox = new Box3().setFromObject(handheldNode);
    const faceY = handheldScreenCorners[0].y + 0.0006;
    const handheldFaceCorners: CornerTriple = [
      new Vector3(handheldBox.min.x, faceY, handheldBox.min.z),
      new Vector3(handheldBox.max.x, faceY, handheldBox.min.z),
      new Vector3(handheldBox.min.x, faceY, handheldBox.max.z),
    ];
    const handheldCenter = handheldBox.getCenter(new Vector3());
    handheldCenter.y = handheldScreenCorners[0].y;
    const handheldPoseBase = {
      center: handheldCenter,
      right: new Vector3(1, 0, 0),
      up: new Vector3(0, 0, -1),
      normal: new Vector3(0, 1, 0),
      fitW: (handheldBox.max.x - handheldBox.min.x) * 1.07,
      fitH: (handheldBox.max.z - handheldBox.min.z) * 1.22,
    };

    const laptopDisplay = scene.getObjectByName('Laptop_Display');
    const laptopOverlay = scene.getObjectByName('Laptop_DisplayOverlay');
    if (!(laptopDisplay instanceof Mesh) || !laptopOverlay) throw Error('Missing Laptop display nodes');
    const laptopScreenCorners = getMeshDisplayCorners(laptopDisplay);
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
      fitW: 0.3932 * 1.07,
      fitH: 0.200 * 1.2,
    };

    const notebookNode = scene.getObjectByName('Notebook');
    const notebookFrontCover = scene.getObjectByName('Notebook_FrontCover');
    const notebookPages = scene.getObjectByName('Notebook_Pages');
    const notebookStrap = scene.getObjectByName('Notebook_Strap');
    if (!notebookNode || !notebookFrontCover || !(notebookPages instanceof Mesh) || !notebookStrap) {
      throw Error('Missing Notebook nodes');
    }
    const notebookBaseX = notebookNode.position.x;
    const notebookSlideX = 0.04;
    const notebookQuat = notebookNode.getWorldQuaternion(new Quaternion());
    const notebookRight = new Vector3(1, 0, 0).applyQuaternion(notebookQuat).normalize();
    const notebookUp = new Vector3(0, 0, -1).applyQuaternion(notebookQuat).normalize();
    const notebookNormal = new Vector3(0, 1, 0).applyQuaternion(notebookQuat).normalize();
    const notebookOpenCenterLocal = new Vector3(-0.067, 0.0195, 0);
    const notebookOpenCenter = notebookOpenCenterLocal
      .clone()
      .applyMatrix4(notebookNode.matrixWorld)
      .addScaledVector(new Vector3(1, 0, 0), notebookSlideX);
    const notebookPoseBase = {
      center: notebookOpenCenter,
      right: notebookRight,
      up: notebookUp,
      normal: notebookNormal,
      fitW: 0.312 * 1.1,
      fitH: 0.214 * 1.2,
    };

    return {
      screenCorners,
      handheldScreenCorners,
      handheldFaceCorners,
      handheldPoseBase,
      laptopScreenCorners,
      laptopOverlay,
      laptopPoseBase,
      notebookNode,
      notebookFrontCover,
      notebookPages,
      notebookStrap,
      notebookBaseX,
      notebookSlideX,
      notebookPoseBase,
      notebookLocalCorners: [
        new Vector3(-0.207, 0.0195, -0.099),
        new Vector3(0.073, 0.0195, -0.099),
        new Vector3(-0.207, 0.0195, 0.099),
      ] as CornerTriple,
    };
  }, [scene]);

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

  useEffect(() => {
    const innerPageGeo = new BoxGeometry(0.14, 0.0024, 0.198);
    const innerPage = new Mesh(innerPageGeo, sceneNodes.notebookPages.material);
    innerPage.position.set(0.07, -0.0025, 0);
    innerPage.visible = false;
    sceneNodes.notebookFrontCover.add(innerPage);

    return () => {
      sceneNodes.notebookFrontCover.remove(innerPage);
      innerPageGeo.dispose();
      sceneNodes.notebookNode.position.x = sceneNodes.notebookBaseX;
      sceneNodes.notebookFrontCover.rotation.z = 0;
      sceneNodes.notebookStrap.visible = true;
      sceneNodes.laptopOverlay.visible = true;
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

          float r1 = ringMax(1.0 * uScale, 8);
          float r2 = ringMax(2.2 * uScale, 16);
          float g1 = ringAvg(4.5 * uScale, 16);
          float g2 = ringAvg(8.5 * uScale, 16);
          float g3 = ringAvg(13.0 * uScale, 16);

          float rim = max(r1, r2 * 0.72);
          float halo = g1 * 0.60 + g2 * 0.42 + g3 * 0.24;
          float alpha = clamp(max(rim * 0.92, halo * 0.85), 0.0, 1.0) * uOpacity;
          if (alpha <= 0.002) discard;

          vec3 innerCol = vec3(1.0, 0.91, 0.70);
          vec3 outerCol = vec3(0.94, 0.66, 0.31);
          vec3 col = mix(outerCol, innerCol, clamp(rim, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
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
    scene.traverse(object => {
      if (object instanceof Mesh && object.material instanceof MeshBasicMaterial && object.material.userData.bakedLighting) {
        // The unlit desk texture and beam already contain their final colors.
        object.material.toneMapped = false;
      }
    });
  }, [scene]);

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
  }, [focus, activeDestination, invalidate]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      zoomTarget.current = activeDestination;
      if (activeDestination !== null) {
        elapsed.current = entranceDuration;
        settled.current = true;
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
      settled.current = true;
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
    threeScene.environmentIntensity = 0.85;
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
    if (!(camera instanceof PerspectiveCamera) || !size.width || !size.height) return;

    const dt = Math.min(delta, 0.12);
    if (reducedMotion) elapsed.current = entranceDuration;
    else if (started.current && zoomTarget.current === null) {
      elapsed.current = Math.min(entranceDuration, elapsed.current + dt);
    }

    const aspect = size.width / size.height;
    const fit = Math.max(1, framing.aspect / aspect);
    const halfAngle = MathUtils.degToRad(desktop.fov / 2);
    const restFov = MathUtils.radToDeg(2 * Math.atan(Math.tan(halfAngle) * fit));

    const progress = MathUtils.smootherstep(elapsed.current, 0, entranceDuration);
    scratch.restPos.lerpVectors(overheadPosition, cameraPosition, progress);
    scratch.restPos.x += framing.offsetX;
    scratch.lookTarget.set(cameraPoint.x + framing.offsetX, cameraPoint.y, cameraPoint.z);
    scratch.restNormal.subVectors(scratch.restPos, scratch.lookTarget).normalize();
    scratch.restRight.crossVectors(worldUp, scratch.restNormal).normalize();
    scratch.restUp.crossVectors(scratch.restNormal, scratch.restRight).normalize();
    basisToQuaternion(scratch.restRight, scratch.restUp, scratch.restNormal, scratch.restQuat, scratch.basisMat);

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
    sceneNodes.notebookNode.position.x = sceneNodes.notebookBaseX + sceneNodes.notebookSlideX * openEased;
    sceneNodes.notebookFrontCover.rotation.z = MathUtils.degToRad(177) * openEased;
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

    sceneNodes.laptopOverlay.visible = !(renderedDestination === 'work' && screenOpacity > 0.55);

    const phoneEl = phoneScreen.current;
    if (phoneEl) {
      projectPlaneToElement(phoneEl, sceneNodes.screenCorners, camera, size.width, size.height, scratch.phoneProjected);
    }

    const screenEl = deviceScreen.current;
    if (projected && renderedDestination !== null && screenEl) {
      let corners: CornerTriple;
      if (renderedDestination === 'games') corners = sceneNodes.handheldScreenCorners;
      else if (renderedDestination === 'work') corners = sceneNodes.laptopScreenCorners;
      else {
        for (let i = 0; i < 3; i++) {
          scratch.notebookWorldCorners[i].copy(sceneNodes.notebookLocalCorners[i]).applyMatrix4(sceneNodes.notebookNode.matrixWorld);
        }
        corners = scratch.notebookWorldCorners;
      }
      projectPlaneToElement(screenEl, corners, camera, size.width, size.height, scratch.screenProjected);
      screenEl.style.opacity = String(screenOpacity);
      screenEl.style.pointerEvents = screenOpacity > 0.5 ? 'auto' : 'none';

      const controlsEl = handheldControls.current;
      if (renderedDestination === 'games' && controlsEl) {
        projectPlaneToElement(controlsEl, sceneNodes.handheldFaceCorners, camera, size.width, size.height, scratch.controlsProjected);
        controlsEl.style.opacity = String(screenOpacity);
      }
    }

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
    if (progress < 1 || !zoomSettledNow || Math.abs(outlineOpacity.current - wantOutline) > 0.002) {
      invalidate();
    }
  }, 1);

  // The GLB stays cached across resize and focus changes.
  return <primitive object={scene} />;
}

export default function WorkstationScene(props: Props) {
  return (
    <Canvas
      frameloop="demand"
      camera={{ position: overheadPosition, fov: desktop.fov, near: 0.01, far: 8 }}
      gl={{ antialias: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => {
        gl.toneMapping = AgXToneMapping;
        gl.toneMappingExposure = 1.04;
      }}
    >
      <color attach="background" args={['#140b06']} />
      <hemisphereLight args={['#f0d5b8', '#4a2e1d', 0.72]} />
      <directionalLight color="#ffd9ae" position={[-0.15, 1.15, 0.48]} intensity={1.25} />
      <directionalLight color="#bfd0ff" position={[0.55, 0.67, -0.32]} intensity={0.34} />
      <pointLight color="#ffaa4c" position={[-0.19, 0.24, -0.22]} intensity={0.65} distance={1.25} decay={2} />
      <Suspense fallback={null}>
        <Desk {...props} />
      </Suspense>
    </Canvas>
  );
}
