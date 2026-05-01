import type {
  Profile,
  ProfileEnvelope,
  DailyResonance,
  InsightsPayload,
  FoundationPayload,
  CalendarPayload,
  CalendarDay,
} from "@workspace/api-client-react";

export const mockProfile: Profile = {
  dailyName: "Eleanor",
  legalName: null,
  birthDate: "1990-06-15",
  birthTime: "14:30",
  birthHasTime: true,
  birthLat: 40.7128,
  birthLon: -74.006,
  birthTimezone: "America/New_York",
  birthLocationName: "New York, USA",
  onboardingCompleted: true,
  chartHash: "abc123",
  // Default to "opted in" so signed-in pages render the Vitality column
  // without forcing every smoke test to opt in by hand. Tests that need
  // the null/never-asked path override the profile envelope locally.
  vitalityGuidanceEnabled: true,
};

export const mockProfileEnvelope: ProfileEnvelope = {
  profile: mockProfile,
};

export const mockDaily: DailyResonance = {
  date: "2026-04-26",
  score: 72,
  ring: "high",
  narrative:
    "A day of clear forward motion. The transits favor decisive action grounded in care.",
  components: {
    numerology: 16,
    moonSign: 14,
    lunarPhase: 7,
    transits: 18,
    mercuryVoid: 8,
    hdAuthority: 7,
    compoundBonus: 2,
  },
  factors: {
    personalDay: 5,
    moonSign: "Cancer",
    moonSignDegree: 12,
    lunarPhase: "Waxing Gibbous",
    lunarPhaseAngle: 200,
    mercuryRetrograde: false,
    voidOfCourse: false,
    eclipseWindow: false,
    hdAuthorityNote: "Trust your gut response to invitations.",
    sacredWindows: [
      {
        name: "Venus-Jupiter Trine",
        intensity: "high",
        description: "A benefic window for relationships and creative offers.",
      },
    ],
    birthEcho: null,
    compoundHarmonic: null,
    keyTransits: [
      {
        transiting: "Jupiter",
        natal: "Sun",
        type: "trine",
        orb: 1.2,
        exact: 120,
      },
    ],
    suggestedActions: [
      "Send the message you've been drafting.",
      "Take a walk near water.",
    ],
    contraindication: "Avoid signing binding contracts before evening.",
    nextHighSignalWindow: {
      name: "New Moon in Taurus",
      date: "2026-05-07",
      daysUntil: 11,
      intensity: "high",
      description: "A grounded reset for material and embodied intentions.",
    },
  },
};

export const mockInsights: InsightsPayload = {
  astrology: {
    hasTime: true,
    ascendant: 215.5,
    midheaven: 124.7,
    houses: [215, 245, 275, 305, 335, 5, 35, 65, 95, 125, 155, 185],
    bodies: [
      {
        body: "Sun",
        longitude: 84.2,
        sign: "Gemini",
        signDegree: 24.2,
        house: 10,
        retrograde: false,
      },
      {
        body: "Moon",
        longitude: 102.5,
        sign: "Cancer",
        signDegree: 12.5,
        house: 11,
        retrograde: false,
      },
    ],
    aspects: [],
  },
  numerology: {
    lifePath: 22,
    lifePathReduced: 4,
    expression: 11,
    expressionReduced: 2,
    soulUrge: 9,
    soulUrgeReduced: 9,
    personality: 5,
    personalityReduced: 5,
    birthNumber: 6,
    compoundDay: 15,
    monthTriad: "1-5-7",
    personalYear: 7,
  },
  humanDesign: {
    type: "Generator",
    authority: "Sacral",
    profile: "3/5",
    strategy: "Wait to respond",
    definedCenters: ["Sacral", "Root", "G"],
    openCenters: ["Throat", "Head"],
    gates: [],
    channels: [],
  },
  vedic: {
    tithi: 8,
    tithiName: "Ashtami",
    paksha: "shukla",
    nakshatra: "Pushya",
    nakshatraPada: 2,
    antahkarana: {
      manas: 0.3,
      buddhi: 0.4,
      ahamkara: 0.15,
      chitta: 0.15,
      dominant: "buddhi",
    },
  },
  jungian: {
    shadowSeeds: [
      {
        source: "Saturn-Moon",
        theme: "The Withholding Mother",
        prompt: "Where do you starve yourself of comfort to prove worth?",
      },
      {
        source: "Pluto-Venus",
        theme: "The Devouring Beloved",
        prompt: "Notice the urge to merge totally with another.",
      },
    ],
    integrationLines: [
      "Soften toward the part of you that armors against tenderness.",
    ],
  },
};

export const mockFoundation: FoundationPayload = {
  status: "ready",
  sections: {
    bigThree:
      "Your Sun in Gemini sits at the apex of the chart, asking that you live publicly through ideas and language.\n\nYour Moon in Cancer feeds you through ritual, water, and the company of one or two trusted intimates.",
    numerologicalCore:
      "A Master 22 Life Path reduced to 4 sets you to build durable structures from visionary blueprints.",
    humanDesignOS:
      "As a 3/5 Generator with Sacral authority, your sacral 'uh-huh' is the only reliable compass.",
    innerInstrument:
      "Pushya nakshatra and a buddhi-dominant Antahkarana mean discernment is your steady inner light.",
    shadowProfile:
      "The Saturn-Moon contact warns of withholding comfort to prove worth.",
    convergenceMap:
      "All five lineages converge on the theme of building visible structures that nourish.",
    fourPillarsStrategy:
      "Pillar one: respond, never initiate. Pillar two: build slowly.",
    forwardCalendar:
      "The next ninety days carry a distinct arc: the New Moon in Taurus on May 7 anchors the season.",
    practiceSet:
      "Daily: a five-minute body scan before any decision involving other people.",
  },
  wordCount: 1200,
  model: "gpt-test",
  generatedAt: "2026-04-25T10:00:00Z",
  lastQuarterRef: "2026-Q2",
  error: null,
};

const baseDay = (date: string): CalendarDay => ({
  date,
  lunarPhase: "Waxing Gibbous",
  lunarPhaseAngle: 210,
  // Angle 210 lives in the waning half on the canonical mapping; matching
  // the API's vitality classification keeps fixture data internally
  // consistent so tests don't accidentally exercise an "impossible" cell.
  phaseDirection: "waning",
  illuminationPct: 75,
  vitalityWindow: "release",
  moonSign: "Cancer",
  mercuryRetrograde: false,
  eclipseWindow: false,
  sacredWindows: [],
  birthEcho: null,
  compoundHarmonic: null,
  dailyScore: 60,
});

export const mockCalendar: CalendarPayload = {
  start: "2026-04-26",
  end: "2026-05-02",
  days: [
    baseDay("2026-04-26"),
    baseDay("2026-04-27"),
    {
      ...baseDay("2026-04-28"),
      sacredWindows: [
        {
          name: "Venus-Jupiter Trine",
          intensity: "high",
          description: "Benefic window.",
        },
      ],
    },
    baseDay("2026-04-29"),
    baseDay("2026-04-30"),
    baseDay("2026-05-01"),
    baseDay("2026-05-02"),
  ],
};
