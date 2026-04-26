# Sacred Windows: Personalized Lunar Transit App — Design & Strategy Document

## Executive Summary

**Sacred Windows** is a personalized astrology application built on a single, powerful insight: every month, the transiting Moon spends approximately 2.5 days in each zodiac sign. When it enters the sign of a user's natal Sun (or natal Moon, or Ascendant), that window becomes a personally significant period — a "sacred window" — for reflection, intention-setting, and alignment with one's core energy.

This document captures the full concept, astrological logic, data requirements, feature set, and product strategy derived from the initial design exploration.

---

## Part 1: The Core Concept

### 1.1 What Is a "Sacred Window"?

A Sacred Window is the ~2.5-day period each lunar cycle when the transiting Moon passes through a zodiac sign that holds personal significance in a user's natal chart. The term draws from esoteric and traditional astrological practice, where these transits are treated as recurring opportunities for energetic attunement.

The concept is rooted in a simple astronomical fact: the Moon completes a full cycle through all 12 zodiac signs approximately every 27.3 days (the sidereal month). Each sign therefore receives roughly 2 to 2.5 days of lunar presence per cycle. This creates 12–13 ingress events per month, each of which can be mapped to personal chart placements.

### 1.2 Why It Matters

Most astrology apps focus on one of two things: static natal chart interpretation, or daily horoscopes based on Sun sign alone. Sacred Windows occupies a distinct middle ground:

