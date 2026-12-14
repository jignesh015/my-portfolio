import { useLayoutEffect, useRef } from 'react';

const count = 13;
const staggerSeconds = .56;
const flightSeconds = 5 - staggerSeconds;
const random = (min: number, max: number) => min + Math.random() * (max - min);

export function Flock({ onFinish }: { onFinish: () => void }) {
  const flock = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const svg = flock.current!;
    // Start inside the initial crop, then fan out as the full sky comes into view.
    const crop = Math.min(1, window.innerWidth / svg.clientWidth);
    const direction = Math.random() < .5 ? -1 : 1;
    const edge = random(535, 575) * crop;
    const drift = random(400, 480) - 375 * (1 - crop);
    const birds = Array.from(svg.querySelectorAll('path'), (path, i) => {
      const trail = i / (count - 1);
      return {
        path,
        offset: edge + 150 * (trail - .5) * crop,
        spread: (i % 3 - 1) * 88 + random(-14, 14),
        delay: trail * staggerSeconds + (i === count - 1 ? 0 : random(0, .025)),
        drift: drift + random(-32, 32),
        size: random(1.9, 2.5) - trail * .8,
        phase: random(0, Math.PI * 2),
        beatsPerSecond: random(7, 10) / 3,
        bank: random(-15, 15),
      };
    });

    const start = performance.now();
    let frame: number;
    const animate = (now: number) => {
      const seconds = (now - start) / 1000;
      let flying = false;
      for (const bird of birds) {
        const age = seconds - bird.delay;
        if (age < flightSeconds) flying = true;
        if (age < 0) continue;
        const t = Math.min(1, age / flightSeconds);
        const beat = bird.phase + age * bird.beatsPerSecond * Math.PI * 2;
        const spread = bird.spread * (crop + (1 - crop) * Math.min(1, seconds / .85));
        const x = 800 + direction * (bird.drift * t - bird.offset - spread);
        // Lift clear of the sloping canopy first, then climb slowly across the sky.
        const canopy = 680 - (bird.offset + spread) * .38;
        const height = 310 + bird.delay * 95;
        const y = height * (1 - t) - 50 * t + (canopy - height) * Math.exp(-age * 10) + 4 * Math.sin(beat);
        const lift = Math.sin(beat);
        const tip = -3 - 6 * lift;
        const span = 13 - 3 * lift * lift;
        const elbow = tip * .55 - 2;
        bird.path.setAttribute('transform', `translate(${x} ${y}) rotate(${bird.bank}) scale(${bird.size})`);
        bird.path.setAttribute('d',
          `M0 -1 Q-5 ${elbow} -${span} ${tip} Q-5 ${elbow + 2} -1 2 L0 3 L1 2 Q5 ${elbow + 2} ${span} ${tip} Q5 ${elbow} 0 -1Z`);
      }
      if (flying) frame = requestAnimationFrame(animate);
      else onFinish();
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [onFinish]);

  return (
    <svg ref={flock} className="desk-flock" viewBox="0 0 1600 800" preserveAspectRatio="none"
      fill="#300f25" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => <path key={i} />)}
    </svg>
  );
}
