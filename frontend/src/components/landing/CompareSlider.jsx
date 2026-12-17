import { useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowsLeftRight } from '@fortawesome/free-solid-svg-icons';

/*
 * Before/after comparison. The "before" layer is drawn on top and clipped to the
 * left of the handle, so the "after" layer shows on the right. Positions are
 * physical (left/right), so the slider behaves the same in RTL and LTR.
 */
export default function CompareSlider({ before, after, beforeLabel, afterLabel, handleLabel }) {
  const rootRef = useRef(null);
  const [position, setPosition] = useState(50);
  const [dragging, setDragging] = useState(false);
  // A touch only starts dragging once it moves sideways: a finger that lands on the panel
  // while scrolling the page must not move the divider.
  const touchStart = useRef(null);
  const SLOP = 8;

  function moveTo(clientX) {
    const box = rootRef.current.getBoundingClientRect();
    const percent = ((clientX - box.left) / box.width) * 100;
    setPosition(Math.min(100, Math.max(0, percent)));
  }

  function startDrag(event) {
    rootRef.current.setPointerCapture(event.pointerId);
    setDragging(true);
    moveTo(event.clientX);
  }

  function handlePointerDown(event) {
    if (event.pointerType === 'touch') {
      touchStart.current = { x: event.clientX, y: event.clientY };
      return;
    }
    startDrag(event);
  }

  function handlePointerMove(event) {
    if (dragging) {
      moveTo(event.clientX);
      return;
    }
    const start = touchStart.current;
    if (start) {
      const dx = Math.abs(event.clientX - start.x);
      const dy = Math.abs(event.clientY - start.y);
      if (dy > SLOP && dy >= dx) touchStart.current = null; // a scroll: leave the slider alone
      else if (dx > SLOP) {
        touchStart.current = null;
        startDrag(event);
      }
    }
  }

  function handlePointerUp() {
    touchStart.current = null;
    setDragging(false);
  }

  function handleKeyDown(event) {
    let next = position;
    if (event.key === 'ArrowLeft') next = position - 5;
    else if (event.key === 'ArrowRight') next = position + 5;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = 100;
    else return;
    event.preventDefault();
    setPosition(Math.min(100, Math.max(0, next)));
  }

  return (
    <div
      ref={rootRef}
      className="compare-root relative w-full h-full select-none overflow-hidden bg-white cursor-ew-resize"
      style={{ touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      dir="ltr"
    >
      <div className="absolute inset-0">{after}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
        {before}
      </div>

      {/* Corner labels */}
      <span className="absolute top-3 left-3 bg-manga-ink text-white text-sm font-bold px-3 py-1 pointer-events-none">
        {beforeLabel}
      </span>
      <span className="absolute top-3 right-3 bg-manga-red text-white text-sm font-bold px-3 py-1 border-2 border-manga-ink pointer-events-none">
        {afterLabel}
      </span>

      {/* Divider and handle */}
      <div
        className="absolute top-0 bottom-0 w-1 bg-white pointer-events-none"
        style={{ left: `${position}%`, transform: 'translateX(-50%)', boxShadow: '0 0 0 2px #111111' }}
      />
      <button
        type="button"
        role="slider"
        aria-label={handleLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onKeyDown={handleKeyDown}
        className="compare-knob absolute top-1/2 w-12 h-12 bg-manga-red text-white panel-border shadow-[3px_3px_0_#111111] flex items-center justify-center cursor-ew-resize"
        style={{ left: `${position}%` }}
      >
        <FontAwesomeIcon icon={faArrowsLeftRight} className="text-lg" />
      </button>
    </div>
  );
}
