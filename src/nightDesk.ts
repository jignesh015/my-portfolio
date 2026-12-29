import {
  MathUtils, AdditiveBlending, type BufferGeometry, CanvasTexture, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  NoBlending, RepeatWrapping, PlaneGeometry, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3,
} from 'three';

const upright = Math.PI / 2;

function spineLabel() {
  const image = document.createElement('canvas');
  image.width = 1024;
  image.height = 180;
  const ctx = image.getContext('2d')!;
  // Shade across the curved binding, with darker folds at the covers.
  const leather = ctx.createLinearGradient(0, 0, 0, image.height);
  leather.addColorStop(0, '#462022');
  leather.addColorStop(.18, '#994839');
  leather.addColorStop(.62, '#b96346');
  leather.addColorStop(.9, '#873b30');
  leather.addColorStop(1, '#451e20');
  ctx.fillStyle = leather;
  ctx.fillRect(0, 0, 1024, 180);
  ctx.fillStyle = '#f0b27e';
  for (const y of [12, 164]) {
    for (let x = 10; x < image.width; x += 24) ctx.fillRect(x, y, 14, 4);
  }

  ctx.fillStyle = '#fff3d8';
  ctx.shadowColor = '#52201b';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 3;
  ctx.textAlign = 'center';
  ctx.font = 'bold 112px Georgia';
  ctx.fillText('Experience', 512, 117, 790);
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  const label = new Mesh(new PlaneGeometry(.21, .024), new MeshBasicMaterial({ map, toneMapped: false }));
  label.name = 'Binding';
  label.position.set(-.076, .012, 0);
  label.rotation.y = -upright;
  return label;
}