- It is **personalized** (tied to the user's actual natal chart, not just Sun sign)
- It is **time-bound** (specific dates and times each month)
- It is **actionable** (provides a clear "window" for specific practices)
- It is **recurring** (creates a monthly rhythm the user can plan around)
- It is **verifiable** (based on precise ephemeris data, not subjective interpretation)

### 1.3 The Lunar Return Connection

When the transiting Moon returns to the exact sign (and eventually the exact degree) of the user's natal Moon, this is called a **Lunar Return**. It occurs once per month and represents an emotional reset point — a moment of alignment between the user's inner emotional baseline and the current cosmic weather. The Sacred Windows concept generalizes this principle beyond just the natal Moon to include:

- **Sun-sign window:** Moon transiting the user's natal Sun sign (identity, vitality, purpose)
- **Moon-sign window:** Moon transiting the user's natal Moon sign (emotions, instincts, comfort)
- **Rising-sign window:** Moon transiting the user's Ascendant sign (self-presentation, physical energy, first impressions)
- **Custom windows:** Moon transiting any sign the user wants to track (e.g., the sign of their natal Venus for love/beauty, Mars for drive/action, etc.)

---

## Part 2: Astrological Framework

### 2.1 Required Natal Chart Data

To generate personalized Sacred Windows, the app needs the user's natal chart, which requires three inputs:

| Input | Purpose | Precision Impact |
|-------|---------|-----------------|
| **Date of birth** | Determines Sun, Moon (approximate), Mercury, Venus, Mars, outer planets | Essential — without this, nothing works |
| **Time of birth** | Determines exact Moon degree, Ascendant (Rising sign), house placements | Critical for Moon-sign accuracy and Rising sign |
| **Place of birth** | Determines house system, local sidereal time, Ascendant calculation | Required for Rising sign; affects Moon degree slightly |

**Graceful degradation strategy:**

- **All three inputs provided:** Full personalization — Sun, Moon, Rising, and all planetary windows
- **Date + place only (no time):** Sun-sign window is accurate; Moon-sign window is approximate (Moon moves ~12° per day, so it could be in one of two signs); Rising sign is unavailable
- **Date only:** Sun-sign window is accurate; Moon could be in one of two signs; no Rising sign. App should flag this and offer a "rectification" flow or prompt for time

### 2.2 Ephemeris Data Requirements

The app must consume or compute **lunar ingress data** — the exact date and time the Moon enters each zodiac sign. This data is available from:

- **Swiss Ephemeris (swisseph):** Open-source, extremely precise, gold standard for astrological software. Available as a C library with wrappers for Python, JavaScript, and others.
- **Astrodienst (astro.com):** Publishes annual ephemeris PDFs and provides API access
- **JPL DE431:** NASA's planetary ephemeris, suitable for astronomical precision
- **Café Astrology / Moontracks:** Publish monthly lunar ingress tables (useful for validation, not as a data source)

**Key data points per ingress:**

```
{
  "sign": "Leo",
  "ingress_utc": "2026-02-28T08:16:00Z",
  "egress_utc": "2026-03-02T12:33:00Z",
  "duration_hours": 52.28,
  "moon_degree_at_ingress": "0°00' Leo",
  "moon_degree_at_egress": "29°59' Leo"
}
```

**Timezone handling is critical.** All ingress times must be stored in UTC and converted to the user's local timezone for display. A user in Chicago (CT) and a user in London (GMT) will see different local times for the same ingress. Daylight saving time transitions must be handled correctly.

### 2.3 The Sign-Pair Relationship

An important UX insight from the design exploration: **adjacent zodiac signs create back-to-back Sacred Windows for users whose key placements are in neighboring signs.** For example:

- A user with Sun in Leo and a friend with Sun in Cancer will have their Sacred Windows occur consecutively each month (Cancer → Leo is the natural zodiac order)
- This creates a "relay" effect in relationships — one person's window ends just as the other's begins
- This is a social/sharing feature opportunity: "Your friend's window just started" or "Your windows overlap this month"

The full zodiac order for reference:

```
Aries → Taurus → Gemini → Cancer → Leo → Virgo →
Libra → Scorpio → Sagittarius → Capricorn → Aquarius → Pisces
```

### 2.4 Window Types & Layers

Not all Sacred Windows are created equal. The app should layer additional context onto each window:

**Layer 1: Basic Sign Transit**
- Moon is in [User's Sun/Moon/Rising sign]
- Duration: ~2.5 days
- Core meaning: alignment with that natal placement's energy

**Layer 2: Lunar Phase Context**
- What phase is the Moon in during this window?
- New Moon in your sign = most potent intention-setting window of the year
- Full Moon opposing your sign = illumination/culmination energy
- Waxing Moon in your sign = building energy, momentum
- Waning Moon in your sign = releasing energy, reflection

**Layer 3: Aspect Overlay**
- Is the transiting Moon making aspects to any natal planets during the window?
- Conjunction (0°) = intensity, merging
- Trine (120°) = flow, harmony, ease
- Square (90°) = tension, challenge, growth
- Opposition (180°) = awareness, polarity, relationship dynamics

**Layer 4: Eclipse Windows (Special)**
- When a New Moon or Full Moon in the user's sign is also an eclipse, it becomes a significantly amplified window
- Solar eclipses (New Moon + nodes) = major new beginnings tied to that sign's themes
- Lunar eclipses (Full Moon + nodes) = major completions/revelations
- Eclipse windows should be flagged with special UI treatment (star, glow, etc.)

**Layer 5: Natal Degree Precision (Advanced)**
- When the transiting Moon crosses the user's exact natal Sun/Moon degree, that is the peak of the window
- This can be calculated to the minute and displayed as a "peak moment" within the broader 2.5-day window

### 2.5 The Void-of-Course Moon

Before the Moon enters a new sign, there is a period (ranging from minutes to over a day) when it has made its last major aspect to any planet but hasn't yet ingressed into the next sign. This is the **Void-of-Course (VOC) Moon**.

Traditional astrological practice treats VOC periods as times when actions "come to nothing" — not ideal for launches, decisions, or new beginnings, but excellent for routine tasks, rest, meditation, and inner work.

**App integration:** Each Sacred Window should note whether it begins with a VOC period (i.e., the Moon was void before entering the user's sign) and whether it ends with one (the Moon goes void before leaving the user's sign). This adds nuance to the timing advice.

---

## Part 3: Feature Set

### 3.1 Core Features (MVP)

**3.1.1 Onboarding & Chart Intake**

- Birth date, time, place input form
- Optional: "I don't know my birth time" flow with explanation of what's lost
- Natal chart calculation (Sun, Moon, Rising at minimum; full chart for premium)
- Sign assignment for primary Sacred Window generation
- Timezone detection and preference setting

**3.1.2 Sacred Window Calendar**

- Monthly view showing all upcoming Sacred Windows for the user
- Color-coded by type (Sun window, Moon window, Rising window)
- Each window shows: start date/time, end date/time, duration, lunar phase
- Tap/click into a window for detailed view with layers (see 2.4)
- Export to device calendar (iCal format)

**3.1.3 Current Window Status**

- Home screen widget: "You are currently IN / NOT IN a Sacred Window"
- If in a window: which type, how much time remains, suggested practices
- If not in a window: countdown to next window, what sign the Moon is currently in
- Push notification at window open and close

**3.1.4 Window History & Journal**

- Log of past Sacred Windows with space for user notes/journaling
- "How was this window?" prompt at window close
- Over time, pattern recognition: "You tend to feel most energized during your Moon-sign windows" or "Your Rising-sign windows often coincide with social events"

### 3.2 Social & Relational Features

**3.2.1 Friend Windows**

- Add friends by sharing birth data (with consent)
- View their Sacred Window calendar alongside yours
- "Window overlap" detection: when your window and a friend's window coincide or are adjacent
- Relationship insight: "Your Cancer Sun windows always lead directly into their Leo Sun windows — you're in a lunar relay"

**3.2.2 Compatibility Timing**

- For any two users, show when their Sacred Windows overlap, oppose, or trine each other
- "Best times to connect this month" based on favorable Moon transits for both charts
- Synastry layer: when the transiting Moon activates the composite or synastry chart

### 3.3 Advanced / Premium Features

**3.3.1 Multi-Planet Windows**

- Track Moon transits through all natal planet signs, not just Sun/Moon/Rising
- Venus window = love, beauty, pleasure, creativity
- Mars window = drive, assertion, physical energy, competition
- Jupiter window = expansion, opportunity, luck
- Saturn window = discipline, structure, responsibility, challenges
- Each with tailored guidance and suggested practices

**3.3.2 Eclipse Tracker**

- Annual eclipse calendar mapped to user's chart
- "Is this eclipse in my sign?" flag
- Historical eclipse data: "The last time an eclipse hit your Sun was [date] — what was happening in your life?"
- Eclipse season preparation guide

**3.3.3 Lunar Return Chart**

- Full chart cast for the exact moment the Moon returns to the user's natal Moon degree each month
- Brief interpretation of the Lunar Return chart (Rising sign of the return, aspects, etc.)
- "Theme of the month" derived from the Lunar Return

**3.3.4 Void-of-Course Alerts**

- Real-time notification when the Moon goes void
- Duration and "best use" suggestions
- Integration with calendar: flag meetings/events that fall during VOC periods

**3.3.5 Natal Degree Alerts**

- Precise notification when the transiting Moon crosses the user's exact natal Sun, Moon, or Ascendant degree
- "Peak moment" within a Sacred Window — the most aligned minute/hour

---

## Part 4: Data Architecture

### 4.1 Natal Chart Data Model

```
User {
  id: string
  birth_date: date
  birth_time: time | null
  birth_place: {
    city: string
    state_province: string
    country: string
    latitude: float
    longitude: float
    timezone: string (IANA)
  }
  natal_chart: {
    sun: { sign: string, degree: float, house: int | null }
    moon: { sign: string, degree: float, house: int | null }
    rising: { sign: string, degree: float } | null  // null if no birth time
    mercury: { sign: string, degree: float, house: int | null }
    venus: { sign: string, degree: float, house: int | null }
    mars: { sign: string, degree: float, house: int | null }
    jupiter: { sign: string, degree: float, house: int | null }
    saturn: { sign: string, degree: float, house: int | null }
    uranus: { sign: string, degree: float, house: int | null }
    neptune: { sign: string, degree: float, house: int | null }
    pluto: { sign: string, degree: float, house: int | null }
    north_node: { sign: string, degree: float, house: int | null }
    chiron: { sign: string, degree: float, house: int | null }
  }
  tracked_windows: string[]  // which placements to generate windows for
  timezone_display: string   // user's current timezone for display
}
```

### 4.2 Ingress Data Model

```
LunarIngress {
  id: string
  sign: string           // "Leo", "Cancer", etc.
  ingress_utc: datetime  // Moon enters sign
  egress_utc: datetime   // Moon exits sign (= next ingress)
  duration_minutes: int
  lunar_phase: string    // "New", "Waxing Crescent", "First Quarter", etc.
  phase_percentage: float // 0.0 to 1.0 illumination
  is_eclipse: boolean
  eclipse_type: string | null  // "Solar", "Lunar", "Annular", "Penumbral"
  void_of_course_start: datetime | null  // VOC period before this ingress
  void_of_course_end: datetime           // = ingress_utc
}
```

### 4.3 Sacred Window Model

```
SacredWindow {
  id: string
  user_id: string
  window_type: string           // "sun", "moon", "rising", "venus", etc.
  natal_placement_sign: string  // "Leo"
  natal_placement_degree: float // 4.12
  ingress_id: string            // FK to LunarIngress
  start_utc: datetime
  end_utc: datetime
  start_local: datetime         // converted to user timezone
  end_local: datetime
  duration_hours: float
  lunar_phase: string
  is_eclipse_window: boolean
  peak_moment_utc: datetime | null  // when Moon crosses natal degree
  aspects_during_window: [
    {
      transiting_moon_degree: float
      natal_planet: string
      aspect_type: string  // "conjunction", "trine", "square", etc.
      exact_utc: datetime
      orb: float
    }
  ]
  voc_at_start: boolean
  voc_at_end: boolean
  user_journal_entry: string | null
  user_rating: int | null  // 1-5 how the window felt
}
```

### 4.4 Ephemeris Computation Pipeline

```
1. Pre-compute lunar ingresses for ±2 years (rolling window)
2. On user signup: calculate natal chart from birth data
3. Generate Sacred Windows by matching ingress signs to natal placements
4. For each window, compute:
   a. Lunar phase at midpoint
   b. Whether window contains eclipse
   c. Peak moment (Moon conjunct natal degree)
   d. Aspects to natal planets during window
   e. VOC periods at window boundaries
5. Store pre-computed windows; refresh monthly
6. Push notifications scheduled at window open/close/peak
```

---

## Part 5: Content & Guidance Layer

### 5.1 Window-Type Interpretations

Each window type should have a base interpretation that is combined with the lunar phase and aspect context. The content framework:

**Sun-Sign Window (Identity / Purpose)**
- Theme: "Your monthly homecoming"
- Best for: personal projects, self-expression, creative work, leadership, vitality practices
- Journal prompt: "What wants to be expressed through me right now?"
- Caution: ego inflation if unchecked; balance confidence with humility

**Moon-Sign Window (Emotions / Inner Life)**
- Theme: "Your emotional reset"
- Best for: self-care, therapy, journaling, family/home matters, cooking/nesting, intuitive work
- Journal prompt: "What am I feeling beneath the surface?"
- Caution: heightened emotional sensitivity; may surface old wounds

**Rising-Sign Window (Self-Presentation / Physical Energy)**
- Theme: "Your outward alignment"
- Best for: first impressions, physical appearance changes, starting public-facing projects, networking, branding
- Journal prompt: "How do I want the world to see me?"
- Caution: over-identification with external image

**Venus-Sign Window (Love / Beauty / Values)**
- Theme: "Your pleasure principle"
- Best for: dates, aesthetic projects, financial decisions, creative arts, self-adornment
- Journal prompt: "What do I truly value and desire?"

**Mars-Sign Window (Drive / Action / Assertion)**
- Theme: "Your activation point"
- Best for: workouts, competitive situations, launching initiatives, confronting challenges, physical labor
- Journal prompt: "Where do I need to take decisive action?"

### 5.2 Phase-Modified Guidance

The lunar phase dramatically changes the quality of a Sacred Window:

| Phase | Modification |
|-------|-------------|
| **New Moon in your sign** | Most potent window of the year for setting intentions aligned with this placement's energy. Plant seeds. Begin. |
| **Waxing Crescent** | Building momentum. Take first steps on intentions. Overcome initial resistance. |
| **First Quarter** | Decision point. Commit to the direction. Push through obstacles. |
| **Waxing Gibbous** | Refine and adjust. Almost at culmination. Fine-tune efforts. |
| **Full Moon opposing your sign** | Illumination of what you've built. Relationship dynamics surface. Harvest results. |
| **Waning Gibbous** | Share what you've learned. Teach. Distribute. Gratitude. |
| **Last Quarter** | Release what no longer serves. Prune. Simplify. |
| **Balsamic (Dark Moon)** | Rest. Surrender. Prepare for the next cycle. Dream. |

### 5.3 Element & Modality Context

Additional content can be layered based on the element and modality of the user's window sign:

**Elements:**
- Fire signs (Aries, Leo, Sagittarius): windows emphasize action, creativity, inspiration, leadership
- Earth signs (Taurus, Virgo, Capricorn): windows emphasize practicality, body, money, structure
- Air signs (Gemini, Libra, Aquarius): windows emphasize communication, ideas, social connection, learning
- Water signs (Cancer, Scorpio, Pisces): windows emphasize emotion, intuition, healing, spiritual practice

**Modalities:**
- Cardinal signs (Aries, Cancer, Libra, Capricorn): windows emphasize initiation and new beginnings
- Fixed signs (Taurus, Leo, Scorpio, Aquarius): windows emphasize persistence, depth, and power
- Mutable signs (Gemini, Virgo, Sagittarius, Pisces): windows emphasize adaptation, learning, and flexibility

---

## Part 6: Differentiation & Market Position

### 6.1 Competitive Landscape

| App | What It Does | Gap Sacred Windows Fills |
|-----|-------------|------------------------|
| **Co-Star** | Daily horoscopes, push notifications, social features | Generic Sun-sign content; no personalized transit timing |
| **The Pattern** | Pattern-based personality + timing | Proprietary framework, not transparent; no lunar focus |
| **TimePassages** | Full chart + daily transits | Too complex for casual users; no "window" concept |
| **CHANI** | Horoscopes, workshops, workbooks | Content-first, not tool-first; no real-time transit tracking |
| **Moonly** | Moon phase tracking, rituals | Moon phase only, no natal chart personalization |

### 6.2 Sacred Windows' Unique Position

Sacred Windows combines three things no competitor currently does together:

1. **Natal chart precision** (like TimePassages) — not just Sun sign
2. **Simple, actionable timing** (like Moonly) — specific dates, not vague horoscopes
3. **Social/relational layer** (like Co-Star) — but based on real transit data, not vibes

The core value proposition: **"Know exactly when your personal power windows open and close each month — and plan your life around them."**

### 6.3 Target Users

**Primary:** People who are already "astro-curious" — they know their Sun sign, maybe their Moon and Rising, follow astrology accounts on social media, and are looking for a more personalized and practical tool than daily horoscopes.

**Secondary:** People engaged in esoteric, spiritual, or self-development practices — Human Design followers, Hermetic philosophy students, Jungian psychology enthusiasts, meditators, journalers — who want a structured temporal framework for their practice.

**Tertiary:** Wellness professionals and coaches who could use Sacred Windows as a timing tool for client sessions, program launches, and retreat planning.

---

## Part 7: Technical Implementation Notes

### 7.1 Ephemeris Engine

The Swiss Ephemeris is the recommended computation engine. It is:
- Free for open-source use (GPL); commercial license available
- Accurate to sub-arcsecond precision
- Available in C, with Python (`swisseph` / `pyswisseph`) and JavaScript (`swisseph-js`) wrappers
- Capable of computing all required data: planetary positions, lunar ingresses, aspects, eclipses, void-of-course periods

**Alternative for MVP:** Pre-computed ingress tables from Astrodienst or Café Astrology can be used as a data source for the first year, with Swiss Ephemeris integrated later for real-time computation and longer-range projections.

### 7.2 Timezone Handling

All times must be stored in UTC internally. User-facing times must be converted using IANA timezone database (e.g., `America/Chicago`, `America/New_York`). Daylight saving time transitions must be handled correctly — a Sacred Window that opens at 2:00 AM on a DST change day needs special care.

### 7.3 Push Notification Strategy

- **Window opening:** "Your Leo Sun window just opened. It runs until [date/time]. Here's what to focus on..."
- **Peak moment:** "The Moon is crossing your natal Sun degree right now. This is your peak alignment moment this month."
- **Window closing:** "Your Leo Sun window closes in 2 hours. Any final intentions to set?"
- **Upcoming window:** "Your next Sacred Window opens in 24 hours. Here's how to prepare."
- **Eclipse alert:** "A Solar Eclipse in your sign is coming on [date]. This is your most significant window of the year."

### 7.4 Calendar Integration

Sacred Windows should export to standard calendar formats (iCal/.ics) so users can see their windows in Google Calendar, Apple Calendar, Outlook, etc. Each window should be an all-day or timed event with:
- Title: "Sacred Window: Moon in Leo (Sun)"
- Description: phase, aspects, suggested practices
- Location: (empty or "Internal")
- Reminders: configurable

---

## Part 8: Monetization

### 8.1 Freemium Model

**Free tier:**
- Sun-sign Sacred Window calendar (12 months)
- Basic lunar phase context
- Monthly push notifications (window open/close)

**Premium tier ($7.99/month or $59.99/year):**
- Moon-sign + Rising-sign windows
- All planetary windows (Venus, Mars, Jupiter, Saturn, etc.)
- Aspect overlays and peak moment alerts
- Eclipse tracker with historical data
- Lunar Return charts
- Void-of-course alerts
- Journal and pattern recognition
- Friend windows and compatibility timing
- Calendar export

### 8.2 Additional Revenue Streams

- **One-time natal chart report:** Deep PDF/digital report of the user's full chart with Sacred Window analysis ($19.99)
- **Annual forecast:** Year-ahead Sacred Window calendar with eclipse and major transit analysis ($29.99)
- **Practitioner license:** White-label version for astrologers and coaches to use with their clients ($29.99/month)
- **API access:** For developers building complementary tools ($99/month)

---

## Part 9: Design Principles

### 9.1 Clarity Over Complexity

The app should make complex astrological timing feel simple and intuitive. No jargon without explanation. No feature that requires astrological knowledge to use. The default experience should be: "Your window is open. Here's what it means. Here's what to do."

### 9.2 Precision Without Pretension

The data should be astronomically precise (Swiss Ephemeris, exact ingress times, degree-level calculations), but the presentation should be warm, accessible, and free of gatekeeping. Serious but not stuffy.

### 9.3 Rhythm Over Reactivity

The app should help users develop a monthly rhythm — not constantly check an app for anxiety-driven reassurance. Notifications should be well-timed and infrequent. The goal is to create a practice, not a compulsion.

### 9.4 Personal Agency Over Determinism

Content should always frame Sacred Windows as opportunities, not prescriptions. "This is a good time to..." not "You must..." or "You will..." The user is always the agent; the cosmos provides context, not commands.

### 9.5 Relationships as a Feature, Not an Afterthought

The social/relational layer (friend windows, compatibility timing, adjacent-sign awareness) should be woven into the core experience, not bolted on. The insight that adjacent signs create "relays" between friends/partners is a signature differentiator.

---

## Appendix A: Glossary

| Term | Definition |
|------|-----------|
| **Ingress** | The moment a planet or the Moon enters a new zodiac sign |
| **Egress** | The moment a planet or the Moon exits a zodiac sign |
| **Natal chart** | A map of the sky at the exact moment and location of a person's birth |
| **Transit** | The current position of a planet or the Moon relative to a natal chart |
| **Lunar Return** | The monthly event when the transiting Moon returns to the degree of the natal Moon |
| **Void of Course (VOC)** | The period between the Moon's last major aspect in one sign and its ingress into the next |
| **Aspect** | An angular relationship between two celestial bodies (conjunction, sextile, square, trine, opposition) |
| **Eclipse** | A New Moon (solar eclipse) or Full Moon (lunar eclipse) that occurs near the lunar nodes |
| **Lunar Nodes** | The two points where the Moon's orbital plane intersects the ecliptic; associated with destiny and karma in astrology |
| **Ephemeris** | A table of celestial body positions over time |
| **Sacred Window** | The ~2.5-day period each month when the transiting Moon occupies a personally significant zodiac sign |

## Appendix B: Sample Monthly Output

For a user with **Sun in Leo, Moon in Sagittarius, Rising in Scorpio**:

```
APRIL 2026 SACRED WINDOWS
─────────────────────────────────────────

☀️ SUN WINDOW (Moon in Leo)
   Apr 23-24 → Apr 25-26
   Phase: Waxing Crescent
   Peak: Apr 24 at 3:12 PM CT (Moon conjunct natal Sun at 4° Leo)
   Aspects: Moon trine natal Moon (Sagittarius) on Apr 24
   Notes: Fire trine activating — high-energy creative window

🌙 MOON WINDOW (Moon in Sagittarius)
   Apr 4-5 → Apr 6-7
   Phase: Waxing Gibbous
   Peak: Apr 5 at 11:45 AM CT
   Aspects: None major
   Notes: Emotional reset; good for travel planning, study, philosophy

⬆️ RISING WINDOW (Moon in Scorpio)
   Apr 2-3 → Apr 4-5
   Phase: First Quarter
   Peak: Apr 3 at 8:20 PM CT
   Aspects: Moon conjunct natal Pluto
   Notes: Intense self-presentation energy; transformative encounters

🔮 ECLIPSE ALERT: None this month
⏳ NEXT ECLIPSE IN YOUR SIGN: Aug 12 (Total Solar Eclipse, 20° Leo)
```

## Appendix C: Adjacent-Sign Relay Example

**User A:** Sun in Cancer (July 8 birthday)
**User B:** Sun in Leo (July 27 birthday)

Cancer and Leo are adjacent signs in the zodiac. Every month:

1. The Moon enters Cancer → User A's Sacred Window opens
2. ~2.5 days later, the Moon exits Cancer and enters Leo → User A's window closes, User B's opens
3. ~2.5 days later, the Moon exits Leo → User B's window closes

This creates a predictable "handoff" pattern. In relationship contexts, this means:
- User A recharges first (Cancer energy: nurturing, emotional, home-oriented)
- User B recharges immediately after (Leo energy: expressive, confident, creative)
- They never have the same window simultaneously — but they can support each other's windows

This dynamic is unique to adjacent-sign pairs and is a compelling social feature for the app.

---

*Document generated from design exploration session. All astrological frameworks are based on tropical Western astrology with Placidus house system as default. Ephemeris data sourced from Swiss Ephemeris / Café Astrology lunar ingress tables.*
