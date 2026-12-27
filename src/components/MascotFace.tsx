import type { Mood } from '../lib/mascot';

const line = { fill: 'none', stroke: '#fff', strokeWidth: 3.6, strokeLinecap: 'round' } as const;

const body =
  'M50 16.9C52.6 16.9 55.3 17.2 57.9 17.8C60.5 18.4 63.1 19.3 65.4 20.5C67.8 21.7 70 23.2 72 24.9C74 26.6 75.6 28.8 77.2 30.9C78.8 33.1 79.8 35.6 81.4 37.7C83.1 39.8 85.4 41.3 86.9 43.5C88.4 45.6 89.9 48.1 90.4 50.6C91 53 90.9 56 90.2 58.4C89.5 60.9 88 63.4 86.2 65.2C84.3 67 81.8 68.4 79.3 69.2C76.9 70 74 69.3 71.4 69.8C68.9 70.3 66.3 71 64 72.2C61.8 73.4 60 75.9 57.7 77C55.3 78.1 52.6 78.9 50 78.9C47.4 78.9 44.7 78.1 42.3 77C40 75.9 38.2 73.4 36 72.2C33.7 71 31.1 70.3 28.6 69.8C26 69.3 23.1 70 20.7 69.2C18.2 68.4 15.7 67 13.8 65.2C12 63.4 10.5 60.9 9.8 58.4C9.1 56 9 53 9.6 50.6C10.1 48.1 11.6 45.6 13.1 43.5C14.6 41.3 16.9 39.8 18.6 37.7C20.2 35.6 21.2 33.1 22.8 30.9C24.4 28.8 26 26.6 28 24.9C30 23.2 32.2 21.7 34.6 20.5C36.9 19.3 39.5 18.4 42.1 17.8C44.7 17.2 47.4 16.9 50 16.9Z';

/** Puff, a small cloud of gas that never quite touches the ground. The moods move differently, see styles.css. */
export function MascotFace({ mood, className }: { mood: Mood; className?: string }) {
  const tall = mood === 'curious' ? 6.8 : 6;

  return (
    <svg viewBox="5 3 90 90" className={className} data-mood={mood} overflow="visible" aria-hidden>
      <g className="mascot-body">
        <path d={body} fill="var(--puff)" />
        {mood === 'happy' && (
          <>
            <path d="M36 47q4.5-7 9 0M55 47q4.5-7 9 0" {...line} />
            <path d="M44.5 54h11q-.5 7.5-5.5 7.5t-5.5-7.5Z" fill="#fff" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
          </>
        )}
        {mood === 'sleepy' && <path d="M36 46q4.5 4.5 9 0M55 46q4.5 4.5 9 0" {...line} />}
        {(mood === 'calm' || mood === 'curious') && (
          <g className="mascot-look" fill="#fff">
            <g className="mascot-eyes">
              <ellipse cx="41" cy="45" rx="4" ry={tall} />
              <ellipse cx="59" cy="45" rx="4" ry={tall} />
            </g>
            {mood === 'curious' && <circle cx="50" cy="57" r="2.8" />}
          </g>
        )}
      </g>
    </svg>
  );
}