export function arrangeDesk(scene: Object3D, props: Object3D) {
  const node = (name: string) => scene.getObjectByName(name)!;
  const laptop = node('Laptop');
  laptop.position.set(0, .001, .044);
  laptop.scale.set(1.15, 1.16, 1.08);
  node('Laptop_Lid').rotation.x = 1.39;
  node('Desk_Lamp').position.set(-.502, .001, -.142);
  node('Coffee_Mug').position.set(-.285, -.0025, -.061);
  node('Lamp_Baked_Beam').visible = false;
  node('Coffee_Mug').rotation.y = Math.PI;
  const handheld = node('Handheld');
  const handheldDisplay = node('Handheld_Display') as Mesh<BufferGeometry, ShaderMaterial>;
  // The bezel tops out at .02441. The exported .02444 display can share
  // its depth during the camera move. Keep the projected UI on this same plane.
  handheldDisplay.position.y = .02475;
  handheld.scale.setScalar(.68);
  handheld.rotation.x = 1.354;
  handheld.position.set(-.4, .064, .14);
  const phone = node('Phone');
  phone.rotation.set(1.395, 0, 0);
  phone.position.set(.383, .103, -.008);
  const book = node('Notebook');
  book.rotation.set(upright, upright, 0, 'YXZ');
  book.scale.set(1, 1.82, 1);
  book.position.set(.252, .107, -.074);

  if (!book.getObjectByName('Binding')) {
    // Only the visible phone glass writes transparent pixels. The depth buffer
    // keeps nearer geometry opaque over the live HTML underneath the canvas.
    const glass = node('Phone_Display') as Mesh;
    glass.scale.set(.0462 / .044, 1, .0868 / .084);
    glass.material = new MeshBasicMaterial({
      color: 0, transparent: true, opacity: 0, blending: NoBlending, toneMapped: false,
    });
    book.add(spineLabel());
    const display = node('Laptop_Display') as Mesh;
    const screen = new Mesh(new PlaneGeometry(.328, .174), new MeshBasicMaterial({ color: 0x321027, toneMapped: false }));
    screen.name = 'Laptop_Wallpaper';
    screen.rotation.x = -upright;
    screen.position.set(0, .00632, -.108);
    node('Laptop_Lid').add(screen);
    display.visible = false;
    node('Laptop_DisplayOverlay').visible = false;
    // Keep the same shader from the first render through the late wallpaper reveal.
    handheldDisplay.material = new ShaderMaterial({
      toneMapped: false,
      uniforms: {
        backgroundColor: { value: new Color('#230b1c') },
        wallpaper: { value: null },
        reveal: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 backgroundColor;
        uniform sampler2D wallpaper;
        uniform float reveal;
        void main() {
          gl_FragColor = vec4(mix(backgroundColor, texture2D(wallpaper, vUv).rgb, reveal), 1.0);
          #include <colorspace_fragment>
        }
      `,
    });

    const halo = document.createElement('canvas');
    halo.width = halo.height = 128;
    const brush = halo.getContext('2d')!;
    const fade = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, '#ffac5490');
    fade.addColorStop(.32, '#ff962c54');
    fade.addColorStop(1, '#ff760000');
    brush.fillStyle = fade;
    brush.fillRect(0, 0, 128, 128);
    const glow = new Mesh(new PlaneGeometry(.39, .39), new MeshBasicMaterial({
      map: new CanvasTexture(halo), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
    }));
    glow.name = 'LampGlow';
    glow.position.set(-.436, .243, -.079);
    scene.add(glow);

    const wood = (node('Walnut_Tabletop') as Mesh).material as MeshStandardMaterial;
    wood.map!.wrapS = wood.map!.wrapT = RepeatWrapping;
    wood.map!.repeat.set(3, 4);
    wood.color.set('#e1b198');
    wood.roughness = .43;
    // Contact shading on the desk complements the single cached lamp shadow.
    const busContact = { value: new Vector3() };
    wood.userData.busContact = busContact;
    wood.onBeforeCompile = shader => {
      shader.uniforms.busContact = busContact;
      shader.vertexShader = 'varying vec2 deskPoint;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>', '#include <worldpos_vertex>\n deskPoint = (modelMatrix * vec4(transformed, 1.)).xz;');
      shader.fragmentShader = `
        varying vec2 deskPoint;
        uniform vec3 busContact;
        float contact(vec2 center, vec2 radius) {
          vec2 p = (deskPoint - center) / radius;
          return smoothstep(.48, 1.15, dot(p,p));
        }
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        float ao = contact(vec2(-.285,-.061),vec2(.064))
          * contact(vec2(-.502,-.142),vec2(.077))
          * contact(vec2(.514,-.09),vec2(.059))
          * contact(vec2(-.392,.14),vec2(.13,.063))
          * contact(vec2(.383,-.008),vec2(.084,.061))
          * contact(vec2(.274,-.074),vec2(.042,.119))
          * contact(vec2(0,.044),vec2(.31,.195));
        ao *= mix(1., contact(busContact.xy, vec2(.079,.053)), busContact.z);
        outgoingLight *= mix(.17, 1., ao);
        outgoingLight += vec3(.008,.045,.095) * exp(-abs(deskPoint.y-.159)*95.) * (1.-smoothstep(.14,.24,abs(deskPoint.x)));
        #include <opaque_fragment>
      `);
    };
    const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .58, side: DoubleSide });
    props.traverse(o => {
      if (!(o instanceof Mesh)) return;
      if (o.name === 'WhiteCeramic' || o.name === 'Succulent') {
        // The model shares vertices along the bowl and leaf profiles.
        o.geometry.computeVertexNormals();
        const ceramic = o.name === 'WhiteCeramic';
        o.material = new MeshStandardMaterial({
          vertexColors: true, roughness: ceramic ? .19 : .44,
          color: ceramic ? new Color().setScalar(1.65) : '#adeeff',
          side: DoubleSide,
        });
      } else o.material = material;
    });
    for (const root of [scene, props]) root.traverse(o => {
      if (o instanceof Mesh) {
        o.receiveShadow = true;
        o.castShadow = !/Lamp|Walnut|Window|Display|Camper|Notebook|Binding/.test(o.name);
      }
    });
  }
  const camper = props.getObjectByName('Camper')!;
  const wood = (node('Walnut_Tabletop') as Mesh).material as MeshStandardMaterial;
  const bulb = (node('Lamp_Diffuser') as Mesh).material as MeshStandardMaterial;
  return {
    camper, bulb, glow: node('LampGlow'),
    handheldScreen: handheldDisplay.material.uniforms,
    busContact: wood.userData.busContact.value as Vector3,
    closed: book.quaternion.clone(),
    opened: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), upright),
    rest: book.position.clone(),
    reading: new Vector3(.067, .14, .315),
  };
}

// Durations in seconds. Motion is sampled from elapsed time, independent of refresh rate.
const exitTime = .77;
const dropTime = exitTime + 1.25;
export const busLanding = dropTime + .58;
export const busDuration = busLanding + .38;

export function animateBus(bus: Object3D, contact: Vector3, t: number, aspect: number, reduced: boolean) {
  const home = .323;
  let x = home;
  let height = 0;
  bus.visible = reduced || t < exitTime || t >= dropTime;
  bus.rotation.y = Math.PI / 2;
  if (reduced) {
    // Brief acknowledgement without crossing the viewport.
    if (t < .25) x += .006;
  } else if (t < exitTime) {
    const pull = .029 * MathUtils.smoothstep(t, 0, .28);
    const acceleration = Math.max(0, (t - .31) / (exitTime - .31));
    x += (.35 * Math.max(1.82, aspect) + .1 - home + .029) * acceleration ** 2 - pull;
  } else if (t >= dropTime && t < busLanding) {
    const progress = (t - dropTime) / (busLanding - dropTime);
    height = Math.max(.58, .22 + .61 / aspect) * (1 - progress ** 2);
  } else if (t >= busLanding && t < busDuration) {
    const elapsed = t - busLanding;
    const first = elapsed < .25;
    const u = first ? elapsed / .25 : (elapsed - .25) / .13;
    height = (first ? .028 : .006) * 4 * u * (1 - u);
  }
  bus.position.set(x, height, .195);
  bus.scale.setScalar(.00088);
  contact.set(x, .195, bus.visible ? Math.exp(-height * 22) : 0);
  return reduced ? t < .25 : t < exitTime || (t >= dropTime && t < busDuration);
}
