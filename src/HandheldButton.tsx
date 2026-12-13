import { useEffect, useRef, type RefObject } from 'react';
import type { Control, Feedback } from './handheld';

export type Direction = 'up' | 'down' | 'left' | 'right';

type Props = {
  name: Control;
  label: string;
  feedback?: RefObject<Feedback | null>;
  action: () => void;
  scrollTarget?: RefObject<HTMLDivElement | null>;
};

export default function HandheldButton({ name, label, feedback, action, scrollTarget }: Props) {
  const held = useRef<{ id: number; x: number; y: number; radius: number; speed: number } | null>(null);
  const dragged = useRef(false);
  const frame = useRef(0);

  function release(hover = false) {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    held.current = null;
    feedback?.current?.(name, hover, false);
  }

  useEffect(() => {
    const reset = () => release();
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('blur', reset);
      reset();
    };
  }, [feedback, name]);

  return (
    <button
      className={`device-button control-${name}`}
      type="button"
      aria-label={label}
      onPointerEnter={event => {
        if (!held.current && event.pointerType !== 'touch') feedback?.current?.(name, true, false);
      }}
      onPointerLeave={() => { if (!scrollTarget || !held.current) release(); }}
      onPointerDown={event => {
        if (event.button !== 0 || held.current) return;
        const button = event.currentTarget;
        dragged.current = false;
        held.current = { speed: 0, id: event.pointerId, x: event.clientX, y: event.clientY, radius: button.getBoundingClientRect().width * .25 };
        if (scrollTarget) button.setPointerCapture(event.pointerId);
        feedback?.current?.(name, true, true);
      }}
      onPointerMove={event => {
        const start = held.current;
        if (!scrollTarget || !start || start.id !== event.pointerId) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        const distance = Math.hypot(dx, dy);
        const scale = Math.max(start.radius, distance);
        feedback?.current?.(name, true, true, dx / scale, dy / scale);
        if (distance >= start.radius * .2) dragged.current = true;
        // Keep horizontal movement physical only. Vertical travel controls scroll speed.
        const vertical = dy / scale;
        start.speed = Math.sign(vertical) * Math.max(0, Math.abs(vertical) - .2) * 520;
        if (frame.current || !start.speed) return;
        // Give a short flick a response even when released before the next frame.
        scrollTarget.current?.scrollBy(0, start.speed / 60);
        let last = performance.now();
        let remainder = 0;
        const scroll = (now: number) => {
          frame.current = 0;
          const list = scrollTarget.current;
          if (!list || list.hidden || !start.speed || !feedback?.current) return;
          const pixels = remainder + start.speed * Math.min(50, Math.max(0, now - last)) / 1000;
          list.scrollTop += Math.trunc(pixels);
          remainder = pixels - Math.trunc(pixels);
          last = now;
          frame.current = requestAnimationFrame(scroll);
        };
        frame.current = requestAnimationFrame(scroll);
      }}
      onPointerUp={event => {
        if (held.current?.id === event.pointerId) release(event.pointerType !== 'touch' && event.currentTarget.matches(':hover'));
      }}
      onLostPointerCapture={event => { if (held.current?.id === event.pointerId) release(); }}
      onPointerCancel={() => release()}
      onBlur={() => { if (!held.current) release(); }}
      onKeyDown={event => {
        if (scrollTarget && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          scrollTarget.current?.scrollBy(0, event.key === 'ArrowUp' ? -48 : 48);
        }
        if (event.key === 'Enter' || event.key === ' ') feedback?.current?.(name, true, true);
      }}
      onKeyUp={() => release()}
      onClick={event => { if (!event.detail || !dragged.current) action(); }}
    />
  );
}
