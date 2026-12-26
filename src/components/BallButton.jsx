// @ts-check
import React, { useState } from 'react';
import Image from 'next/image';
import confetti from 'canvas-confetti';
import { reveal } from 'src/lib/world/store';

// The resume's easter egg: the site's own basketball mascot (public/BRBaller.png)
// bounces and throws confetti in the mascot's colours. It replaced a "?" block
// borrowed from a game franchise (2026-11-03): every image here is Brooks's own.
// Bouncing it also uncovers a hidden platform on the map (docs/isometric-world.md).
const COLORS = ['#F15A29', '#FFC250', '#5A1F0F', '#FCE3B0', '#E9E3D6'];
const MOVES = ['shake-button', 'color-change-button', 'rotate-button'];

const BallButton = () => {
  const [move, setMove] = useState('');
  const [bounce, setBounce] = useState('');
  const [found, setFound] = useState(false);

  const handleClick = () => {
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors: COLORS });
    setMove(MOVES[Math.floor(Math.random() * MOVES.length)]);
    setBounce('ball-bounce');
    reveal('luminousFlow');
    setFound(true);
    setTimeout(() => setBounce(''), 500);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Bounce the ball"
        className={`h-20 w-20 border-2 border-ink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400 focus-visible:ring-offset-2 ${move} ${bounce}`}
      >
        <Image
          src="/BRBaller.png"
          alt=""
          width={80}
          height={80}
          className="h-full w-full object-cover select-none"
          draggable={false}
        />
      </button>
      {/* Always mounted, so a screen reader hears the text arrive. */}
      <p role="status" className={found ? 'border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-ink-200' : 'sr-only'}>
        {found ? 'A new path is on the map.' : ''}
      </p>
    </div>
  );
};

export default BallButton;
