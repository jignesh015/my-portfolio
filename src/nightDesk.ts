import {
  MathUtils, AdditiveBlending, CanvasTexture, Color, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  NoBlending, RepeatWrapping, PlaneGeometry, Quaternion, SRGBColorSpace, Texture, Vector3,
} from 'three';

const upright = Math.PI / 2;

function spineLabel() {
  const image = document.createElement('canvas');
  image.width = 1024;
  image.height = 180;
  const ctx = image.getContext('2d')!;
  ctx.fillStyle = '#123c33';
  ctx.fillRect(0, 0, 1024, 180);
  ctx.fillStyle = '#f9c36c';
  ctx.textAlign = 'center';
  ctx.font = 'bold 128px Georgia';
  ctx.fillText('Experience', 512, 125);
  for (const x of [28, 46, 972, 990]) ctx.fillRect(x, 12, 6, 156);
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  const label = new Mesh(new PlaneGeometry(.21, .024), new MeshBasicMaterial({ map, toneMapped: false }));
  label.name = 'Binding';
  label.position.set(-.076, .012, 0);
  label.rotation.y = -upright;
  return label;
}

export function arrangeDesk(scene: Object3D, props: Object3D, dusk: Texture) {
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
    dusk.colorSpace = SRGBColorSpace;
    const display = node('Laptop_Display') as Mesh;
    const screen = new Mesh(new PlaneGeometry(.328, .174), new MeshBasicMaterial({ map: dusk, toneMapped: false }));
    screen.rotation.x = -upright;
    screen.position.set(0, .00632, -.108);
    node('Laptop_Lid').add(screen);
    display.visible = false;
    const overlay = node('Laptop_DisplayOverlay');
    overlay.children.forEach(child => child.visible = false);
    const image = document.createElement('canvas');
    image.width = 512;
    image.height = 256;
    const ctx = image.getContext('2d')!;
    ctx.shadowColor = '#170d35';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#ffa92e';
    ctx.fillRect(193, 38, 126, 84);
    ctx.fillRect(193, 26, 55, 15);
    ctx.fillStyle = '#ffdc73';
    ctx.fillRect(193, 53, 126, 69);
    ctx.textAlign = 'center';
    ctx.font = 'bold 72px monospace';
    ctx.fillStyle = '#fff6df';
    ctx.fillText('Work', 256, 209);
    const map = new CanvasTexture(image);
    map.colorSpace = SRGBColorSpace;
    const title = new Mesh(new PlaneGeometry(.14, .07), new MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
    title.rotation.x = -upright;
    title.position.z = -.108;
    overlay.add(title);
    const games = document.createElement('canvas');
    games.width = 384;
    games.height = 88;
    const lab = games.getContext('2d')!;
    lab.font = 'bold 72px monospace';
    lab.textAlign = 'center';
    lab.fillStyle = '#fff4da';
    lab.shadowColor = '#14081e';
    lab.shadowBlur = 8;
    lab.fillText('Games', 192, 69);
    const gamesMap = new CanvasTexture(games);
    gamesMap.colorSpace = SRGBColorSpace;
    const caption = new Mesh(new PlaneGeometry(.12, .0275), new MeshBasicMaterial({ map: gamesMap, transparent: true, toneMapped: false }));
    caption.name = 'GamesCaption';
    caption.rotation.x = -upright;
    caption.position.set(0, .025, -.042);
    handheld.add(caption);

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
    camper, bulb, glow: node('LampGlow'), games: node('GamesCaption'),
    busContact: wood.userData.busContact.value as Vector3,
    closed: book.quaternion.clone(),
    opened: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), upright),
    rest: book.position.clone(),
    reading: new Vector3(.067, .14, .315),
  };
}

// Durations in seconds. Motion is sampled from elapsed time, independent of refresh rate.
const exitTime = .77;
const dropTime = exitTime + 2.5;
const landing = dropTime + .58;
export const busDuration = landing + .38;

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
  } else if (t >= dropTime && t < landing) {
    const progress = (t - dropTime) / (landing - dropTime);
    height = Math.max(.58, .22 + .61 / aspect) * (1 - progress ** 2);
  } else if (t >= landing && t < busDuration) {
    const elapsed = t - landing;
    const first = elapsed < .25;
    const u = first ? elapsed / .25 : (elapsed - .25) / .13;
    height = (first ? .028 : .006) * 4 * u * (1 - u);
  }
  bus.position.set(x, height, .195);
  bus.scale.setScalar(.00088);
  contact.set(x, .195, bus.visible ? Math.exp(-height * 22) : 0);
  return reduced ? t < .25 : t < exitTime || (t >= dropTime && t < busDuration);
}
