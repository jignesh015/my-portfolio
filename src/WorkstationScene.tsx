import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { AgXToneMapping, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './assetUrl';
import portfolio from './content/portfolio.json';
import { compact, desktop } from './content/desk-framing.json';
import type { DeskDestination } from './portfolioRoutes';

const cameraPosition = new Vector3().fromArray(desktop.position);
const cameraPoint = new Vector3().fromArray(desktop.target);
const overheadPosition = new Vector3(cameraPoint.x, 2.15, cameraPoint.z + 0.08);
const entranceDuration = 1.5;
const phoneCorners = ['TopLeft', 'TopRight', 'BottomLeft'] as const;
const focusNodes: Record<DeskDestination, string> = {
  work: 'Focus_Work',
  games: 'Focus_Games',
  experience: 'Focus_Experience',
};

type Props = {
  focus: DeskDestination | null;
  reducedMotion: boolean;
  phoneScreen: RefObject<HTMLDivElement | null>;
  onReady: () => void;
  onSettled: () => void;
  onFailure: () => void;
};

function Desk({ focus, reducedMotion, phoneScreen, onReady, onSettled, onFailure }: Props) {
  const { scene } = useLoader(GLTFLoader, assetUrl(portfolio.desk.model));
  const { camera, size, gl, invalidate, setDpr } = useThree();
  const framing = size.width < 840 ? compact : desktop;
  const started = useRef(false);
  const settled = useRef(false);
  const elapsed = useRef(0);
  const readyFrame = useRef(0);
  const destination = useRef(new Vector3());
  const current = useRef(new Vector3());
  const zoom = useRef(1);
  const screenCorners = useMemo(() => phoneCorners.map(corner => {
    const node = scene.getObjectByName(`Phone_Screen_${corner}`);
    if (!node) throw Error(`Missing phone screen corner: ${corner}`);
    return node.getWorldPosition(new Vector3());
  }), [scene]);
  const projectedCorners = useMemo(() => screenCorners.map(() => new Vector4()), [screenCorners]);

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
    const aspect = size.width / size.height;
    const fit = Math.max(1, framing.aspect / aspect);
    const halfAngle = MathUtils.degToRad(desktop.fov / 2);
    camera.aspect = aspect;
    camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(halfAngle) * fit));
    camera.updateProjectionMatrix();
    setDpr(Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(3_200_000 / (size.width * size.height))));
    invalidate();
  }, [camera, size.width, size.height, framing.aspect, invalidate, setDpr]);

  useEffect(() => {
    const node = focus && !reducedMotion ? scene.getObjectByName(focusNodes[focus]) : undefined;
    if (node) {
      node.getWorldPosition(destination.current);
      destination.current.set(destination.current.x * 0.045, 0, destination.current.z * 0.045);
    } else destination.current.set(0, 0, 0);
    zoom.current = node ? 1.025 : 1;
    invalidate();
  }, [focus, reducedMotion, invalidate, scene]);

  useEffect(() => {
    const onContextLost = (event: Event) => { event.preventDefault(); onFailure(); };
    gl.domElement.addEventListener('webglcontextlost', onContextLost);
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(readyFrame.current);
    };
  }, [gl, onFailure]);

  useFrame((_, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    if (reducedMotion) elapsed.current = entranceDuration;
    else if (started.current) elapsed.current = Math.min(entranceDuration, elapsed.current + Math.min(delta, 0.05));

    const progress = MathUtils.smootherstep(elapsed.current, 0, entranceDuration);
    const factor = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.06) * 16);
    current.current.lerp(destination.current, factor);
    camera.position.lerpVectors(overheadPosition, cameraPosition, progress).add(current.current);
    camera.position.x += framing.offsetX;
    camera.lookAt(cameraPoint.x + framing.offsetX + current.current.x, cameraPoint.y, cameraPoint.z + current.current.z);
    camera.zoom = MathUtils.lerp(camera.zoom, zoom.current, factor);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const screen = phoneScreen.current;
    if (screen) {
      screenCorners.forEach((corner, index) => {
        const point = projectedCorners[index];
        point.set(corner.x, corner.y, corner.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
        point.x = (point.x + point.w) * size.width / 2;
        point.y = (point.w - point.y) * size.height / 2;
      });

      // Keep the homogeneous w component so the HTML follows the glass in perspective.
      const [origin, right, bottom] = projectedCorners;
      right.sub(origin).divideScalar(screen.offsetWidth * origin.w);
      bottom.sub(origin).divideScalar(screen.offsetHeight * origin.w);
      screen.style.transform = `matrix3d(${right.x},${right.y},0,${right.w},${bottom.x},${bottom.y},0,${bottom.w},0,0,1,0,${origin.x / origin.w},${origin.y / origin.w},0,1)`;
    }

    if (!started.current) {
      started.current = true;
      readyFrame.current = requestAnimationFrame(onReady);
    }
    if (!settled.current && progress === 1) {
      settled.current = true;
      onSettled();
    }
    if (progress < 1 || current.current.distanceToSquared(destination.current) > 0.00000002 || Math.abs(camera.zoom - zoom.current) > 0.0005) invalidate();
  });

  // The GLB stays cached across resize and focus changes.
  return <primitive object={scene} />;
}

export default function WorkstationScene(props: Props) {
  return <Canvas frameloop="demand" camera={{ position: overheadPosition, fov: desktop.fov, near: 0.01, far: 8 }}
    gl={{ antialias: true, powerPreference: 'low-power' }}
    onCreated={({ gl }) => { gl.toneMapping = AgXToneMapping; gl.toneMappingExposure = 1.02; }}>
    <color attach="background" args={['#20160f']} />
    <hemisphereLight args={['#e9d2bd', '#5b4030', 1.03]} />
    <directionalLight color="#f7d6b2" position={[-0.15, 1.15, 0.48]} intensity={1.35} />
    <directionalLight color="#c9d6ff" position={[0.55, 0.67, -0.32]} intensity={0.38} />
    <Suspense fallback={null}><Desk {...props} /></Suspense>
  </Canvas>;
}
