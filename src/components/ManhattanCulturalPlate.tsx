import React from 'react';
import type { GenerativeCulturalTheme } from '../types';

interface ManhattanCulturalPlateProps {
  theme: GenerativeCulturalTheme;
  journeyCount: number;
  investigationCount: number;
}

export const ManhattanCulturalPlate: React.FC<ManhattanCulturalPlateProps> = () => (
  <section id="plate-section" className="border-b border-[var(--border-hairline)] bg-white">
    <div className="mx-auto max-w-[1180px] px-5 sm:px-10 pt-16 sm:pt-24 pb-12 sm:pb-16">
      <div className="max-w-3xl mx-auto text-center">
        <div className="font-mono text-[10px] sm:text-xs uppercase tracking-[0.2em] text-[#8a7959]">
          A personal field journal
        </div>
        <h1 className="mt-6 font-display text-[#22211f] font-normal leading-[0.94] tracking-[-0.045em]"
          style={{ fontSize: 'clamp(3.4rem, 8vw, 7.5rem)', textWrap: 'balance' }}>
          Well, here we are.
        </h1>
        <p className="mt-6 mx-auto max-w-2xl font-display text-[#6b665e] text-xl sm:text-2xl leading-relaxed">
          Life, work, experiments, thoughts, encounters — and the journey into whatever comes next.
        </p>
      </div>

      <figure className="mt-12 sm:mt-16">
        <div className="w-full overflow-hidden bg-[#f4f1eb]">
          <img src="/images/Designer%20(21).png" alt="Artwork from the author's visual collection" className="block w-full max-h-[680px] object-cover" fetchPriority="high" />
        </div>
        <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.13em] text-[#8a8378]">
          <span>Author’s visual collection · Editorial artwork, not documentary evidence</span>
          <span>Life / Work / Field Notes</span>
        </figcaption>
      </figure>

      <div className="mt-12 flex justify-center">
        <p className="max-w-xl text-center font-display text-lg sm:text-xl leading-relaxed text-[#777168]">
          A record of what happens, what changes, what is learned, and what remains unfinished.
        </p>
      </div>
    </div>
  </section>
);
