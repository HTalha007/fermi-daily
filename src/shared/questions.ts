import type { PublicQuestion, QuestionDefinition } from './types';

export const TOTAL_BANK_DAYS = 7;
export const QUESTIONS_PER_DAY = 7;

export const QUESTION_BANK: readonly QuestionDefinition[] = [
  // ================= DAY 1 =================
  {
    id: 'd1q1',
    day: 1,
    index: 1,
    prompt:
      'What is the average center-to-center distance from Earth to the Moon?',
    unit: 'km',
    truth: 384400,
    truthDisplay: '384,400 km',
    sliderMin: 1e3,
    sliderMax: 1e7,
    source: 'NASA',
    fermiHint:
      '~30 Earth diameters (30 × 12,742 km ≈ 382,000 km), or ~1.28 light-seconds.',
  },
  {
    id: 'd1q2',
    day: 1,
    index: 2,
    prompt: 'How many bones are in a typical adult human body?',
    unit: 'bones',
    truth: 206,
    truthDisplay: '206 bones',
    sliderMin: 10,
    sliderMax: 1e4,
    source: "Gray's Anatomy / NIH",
    fermiHint:
      '~54 in both hands + ~52 in both feet + ~24 ribs + ~26 spine + skull & limbs ≈ 206.',
  },
  {
    id: 'd1q3',
    day: 1,
    index: 3,
    prompt:
      "How many distinct valid configurations does a standard 3×3 Rubik's Cube have?",
    unit: 'positions',
    truth: 43252003274489856000,
    truthDisplay: '4.33 × 10¹⁹ (43,252,003,274,489,856,000)',
    sliderMin: 1e6,
    sliderMax: 1e30,
    source: 'Combinatorics (Rokicki et al.)',
    fermiHint:
      '8 corners (8! × 3⁷) × 12 edges (12! × 2¹¹) ÷ 12 legal-move constraints ≈ 4.3 × 10¹⁹.',
  },
  {
    id: 'd1q4',
    day: 1,
    index: 4,
    prompt: 'How many keys are on a standard full-size piano?',
    unit: 'keys',
    truth: 88,
    truthDisplay: '88 keys',
    sliderMin: 10,
    sliderMax: 1e3,
    source: 'Modern Piano Standard',
    fermiHint:
      '7 full octaves (7 × 12 = 84 keys) plus 4 extra notes at the ends = 88.',
  },
  {
    id: 'd1q5',
    day: 1,
    index: 5,
    prompt: 'What is the equatorial diameter of planet Earth?',
    unit: 'km',
    truth: 12756,
    truthDisplay: '12,756 km',
    sliderMin: 100,
    sliderMax: 1e6,
    source: 'NASA',
    fermiHint:
      'Circumference (~40,000 km) ÷ π (~3.14) ≈ 12,730 km.',
  },
  {
    id: 'd1q6',
    day: 1,
    index: 6,
    prompt:
      'What is the typical cruising speed of a commercial Boeing 747 passenger jet?',
    unit: 'km/h',
    truth: 900,
    truthDisplay: '900 km/h',
    sliderMin: 10,
    sliderMax: 1e5,
    source: 'Boeing / Aviation',
    fermiHint:
      'New York to London (~5,500 km) takes ~6.5 hours → ~850–900 km/h (~Mach 0.85).',
  },
  {
    id: 'd1q7',
    day: 1,
    index: 7,
    prompt:
      'Roughly how many stars across the entire sky (both hemispheres) are bright enough to see with the naked eye on a dark clear night?',
    unit: 'stars',
    truth: 9000,
    truthDisplay: '~9,000 stars',
    sliderMin: 100,
    sliderMax: 1e7,
    source: 'Yale Bright Star Catalog / IAU',
    fermiHint:
      'Up to magnitude +6.5 there are ~4,500 stars per hemisphere × 2 hemispheres ≈ 9,000.',
  },

  // ================= DAY 2 =================
  {
    id: 'd2q1',
    day: 2,
    index: 1,
    prompt:
      'On average, how many seconds does sunlight take to travel from the Sun to Earth?',
    unit: 'seconds',
    truth: 499,
    truthDisplay: '499 seconds',
    sliderMin: 1,
    sliderMax: 1e5,
    source: 'NASA',
    fermiHint:
      '1 AU ≈ 150M km ÷ 300,000 km/s ≈ 500 seconds (~8 minutes 19 seconds).',
  },
  {
    id: 'd2q2',
    day: 2,
    index: 2,
    prompt:
      'How many liters of water fill a minimum-size Olympic swimming pool (50 m × 25 m × 2 m)?',
    unit: 'liters',
    truth: 2500000,
    truthDisplay: '2,500,000 liters',
    sliderMin: 1e3,
    sliderMax: 1e9,
    source: 'World Aquatics',
    fermiHint:
      '50 × 25 × 2 = 2,500 m³; multiply by 1,000 liters per m³ = 2,500,000 L.',
  },
  {
    id: 'd2q3',
    day: 2,
    index: 3,
    prompt: 'What is the architectural height of the Burj Khalifa?',
    unit: 'm',
    truth: 828,
    truthDisplay: '828 m',
    sliderMin: 10,
    sliderMax: 1e4,
    source: 'CTBUH',
    fermiHint:
      '~160 floors × ~4 m per floor (~640 m) + ~190 m spire ≈ 830 m (~half a mile).',
  },
  {
    id: 'd2q4',
    day: 2,
    index: 4,
    prompt: 'How long is the Panama Canal from ocean to ocean?',
    unit: 'km',
    truth: 82,
    truthDisplay: '82 km',
    sliderMin: 1,
    sliderMax: 1e4,
    source: 'Panama Canal Authority',
    fermiHint:
      'Ships transit at ~10 km/h over an ~8-hour passage → roughly 80 km (~51 miles).',
  },
  {
    id: 'd2q5',
    day: 2,
    index: 5,
    prompt:
      'How many times does an average resting adult human heart beat in a single day?',
    unit: 'beats',
    truth: 100800,
    truthDisplay: '~100,800 beats',
    sliderMin: 1e3,
    sliderMax: 1e7,
    source: 'American Heart Association',
    fermiHint:
      '~70 beats/min × 60 min × 24 hours = 70 × 1,440 ≈ 100,800 beats.',
  },
  {
    id: 'd2q6',
    day: 2,
    index: 6,
    prompt: 'What is the boiling point of pure water at sea level in Kelvin?',
    unit: 'K',
    truth: 373.15,
    truthDisplay: '373.15 K',
    sliderMin: 10,
    sliderMax: 1e4,
    source: 'NIST',
    fermiHint:
      'Absolute zero is -273.15 °C; add 100 °C for boiling water = 373.15 K.',
  },
  {
    id: 'd2q7',
    day: 2,
    index: 7,
    prompt:
      'Counting squares of every size (1×1 up to 8×8), how many total squares are on a standard chessboard?',
    unit: 'squares',
    truth: 204,
    truthDisplay: '204 squares',
    sliderMin: 10,
    sliderMax: 1e4,
    source: 'Combinatorics',
    fermiHint:
      'Sum of squares 1² + 2² + 3² + 4² + 5² + 6² + 7² + 8² = 204.',
  },

  // ================= DAY 3 =================
  {
    id: 'd3q1',
    day: 3,
    index: 1,
    prompt: 'How many member states belong to the United Nations?',
    unit: 'states',
    truth: 193,
    truthDisplay: '193 states',
    sliderMin: 10,
    sliderMax: 1000,
    source: 'United Nations',
    fermiHint:
      'Africa (~54) + Asia (~48) + Europe (~44) + Americas (~35) + Oceania (~14) ≈ 195.',
  },
  {
    id: 'd3q2',
    day: 3,
    index: 2,
    prompt: 'What is the estimated age of the Earth in millions of years?',
    unit: 'million years',
    truth: 4540,
    truthDisplay: '4,540 million years',
    sliderMin: 1,
    sliderMax: 1e6,
    source: 'USGS / Dalrymple',
    fermiHint:
      '~4.54 billion years × 1,000 million/billion = 4,540 million years (~1/3 the age of the universe).',
  },
  {
    id: 'd3q3',
    day: 3,
    index: 3,
    prompt: 'Roughly how many Earth diameters wide is the Sun?',
    unit: 'Earth diameters',
    truth: 109,
    truthDisplay: '109 Earth diameters',
    sliderMin: 1,
    sliderMax: 1e4,
    source: 'NASA',
    fermiHint:
      'Sun diameter (~1.39M km) ÷ Earth diameter (~12,742 km) ≈ 109.',
  },
  {
    id: 'd3q4',
    day: 3,
    index: 4,
    prompt:
      'What is the depth of the deepest known point in Earth’s oceans (Challenger Deep)?',
    unit: 'm',
    truth: 10935,
    truthDisplay: '10,935 m',
    sliderMin: 100,
    sliderMax: 1e5,
    source: 'NOAA / Five Deeps',
    fermiHint:
      'Mount Everest (~8,850 m) flipped upside down still leaves ~2 km of water above it ≈ 10,900 m.',
  },
  {
    id: 'd3q5',
    day: 3,
    index: 5,
    prompt:
      'Approximately how many liters of air does an average resting adult breathe in 1 day?',
    unit: 'liters',
    truth: 11000,
    truthDisplay: '~11,000 liters',
    sliderMin: 100,
    sliderMax: 1e6,
    source: 'EPA / Physiology',
    fermiHint:
      '~0.5 L per breath × ~15 breaths/min × 1,440 min/day ≈ 10,800 liters.',
  },
  {
    id: 'd3q6',
    day: 3,
    index: 6,
    prompt: 'What is the maximum official mass of a standard golf ball?',
    unit: 'g',
    truth: 45.93,
    truthDisplay: '45.93 g',
    sliderMin: 1,
    sliderMax: 1e4,
    source: 'USGA / R&A',
    fermiHint:
      'Diameter ~4.3 cm → volume ~41 cm³; slightly denser than water (~1.1 g/cm³) ≈ 46 g.',
  },
  {
    id: 'd3q7',
    day: 3,
    index: 7,
    prompt:
      'Roughly how many words are in a typical 300-page paperback novel?',
    unit: 'words',
    truth: 90000,
    truthDisplay: '~90,000 words',
    sliderMin: 1e3,
    sliderMax: 1e7,
    source: 'Publishing Standard',
    fermiHint:
      '~10 words/line × ~30 lines/page = ~300 words/page × 300 pages ≈ 90,000 words.',
  },

  // ================= DAY 4 =================
  {
    id: 'd4q1',
    day: 4,
    index: 1,
    prompt:
      'What is the official 2020 surveyed height of Mount Everest above sea level?',
    unit: 'm',
    truth: 8848.86,
    truthDisplay: '8,848.86 m',
    sliderMin: 100,
    sliderMax: 1e5,
    source: 'Nepal & China 2020 Joint Survey',
    fermiHint:
      'Roughly commercial jet cruising altitude (~29,000 ft ÷ 3.28 ft/m ≈ 8,850 m).',
  },
  {
    id: 'd4q2',
    day: 4,
    index: 2,
    prompt:
      'What is the approximate thickness of a single sheet of standard 80 gsm A4 paper?',
    unit: 'mm',
    truth: 0.1,
    truthDisplay: '0.1 mm',
    sliderMin: 0.001,
    sliderMax: 100,
    source: 'ISO 216 / Paper Standard',
    fermiHint:
      'A 500-sheet ream is ~5 cm (50 mm) tall → 50 mm ÷ 500 sheets = 0.1 mm.',
  },
  {
    id: 'd4q3',
    day: 4,
    index: 3,
    prompt:
      "How many times can light travel around Earth's equator in 1 second?",
    unit: 'times',
    truth: 7.5,
    truthDisplay: '7.5 times (299,792 ÷ 40,075 km)',
    sliderMin: 0.01,
    sliderMax: 1e4,
    source: 'Physics (c / Earth circumference)',
    fermiHint:
      'Speed of light (~300,000 km/s) ÷ Earth circumference (~40,000 km) = 7.5.',
  },
  {
    id: 'd4q4',
    day: 4,
    index: 4,
    prompt:
      'How tall is the Eiffel Tower from ground to the tip of its broadcast antenna?',
    unit: 'm',
    truth: 330,
    truthDisplay: '330 m',
    sliderMin: 10,
    sliderMax: 1e4,
    source: 'SETE / Tour Eiffel',
    fermiHint:
      'Originally built as a 300 m iron tower plus ~30 m of modern broadcast antennas = 330 m.',
  },
  {
    id: 'd4q5',
    day: 4,
    index: 5,
    prompt: 'How many seconds are in one standard 365-day year?',
    unit: 'seconds',
    truth: 31536000,
    truthDisplay: '31,536,000 seconds',
    sliderMin: 1e4,
    sliderMax: 1e10,
    source: 'Calendar Arithmetic',
    fermiHint:
      '365 × 24 × 3,600 = 31.54 million — famous physics mnemonic: ~π × 10⁷ seconds.',
  },
  {
    id: 'd4q6',
    day: 4,
    index: 6,
    prompt: 'What is the official distance of a standard Olympic marathon?',
    unit: 'm',
    truth: 42195,
    truthDisplay: '42,195 m',
    sliderMin: 1e3,
    sliderMax: 1e6,
    source: 'World Athletics',
    fermiHint:
      '26.2 miles × 1,609 m/mile ≈ 42,195 meters (42.195 km).',
  },
  {
    id: 'd4q7',
    day: 4,
    index: 7,
    prompt: 'What is the speed of sound in dry air at 20 °C?',
    unit: 'm/s',
    truth: 343,
    truthDisplay: '343 m/s',
    sliderMin: 1,
    sliderMax: 1e5,
    source: 'Physics / ISO',
    fermiHint:
      'Thunder takes ~3 seconds to travel 1 km → 1,000 m ÷ 3 s ≈ 333–343 m/s.',
  },

  // ================= DAY 5 =================
  {
    id: 'd5q1',
    day: 5,
    index: 1,
    prompt:
      'What is the average distance from Earth to the Sun (1 Astronomical Unit)?',
    unit: 'km',
    truth: 149597871,
    truthDisplay: '149,597,871 km',
    sliderMin: 1e5,
    sliderMax: 1e11,
    source: 'IAU / NASA',
    fermiHint:
      'Sunlight takes ~500 s at ~300,000 km/s → 500 × 300,000 = 150 million km.',
  },
  {
    id: 'd5q2',
    day: 5,
    index: 2,
    prompt:
      'Approximately how many human cells make up an average adult human body?',
    unit: 'cells',
    truth: 3.7e13,
    truthDisplay: '~3.7 × 10¹³ cells (37 trillion)',
    sliderMin: 1e8,
    sliderMax: 1e18,
    source: 'Bianconi et al. / Annals of Human Biology',
    fermiHint:
      'Body volume (~70,000 cm³) ÷ typical cell volume (~2 × 10⁻⁹ cm³) ≈ 3.5 × 10¹³ cells.',
  },
  {
    id: 'd5q3',
    day: 5,
    index: 3,
    prompt: 'Roughly how many named skeletal muscles are in the human body?',
    unit: 'muscles',
    truth: 650,
    truthDisplay: '~650 muscles',
    sliderMin: 10,
    sliderMax: 1e5,
    source: 'Human Anatomy Reference',
    fermiHint:
      'About 3× as many muscles as bones (206 × 3 ≈ 620–650 named skeletal muscles).',
  },
  {
    id: 'd5q4',
    day: 5,
    index: 4,
    prompt: 'What is the approximate total length of the Nile River?',
    unit: 'km',
    truth: 6650,
    truthDisplay: '6,650 km',
    sliderMin: 100,
    sliderMax: 1e5,
    source: 'Britannica / Geography',
    fermiHint:
      'Runs from near the equator (0°) to the Mediterranean (~31° N): ~3,500 km straight × ~1.9 winding factor ≈ 6,650 km.',
  },
  {
    id: 'd5q5',
    day: 5,
    index: 5,
    prompt:
      'What is the internal cargo volume of a standard 20-foot shipping container (1 TEU)?',
    unit: 'm³',
    truth: 33.2,
    truthDisplay: '33.2 m³',
    sliderMin: 1,
    sliderMax: 1e4,
    source: 'ISO 668',
    fermiHint:
      'Internal dimensions ~5.9 m × 2.35 m × 2.39 m ≈ 33 m³.',
  },
  {
    id: 'd5q6',
    day: 5,
    index: 6,
    prompt: 'What is the effective surface temperature of the Sun in Kelvin?',
    unit: 'K',
    truth: 5778,
    truthDisplay: '5,778 K',
    sliderMin: 100,
    sliderMax: 1e6,
    source: 'NASA',
    fermiHint:
      'Daylight white-balance LEDs mimic sunlight at ~5,500–6,000 K.',
  },
  {
    id: 'd5q7',
    day: 5,
    index: 7,
    prompt:
      'How many distinct 5-card poker hands can be dealt from a standard 52-card deck?',
    unit: 'hands',
    truth: 2598960,
    truthDisplay: '2,598,960 hands',
    sliderMin: 1e3,
    sliderMax: 1e9,
    source: 'Combinatorics C(52, 5)',
    fermiHint:
      '(52 × 51 × 50 × 49 × 48) ÷ 120 ≈ 312,000,000 ÷ 120 ≈ 2.6 million.',
  },

  // ================= DAY 6 =================
  {
    id: 'd6q1',
    day: 6,
    index: 1,
    prompt: 'What is the equatorial circumference of Earth?',
    unit: 'km',
    truth: 40075,
    truthDisplay: '40,075 km',
    sliderMin: 1e3,
    sliderMax: 1e6,
    source: 'NASA / WGS84',
    fermiHint:
      'The meter was originally defined so pole-to-equator = 10,000 km → × 4 = 40,000 km.',
  },
  {
    id: 'd6q2',
    day: 6,
    index: 2,
    prompt:
      'What is the average orbital speed of the International Space Station?',
    unit: 'km/h',
    truth: 27600,
    truthDisplay: '27,600 km/h',
    sliderMin: 100,
    sliderMax: 1e6,
    source: 'NASA',
    fermiHint:
      'Orbits Earth (~42,000 km path) once every ~1.5 hours → 42,000 ÷ 1.5 ≈ 28,000 km/h.',
  },
  {
    id: 'd6q3',
    day: 6,
    index: 3,
    prompt:
      'How many confirmed chemical elements are on the standard Periodic Table?',
    unit: 'elements',
    truth: 118,
    truthDisplay: '118 elements',
    sliderMin: 10,
    sliderMax: 1e4,
    source: 'IUPAC',
    fermiHint:
      '7 rows ending with Oganesson (atomic number 118): 2 + 8 + 8 + 18 + 18 + 32 + 32 = 118.',
  },
  {
    id: 'd6q4',
    day: 6,
    index: 4,
    prompt: 'Approximately how much does a fully grown adult blue whale weigh?',
    unit: 'kg',
    truth: 140000,
    truthDisplay: '~140,000 kg (140 metric tons)',
    sliderMin: 1e3,
    sliderMax: 1e7,
    source: 'NOAA Marine Biology',
    fermiHint:
      '~25 m long cylinder with ~2.5 m diameter → volume ~130 m³ at water density (~1,000 kg/m³) ≈ 130–150 tons.',
  },
  {
    id: 'd6q5',
    day: 6,
    index: 5,
    prompt: 'How many minutes are in one full 7-day week?',
    unit: 'minutes',
    truth: 10080,
    truthDisplay: '10,080 minutes',
    sliderMin: 100,
    sliderMax: 1e6,
    source: 'Calendar Arithmetic',
    fermiHint:
      '7 days × 24 hours × 60 minutes = 168 × 60 = 10,080 minutes.',
  },
  {
    id: 'd6q6',
    day: 6,
    index: 6,
    prompt:
      'What is the current height of the Great Pyramid of Giza (without its missing capstone)?',
    unit: 'm',
    truth: 138.5,
    truthDisplay: '138.5 m',
    sliderMin: 10,
    sliderMax: 1e4,
    source: 'Egyptology / Survey',
    fermiHint:
      'Originally ~146.6 m (~45 stories tall); erosion removed ~8 m → ~138.5 m.',
  },
  {
    id: 'd6q7',
    day: 6,
    index: 7,
    prompt:
      'Approximately how many neurons are in an average adult human brain?',
    unit: 'neurons',
    truth: 8.6e10,
    truthDisplay: '~86 billion (8.6 × 10¹⁰)',
    sliderMin: 1e6,
    sliderMax: 1e15,
    source: 'Herculano-Houzel (2009)',
    fermiHint:
      '~16 billion in cerebral cortex + ~69 billion in cerebellum + ~1 billion elsewhere ≈ 86 billion.',
  },

  // ================= DAY 7 =================
  {
    id: 'd7q1',
    day: 7,
    index: 1,
    prompt:
      'How many light-years away is Proxima Centauri, the closest star to our Sun?',
    unit: 'light-years',
    truth: 4.24,
    truthDisplay: '4.24 light-years',
    sliderMin: 0.1,
    sliderMax: 1e4,
    source: 'ESO / NASA',
    fermiHint:
      'Slightly over 1 parsec (1 parsec = 3.26 ly) → 1.30 parsecs ≈ 4.24 light-years.',
  },
  {
    id: 'd7q2',
    day: 7,
    index: 2,
    prompt:
      'Approximately how many liters of blood circulate in an average adult human body?',
    unit: 'liters',
    truth: 5,
    truthDisplay: '~5 liters',
    sliderMin: 0.1,
    sliderMax: 100,
    source: 'Red Cross / Physiology',
    fermiHint:
      'Blood is ~7% of body weight: 7% of a 70 kg adult ≈ 5 kg ≈ 5 liters.',
  },
  {
    id: 'd7q3',
    day: 7,
    index: 3,
    prompt:
      'What is the total surface area of Earth (land + oceans) in square kilometers?',
    unit: 'km²',
    truth: 510100000,
    truthDisplay: '510,100,000 km²',
    sliderMin: 1e5,
    sliderMax: 1e11,
    source: 'NASA',
    fermiHint:
      'Sphere area 4πR² with R ≈ 6,371 km → 12.57 × 40.6M ≈ 510 million km².',
  },
  {
    id: 'd7q4',
    day: 7,
    index: 4,
    prompt:
      'What is the escape velocity required to leave Earth’s gravity from the surface?',
    unit: 'km/s',
    truth: 11.2,
    truthDisplay: '11.2 km/s',
    sliderMin: 0.1,
    sliderMax: 1e3,
    source: 'NASA / Physics',
    fermiHint:
      '√2 × low-Earth orbital speed (~7.9 km/s × 1.414) ≈ 11.2 km/s.',
  },
  {
    id: 'd7q5',
    day: 7,
    index: 5,
    prompt:
      'Roughly how many distinct living human languages are spoken worldwide today?',
    unit: 'languages',
    truth: 7150,
    truthDisplay: '~7,150 languages',
    sliderMin: 100,
    sliderMax: 1e6,
    source: 'Ethnologue',
    fermiHint:
      '~200 countries averaging ~35 languages each (led by Papua New Guinea, Indonesia, Nigeria, India) ≈ 7,000+.',
  },
  {
    id: 'd7q6',
    day: 7,
    index: 6,
    prompt:
      'How long is the main suspension span (between the two towers) of the Golden Gate Bridge?',
    unit: 'm',
    truth: 1280,
    truthDisplay: '1,280 m',
    sliderMin: 10,
    sliderMax: 1e5,
    source: 'Golden Gate Bridge District',
    fermiHint:
      '4,200 feet between towers ÷ 3.28 ft/m ≈ 1,280 m (~0.8 miles).',
  },
  {
    id: 'd7q7',
    day: 7,
    index: 7,
    prompt:
      'Approximately how many DNA base pairs make up a single haploid human genome?',
    unit: 'base pairs',
    truth: 3.1e9,
    truthDisplay: '~3.1 billion (3.1 × 10⁹)',
    sliderMin: 1e5,
    sliderMax: 1e13,
    source: 'NHGRI / Human Genome Project',
    fermiHint:
      '23 chromosomes averaging ~135 million base pairs each ≈ 3.1 billion base pairs.',
  },
];

export function normalizeBankDay(dayIndex: number): number {
  const safeDay = Number.isFinite(dayIndex) ? Math.floor(dayIndex) : 1;
  return (
    ((((safeDay - 1) % TOTAL_BANK_DAYS) + TOTAL_BANK_DAYS) % TOTAL_BANK_DAYS) +
    1
  );
}

export function getQuestionsForDay(dayIndex: number): QuestionDefinition[] {
  const bankDay = normalizeBankDay(dayIndex);
  return QUESTION_BANK.filter((q) => q.day === bankDay).sort(
    (a, b) => a.index - b.index
  );
}

export function getQuestionById(
  dayIndex: number,
  questionId: string
): QuestionDefinition | undefined {
  return getQuestionsForDay(dayIndex).find((q) => q.id === questionId);
}

export function toPublicQuestion(q: QuestionDefinition): PublicQuestion {
  return {
    id: q.id,
    day: q.day,
    index: q.index,
    prompt: q.prompt,
    unit: q.unit,
    sliderMin: q.sliderMin,
    sliderMax: q.sliderMax,
  };
}
