import type {
  GenerativeCulturalTheme,
  LayoutPatternMood,
  TemporalEra,
  TypographyStyleMood,
} from '../types';

export function detectManhattanEra(): TemporalEra {
  try {
    const nycHourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const hour = Number(nycHourStr);
    if (hour >= 5 && hour < 9) return 'dawn';
    if (hour >= 9 && hour < 16) return 'day';
    if (hour >= 16 && hour < 20) return 'dusk';
    return 'night';
  } catch {
    return 'day';
  }
}

export function buildGenerativeTheme(
  era: TemporalEra,
  journeyCount: number,
  overrideTypography?: TypographyStyleMood | null,
  overrideLayout?: LayoutPatternMood | null
): GenerativeCulturalTheme {
  const eraPresets: Record<
    TemporalEra,
    {
      eraLabel: string;
      defaultTypography: TypographyStyleMood;
      defaultLayout: LayoutPatternMood;
      culturalNote: string;
    }
  > = {
    dawn: {
      eraLabel: 'Dawn Limestone',
      defaultTypography: 'monograph',
      defaultLayout: 'asymmetric',
      culturalNote:
        'Early Hudson mist: quiet archival spacing, upright serif proportions, and unhurried reading cadence.',
    },
    day: {
      eraLabel: 'Daylight Broadsheet',
      defaultTypography: 'gazette',
      defaultLayout: 'broadsheet',
      culturalNote:
        'Midtown civic pulse: crisp broadsheet columns, high-contrast ink on rag paper, and structured inquiry.',
    },
    dusk: {
      eraLabel: 'Golden Ochre',
      defaultTypography: 'salon',
      defaultLayout: 'gallery',
      culturalNote:
        'Westward river light: warm Venetian ochre accents, sculptural breathing room, and cultural exhibition rhythm.',
    },
    night: {
      eraLabel: 'Nocturnal Salon',
      defaultTypography: 'notebook',
      defaultLayout: 'asymmetric',
      culturalNote:
        'Late study hours: warm charcoal inkwell ground, burnished brass highlights, and intimate margin notes.',
    },
  };

  const preset = eraPresets[era];
  const typographyMood = overrideTypography || preset.defaultTypography;
  const layoutPattern = overrideLayout || preset.defaultLayout;

  const typographySpecs: Record<
    TypographyStyleMood,
    {
      label: string;
      tracking: string;
      style: 'normal' | 'italic';
      leading: string;
    }
  > = {
    monograph: {
      label: 'Museum Monograph',
      tracking: '-0.02em',
      style: 'normal',
      leading: '1.82',
    },
    gazette: {
      label: 'Civic Broadsheet',
      tracking: '-0.025em',
      style: 'normal',
      leading: '1.74',
    },
    salon: {
      label: 'Cultural Salon',
      tracking: '-0.01em',
      style: 'italic',
      leading: '1.86',
    },
    notebook: {
      label: 'Field Notebook',
      tracking: '0em',
      style: 'normal',
      leading: '1.78',
    },
  };

  const layoutLabels: Record<LayoutPatternMood, string> = {
    asymmetric: 'Asymmetric Monograph',
    broadsheet: 'Editorial Broadsheet',
    gallery: 'Curatorial Gallery',
  };

  const tSpec = typographySpecs[typographyMood];

  return {
    era,
    eraLabel: preset.eraLabel,
    typographyMood,
    typographyLabel: tSpec.label,
    layoutPattern,
    layoutLabel: layoutLabels[layoutPattern],
    culturalNote: preset.culturalNote,
    headlineTracking: tSpec.tracking,
    headlineStyle: tSpec.style,
    bodyLeading: tSpec.leading,
    harmonicSeed: (journeyCount * 17 + era.length * 13) % 360,
  };
}
