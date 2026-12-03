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
          A personal field journal · 03 December 2026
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
          <svg viewBox="0 0 1600 760" className="block w-full h-auto" role="img"
            aria-label="An original editorial illustration of Manhattan's skyline between two rivers, rendered as a quiet architectural field study">
            <defs>
              <linearGradient id="journal-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#e8e4dc"/>
                <stop offset="1" stopColor="#f4f1eb"/>
              </linearGradient>
              <linearGradient id="journal-water" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#c7d0d0"/>
                <stop offset="1" stopColor="#e3e3dc"/>
              </linearGradient>
              <pattern id="journal-grid" width="48" height="48" patternUnits="userSpaceOnUse">
                <path d="M48 0H0V48" fill="none" stroke="#b9b1a4" strokeWidth="1" opacity=".24"/>
              </pattern>
            </defs>
            <rect width="1600" height="760" fill="url(#journal-sky)"/>
            <rect width="1600" height="760" fill="url(#journal-grid)"/>
            <path d="M0 575 C250 520 390 625 620 575 C850 520 1050 545 1260 585 C1410 615 1500 575 1600 555 V760 H0Z" fill="url(#journal-water)"/>
            <path d="M0 575 C250 520 390 625 620 575 C850 520 1050 545 1260 585 C1410 615 1500 575 1600 555" fill="none" stroke="#8d9b9a" strokeWidth="2" opacity=".55"/>
            <g fill="#d4cec2" stroke="#8d877d" strokeWidth="2">
              <path d="M160 575V360H230V575Z"/><path d="M240 575V300H300V575Z"/>
              <path d="M310 575V390H390V575Z"/><path d="M410 575V250H485V575Z"/>
              <path d="M500 575V330H560V575Z"/><path d="M580 575V185H655V575Z"/>
              <path d="M675 575V275H745V575Z"/><path d="M765 575V120H845V575Z"/>
              <path d="M865 575V285H930V575Z"/><path d="M950 575V220H1025V575Z"/>
              <path d="M1040 575V340H1105V575Z"/><path d="M1120 575V265H1195V575Z"/>
              <path d="M1210 575V375H1280V575Z"/><path d="M1300 575V315H1370V575Z"/>
              <path d="M1390 575V405H1460V575Z"/>
            </g>
            <g fill="#a69e91" opacity=".78">
              <path d="M580 185L617 115L655 185Z"/><path d="M765 120L805 38L845 120Z"/>
              <path d="M950 220L987 154L1025 220Z"/>
            </g>
            <g stroke="#9a9286" strokeWidth="2" opacity=".55">
              {Array.from({length:15},(_,i)=><line key={i} x1={170+i*88} y1="430" x2={170+i*88} y2="555"/>)}
              {Array.from({length:5},(_,i)=><line key={i} x1="150" y1={450+i*25} x2="1470" y2={450+i*25}/>)}
            </g>
            <path d="M0 650 C300 620 480 700 770 660 S1260 635 1600 680" fill="none" stroke="#aab4b0" strokeWidth="2" opacity=".7"/>
            <text x="58" y="78" fill="#6f685e" fontFamily="monospace" fontSize="15" letterSpacing="4">FIELD NOTE 001 · A CITY IN VIEW</text>
            <text x="1540" y="710" textAnchor="end" fill="#6f685e" fontFamily="monospace" fontSize="13" letterSpacing="2">40° 43′ N · 73° 59′ W</text>
          </svg>
        </div>
        <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.13em] text-[#8a8378]">
          <span>One place among many · An editorial illustration, not documentary evidence</span>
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
