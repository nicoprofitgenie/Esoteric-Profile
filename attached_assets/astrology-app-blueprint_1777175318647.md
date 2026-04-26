# Astrology App Product Blueprint
## A Comprehensive AI-Powered Birth Chart & Life Strategy Platform

---

## Table of Contents

1. [Product Vision](#product-vision)
2. [Core Architecture: The Three Layers of a Birth Chart](#core-architecture)
3. [Data Model: What We Capture](#data-model)
4. [Module 1: Birth Chart Foundation](#module-1-birth-chart-foundation)
5. [Module 2: The 12 Houses — Life Arena Mapping](#module-2-the-12-houses)
6. [Module 3: Planetary Placement Engine](#module-3-planetary-placement-engine)
7. [Module 4: Zodiac Sign Reference System](#module-4-zodiac-sign-reference-system)
8. [Module 5: Element & Modality Distribution](#module-5-element--modality-distribution)
9. [Module 6: Aspect Pattern Analysis](#module-6-aspect-pattern-analysis)
10. [Module 7: Transit Engine — What's Happening Now](#module-7-transit-engine)
11. [Module 8: The Seven Psychological Prompts](#module-8-the-seven-psychological-prompts)
12. [Module 9: Life Strategy Architecture](#module-9-life-strategy-architecture)
13. [Module 10: Numerology Integration](#module-10-numerology-integration)
14. [Module 11: Human Design Cross-Reference](#module-11-human-design-cross-reference)
15. [Module 12: Karmic Cycle & Generational Transit Tracker](#module-12-karmic-cycle-tracker)
16. [UX Flow & Personalization Logic](#ux-flow)
17. [Content Generation Templates](#content-generation-templates)
18. [Monetization & Packaging](#monetization--packaging)
19. [Technical Implementation Notes](#technical-implementation-notes)

---

## Product Vision

### The Problem

Existing astrology apps fall into two categories:

1. **Surface-level horoscope apps** (Co-Star, The Pattern, Sanctuary) — daily predictions, vague affirmations, social sharing features. High engagement, low depth. Users outgrow them quickly.

2. **Professional astrology tools** (Astro.com, Solar Fire, TimePassages) — accurate chart calculation, deep data, but no interpretation layer. Require years of study to extract value.

The gap: **No product combines accurate astrological computation with psychologically rigorous, personalized life strategy that users can immediately act on.**

### The Opportunity

Build an AI-powered platform that takes a user's birth data and generates the depth of a professional astrologer's reading with the actionability of a life coach's framework — personalized to their specific chart, current transits, and life context.

### Core Value Proposition

"Your birth chart isn't a personality quiz. It's a strategic operating manual for your life — and this app reads it to you in language you can actually use."

### Design Philosophy

The app should feel like a conversation with an astrologer who also happens to have a background in psychology, business strategy, and personal development. It should never feel like a fortune cookie. Every insight should be:

- **Specific** — tied to the user's exact planetary positions, degrees, and house placements
- **Actionable** — connected to a concrete behavior, decision, or awareness shift
- **Honest** — willing to surface uncomfortable truths, not just affirmations
- **Contextual** — adjusted for current transits and the user's real-life circumstances

---

## Core Architecture

### The Three-Layer Framework

Every birth chart interpretation rests on three interlocking layers. This framework should be taught to the user during onboarding and reinforced throughout the app:

**Layer 1: Planets = WHAT (The Psychological Drives)**

Planets represent the fundamental psychological functions operating within a person. Each planet asks a different question about identity, emotion, intellect, desire, ambition, discipline, disruption, transcendence, and transformation.

Think of planets as the *actors* in the user's life story — each one has a distinct role and motivation.

**Layer 2: Signs = HOW (The Style & Energy)**

The zodiac sign a planet occupies describes the *manner* in which that psychological function expresses itself. The same drive (e.g., Mars/action) operates completely differently depending on whether it's in Aries (direct, impulsive, competitive) vs. Virgo (precise, analytical, service-oriented) vs. Pisces (intuitive, fluid, imagination-driven).

Think of signs as the *costume and script* each actor performs in.

**Layer 3: Houses = WHERE (The Life Arena)**

The house a planet lands in determines which *domain of life* that energy manifests in. A planet in the 10th house shows up in career and public reputation. The same planet in the 4th house shows up in home, family, and private life.

Think of houses as the *stage or department* where each actor performs.

### The Master Formula

**Planet** (what psychological function) + **Sign** (in what style) + **House** (in what life area) = one placement interpretation.

A full chart reading weaves together 10+ placements into a coherent narrative.

### Teaching Analogy (Use in Onboarding)

"Think of your birth chart like a company org chart. The planets are the executives (CEO, CFO, CMO, etc.). The signs are their management styles (aggressive, nurturing, analytical). The houses are their departments (finance, marketing, operations). Your birth chart is the full organizational structure of your psyche."

---

## Data Model

### Required User Inputs

| Field | Format | Purpose |
|-------|--------|---------|
| Birth Date | DD/MM/YYYY | Sun sign, Life Path number, planetary positions |
| Birth Time | HH:MM (24hr) | Ascendant, house system, Moon degree |
| Birth Location | City, State/Country | Local sidereal time for house calculation |
| Time Zone | Auto-detected from location | Conversion to UTC for ephemeris lookup |

**Birth Time Sensitivity:**
- If birth time is known precisely (within 5 min): Full chart with houses, Ascendant, and MC
- If birth time is approximate (within 1-2 hours): Chart generated with caveat about possible house/Ascendant shift
- If birth time is unknown: Sun-sign-only mode with Moon sign (if it doesn't change signs that day), no houses. Prompt user to check birth certificate or hospital records.

### Computed Chart Data

| Data Point | Source | Example |
|------------|--------|---------|
| Sun Position | Ephemeris | Leo 4° |
| Moon Position | Ephemeris | Scorpio 26° |
| Ascendant (Rising Sign) | Local sidereal time + latitude | Scorpio 11° |
| Midheaven (MC) | Derived from Ascendant | Leo (varies by house system) |
| Mercury Position | Ephemeris | Leo 18° |
| Venus Position | Ephemeris | Virgo 8° |
| Mars Position | Ephemeris | Virgo 22° |
| Jupiter Position | Ephemeris | Libra 15° |
| Saturn Position | Ephemeris | Aquarius 24° |
| Uranus Position | Ephemeris | Capricorn 20° |
| Neptune Position | Ephemeris | Capricorn 19° |
| Pluto Position | Ephemeris | Scorpio 22° |
| North Node | Ephemeris | Sagittarius 12° |
| Chiron | Ephemeris | Leo 28° |
| Part of Fortune | Calculated | Varies |
| House Cusps (1-12) | House system calculation | Whole Sign, Placidus, etc. |

### House System Options

The app should default to **Whole Sign Houses** for interpretive clarity (each sign = one house, no intercepted signs, easier for users to understand) but offer Placidus as an advanced option for experienced users.

**Whole Sign Logic:**
- Ascendant sign = 1st house
- Next sign = 2nd house
- Continue counterclockwise through all 12 signs

### Aspect Calculation

Calculate angular relationships between all planet pairs:

| Aspect | Angle | Orb | Nature |
|--------|-------|-----|--------|
| Conjunction | 0° | ±8° | Fusion, intensity |
| Opposition | 180° | ±8° | Tension, awareness |
| Trine | 120° | ±8° | Flow, ease |
| Square | 90° | ±7° | Friction, growth |
| Sextile | 60° | ±6° | Opportunity |
| Quincunx | 150° | ±3° | Adjustment |

---

## Module 1: Birth Chart Foundation

### What the User Sees

**Screen 1: The Big Three**

Display the user's Sun, Moon, and Ascendant prominently — these are the entry point for anyone new to astrology.

| Placement | Question It Answers | Example |
|-----------|-------------------|---------|
| Sun Sign + House | "Who am I becoming?" | Leo in the 10th — identity through career leadership |
| Moon Sign + House | "What do I need emotionally?" | Scorpio in the 1st — emotional depth IS the identity |
| Ascendant (Rising) | "How do others experience me first?" | Scorpio Rising — magnetic, intense, penetrating |

**Interpretation Template (Big Three):**

For each placement, the app generates:

1. **One-line summary** — e.g., "Your identity is built around creative leadership and public visibility."
2. **2-3 paragraph deep reading** — covering the psychological function, the sign's style, and the house's life domain
3. **Shadow side** — what this placement looks like when operating unconsciously or under stress
4. **Practical implication** — one concrete life behavior this placement explains or predicts

### Chart Visualization

Render the natal chart wheel with:
- 12 house segments labeled with sign glyphs
- Planet glyphs placed at their degree positions
- Aspect lines connecting planets (color-coded: blue for trines/sextiles, red for squares/oppositions, gold for conjunctions)
- Interactive: tap any planet to see its interpretation card

---

## Module 2: The 12 Houses

### House Reference Table

The app should display the user's complete house map — which sign rules each house, what life area it governs, and which planets (if any) sit there.

| House | Life Domain | Keywords | Rulership Question |
|-------|-------------|----------|-------------------|
| 1st | Identity & Self | Body, persona, first impressions, physical vitality | "Who am I?" |
| 2nd | Resources & Values | Money, possessions, self-worth, personal resources | "What do I have/value?" |
| 3rd | Communication & Mind | Learning style, siblings, local travel, daily communication | "How do I think and communicate?" |
| 4th | Home & Foundation | Family, roots, emotional foundation, private life, real estate | "Where do I come from? What's my base?" |
| 5th | Creativity & Pleasure | Romance, children, creative expression, play, performance | "What do I create and enjoy?" |
| 6th | Work & Health | Daily routines, health habits, service, employment, maintenance | "How do I serve and maintain?" |
| 7th | Partnerships | Marriage, business partners, contracts, one-on-one relationships | "Who do I commit to?" |
| 8th | Transformation | Shared resources, other people's money, death/rebirth, deep psychology, M&A, inheritance | "What transforms me?" |
| 9th | Philosophy & Expansion | Higher education, travel, belief systems, publishing, foreign cultures, religion | "What do I believe? Where do I expand?" |
| 10th | Career & Legacy | Public reputation, profession, authority, ambition, legacy | "What am I known for?" |
| 11th | Community & Vision | Friends, networks, social causes, collective goals, hopes | "What future am I building with others?" |
| 12th | Spirituality & Unconscious | Hidden matters, solitude, spirituality, self-undoing, institutions, dreams | "What's hidden? Where do I transcend?" |

### Interpretation Logic

For each house, the app generates:

1. **Sign Ruling the House** — describes the *style* of that life domain for the user
2. **Planets Present** — any planets in the house amplify and activate it (houses with planets are "louder")
3. **Empty House Note** — "No planets here doesn't mean this area is inactive — it runs on the energy of its ruling sign. Current transits can temporarily activate it."
4. **Ruler Placement** — the planet that rules the sign on this house cusp, and where THAT planet sits in the chart (creates a linked-house dynamic)

### Planet Clustering Analysis

Identify where the user's planets cluster:
- If 3+ planets in one house = **Stellium** — this life area dominates the user's experience
- If most planets above the horizon (houses 7-12) = public/career-oriented life focus
- If most planets below the horizon (houses 1-6) = private/inner-oriented life focus
- If most planets on the eastern side (houses 10-3) = self-directed energy
- If most planets on the western side (houses 4-9) = relationship/other-oriented energy

---

## Module 3: Planetary Placement Engine

### Planet Reference with Interpretation Templates

Each planet gets a card with: symbol, name, psychological function, sign placement, house placement, and a personalized interpretation combining all three.

#### The Personal Planets (Move Fast, Feel Individual)

**☉ Sun — Core Identity**
- Question: "Who am I becoming?"
- Function: Conscious ego, vitality, life purpose, willpower
- Cycle: 1 year through the zodiac
- Template: "Your Sun in [SIGN] in the [HOUSE] house means your identity is built around [SIGN QUALITIES] expressed through [HOUSE DOMAIN]. You're growing into someone who [SIGN+HOUSE SYNTHESIS]. When you're at your best, you [POSITIVE EXPRESSION]. Under stress, you [SHADOW EXPRESSION]."

**☽ Moon — Emotional Nature**
- Question: "What do I need to feel safe?"
- Function: Emotions, instincts, comfort patterns, the inner child, habits
- Cycle: ~28 days through the zodiac
- Template: "Your Moon in [SIGN] in the [HOUSE] house means you process emotions through [SIGN QUALITIES] in the realm of [HOUSE DOMAIN]. You need [EMOTIONAL NEED] to feel secure. Your comfort zone is [COMFORT PATTERN]. Your emotional blind spot is [SHADOW]."

**☿ Mercury — Mind & Communication**
- Question: "How do I think and communicate?"
- Function: Intellect, learning style, speech patterns, writing, logic, perception
- Cycle: ~88 days
- Template: "Mercury in [SIGN] in the [HOUSE] house means you think in [SIGN STYLE] patterns, primarily about [HOUSE TOPICS]. You communicate by [COMMUNICATION STYLE]. You learn best through [LEARNING MODE]. Others experience your mind as [EXTERNAL PERCEPTION]."

**♀ Venus — Love & Values**
- Question: "What do I love and value? How do I attract?"
- Function: Love language, aesthetic preferences, money attraction style, harmony, pleasure
- Cycle: ~225 days
- Template: "Venus in [SIGN] in the [HOUSE] house means you express love through [SIGN LOVE STYLE] in [HOUSE CONTEXT]. You're attracted to [ATTRACTION PATTERN]. You value [CORE VALUE]. Your relationship pattern is [PATTERN]. Money comes to you through [MONEY ATTRACTION STYLE]."

**♂ Mars — Drive & Action**
- Question: "How do I fight, pursue, and assert?"
- Function: Aggression, ambition, physical energy, sexual drive, competition, conflict style
- Cycle: ~687 days
- Template: "Mars in [SIGN] in the [HOUSE] house means you pursue goals through [SIGN ACTION STYLE] in [HOUSE DOMAIN]. You fight by [CONFLICT STYLE]. Your physical energy is [ENERGY PATTERN]. You're most driven when [MOTIVATION TRIGGER]. Your anger expresses as [ANGER PATTERN]."

#### The Social Planets (Shared with a Generation, Personal by House)

**♃ Jupiter — Expansion & Growth**
- Question: "Where does life feel generous? Where do I grow?"
- Function: Luck, abundance, wisdom, optimism, excess, philosophy, travel
- Cycle: ~12 years (spends ~1 year per sign)
- Template: "Jupiter in [SIGN] in the [HOUSE] house means growth and abundance come through [SIGN GROWTH STYLE] in [HOUSE DOMAIN]. You're naturally lucky in [LUCK AREA]. Your philosophical orientation is [PHILOSOPHY]. Watch for excess in [EXCESS PATTERN]."

**♄ Saturn — Discipline & Karma**
- Question: "Where am I tested? What must I master through effort?"
- Function: Structure, limitation, responsibility, karma, authority, maturity, time
- Cycle: ~29.5 years (Saturn Return at ~29, ~58, ~87)
- Template: "Saturn in [SIGN] in the [HOUSE] house means you face your greatest tests in [HOUSE DOMAIN] through the lens of [SIGN CHALLENGES]. Mastery comes slowly through [MASTERY PATH]. You fear [CORE FEAR]. Your Saturn Return(s) at ~29/58 will force reckoning with [SATURN RETURN THEME]."

#### The Transpersonal Planets (Generational, Personal by House)

**♅ Uranus — Disruption & Liberation**
- Question: "Where do I break free? Where is life unpredictable?"
- Function: Revolution, innovation, sudden change, genius, eccentricity, technology
- Cycle: ~84 years (~7 years per sign)
- Template: "Uranus in [SIGN] (generational: [GENERATION DESCRIPTION]) lands in your [HOUSE] house, making [HOUSE DOMAIN] the area of your life most prone to sudden change, innovation, and rebellion against convention. You approach [HOUSE TOPIC] in unconventional ways."

**♆ Neptune — Transcendence & Illusion**
- Question: "Where do I dissolve boundaries? Where might I be deceived?"
- Function: Spirituality, imagination, compassion, confusion, addiction, idealism, dreams
- Cycle: ~165 years (~14 years per sign)
- Template: "Neptune in [SIGN] (generational) in your [HOUSE] house means [HOUSE DOMAIN] is colored by idealism, imagination, and occasionally confusion. You may experience [HOUSE TOPIC] through rose-colored glasses. Your spiritual gifts emerge through [SPIRITUAL EXPRESSION]."

**♇ Pluto — Power & Transformation**
- Question: "Where do I experience death and rebirth? Where is power a theme?"
- Function: Transformation, power dynamics, obsession, shadow, regeneration, collective unconscious
- Cycle: ~248 years (12-30 years per sign, varies widely)
- Template: "Pluto in [SIGN] (generational) in your [HOUSE] house makes [HOUSE DOMAIN] the area of life where you experience the most intense transformation. Power dynamics around [HOUSE TOPIC] are a recurring theme. You've likely been through multiple cycles of destruction and rebirth in this area."

#### Sensitive Points

**☊ North Node — Life Direction (Karmic Purpose)**
- Function: What the soul is growing toward in this lifetime
- Template: "Your North Node in [SIGN] in the [HOUSE] house points to [HOUSE DOMAIN] approached with [SIGN QUALITIES] as your evolutionary growth direction. This feels unfamiliar and uncomfortable — that's the point. Your South Node in [OPPOSITE SIGN/HOUSE] represents what comes naturally but what you're meant to move beyond."

**⚷ Chiron — The Wounded Healer**
- Function: The deepest wound that becomes the greatest gift when healed
- Template: "Chiron in [SIGN] in the [HOUSE] house indicates a core wound around [WOUND THEME]. You may have experienced [WOUND MANIFESTATION]. When healed, this becomes your ability to help others with [HEALING GIFT]."

---

## Module 4: Zodiac Sign Reference System

### Sign Database

Each sign entry should include:

| Field | Description |
|-------|-------------|
| Name | e.g., Aries |
| Symbol/Glyph | ♈ |
| Element | Fire, Earth, Air, or Water |
| Modality | Cardinal, Fixed, or Mutable |
| Ruling Planet(s) | Traditional + Modern rulers |
| Polarity | Yang (active) or Yin (receptive) |
| Core Phrase | e.g., "I act" (Aries), "I transform" (Scorpio) |
| Season | Associated time of year |
| Keywords (positive) | 3-5 strength descriptors |
| Keywords (shadow) | 3-5 challenge descriptors |
| Full Description | 2-3 paragraphs |

### The 12 Signs — Complete Reference

**♈ Aries — Fire / Cardinal / Mars / "I act"**
Initiating, bold, competitive, direct, impulsive, courageous. The warrior and pioneer. First to move, first to fight. Raw willpower and unfiltered self-expression. Shadow: recklessness, selfishness, anger issues, inability to finish what it starts.

**♉ Taurus — Earth / Fixed / Venus / "I have"**
Stable, sensual, patient, stubborn, resourceful, comfort-seeking. The builder. Values security and tangible results. Slow and steady accumulation. Shadow: possessiveness, materialism, resistance to change, laziness.

**♊ Gemini — Air / Mutable / Mercury / "I think"**
Curious, adaptable, communicative, dual-natured, witty, restless. The messenger. Thrives on information, variety, and mental stimulation. Shadow: superficiality, inconsistency, gossip, inability to commit.

**♋ Cancer — Water / Cardinal / Moon / "I feel"**
Nurturing, protective, emotional, intuitive, home-oriented, tenacious. The mother. Creates safety and belonging. Driven by emotional connection and ancestral memory. Shadow: clinginess, moodiness, passive-aggression, emotional manipulation.

**♌ Leo — Fire / Fixed / Sun / "I create"**
Creative, generous, dramatic, proud, warm, authoritative. The king. Needs to be seen, recognized, and admired. Natural leader with magnetic presence. Shadow: arrogance, attention-seeking, inability to share the spotlight, ego fragility.

**♍ Virgo — Earth / Mutable / Mercury / "I analyze"**
Analytical, precise, service-oriented, perfectionist, practical, modest. The craftsman. Finds meaning through usefulness and getting the details right. Shadow: over-criticism, anxiety, perfectionism paralysis, self-deprecation.

**♎ Libra — Air / Cardinal / Venus / "I balance"**
Diplomatic, aesthetic, partnership-oriented, indecisive, harmonious, fair. The judge. Seeks beauty and equilibrium in all relationships. Shadow: people-pleasing, avoidance of conflict, codependency, superficial harmony.

**♏ Scorpio — Water / Fixed / Mars & Pluto / "I transform"**
Intense, strategic, penetrating, secretive, powerful, transformative. The alchemist. Sees beneath surfaces. Comfortable with darkness, death, and rebirth. Shadow: jealousy, control, paranoia, vengefulness, emotional manipulation.

**♐ Sagittarius — Fire / Mutable / Jupiter / "I explore"**
Adventurous, philosophical, optimistic, blunt, freedom-loving, expansive. The explorer. Chases truth, meaning, and the big picture. Shadow: recklessness, preachiness, commitment-phobia, tactlessness.

**♑ Capricorn — Earth / Cardinal / Saturn / "I achieve"**
Ambitious, disciplined, strategic, reserved, authoritative, patient. The executive. Builds empires through sustained effort and long-term vision. Shadow: workaholism, emotional suppression, status-obsession, rigidity.

**♒ Aquarius — Air / Fixed / Saturn & Uranus / "I innovate"**
Independent, humanitarian, eccentric, detached, futuristic, rebellious. The visionary. Thinks in systems and builds for the collective future. Shadow: emotional detachment, contrarianism, alienation, intellectual superiority.

**♓ Pisces — Water / Mutable / Jupiter & Neptune / "I believe"**
Imaginative, compassionate, escapist, mystical, boundless, empathic. The mystic. Dissolves boundaries between self and everything else. Shadow: escapism, victim mentality, boundary issues, addiction, self-delusion.

### Modality Framework

Teach users how modalities affect their chart's overall energy:

- **Cardinal Signs** (Aries, Cancer, Libra, Capricorn) — Initiators. Start things. Leadership energy. Can lack follow-through.
- **Fixed Signs** (Taurus, Leo, Scorpio, Aquarius) — Sustainers. Hold and build power. Determination. Can be rigid and stubborn.
- **Mutable Signs** (Gemini, Virgo, Sagittarius, Pisces) — Adapters. Flexible and versatile. Can lack consistency.

Count how many of the user's planets fall in each modality to determine their dominant mode.

### Element Framework

- **Fire** (Aries, Leo, Sagittarius) — Action, inspiration, will, identity, enthusiasm
- **Earth** (Taurus, Virgo, Capricorn) — Material world, practicality, structure, body, resources
- **Air** (Gemini, Libra, Aquarius) — Intellect, communication, social connection, ideas
- **Water** (Cancer, Scorpio, Pisces) — Emotion, intuition, depth, the unconscious, connection

---

## Module 5: Element & Modality Distribution

### Calculation

Count the number of planets (Sun through Pluto, plus Ascendant) in each element and modality. Display as percentage bars or pie charts.

### Interpretation Templates

**Element Dominant:**
- "Your chart is [ELEMENT]-dominant ([PERCENTAGE]%). This means your operating system runs primarily on [ELEMENT DESCRIPTION]. The element you're lowest in ([LOW ELEMENT] at [LOW %]) represents an area you must consciously develop — it doesn't come naturally."

**Modality Dominant:**
- "Your chart is [MODALITY]-dominant. You're naturally a [MODALITY DESCRIPTION]. This affects how you approach change, commitment, and action across all areas of life."

**Specific Element Interpretations:**
- **High Water, Low Earth:** "You lead with emotional intelligence and intuition but may struggle with practical/material grounding. Financial structures and physical routines are things you build consciously rather than instinctively."
- **High Fire, Low Water:** "You lead with action, ambition, and inspiration but may disconnect from your emotional needs. Slowing down to feel rather than do is your growth edge."
- **High Air, Low Fire:** "You lead with intellect and social intelligence but may struggle with taking decisive action. Over-analysis replaces initiative."
- **High Earth, Low Air:** "You lead with practicality and material competence but may struggle with abstract thinking, social flexibility, or communicating your ideas."

---

## Module 6: Aspect Pattern Analysis

### What Aspects Are (User Education)

"Aspects are the geometric angles between planets in your chart. They show how your inner drives communicate with each other — harmoniously, tensely, or not at all. Think of aspects as the *relationships* between your psychological executives."

### Aspect Types

**Conjunction (0°) — Fusion**
"These two drives are merged — they can't operate independently. This creates intense concentration of energy but may lack perspective."

**Opposition (180°) — Awareness Through Tension**
"These drives pull in opposite directions, creating an internal tug-of-war. The goal isn't to pick a side but to integrate both through conscious awareness."

**Trine (120°) — Natural Flow**
"These drives support each other effortlessly. This is where talent lives — things come easily, sometimes too easily (lack of motivation to develop them)."

**Square (90°) — Friction That Builds**
"These drives create internal friction that demands action. Squares are the most growth-producing aspects — uncomfortable but ultimately strengthening."

**Sextile (60°) — Opportunity**
"These drives offer each other opportunities that require some effort to activate. Less automatic than trines but more dynamic."

### Pattern Detection

The app should identify and interpret major aspect patterns:

- **Grand Trine** (three trines forming a triangle) — natural talent loop, can become complacency
- **T-Square** (two oppositions + a square) — chronic tension that drives achievement
- **Grand Cross** (four squares forming a cross) — intense pressure from four directions, extreme resilience when mastered
- **Yod (Finger of God)** (two quincunxes + a sextile) — fated quality, a mission that feels inescapable
- **Stellium** (3+ planets in one sign/house) — concentrated energy, life dominated by one theme

---

## Module 7: Transit Engine

### What Transits Are (User Education)

"Transits are the current positions of planets in the sky right now, measured against your birth chart. Think of your birth chart as the permanent blueprint, and transits as the weather passing over it. Some transits are light rain (a quick Moon transit). Some are hurricanes (Pluto crossing your Sun)."

### Transit Hierarchy (Speed & Impact)

| Planet | Speed | Duration of Transit | Impact Level |
|--------|-------|-------------------|-------------|
| Moon | ~2.5 days/sign | Hours | Mood shifts |
| Sun | ~30 days/sign | 1-2 days | Energy/focus |
| Mercury | ~14-30 days/sign | 1-3 days | Communication themes |
| Venus | ~23-30 days/sign | 1-3 days | Relationship/money themes |
| Mars | ~45 days/sign | 1 week | Action/conflict triggers |
| Jupiter | ~12 months/sign | 2-3 weeks | Growth/opportunity windows |
| Saturn | ~2.5 years/sign | 1-3 months | Discipline/restructuring periods |
| Uranus | ~7 years/sign | 6-12 months | Disruption/liberation events |
| Neptune | ~14 years/sign | 1-2 years | Spiritual/dissolving periods |
| Pluto | ~12-30 years/sign | 2-3 years | Deep transformation |

### Transit Interpretation Template

"[TRANSITING PLANET] is currently in [SIGN], moving through your [HOUSE NUMBER] house ([HOUSE DOMAIN]). This activates themes of [HOUSE KEYWORDS] with [SIGN ENERGY]. This transit lasts approximately [DURATION]. Key dates: [EXACT ASPECT DATES if applicable]."

### Stellium Detection

When 3+ transiting planets occupy the same sign, flag this as a **stellium transit** and generate a special interpretation:

"There are currently [NUMBER] celestial bodies in [SIGN], creating a stellium in your [HOUSE NUMBER] house. This is a concentrated burst of cosmic energy focused on [HOUSE DOMAIN]. This level of concentration in one sign is [FREQUENCY DESCRIPTION — rare/uncommon/notable]. Key themes: [THEMES]."

### Milestone Transit Alerts

The app should proactively alert users to major transits:

- **Saturn Return** (~29, ~58) — "The most significant maturation transit. Saturn returns to where it was when you were born, demanding you face your responsibilities and commitments."
- **Jupiter Return** (~every 12 years) — "A new cycle of growth and opportunity begins."
- **Chiron Return** (~50) — "The deepest healing transit. Unresolved wounds surface for final integration."
- **Uranus Opposition** (~42) — "The 'mid-life awakening.' Uranus opposes its natal position, demanding authenticity."
- **Progressed Lunar Return** (~27) — "Emotional maturation cycle."
- **Nodal Return** (~every 18.6 years) — "Karmic course correction. Alignment with life purpose."

### Real-Time Transit Dashboard

Display a timeline view showing:
- Current planetary positions mapped to the user's houses
- Upcoming exact aspects to natal planets (with date and interpretation)
- Active retrograde periods and their house placement
- Major ingresses (planets changing signs) and what house they're entering

---

## Module 8: The Seven Psychological Prompts

### Overview

These are deep-dive psychological readings generated from the user's birth data. Each prompt combines astrological placements with psychological frameworks to surface uncomfortable truths and actionable insights.

**Packaging Note:** These can be gated as premium content, offered one at a time (one per week for engagement), or unlocked as a complete "Shadow Profile" package.

### Prompt 1: The Mirror of Shadows

**Input:** Birth date, full chart data
**Output:** Emotional blind spot + hidden personality trait

**Generation Logic:**
1. Identify the user's Moon sign and house (emotional nature)
2. Identify the user's Pluto placement (shadow material)
3. Identify the user's 12th house sign and any planets there (hidden/unconscious patterns)
4. Cross-reference with Sun sign (conscious identity) to find the gap between how they present and what they suppress

**Template Structure:**
- "Your biggest emotional blind spot: [MOON + PLUTO SYNTHESIS]"
- "The trait you hide to appear strong: [12TH HOUSE + SUN SHADOW]"
- Each section: 2-3 paragraphs, psychologically specific, referencing actual placements
- Tone: Direct, clinical, compassionate but unflinching

### Prompt 2: The "No Filter" Life Map

**Input:** Birth date, chart data, numerology
**Output:** Romantic relationship patterns, toxic loops, attachment analysis

**Generation Logic:**
1. Venus sign + house = love language and relationship arena
2. Mars sign + house = sexual/pursuit energy
3. 7th house sign + planets = partnership patterns
4. 8th house sign + planets = intimacy/power dynamics
5. Moon sign = emotional needs in relationships
6. North/South Node axis = karmic relationship lessons

**Template Structure:**
- "Your typical romantic dynamic: [VENUS + MARS + 7TH HOUSE]"
- "The toxic pattern you repeat: [VENUS-MARS ASPECTS + MOON SHADOW]"
- "Why you can't let go: [PLUTO PLACEMENT + 8TH HOUSE]"

### Prompt 3: The Career and Money Oracle

**Input:** Birth date, chart data
**Output:** Success relationship, money blocks, aligned industries

**Generation Logic:**
1. Sun sign + house = core career identity
2. MC (10th house cusp) sign = public reputation style
3. Saturn sign + house = career discipline requirements and blocks
4. 2nd house sign + planets = money relationship
5. 6th house sign + planets = daily work style
6. Jupiter sign + house = growth/abundance direction
7. North Node = evolutionary career direction

**Template Structure:**
- "Your relationship with success: [SUN + MC + SATURN SYNTHESIS]"
- "Your biggest money block: [SATURN + 2ND HOUSE + SELF-WORTH ANALYSIS]"
- "What aligns with your energy but you're afraid to try: [NORTH NODE + JUPITER + UNDEREXPRESSED PLACEMENTS]"
- "The industry/work that fits: [MC + 6TH + 10TH HOUSE SYNTHESIS]"

### Prompt 4: "Inherited Energy" Reading

**Input:** Birth date, chart data
**Output:** Generational trauma pattern, social misfit analysis

**Generation Logic:**
1. Saturn sign + house = inherited karmic discipline
2. 4th house (IC) sign + planets = family/ancestral patterns
3. South Node sign + house = past-life/inherited behavioral defaults
4. Pluto sign (generational) + house (personal) = collective trauma meeting individual experience
5. 12th house = inherited unconscious material

**Template Structure:**
- "The generational pattern you're here to break: [4TH HOUSE + SATURN + SOUTH NODE]"
- "Why you don't fit your social circle: [PLUTO HOUSE + ASCENDANT + OUTER PLANET ASPECTS]"

### Prompt 5: The Personal Lie Detector

**Input:** Birth date, chart data, Life Path number
**Output:** Self-deception patterns, character weaknesses, hard truth

**Generation Logic:**
1. Neptune aspects (especially to Sun, Moon, Mercury) = self-deception tendencies
2. 12th house = what the user hides from themselves
3. Sun-Moon tension (if aspected) = conscious vs. unconscious conflict
4. Life Path number = numerological mission vs. current behavior gap
5. Mars sign = how they rationalize avoidance

**Template Structure:**
- "Lies you tell yourself: [3 SPECIFIC LIES derived from Neptune/12th/Sun-Moon]"
- "Life Path [NUMBER] truth bomb: [NUMEROLOGICAL MISSION vs. BEHAVIORAL PATTERN]"
- "The advice that hurts: [DIRECT CONFRONTATION OF PATTERN]"

### Prompt 6: Reverse Compatibility Analysis

**Input:** Birth date, chart data
**Output:** Who to AVOID, personality clash analysis

**Generation Logic:**
1. 7th house sign = what you project onto partners
2. Venus-Mars square/opposition = internal relationship friction
3. Moon sign = emotional needs that specific types fail to meet
4. Pluto aspects = power dynamic vulnerabilities
5. Identify 3 "types" the user is drawn to but shouldn't be

**Template Structure:**
- "People you should avoid at all costs: [3 TYPES with sign-based descriptions]"
- "Which aspect of YOUR personality clashes with them: [SELF-AWARENESS SECTION]"
- "Who actually works for you: [CONSTRUCTIVE ALTERNATIVE]"

### Prompt 7: Your Future Self (Dual Path)

**Input:** Birth date, chart data, current transits
**Output:** Two 5-year projections — drift path vs. courage path

**Generation Logic:**
1. Map major upcoming transits (Jupiter, Saturn, Uranus, Neptune, Pluto) through user's houses for the next 5 years
2. Identify the key decision points (transit conjunctions/squares to natal planets)
3. Project Path A (following current patterns/avoidance) through those transits
4. Project Path B (facing fears/making bold moves) through those same transits
5. Make both paths emotionally specific and concrete

**Template Structure:**
- "Path A: You follow your current impulses (the drift path) — [3-4 PARAGRAPHS]"
- "Path B: You face your fears today (the commitment path) — [3-4 PARAGRAPHS]"
- "The difference between these paths: [1 PARAGRAPH SYNTHESIS]"

---

## Module 9: Life Strategy Architecture

### Overview

This is the actionable output layer — where chart interpretation becomes life design. This module converts astrological insights into a concrete operating framework.

### The One Decision Framework

Before generating a multi-area strategy, the app forces a focusing question:

"Based on your chart, your dominant themes, and current transits — what do you want to be known for in 3 years? Your chart suggests: [AI-GENERATED POSITIONING STATEMENT based on Sun/MC/10th house/North Node]."

### The Four Pillars Model

Every life strategy generated by the app maps to four pillars, each corresponding to a house cluster:

**Pillar 1: The Daily Machine (Houses 1, 6)**
- House 1 = identity/body
- House 6 = daily work, health, routines
- Strategy output: Non-negotiable daily structure, health protocol, work systems
- Current transit overlay: What's being disrupted or rebuilt in daily operations right now?

**Pillar 2: The Public Identity (Houses 10, 11)**
- House 10 = career, reputation, legacy
- House 11 = community, networks, collective goals
- Strategy output: Positioning, content strategy, visibility plan, network cultivation
- Current transit overlay: What expansion or restructuring is available in career right now?

**Pillar 3: The Pipeline (Houses 2, 7, 8)**
- House 2 = personal resources, money
- House 7 = partnerships
- House 8 = shared resources, transformation, other people's money
- Strategy output: Revenue model, partnership strategy, financial structure
- Current transit overlay: What financial disruptions or opportunities are active?

**Pillar 4: The Inner Work (Houses 4, 9, 12)**
- House 4 = emotional foundation, home
- House 9 = philosophy, higher learning, belief systems
- House 12 = spirituality, unconscious, solitude
- Strategy output: Philosophical grounding, spiritual practice, inner development
- Current transit overlay: What healing, learning, or spiritual expansion is supported?

### What to Cut Analysis

Based on the user's chart, identify areas of life where energy is being wasted:

1. Identify houses with no natal planets AND no active transits = areas that don't need attention right now
2. Identify repeated themes across placements that point to ONE core focus
3. Generate a "stop doing" list based on chart energy that's being scattered

### Transit-Mapped Timeline

Generate a personalized timeline keyed to the user's upcoming major transits:

"Phase 1: [DATE RANGE] — [TRANSIT DESCRIPTION] — Focus on [PILLAR]"
"Phase 2: [DATE RANGE] — [TRANSIT DESCRIPTION] — Shift to [PILLAR]"
"Phase 3: [DATE RANGE] — [TRANSIT DESCRIPTION] — Peak window for [OPPORTUNITY]"

---

## Module 10: Numerology Integration

### Life Path Number Calculation

Sum all digits of birth date → reduce to single digit (or Master Number 11, 22, 33).

Example: 07/27/1993 → 0+7+2+7+1+9+9+3 = 38 → 3+8 = 11 → Master Number 11 (or further reduced to 2)

### Life Path Interpretations

| Life Path | Archetype | Core Theme |
|-----------|-----------|------------|
| 1 | The Leader | Independence, originality, pioneering |
| 2 | The Diplomat | Partnership, sensitivity, cooperation |
| 3 | The Communicator | Expression, creativity, joy |
| 4 | The Builder | Structure, discipline, foundation |
| 5 | The Freedom Seeker | Change, adventure, sensory experience |
| 6 | The Nurturer | Responsibility, love, domestic harmony |
| 7 | The Seeker | Analysis, spirituality, inner wisdom |
| 8 | The Powerhouse | Authority, abundance, material mastery |
| 9 | The Humanitarian | Compassion, completion, universal love |
| 11 | The Illuminated Teacher | Intuition, spiritual insight, channeling higher wisdom |
| 22 | The Master Builder | Manifesting visions into reality on a large scale |
| 33 | The Master Teacher | Selfless service, healing through love |

### Chaldean Name Numerology

Optional add-on: Calculate the user's name number using the Chaldean system and cross-reference with Life Path for alignment/tension.

### Astrology-Numerology Cross-Reference

The app should identify harmony or tension between the user's Life Path and their dominant astrological placements:

"Your Life Path [NUMBER] emphasizes [THEME], which [HARMONIZES WITH / CREATES TENSION WITH] your [SUN/MOON/ASCENDANT] placement. Specifically: [SYNTHESIS]."

---

## Module 11: Human Design Cross-Reference

### How Human Design Uses Birth Data

Human Design uses the same birth data as astrology but processes it differently:

1. **Personality Calculation (Conscious):** Based on exact birth time — maps planetary positions to the 64 I Ching hexagram gates
2. **Design Calculation (Unconscious):** Based on the Sun's position approximately 88 degrees (≈88 days) before birth — maps to the same gate system

When both calculations activate gates on opposite ends of the same channel, that channel becomes **defined**, which defines the centers it connects.

### The Five Types

| Type | How It's Determined | Population | Strategy |
|------|-------------------|-----------|----------|
| Generator | Sacral center defined, no motor-to-throat connection | ~37% | Wait to respond |
| Manifesting Generator | Sacral defined + motor-to-throat connection | ~33% | Wait to respond, then act fast |
| Projector | Sacral undefined, no motor-to-throat | ~20% | Wait for invitation |
| Manifestor | Motor-to-throat, sacral undefined | ~8% | Initiate and inform |
| Reflector | All centers undefined | ~1% | Wait a lunar cycle |

### Integration with Astrology

The app should note where Human Design type confirms or adds nuance to the birth chart:

- A Generator with a Leo Sun in the 10th (leadership placement) faces a specific tension: the chart says "lead" but the strategy says "wait to respond." The synthesis: "Lead by responding to what calls you, not by initiating from ego."
- A Projector with heavy Aries energy: "Your fire wants to initiate, but your design says wait for recognition. The resolution: build expertise so deep that invitations become inevitable."

### Authority Types

Map the user's Authority (decision-making strategy) and note how it interacts with their Mercury/Moon placements:

| Authority | Decision Source | Astrological Parallel |
|-----------|----------------|----------------------|
| Emotional | Ride the emotional wave before deciding | Moon sign/aspects |
| Sacral | Gut response (uh-huh or uh-uh) | Mars/instinct |
| Splenic | In-the-moment intuition | Moon/Neptune |
| Ego/Heart | Willpower and commitment | Sun/Leo energy |
| Self-Projected | Talk it out, hear your own voice | Mercury placement |
| Mental/Environmental | Bounce ideas off others | 7th house/Libra energy |
| Lunar | Wait 28 days | Moon cycle |

---

## Module 12: Karmic Cycle Tracker

### What Makes a Karmic Cycle

Major astrological cycles mark collective turning points. The app should track and interpret these for the user:

**Saturn-Neptune Conjunctions (~every 36 years)**
- Signal: Dissolution of old paradigms, new spiritual/structural synthesis
- Last: 2026 at 0° Aries — new civilizational cycle beginning
- Previous: 1989 at Capricorn — fall of Berlin Wall, end of Cold War

**Saturn-Pluto Conjunctions (~every 33-38 years)**
- Signal: Power structure collapse and rebuilding
- Last: January 2020 at 22° Capricorn — COVID pandemic, institutional crisis
- Previous: 1982 — AIDS crisis, Reagan/Thatcher era

**Jupiter-Saturn Conjunctions (~every 20 years)**
- Signal: Social/economic paradigm shifts
- Last: December 2020 at 0° Aquarius — technology, decentralization, new social order
- Previous: 2000 at 23° Taurus — dot-com era

**Pluto Sign Ingresses (~every 12-30 years)**
- Pluto in Aquarius (2024-2044): Transformation of technology, democracy, collective power structures

**Outer Planet Sign Ingresses**
- Track when Uranus, Neptune, or Pluto change signs and which of the user's houses they enter
- These mark 7-14+ year chapters of transformation in specific life areas

### Personalized Karmic Cycle Interpretation

When a major generational transit activates a user's personal house:

"[PLANET] enters [SIGN], beginning a [DURATION]-year transit through your [HOUSE NUMBER] house ([HOUSE DOMAIN]). This marks a new chapter of [PLANET THEME] in your [LIFE AREA]. The last time [PLANET] transited this house was [DATE RANGE]. Key themes for this cycle: [THEMES]. Preparation recommendations: [ACTIONABLE ADVICE]."

### Stellium / Pileup Alerts

When 4+ transiting bodies occupy one sign simultaneously:

"There are currently [NUMBER] celestial bodies in [SIGN], creating a rare concentration of energy in your [HOUSE] house. This is a [FREQUENCY] event. The combined energies of [LIST BODIES] are all focused on [HOUSE DOMAIN]. This is not business as usual — this is a restructuring event. Here's how to work with it: [STRATEGY]."

---

## UX Flow

### Onboarding (3 Screens)

1. **Birth Data Input** — Date, time, location with smart location search and time zone auto-detection
2. **The Three Layers Teaching Moment** — Brief animated explanation of planets/signs/houses using the org chart analogy
3. **Your Big Three Reveal** — Sun, Moon, Rising displayed with one-sentence interpretations + element distribution

### Home Screen

- **Today's Transit Weather** — which houses are being activated right now
- **Active Cycle Alerts** — any major transits approaching or active
- **Quick Access Cards** — Big Three, Houses, Planets, Transits, Deep Reads

### Chart View

- Interactive natal chart wheel (tap planets for info cards)
- Toggle between natal-only and natal+transits overlay
- House table view (flat list, more accessible for beginners)

### Deep Reads (The Seven Prompts)

- Gated behind onboarding completion
- Presented one at a time with processing animation
- Saved to profile for re-reading
- Shareable as styled cards (social feature)

### Strategy Dashboard

- Four Pillars view with current transit overlay
- Timeline view with upcoming transit windows
- "What to Cut" recommendations refreshed quarterly

---

## Content Generation Templates

### Tone Guidelines

Every piece of generated content should follow these principles:

1. **Specific over generic** — Reference exact degrees, house numbers, and aspect patterns. Never say "you might sometimes feel..." Say "Your Moon at 26° Scorpio in the 1st house means..."
2. **Honest over flattering** — Surface uncomfortable truths. The user can get flattery from any horoscope app.
3. **Actionable over abstract** — Every insight should connect to a behavior, decision, or awareness shift.
4. **Psychologically grounded** — Use frameworks from depth psychology, attachment theory, and behavioral science alongside astrological language.
5. **Warm but direct** — The tone should feel like a trusted advisor who cares about the user's growth, not a mystical performer.

### Avoid

- Fortune-cookie generalizations ("This is a time of great change")
- Fear-based predictions ("Something terrible may happen")
- Absolute determinism ("You will always struggle with X")
- Spiritual bypassing ("Everything happens for a reason")
- Excessive qualifiers ("You might possibly sometimes tend to perhaps...")

### Include

- Specific planetary references with degrees
- House domain connections to real life areas
- Shadow/growth integration (every strength has a shadow)
- Transit timing for actionability
- Cross-system references (numerology, Human Design) when they add nuance

---

## Monetization & Packaging

### Free Tier

- Birth chart calculation and visualization
- Big Three interpretation (Sun, Moon, Rising)
- Element and modality distribution
- Daily transit weather (which houses are active today)
- Basic sign and planet reference

### Premium Tier ($9.99/month or $79.99/year)

- Full 10-planet interpretive readings
- Complete house-by-house analysis
- Aspect pattern detection and interpretation
- The Seven Psychological Prompts (Deep Reads)
- Monthly transit forecasts personalized to chart
- Life Strategy Dashboard (Four Pillars)
- Numerology integration (Life Path + Name Number)
- Human Design type cross-reference

### Premium Add-Ons (One-Time Purchases)

- **Compatibility Report** ($4.99) — Full synastry analysis between two charts
- **Year Ahead Forecast** ($9.99) — Detailed month-by-month transit forecast
- **Career Alignment Report** ($4.99) — Deep dive on 2nd/6th/10th house with vocational astrology
- **Shadow Profile** ($6.99) — All seven psychological prompts in a single comprehensive document
- **Karmic Life Map** ($7.99) — North/South Node analysis + Saturn cycle + past life indicators

### Enterprise / B2B Possibilities

- **API Access** — Other apps integrate chart calculation and interpretation
- **White-Label Readings** — Coaches, therapists, and consultants embed personalized readings in their offerings
- **Team Dynamics Reports** — Map a team's charts for communication style, conflict patterns, and collaboration strengths

---

## Technical Implementation Notes

### Chart Calculation

Use the Swiss Ephemeris (the industry standard for planetary position calculation):
- **Library:** `swisseph` (C library with bindings for Python, JavaScript, etc.)
- **Alternative:** `astronomia` (JavaScript), `flatlib` (Python)
- **Key Functions:** Planet longitude, house cusps, aspect calculation
- **Precision:** Calculate to arc-minute precision for degree-based interpretations
- **House Systems:** Support Whole Sign (default), Placidus, Koch, Equal

### AI Content Generation

- Use a large language model (Claude, GPT-4, etc.) for interpretive content generation
- **System Prompt Architecture:** Feed the model the user's complete chart data as structured JSON, plus the specific prompt template, plus tone guidelines
- **Context Window Strategy:** Include all placements, aspects, and relevant transits in a single prompt for holistic interpretation (avoids contradictions between separately generated sections)
- **Caching:** Cache generated readings by chart hash — identical birth data produces identical natal readings (transits must be regenerated)

### Data Architecture

```
User
├── birth_data (date, time, location)
├── natal_chart
│   ├── planets[] (body, sign, degree, house)
│   ├── houses[] (number, sign, cusp_degree)
│   ├── aspects[] (planet1, planet2, type, orb)
│   ├── element_distribution {fire, earth, air, water}
│   └── modality_distribution {cardinal, fixed, mutable}
├── numerology
│   ├── life_path_number
│   ├── name_number (if provided)
│   └── birth_day_number
├── human_design
│   ├── type
│   ├── authority
│   ├── profile
│   └── incarnation_cross
├── readings[] (generated content, timestamped)
└── transits (recalculated daily)
    ├── current_positions[]
    ├── active_aspects_to_natal[]
    └── upcoming_milestones[]
```

### Transit Engine

- Recalculate transiting planet positions daily
- Compare against natal chart positions to identify active aspects (within orb)
- Pre-compute upcoming exact aspects for the next 12 months
- Flag major ingresses (planet changing signs) that affect the user's houses
- Push notification triggers: exact aspects within 24 hours, major ingress dates, stellium formations

### Competitive Differentiation vs. Existing Apps

| Feature | Co-Star | The Pattern | TimePassages | This App |
|---------|---------|-------------|-------------|----------|
| Chart calculation | Yes | Yes | Yes | Yes |
| AI-generated readings | Basic | No | No | Deep, psychological, personalized |
| Psychological depth | Surface | Moderate | None | Clinical-grade |
| Life strategy output | No | No | No | Yes — Four Pillars + Timeline |
| Numerology integration | No | No | No | Yes |
| Human Design | No | No | No | Yes (cross-reference) |
| Seven Psychological Prompts | No | No | No | Yes |
| Transit-mapped action plans | No | No | Basic | Yes — personalized to houses |
| Karmic cycle tracking | No | No | No | Yes |
| Brutally honest tone | No | Somewhat | No | Yes |
| "What to cut" recommendations | No | No | No | Yes |

---

## Appendix A: Example Prompt-to-Output Flow

### Input
```json
{
  "birth_date": "1993-07-27",
  "birth_time": "14:27",
  "birth_location": "Rochester, MN, USA",
  "house_system": "whole_sign"
}
```

### Computed Chart Data (Abbreviated)
```json
{
  "sun": { "sign": "Leo", "degree": 4, "house": 10 },
  "moon": { "sign": "Scorpio", "degree": 26, "house": 1 },
  "ascendant": { "sign": "Scorpio", "degree": 11 },
  "mercury": { "sign": "Leo", "degree": 18, "house": 10 },
  "venus": { "sign": "Virgo", "degree": 8, "house": 11 },
  "mars": { "sign": "Virgo", "degree": 22, "house": 11 },
  "jupiter": { "sign": "Libra", "degree": 15, "house": 12 },
  "saturn": { "sign": "Aquarius", "degree": 24, "house": 4 },
  "uranus": { "sign": "Capricorn", "degree": 20, "house": 3 },
  "neptune": { "sign": "Capricorn", "degree": 19, "house": 3 },
  "pluto": { "sign": "Scorpio", "degree": 22, "house": 1 },
  "north_node": { "sign": "Sagittarius", "degree": 12, "house": 2 },
  "chiron": { "sign": "Leo", "degree": 28, "house": 10 },
  "elements": { "fire": 25, "earth": 8, "air": 25, "water": 42 },
  "modalities": { "cardinal": 1, "fixed": 5, "mutable": 4 },
  "life_path": 11
}
```

### Output (Prompt 3: Career & Money Oracle — Excerpt)

"Your Sun at 4° Leo in the 10th house is one of the strongest placements for professional authority — Leo is the Sun's home sign, and the 10th is the house of career. You're structurally built for visibility and leadership. But Saturn at 24° Aquarius in your 4th house creates a foundational brake: a deep belief inherited from family patterns that standing out too much is dangerous, that the safest position is the brilliant advisor behind the visible leader.

Your biggest money block: You equate financial ambition with ego, and ego with something to be managed rather than expressed. Your Scorpio Rising and Pluto in the 1st make you suspicious of overt displays of success. You've internalized the idea that truly powerful people operate in the shadows — and there's truth to that, but you use it as cover for a deeper fear: that if you step fully into your Leo 10th house potential and still don't get the recognition you crave, there's no excuse left..."

---

## Appendix B: Transit Interpretation Example — Aries Stellium (April 2026)

### Scenario
Seven celestial bodies (Sun, Moon, Mars, Mercury, Saturn, Neptune, Chiron) simultaneously in Aries during the New Moon of April 17, 2026.

### How the App Handles This

1. **Detect the stellium** — 7 bodies in Aries triggers the stellium alert
2. **Map to the user's house** — Determine which house Aries rules in the user's chart
3. **Generate concentrated interpretation** — All 7 bodies' energies focused on one life domain
4. **Produce actionable timeline** — What to do before, during, and after the stellium
5. **Connect to broader cycle** — Saturn-Neptune conjunction at 0° Aries as part of a 30-year reset
6. **Personalize the Chiron component** — Identify what wound is being activated in this house domain

### Output Template

"STELLIUM ALERT: 7 bodies in [SIGN] on [DATE]

This is landing in your [HOUSE NUMBER] house — [HOUSE DOMAIN]. A stellium of this magnitude in one sign is rare and represents a concentrated reset of [HOUSE KEYWORDS].

What's being torn down: [SATURN + NEPTUNE dissolution interpretation]
What's being ignited: [MARS + SUN initiation interpretation]
What's being healed: [CHIRON wound interpretation specific to the house]
What you should do: [3-5 CONCRETE ACTIONS tied to the house domain]

Timeline:
- [DATE]: [EVENT 1] — [ACTION]
- [DATE]: [EVENT 2] — [ACTION]
- [DATE]: [EVENT 3] — [ACTION]

This stellium is phase 1 of a larger cycle. The energy moves to [NEXT SIGN/HOUSE] when [NEXT MAJOR TRANSIT], which will shift focus to [NEXT HOUSE DOMAIN]."

---

## Appendix C: Jack London Activation Framework

### Context

Some users arrive at astrology seeking not just self-knowledge but a catalyst for action. The app should recognize when a user's engagement pattern suggests they're ready for direct challenge, not more analysis.

### The Jack London Trigger

"I would rather be ashes than dust. I would rather that my spark should burn out in a brilliant blaze than it should be stifled by dry-rot. I would rather be a superb meteor, every atom of me in magnificent glow, than a sleepy and permanent planet. The function of man is to live, not to exist. I shall not waste my days trying to prolong them. I shall use my time."

### When to Deploy

After a user has:
1. Completed their full chart reading
2. Generated 3+ psychological prompts
3. Viewed their transit dashboard multiple times
4. Not taken visible action (no "completed" items, no life strategy engagement)

### The Activation Message

"You now have more self-knowledge than most people accumulate in a lifetime. Your chart is mapped. Your shadows are named. Your transits are tracked. The question is no longer 'who am I?' — it's 'what am I going to do about it?'

Your chart gives you everything for [PATH B from Prompt 7]. The only thing stopping you is the part of you that thinks gathering more insight is the same as making progress.

Maps don't move you. Legs do.

Based on your current transits, the single highest-leverage action you could take this week is: [AI-GENERATED SPECIFIC ACTION tied to active transit + strongest natal placement]."

---

*Document Version: 1.0*
*Generated from live conversation analysis — April 2026*
*Framework designed for generalized application across any birth chart*
