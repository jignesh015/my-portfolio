import { Mesh, MeshStandardMaterial, type Object3D } from 'three';

const parts = {
  up: ['Direction_Up', 'Direction_Legend_Up'], down: ['Direction_Down', 'Direction_Legend_Down'],
  left: ['Direction_Left', 'Direction_Legend_Left'], right: ['Direction_Right', 'Direction_Legend_Right'],
  a: ['Button_A', 'Face_Legend_A'], b: ['Button_B', 'Face_Legend_B'],
  x: ['Button_X', 'Face_Legend_X'], y: ['Button_Y', 'Face_Legend_Y'],
  'left-stick': ['LeftStickCap', 'Handheld_LeftStickStem'],
  'right-stick': ['RightStickCap', 'Handheld_RightStickStem'],
  l: ['Shoulder_L'], r: ['Shoulder_R'], zl: ['Trigger_ZL'], zr: ['Trigger_ZR'],
  plus: ['Plus'], minus: ['Minus'], home: ['Home'], capture: ['Capture'], auxiliary: ['Auxiliary'],
};

export type Control = keyof typeof parts;
export type Feedback = (name: Control, hover: boolean, pressed: boolean, x?: number, y?: number) => void;

export function bindHandheld(scene: Object3D, invalidate: () => void, reducedMotion: boolean) {
  const controls = new Map(Object.entries(parts).map(([name, [part, companion]]) => {
    const mesh = scene.getObjectByName('Handheld_' + part) as Mesh;
    const other = companion ? scene.getObjectByName(companion) : undefined;
    // The GLB shares materials across buttons. Only tint the active part.
    const original = mesh.material as MeshStandardMaterial;
    const material = original.clone();
    mesh.material = material;
    const rest = mesh.position.clone();
    const otherRest = other?.position.clone();
    const stick = name.endsWith('-stick');
    let returning = 0;
    function pose(x: number, y: number, depth: number) {
      mesh.position.set(rest.x + x, rest.y - depth, rest.z + y);
      if (other && otherRest) {
        other.position.set(otherRest.x + x * .5, otherRest.y - depth, otherRest.z + y * .5);
      }
    }
    return [name, {
      update(hover: boolean, pressed: boolean, x = 0, y = 0) {
        material.emissive.copy(original.emissive);
        if (hover || pressed) material.emissive.setHex(pressed ? 0x231914 : 0x120e0c);
        if (pressed) {
          cancelAnimationFrame(returning);
          returning = 0;
          pose(stick ? x * .006 : 0, stick ? y * .006 : 0, .0013);
        } else if (reducedMotion) {
          pose(0, 0, 0);
        } else if (!returning && !mesh.position.equals(rest)) {
          const offset = mesh.position.clone().sub(rest);
          const start = performance.now();
          const rebound = (now: number) => {
            const remaining = Math.max(0, 1 - Math.max(0, now - start) / 120) ** 2;
            pose(offset.x * remaining, offset.z * remaining, -offset.y * remaining);
            returning = remaining ? requestAnimationFrame(rebound) : 0;
            invalidate();
          };
          returning = requestAnimationFrame(rebound);
        }
      },
      dispose() {
        cancelAnimationFrame(returning);
        pose(0, 0, 0);
        mesh.material = original;
        material.dispose();
      },
    }];
  }));
  const feedback: Feedback = (name, hover, pressed, x, y) => {
    controls.get(name)?.update(hover, pressed, x, y);
    invalidate();
  };
  return { feedback, dispose: () => controls.forEach(control => control.dispose()) };
}
