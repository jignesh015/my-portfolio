import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { AgXToneMapping, BackSide, Color, LinearFilter, MathUtils, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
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
const targetGroups: Record<DeskDestination, string> = {
  work: 'Laptop',
  games: 'Handheld',
  experience: 'Notebook',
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
  const { camera, size, gl, scene: threeScene, invalidate, setDpr } = useThree();
  const framing = size.width < 840 ? compact : desktop;
  const started = useRef(false);
  const settled = useRef(false);
  const elapsed = useRef(0);
  const readyFrame = useRef(0);
  const outlineTarget = useRef<DeskDestination | null>(null);
  const outlineOpacity = useRef(0);
  const screenCorners = useMemo(() => phoneCorners.map(corner => {
    const node = scene.getObjectByName(`Phone_Screen_${corner}`);
    if (!node) throw Error(`Missing phone screen corner: ${corner}`);
    return node.getWorldPosition(new Vector3());
  }), [scene]);
  const projectedCorners = useMemo(() => screenCorners.map(() => new Vector4()), [screenCorners]);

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
    if (focus) outlineTarget.current = focus;
    invalidate();
  }, [focus, invalidate]);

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
    camera.position.lerpVectors(overheadPosition, cameraPosition, progress);
    camera.position.x += framing.offsetX;
    camera.lookAt(cameraPoint.x + framing.offsetX, cameraPoint.y, cameraPoint.z);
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

    const targetOpacity = focus ? 1 : 0;
    const fadeFactor = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.06) * 14);
    outlineOpacity.current = MathUtils.lerp(outlineOpacity.current, targetOpacity, fadeFactor);
    if (Math.abs(outlineOpacity.current - targetOpacity) <= 0.002) outlineOpacity.current = targetOpacity;
    if (outlineOpacity.current === 0 && !focus) outlineTarget.current = null;

    gl.setRenderTarget(null);
    gl.autoClear = true;
    gl.render(threeScene, camera);

    const activeTarget = outlineTarget.current;
    const group = activeTarget && outlineOpacity.current > 0.002 ? scene.getObjectByName(targetGroups[activeTarget]) : undefined;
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
    if (progress < 1 || Math.abs(outlineOpacity.current - targetOpacity) > 0.002) invalidate();
  }, 1);

  // The GLB stays cached across resize and focus changes.
  return <primitive object={scene} />;
}

export default function WorkstationScene(props: Props) {
  return <Canvas frameloop="demand" camera={{ position: overheadPosition, fov: desktop.fov, near: 0.01, far: 8 }}
    gl={{ antialias: true, powerPreference: 'low-power' }}
    onCreated={({ gl }) => { gl.toneMapping = AgXToneMapping; gl.toneMappingExposure = 1.04; }}>
    <color attach="background" args={['#140b06']} />
    <hemisphereLight args={['#f0d5b8', '#4a2e1d', 0.72]} />
    <directionalLight color="#ffd9ae" position={[-0.15, 1.15, 0.48]} intensity={1.25} />
    <directionalLight color="#bfd0ff" position={[0.55, 0.67, -0.32]} intensity={0.34} />
    <pointLight color="#ffaa4c" position={[-0.19, 0.24, -0.22]} intensity={0.65} distance={1.25} decay={2} />
    <Suspense fallback={null}><Desk {...props} /></Suspense>
  </Canvas>;
}
