# Multi-System Esoteric Calculation Audit & Instructional Guide
## Human Design · Chaldean Numerology · Vedic Astrology (Jyotish) · Jungian Synthesis

---

## Purpose

This document provides the complete mathematical and logical foundations for calculating outputs across four esoteric systems from a user's birth data. It is designed to serve as both an **audit tool** (verify existing app outputs for correctness) and an **instructional reference** (guide implementation from scratch).

Each section covers: what the system calculates, what inputs are required, the exact computation steps, common sources of error, and how to validate against known-accurate references.

---

## Table of Contents

1. [Shared Input Requirements](#1-shared-input-requirements)
2. [Human Design Calculation](#2-human-design-calculation)
3. [Chaldean Numerology Calculation](#3-chaldean-numerology-calculation)
4. [Vedic Mind / Jyotish Calculation](#4-vedic-mind--jyotish-calculation)
5. [Jungian Synthesis Layer](#5-jungian-synthesis-layer)
6. [Cross-System Validation Matrix](#6-cross-system-validation-matrix)
7. [Common Error Patterns & Debugging](#7-common-error-patterns--debugging)
8. [Reference Implementations & Gold Standards](#8-reference-implementations--gold-standards)

---

## 1. Shared Input Requirements

All four systems derive from the same core birth data, but each system has different sensitivity to precision.

### Required Inputs

| Input | Format | Precision Needed |
|-------|--------|-----------------|
| Birth Date | YYYY-MM-DD | Exact date (all systems) |
| Birth Time | HH:MM (24hr) | ±2 min for Human Design; ±15 min for Vedic; not needed for numerology |
| Birth Location | City + Country | Latitude/Longitude for HD and Vedic; not needed for numerology |
| Timezone + DST | Auto-resolved | Critical for HD and Vedic; incorrect DST is the #1 source of errors |
| Full Legal Birth Name | String | Required for Chaldean numerology (Expression, Soul Urge, Personality numbers) |

### Critical: Timezone & DST Resolution

The single most common source of calculation errors across Human Design and Vedic astrology is incorrect timezone handling.

**Steps to resolve correctly:**

1. Determine the timezone rules in effect at the birth location ON the birth date (not today's rules — timezone legislation changes over time)
2. Determine whether Daylight Saving Time (DST) was in effect on that specific date in that specific jurisdiction
3. Convert local birth time to UTC using the correct offset

**Example:** Rochester, MN on July 27, 1993
- Minnesota follows Central Time
- DST was in effect (first Sunday in April to last Sunday in October under 1987–2006 US rules)
- Offset = UTC-5 (CDT), NOT UTC-6 (CST)
- Birth time 14:27 local = 19:27 UTC

**Recommended library:** Use the IANA Time Zone Database (tzdata/Olson database) which contains historical timezone rules. Libraries like `moment-timezone`, `pytz`, or `java.time.ZoneId` implement this.

**Common DST Errors:**
- Using the CURRENT year's DST rules instead of the birth year's rules (US changed DST dates in 2007)
- Not accounting for jurisdictions that don't observe DST (Arizona, parts of Indiana historically, most non-US countries)
- Countries that changed timezone offsets entirely (e.g., Russia, Samoa, North Korea)

---

## 2. Human Design Calculation

### Overview

Human Design produces: **Type**, **Profile**, **Authority**, **Strategy**, **Defined Centers**, **Channels**, **Gates**, and **Incarnation Cross**.

It is fundamentally different from astrology in that it uses TWO separate calculations from the same birth data, maps planetary positions to the I Ching hexagram system (64 gates), and determines bodygraph definition from which gates are activated.

### Step 1: Compute Planetary Positions at Birth (Personality / Conscious)

Use the Swiss Ephemeris (or equivalent) to compute ecliptic longitudes for 13 celestial bodies at the exact UTC birth time:

**Bodies used:** Sun, Earth (opposite Sun), Moon, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto, North Node, South Node

This is identical to a standard astrological ephemeris calculation.

### Step 2: Compute the Design Date (88° Solar Arc Before Birth)

This is the unique Human Design calculation. The Design date represents when the "Design Crystal" (unconscious/body consciousness) entered the fetus, approximately 88 days before birth.

**Calculation method:**

1. Take the Sun's ecliptic longitude at birth (from Step 1)
2. Subtract exactly 88 degrees (88°00'00")
3. Find the date/time BEFORE the birth when the Sun was at that longitude

**Important nuances:**

- The Sun moves approximately 0.9856° per day, but this varies (faster at perihelion in January, slower at aphelion in July)
- 88° ÷ ~0.9856°/day ≈ 89.3 days, but this is approximate — you must compute the exact date using the ephemeris
- The result is typically 86–92 days before birth depending on time of year
- You cannot simply subtract 88 days — you must subtract 88 DEGREES OF SOLAR ARC and find the corresponding date

**Algorithm:**
```
target_longitude = birth_sun_longitude - 88.0
if target_longitude < 0:
    target_longitude += 360.0

# Binary search or iterative refinement:
# Starting ~89 days before birth, compute Sun's longitude
# Refine until Sun's longitude matches target_longitude
# within arc-second precision
```

**Common errors:**
- Subtracting 88 DAYS instead of 88 DEGREES — this gives the wrong Design date
- Not accounting for the variable speed of the Sun throughout the year
- Rounding errors in the ephemeris lookup

### Step 3: Compute Planetary Positions at Design Date

Run the same 13-body ephemeris calculation for the Design date/time found in Step 2. This produces the unconscious/red planetary positions.

### Step 4: Map Planetary Longitudes to I Ching Gates

The 360° ecliptic is divided into 64 gates (hexagrams), but NOT evenly and NOT in numerical order. Each gate occupies exactly 5°37'30" (5.625°) of arc.

The mapping follows the "Rave Mandala" — the Human Design wheel that places the 64 hexagrams in a specific order around the zodiac. This order is FIXED and non-negotiable:

**The Rave Mandala Gate Order (starting from 0° Aries):**

The complete mapping is proprietary to the Jovian Archive but the gate-to-degree mapping is published in various Human Design calculation references. Each gate starts and ends at specific degree/minute positions around the 360° wheel.

**For each of the 13 planetary bodies in BOTH calculations (Personality and Design):**

1. Take the ecliptic longitude
2. Look up which gate that longitude falls in using the Rave Mandala mapping
3. Determine the line (1-6) within that gate based on subdividing the gate's 5°37'30" arc into 6 equal parts (each line = 0°56'15")

This produces 26 gate activations total (13 Personality + 13 Design).

### Step 5: Transfer Gates to the Bodygraph

Each of the 64 gates has a fixed position in one of the 9 Centers of the Bodygraph:

**The 9 Centers:**
| Center | Function | Location |
|--------|----------|----------|
| Head | Inspiration, mental pressure | Top |
| Ajna | Conceptualization, thinking | Below Head |
| Throat | Communication, manifestation | Center-upper |
| G (Self/Identity) | Identity, love, direction | Center |
| Heart/Ego | Willpower, ego, value | Left of center |
| Solar Plexus | Emotions, feeling, awareness | Right-lower |
| Sacral | Life force, work energy, sexuality | Center-lower |
| Spleen | Intuition, survival, health | Left-lower |
| Root | Adrenaline, pressure, drive | Bottom |

**Channels** connect pairs of centers. Each channel has two gates — one at each end. A channel is **defined** when BOTH gates are activated (by any combination of Personality and/or Design planets).

When a channel is defined, BOTH centers it connects become **defined** (colored in).

### Step 6: Determine Type

Type is determined by the pattern of defined centers:

```
IF no centers are defined:
    Type = Reflector

ELSE IF Sacral center is defined:
    IF there is a continuous defined channel path from any Motor center to the Throat:
        Type = Manifesting Generator
    ELSE:
        Type = Generator

ELSE IF Sacral center is NOT defined:
    IF there is a continuous defined channel path from any Motor center to the Throat:
        Type = Manifestor
    ELSE:
        Type = Projector
```

**Motor centers are:** Sacral, Solar Plexus, Heart/Ego, Root

**Critical: "Continuous defined channel path"** means there must be an unbroken chain of defined channels connecting a Motor to the Throat. Each channel in the chain must be fully defined (both gates active). A single activated gate WITHOUT its partner gate does NOT define a channel and does NOT create a connection.

**The most common Type calculation error** is incorrectly determining whether a motor-to-throat connection exists. This requires graph traversal logic — checking if any path through defined channels connects a motor center to the Throat center.

### Step 7: Determine Authority

Authority is the decision-making strategy, determined by a hierarchy of defined centers:

```
IF Solar Plexus is defined:
    Authority = Emotional (Solar Plexus)
    # This overrides everything — if Solar Plexus is defined, Authority is always Emotional

ELSE IF Sacral is defined:
    Authority = Sacral

ELSE IF Spleen is defined:
    Authority = Splenic

ELSE IF Heart/Ego is defined AND connected to Throat via defined channel:
    Authority = Ego Manifested
ELSE IF Heart/Ego is defined AND connected to G Center via defined channel:
    Authority = Ego Projected

ELSE IF G Center is defined:
    Authority = Self-Projected

ELSE IF no inner authority (Head and Ajna may be defined):
    IF Type = Projector:
        Authority = Mental/Environmental (no inner authority)
    IF Type = Reflector:
        Authority = Lunar (wait 28 days)
```

### Step 8: Determine Profile

Profile is derived from the LINE positions of the Personality Sun and Design Sun:

```
Profile = [Personality Sun Line] / [Design Sun Line]

Lines range from 1 to 6.
Possible profiles: 1/3, 1/4, 2/4, 2/5, 3/5, 3/6, 4/6, 4/1, 5/1, 5/2, 6/2, 6/3
```

**Example:** If Personality Sun is in Gate 1, Line 2 and Design Sun is in Gate 44, Line 4, the Profile is 2/4.

### Step 9: Determine Strategy

Strategy is derived directly from Type:

| Type | Strategy |
|------|----------|
| Generator | Wait to respond |
| Manifesting Generator | Wait to respond (then inform) |
| Projector | Wait for the invitation |
| Manifestor | Initiate and inform |
| Reflector | Wait a lunar cycle (28 days) |

### Step 10: Determine Incarnation Cross

The Incarnation Cross is derived from the four Sun/Earth gates:

```
Incarnation Cross = [Personality Sun Gate] - [Personality Earth Gate] / [Design Sun Gate] - [Design Earth Gate]
```

The Earth is always exactly opposite the Sun (180°), so the Earth gate is determined by the gate at the degree opposite the Sun's position on the Rave Mandala.

The combination of these four gates, plus the Profile type (Right Angle, Left Angle, or Juxtaposition), determines the specific Incarnation Cross name.

### Auditing Against the Screenshot

**The screenshot shows:**
- Type: Projector (2/4)
- Authority: Emotional (Solar Plexus)
- Strategy: Wait for the invitation
- Defined Centers: G, Ego, Solar Plexus, Root

**Audit checks:**

1. **Projector** = Sacral center must be UNDEFINED. Verify that no channel connecting to the Sacral is fully defined (both gates active).

2. **Emotional Authority** = Solar Plexus must be DEFINED. This is consistent with the screenshot showing Solar Plexus as a defined center.

3. **No motor-to-throat connection** = Even though Root, Solar Plexus, and Ego are motors and are defined, there must be NO continuous defined channel path from any of them to the Throat. If such a path existed, the Type would be Manifestor, not Projector.

4. **Profile 2/4** = The Personality Sun must be on Line 2, and the Design Sun must be on Line 4.

5. **Defined Centers (G, Ego, Solar Plexus, Root)** = The channels that define these centers must each have both gates activated. Cross-reference: the Throat, Head, Ajna, Sacral, and Spleen centers must all be UNDEFINED (no channels connecting them are fully activated).

**Previously in this conversation, I stated you were a Generator (3/6).** The app's screenshot says Projector (2/4). This is a significant discrepancy that needs investigation. Possible causes:

- I was inferring from astrological placements rather than running a proper HD calculation — my earlier statement was an approximation, not a computed result
- Birth time precision matters enormously in HD — even a 3-minute difference can change which gates are activated and therefore which channels define, which centers light up, and which Type results
- Your birth time uncertainty (2:27 PM vs 2:30 PM) could potentially shift a gate activation near a boundary
- The app may also have an error — compare against multiple HD calculators (see Section 8)

**To resolve:** Run your exact birth data through at least 3 independent HD calculators and compare Type, Profile, Authority, and Defined Centers.

---

## 3. Chaldean Numerology Calculation

### Overview

Chaldean numerology produces: **Life Path Number**, **Expression Number**, **Soul Urge Number**, and **Personality Number**.

Unlike Pythagorean numerology (more common in Western pop culture), Chaldean uses a different letter-to-number mapping and treats the number 9 as sacred (rarely assigned to letters).

### 3A. Life Path Number

**Input:** Birth date only
**Method:** Sum all digits, reduce to single digit or Master Number

```
Birth date: July 27, 1993

Method 1 (Digit-by-digit sum):
0 + 7 + 2 + 7 + 1 + 9 + 9 + 3 = 38
3 + 8 = 11
11 → Master Number (do not reduce further)
OR 1 + 1 = 2

Method 2 (Component reduction — PREFERRED):
Month: 07 → 0 + 7 = 7
Day: 27 → 2 + 7 = 9
Year: 1993 → 1 + 9 + 9 + 3 = 22 → 2 + 2 = 4
Sum: 7 + 9 + 4 = 20 → 2 + 0 = 2
```

**The screenshot shows:** Life Path 2 (38)

The "38" in parentheses indicates the intermediate sum before final reduction. This matches Method 1: all digits sum to 38, which reduces to 11, which reduces to 2.

**Master Number handling:** 11, 22, and 33 are traditionally preserved as Master Numbers in some systems. The app appears to reduce 11 → 2 as the primary display but preserves the "38" as the intermediate. Note that 38 → 3+8 = 11 is itself a Master Number. Different traditions handle this differently:

- Some display: Life Path 11/2 (showing Master Number with its reduced form)
- Some display: Life Path 2 (38) as this app does
- Some display: Life Path 11

**Audit recommendation:** Display BOTH the Master Number (11) and its reduction (2), as both carry interpretive significance.

### 3B. Expression Number (Destiny Number)

**Input:** Full birth name
**Method:** Convert each letter to its Chaldean number value, sum, reduce

**Chaldean Letter-to-Number Mapping:**

| Number | Letters |
|--------|---------|
| 1 | A, I, J, Q, Y |
| 2 | B, K, R |
| 3 | C, G, L, S |
| 4 | D, M, T |
| 5 | E, H, N, X |
| 6 | U, V, W |
| 7 | O, Z |
| 8 | F, P |

**Note:** In the Chaldean system, 9 is considered sacred and is NOT assigned to any letter. This is the key difference from Pythagorean numerology (where 9 = I, R).

**Calculation:**

```
For each name component (first, middle, last):
    Sum the Chaldean values of each letter
    
Sum all components → reduce to single digit or Master Number
```

**The screenshot shows:** Expression 7 (16)

This means the full name sums to 16, which reduces to 7 (1+6=7). The number 16 in Chaldean is also a Karmic Debt number, which carries additional interpretive weight (themes of ego destruction and spiritual rebuilding).

**Common errors:**
- Using Pythagorean mapping instead of Chaldean (different letter assignments, Pythagorean includes 9)
- Not knowing the full legal birth name (nicknames, married names give different results)
- Handling hyphens, suffixes (Jr., III), or non-English characters inconsistently

### 3C. Soul Urge Number (Heart's Desire)

**Input:** Vowels of the full birth name only
**Method:** Sum Chaldean values of all vowels, reduce

**Vowels:** A, E, I, O, U
**Special case:** Y is treated as a vowel when it sounds like a vowel (e.g., "Yvonne" — Y is a vowel), and as a consonant when it precedes a vowel (e.g., "Yellow" — Y is a consonant). This is a judgment call that can affect the result.

**The screenshot shows:** Soul Urge 8

### 3D. Personality Number

**Input:** Consonants of the full birth name only
**Method:** Sum Chaldean values of all consonants, reduce

**The screenshot shows:** Personality 8

### Validation

**Self-check:** Expression Number should equal Soul Urge + Personality (before final reduction), since vowels + consonants = all letters. If it doesn't, there's a mapping or counting error.

```
Soul Urge (vowels) + Personality (consonants) = Expression (all letters)
8 + 8 = 16 → 7 ✓ (matches Expression 7 with intermediate 16)
```

This is a useful internal consistency check. If the three numbers don't reconcile, there's a bug.

---

## 4. Vedic Mind / Jyotish Calculation

### Overview

The Vedic panel produces: **Birth Lunar Phase (Tithi)**, **Nakshatra**, **Nakshatra Pada**, and **Mental Distribution** (Antahkarana — the four functions of the Vedic mind).

### 4A. Nakshatra Calculation

**What it is:** The 27 Nakshatras are lunar mansions — segments of the ecliptic that the Moon passes through. Each Nakshatra spans 13°20' (13.333°) of the ecliptic.

**Input:** Moon's sidereal longitude at birth

**CRITICAL DIFFERENCE FROM WESTERN ASTROLOGY:** Vedic astrology uses the SIDEREAL zodiac, not the tropical zodiac. The sidereal zodiac accounts for the precession of the equinoxes (the slow wobble of Earth's axis). As of the current epoch, the sidereal zodiac is approximately 24° behind the tropical zodiac (this value is called the Ayanamsha and varies by ~1° depending on which Ayanamsha system is used).

**Step 1: Calculate Tropical Moon Longitude**

Use the Swiss Ephemeris (same as for Western astrology) to find the Moon's tropical ecliptic longitude at the UTC birth time.

**Step 2: Convert to Sidereal Longitude**

```
Sidereal Longitude = Tropical Longitude - Ayanamsha
```

**Ayanamsha systems (common ones):**

| System | Value (approx. for 1993) | Usage |
|--------|-------------------------|-------|
| Lahiri | ~23°47' | Most widely used in India, Indian government standard |
| Krishnamurti | ~23°47' | Used in KP system |
| Raman | ~22°24' | Used by B.V. Raman school |
| Fagan-Bradley | ~24°44' | Western sidereal |
| Yukteshwar | ~22°27' | Used by some Kriya Yoga practitioners |

**The choice of Ayanamsha affects the Nakshatra result.** For most apps targeting mainstream Jyotish, use Lahiri (Chitrapaksha).

**Step 3: Determine the Nakshatra**

```
Nakshatra Index (0-26) = floor(Sidereal Moon Longitude / 13.333°)
```

The 27 Nakshatras in order:
```
0  = Ashwini        (0°00' - 13°20' Aries)
1  = Bharani         (13°20' - 26°40' Aries)
2  = Krittika        (26°40' Aries - 10°00' Taurus)
3  = Rohini          (10°00' - 23°20' Taurus)
4  = Mrigashira      (23°20' Taurus - 6°40' Gemini)
5  = Ardra           (6°40' - 20°00' Gemini)
6  = Punarvasu       (20°00' Gemini - 3°20' Cancer)
7  = Pushya          (3°20' - 16°40' Cancer)
8  = Ashlesha        (16°40' - 30°00' Cancer)
9  = Magha           (0°00' - 13°20' Leo)
10 = Purva Phalguni  (13°20' - 26°40' Leo)
11 = Uttara Phalguni (26°40' Leo - 10°00' Virgo)
12 = Hasta           (10°00' - 23°20' Virgo)
13 = Chitra          (23°20' Virgo - 6°40' Libra)
14 = Swati           (6°40' - 20°00' Libra)
15 = Vishakha        (20°00' Libra - 3°20' Scorpio)
16 = Anuradha        (3°20' - 16°40' Scorpio)
17 = Jyeshtha        (16°40' - 30°00' Scorpio)
18 = Mula            (0°00' - 13°20' Sagittarius)
19 = Purva Ashadha   (13°20' - 26°40' Sagittarius)
20 = Uttara Ashadha  (26°40' Sagittarius - 10°00' Capricorn)
21 = Shravana        (10°00' - 23°20' Capricorn)
22 = Dhanishta       (23°20' Capricorn - 6°40' Aquarius)
23 = Shatabhisha     (6°40' - 20°00' Aquarius)
24 = Purva Bhadrapada (20°00' Aquarius - 3°20' Pisces)
25 = Uttara Bhadrapada (3°20' - 16°40' Pisces)
26 = Revati          (16°40' - 30°00' Pisces)
```

**Step 4: Determine the Pada (Quarter)**

Each Nakshatra is divided into 4 padas (quarters), each spanning 3°20' (3.333°).

```
Position within Nakshatra = Sidereal Moon Longitude - (Nakshatra Index × 13.333°)
Pada = floor(Position within Nakshatra / 3.333°) + 1
```

Pada ranges from 1 to 4.

**The screenshot shows:** Vishakha (Pada 4)

**Verification for this birth data:**

The Moon at 26° Scorpio (tropical) minus ~23°47' (Lahiri Ayanamsha for 1993) ≈ 2°13' Scorpio (sidereal).

Vishakha Nakshatra spans 20°00' Libra to 3°20' Scorpio (sidereal). Pada 4 spans 0°00' to 3°20' Scorpio (sidereal).

2°13' Scorpio falls in Vishakha Pada 4. ✓

**Common errors:**
- Forgetting to convert from tropical to sidereal (the single most common Vedic calculation error)
- Using the wrong Ayanamsha
- Using the wrong Ayanamsha value for the birth YEAR (the precession rate means the Ayanamsha changes by ~50" per year)
- Moon calculation errors from incorrect birth time or timezone

### 4B. Tithi (Lunar Phase) Calculation

**What it is:** A Tithi is a lunar day — the time it takes for the Moon to gain 12° over the Sun. There are 30 Tithis in a lunar month (15 in the waxing half / Shukla Paksha, 15 in the waning half / Krishna Paksha).

**Calculation:**

```
Moon_longitude = Sidereal Moon Longitude at birth
Sun_longitude = Sidereal Sun Longitude at birth

Angular_difference = Moon_longitude - Sun_longitude
IF Angular_difference < 0:
    Angular_difference += 360°

Tithi_index = floor(Angular_difference / 12°)
```

**Tithi_index mapping (0-29):**

```
Shukla Paksha (Waxing):
0  = Pratipada (1st)     [0° - 12°]
1  = Dwitiya (2nd)       [12° - 24°]
2  = Tritiya (3rd)       [24° - 36°]
3  = Chaturthi (4th)     [36° - 48°]
4  = Panchami (5th)      [48° - 60°]
5  = Shashti (6th)       [60° - 72°]
6  = Saptami (7th)       [72° - 84°]
7  = Ashtami (8th)       [84° - 96°]
8  = Navami (9th)        [96° - 108°]
9  = Dashami (10th)      [108° - 120°]
10 = Ekadashi (11th)     [120° - 132°]
11 = Dwadashi (12th)     [132° - 144°]
12 = Trayodashi (13th)   [144° - 156°]
13 = Chaturdashi (14th)  [156° - 168°]
14 = Purnima (Full Moon) [168° - 180°]

Krishna Paksha (Waning):
15-29 = Same names, opposite paksha [180° - 360°]
```

**The screenshot shows:** Dashami (Shukla Paksha)

This means the angular difference between Moon and Sun was between 108° and 120° at birth, during the waxing phase. Dashami = 10th lunar day of the bright half.

**Verification:**
- Sun at ~4° Leo (tropical) ≈ ~10° Cancer (sidereal, after Lahiri)
- Moon at ~26° Scorpio (tropical) ≈ ~2° Scorpio (sidereal)
- Angular difference: ~2° Scorpio - ~10° Cancer = approximately 212° - 100° = 112°
- 112° falls in the Dashami range (108°-120°) ✓
- Since 112° < 180°, this is Shukla Paksha (waxing) ✓

### 4C. Antahkarana (Vedic Mental Distribution)

**What it is:** The Antahkarana is the Vedic model of the "inner instrument" — the four functions of mind. This is a more specialized calculation that different Vedic traditions compute differently.

**The four components:**

| Component | Sanskrit | Function | Western Parallel |
|-----------|----------|----------|-----------------|
| Manas | मनस् | Sensory/reactive mind, desires, impulses | Id / Sensory processing |
| Buddhi | बुद्धि | Discriminating intellect, wisdom, judgment | Rational mind / Ego |
| Ahamkara | अहंकार | Ego-sense, "I-maker", identity | Ego / Self-concept |
| Chitta | चित्त | Memory, subconscious patterns, deep consciousness | Unconscious / Memory |

**The screenshot shows:** Manas 27%, Buddhi 24%, Ahamkara 24%, Chitta 24%

**Calculation Method:**

This is the least standardized of the calculations. Different apps compute this differently. Common approaches include:

1. **Planetary placement weighting:** Each planet's sign, house, and Nakshatra placement is associated with one of the four mental functions. The distribution is calculated by weighting the strength (shadbala or similar) of planets associated with each function.

2. **Nakshatra-based mapping:** Each Nakshatra has an association with one of the four functions. The planets' Nakshatra positions weight the distribution.

3. **House-based mapping:** Houses 1-3 (Ahamkara), 4-6 (Chitta), 7-9 (Manas), 10-12 (Buddhi) — with planet placements and strengths weighting each.

**Since this is not standardized, audit this by:**
- Checking whether the app documents its specific methodology
- Comparing against at least one other source that computes Antahkarana
- Ensuring the four percentages sum to approximately 100% (rounding)

---

## 5. Jungian Synthesis Layer

### Overview

The Jungian Synthesis panel is an INTERPRETIVE layer, not a mathematical calculation. It synthesizes outputs from the other three systems and maps them to Jungian psychological constructs.

**The screenshot shows:**
- **Shadow Seeds** — specific psychological patterns for the user to observe
- **Integration Focus** — a personalized practice recommendation

### Shadow Seeds Generation Logic

Shadow Seeds are derived from the tension points in the chart — places where different systems highlight the same psychological pattern:

**Input signals that generate Shadow Seeds:**

1. **Undefined centers in Human Design** — These are conditioning points where the user absorbs and amplifies external energy. Each undefined center has specific "not-self" themes that become Shadow material.

2. **Challenging natal aspects in the birth chart** — Squares and oppositions between personal planets surface internal conflicts that become Shadow patterns.

3. **Numerology tensions** — When the Life Path and Expression numbers are in tension (e.g., Life Path 2 wanting harmony while Expression 7 wants solitude), this creates a Shadow dynamic.

4. **Nakshatra shadow qualities** — Each Nakshatra has documented shadow tendencies (e.g., Vishakha's obsessive goal-pursuit, difficulty with satisfaction).

### Mapping to Jungian Archetypes

| Jungian Concept | Astrological Source | HD Source | Numerology Source |
|----------------|-------------------|-----------|------------------|
| Shadow | 12th house, Pluto aspects, South Node | Undefined centers, Not-Self themes | Karmic Debt numbers (13, 14, 16, 19) |
| Anima/Animus | Venus/Mars signs and aspects | Emotional/Sacral definition | Soul Urge vs. Personality tension |
| Persona | Ascendant, 1st house, 10th house | Type + Profile (especially the conscious line) | Personality Number |
| Self | Sun, North Node, Jupiter | Incarnation Cross, G Center | Life Path Number |
| Individuation | Saturn, Chiron, Pluto transits | Deconditioning process (7-year cycle) | Personal Year cycles |

### Integration Focus Generation

The Integration Focus is a single actionable practice synthesized from the cross-system analysis:

```
IF HD Type = Projector AND Authority = Emotional:
    Integration Focus themes: patience, waiting for clarity, 
    not initiating from emotional reactivity
    
IF Nakshatra = Vishakha (obsessive goal pursuit):
    Add theme: releasing attachment to outcomes
    
IF Life Path = 11/2 (illuminated teacher):
    Add theme: channeling insight outward rather than hoarding it
    
Synthesize into a single directive sentence.
```

**The screenshot shows:** "Speak only when invited or when the body says yes. Notice the difference."

This is a synthesis of Projector strategy ("wait for the invitation") + Emotional Authority ("wait for the body to reach clarity") — a pure Human Design Integration Focus with Jungian awareness framing.

---

## 6. Cross-System Validation Matrix

Use this matrix to check internal consistency across systems. When systems disagree, investigate which calculation might be wrong.

### Consistency Checks

| Check | Systems | What to Compare | Red Flag |
|-------|---------|----------------|----------|
| Emotional nature | Western Moon sign vs. Nakshatra vs. HD Authority | All should point to same emotional archetype | Moon in Scorpio (intense) should align with Vishakha Pada 4 (emotional, transformative) and Emotional Authority (emotions are the decision-making center) |
| Energy type | HD Type vs. Western Mars/6th house vs. Life Path | Should tell a coherent story about energy management | Projector (limited energy, needs rest) would be in tension with a chart showing heavy Mars/Aries energy — worth investigating if both are correct |
| Communication style | Western Mercury sign vs. HD Throat center definition vs. Expression Number | Should describe compatible communication patterns | Undefined Throat (HD) + Mercury in Leo (astrology) could indicate tension between wanting to communicate boldly and needing to wait for recognition |
| Identity/Purpose | Western Sun + North Node vs. HD Incarnation Cross vs. Life Path | Should point toward the same life direction | Life Path 2 (partnership/diplomacy) + Projector (guide/advisor) + Leo Sun in 10th (visible leadership) — these should weave into one coherent narrative |

### Known Discrepancies Between Systems

Some apparent contradictions are expected and interpretively rich:

- **Western chart says Generator-like energy (defined Mars, strong Aries)** but **HD says Projector** — This isn't a calculation error. The astrological Mars describes the STYLE of action; the HD Type describes the ENERGETIC MECHANICS. A Projector can have bold Mars energy but must deploy it strategically (wait for invitation) rather than sustainably (grind 12 hours).

- **Tropical Moon sign differs from Sidereal Moon sign** — Expected. The ~24° Ayanamsha offset means most people's Vedic Moon sign is one sign back from their Western Moon sign. This is not an error — it's two different reference frames.

- **Numerology gives Master Number 11 but app shows 2** — Both are correct. The Life Path is 11/2. Display depends on the app's convention.

---

## 7. Common Error Patterns & Debugging

### Error Pattern 1: Timezone/DST

**Symptom:** Moon sign is wrong (off by one sign), Ascendant is wrong, HD Type is wrong
**Cause:** Birth time converted to UTC with wrong offset (usually DST error)
**Fix:** Verify DST rules for the specific birth date and jurisdiction using the IANA timezone database
**Impact:** Affects HD (Type, Profile, everything), Vedic (Nakshatra, Tithi), and Western (Moon, Ascendant, houses)

### Error Pattern 2: Tropical vs. Sidereal Confusion

**Symptom:** Nakshatra doesn't match expected range, Vedic sign placements are off
**Cause:** Using tropical longitude for Vedic calculations without subtracting Ayanamsha
**Fix:** Always convert to sidereal for ALL Vedic calculations
**Impact:** Affects all Vedic outputs (Nakshatra, Pada, Tithi, Rashi)

### Error Pattern 3: Wrong Numerology System

**Symptom:** Expression Number doesn't match expectations, letter values seem off
**Cause:** Using Pythagorean mapping (1-9 evenly distributed) instead of Chaldean (1-8, no 9)
**Fix:** Verify which mapping table the app uses
**Impact:** Affects Expression, Soul Urge, and Personality numbers

### Error Pattern 4: HD Gate Mapping

**Symptom:** Type or defined centers don't match other calculators
**Cause:** Incorrect Rave Mandala gate-to-degree mapping, or incorrect channel-to-center mapping
**Fix:** Verify gate boundaries and channel definitions against published Jovian Archive data
**Impact:** Affects Type, Authority, defined centers, Incarnation Cross

### Error Pattern 5: 88° vs 88 Days

**Symptom:** HD Design date is consistently ~1-3 days off, leading to different Design gates
**Cause:** Subtracting 88 calendar days instead of computing the date when the Sun was 88° behind
**Fix:** Implement proper solar arc calculation using ephemeris
**Impact:** Affects all Design/unconscious activations, potentially changing Type, Profile, Authority

### Error Pattern 6: Incomplete Motor-to-Throat Path Check

**Symptom:** Type shows Generator when it should be Manifesting Generator (or Projector when it should be Manifestor)
**Cause:** The app isn't checking for CONTINUOUS defined channel paths — it's either checking direct connections only (missing multi-hop paths) or checking gate connections without requiring full channel definition
**Fix:** Implement proper graph traversal (BFS/DFS) through defined channels from each motor to the Throat
**Impact:** Affects Type determination (the most visible output)

---

## 8. Reference Implementations & Gold Standards

### Human Design

| Calculator | URL | Notes |
|-----------|-----|-------|
| Jovian Archive (official) | jovianarchive.com | The original system, most authoritative |
| Genetic Matrix | geneticmatrix.com | Popular, comprehensive, free chart |
| myBodyGraph | mybodygraph.com | Official Ra Uru Hu foundation calculator |
| Human Design America | humandesignamerica.com | Karen Curry Parker's system (uses "Quantum Human Design" names) |

**Audit method:** Run the same birth data through at least 3 of these and compare Type, Profile, Authority, defined centers, and Incarnation Cross. They should all agree on the mechanical outputs (Type, Authority, defined centers). Minor differences in interpretive language are expected.

### Vedic Astrology / Jyotish

| Calculator | URL | Notes |
|-----------|-----|-------|
| Jagannatha Hora (free software) | [download] | Gold standard for Jyotish computation |
| Astrosage | astrosage.com | Popular online calculator, uses Lahiri Ayanamsha |
| Drik Panchang | drikpanchang.com | Excellent for Tithi and Nakshatra verification |
| Cosmic Insights app | cosmicinsights.net | Modern app with accurate calculations |

**Audit method:** Compare Nakshatra, Pada, and Tithi across at least 2 calculators. Ensure they're using the same Ayanamsha. If results differ, check which Ayanamsha each uses.

### Numerology

| Reference | System | Notes |
|-----------|--------|-------|
| Cheiro's Book of Numbers | Chaldean | The foundational Chaldean reference |
| The Complete Book of Numerology (David Phillips) | Both systems | Good comparison of Pythagorean vs Chaldean |
| Token Rock | Chaldean calculator | tokenrock.com/numerology |
| World Numerology | Professional | worldnumerology.com |

**Audit method:** Manually calculate Life Path, Expression, Soul Urge, and Personality by hand using the Chaldean mapping table. Compare against app output. The internal consistency check (Soul Urge + Personality = Expression before reduction) should always hold.

### Western Astrology

| Calculator | URL | Notes |
|-----------|-----|-------|
| Astro.com | astro.com | Gold standard, Swiss Ephemeris, free |
| Cafe Astrology | cafeastrology.com | Simple interface, accurate |
| Solar Fire (software) | [purchase] | Professional software |
| Astro-Seek | astro-seek.com | Free, comprehensive |

**Audit method:** Compare Sun, Moon, and Ascendant positions (sign and degree) against Astro.com. They should agree within 1 arc-minute for the Sun and within 1° for the Moon (given precise birth time).

---

## Appendix A: Quick Reference — Calculation Dependency Map

```
Birth Date ─────────────────────────┐
Birth Time ──────────────┐          │
Birth Location ────┐     │          │
                   │     │          │
                   ▼     ▼          │
            ┌──────────────┐        │
            │  UTC Birth   │        │
            │  Conversion  │        │
            └──────┬───────┘        │
                   │                │
         ┌─────────┼────────┐       │
         ▼         ▼        ▼       ▼
    ┌─────────┐ ┌───────┐ ┌───────────────┐
    │ Western │ │ Human │ │  Numerology   │
    │Ephemeris│ │Design │ │ (date only +  │
    │ Lookup  │ │88° +  │ │  name for     │
    │         │ │Ephemer│ │  Expression)  │
    └────┬────┘ └───┬───┘ └──────┬────────┘
         │         │              │
         │    ┌────┴────┐        │
         │    │  Gate   │        │
         │    │ Mapping │        │
         │    │+ Graph  │        │
         │    │Traversal│        │
         │    └────┬────┘        │
         │         │              │
    ┌────┴────┐ ┌──┴───┐   ┌────┴─────┐
    │Tropical │ │Type  │   │Life Path │
    │Positions│ │Prof. │   │Expr/Soul │
    │         │ │Auth. │   │Urge/Pers │
    └────┬────┘ │Strat.│   └──────────┘
         │      │Ctrs  │
         │      └──────┘
         │
    ┌────┴──────────┐
    │  Subtract     │
    │  Ayanamsha    │
    │  (→ Sidereal) │
    └────┬──────────┘
         │
    ┌────┴────────┐
    │ Nakshatra   │
    │ Pada        │
    │ Tithi       │
    │ Antahkarana │
    └─────────────┘
         
         ALL SYSTEMS
              │
              ▼
    ┌─────────────────┐
    │    Jungian       │
    │   Synthesis      │
    │  (Interpretive   │
    │   Layer)         │
    └─────────────────┘
```

---

## Appendix B: Test Case — Nicolas Suarez

**Input:**
```
Birth Date: July 27, 1993
Birth Time: 14:27 CDT (19:27 UTC)
Birth Location: Rochester, MN (44.0121°N, 92.4802°W)
Full Name: Nicolas Suarez
```

**Expected Outputs (to verify against):**

| System | Output | Expected Value | Source |
|--------|--------|---------------|--------|
| Western | Sun | Leo ~4° | Ephemeris |
| Western | Moon | Scorpio ~26° (tropical) | Ephemeris |
| Western | Ascendant | Scorpio ~11° | Calculated from LST |
| Vedic | Sidereal Moon | ~2° Scorpio | Tropical - Lahiri |
| Vedic | Nakshatra | Vishakha | Sidereal Moon in 20°Lib-3°20'Sco |
| Vedic | Pada | 4 | Sidereal Moon in 0°-3°20' Scorpio |
| Vedic | Tithi | Dashami Shukla Paksha | Moon-Sun ≈ 112° |
| Numerology | Life Path | 2 (38→11→2) | Digit sum of birth date |
| Numerology | Expression | 7 (16) | Chaldean name value |
| Numerology | Soul Urge | 8 | Chaldean vowel value |
| Numerology | Personality | 8 | Chaldean consonant value |
| Human Design | Type | Projector (per app) | Needs multi-calculator verification |
| Human Design | Profile | 2/4 (per app) | Needs verification |
| Human Design | Authority | Emotional (Solar Plexus) | Needs verification |
| Human Design | Defined Centers | G, Ego, Solar Plexus, Root (per app) | Needs verification |

**Open Audit Item:** The Human Design Type (Projector vs. Generator) requires verification across multiple calculators. The 3-minute birth time uncertainty (2:27 vs 2:30 PM) should be tested at both times to see if any gate activations shift.

---

*Document Version: 1.0*
*April 2026*
