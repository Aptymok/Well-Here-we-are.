import React from 'react';
import type { GenerativeCulturalTheme } from '../types';
import { PHASES } from '../lib/manhattanRhythm';

interface ManhattanCulturalPlateProps {
  theme: GenerativeCulturalTheme;
  journeyCount: number;
  investigationCount: number;
}
export const ManhattanCulturalPlate: React.FC<ManhattanCulturalPlateProps> = ({theme}) => (
  <section id="plate-section" className="well-cover well-frame" data-layout={theme.layoutPattern}>
    <div className="well-cover-meta well-meta"><span>WELL / Personal field journal</span><span>Manhattan · {PHASES[theme.era].label}</span></div>
    <div className="well-cover-grid">
      <div className="well-cover-title">
        <h1 style={{letterSpacing:theme.headlineTracking,fontStyle:theme.headlineStyle}}>Well,<br/>here we are.</h1>
        <p>Life, work, experiments and encounters — the record of a life in motion.</p>
        <a className="well-cover-link" href="#chronicle-section">Read the chronology <span aria-hidden="true">↗</span></a>
      </div>
      <figure className="well-cover-figure">
        <img key={theme.era} src={PHASES[theme.era].image} alt={PHASES[theme.era].caption} fetchPriority="high"/>
        <figcaption className="well-meta"><span>{PHASES[theme.era].caption}</span><span>Author’s collection · editorial artwork</span></figcaption>
      </figure>
    </div>
    <div className="well-cover-footer well-meta"><span>Independent journal · Juan Antonio Marín Liera</span><span>Images are not a live camera or documentary evidence.</span></div>
  </section>
);
