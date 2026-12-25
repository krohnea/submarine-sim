/**
 * boundaries.ts — what happens when sound hits the seafloor or the sea surface.
 *
 * Plain-language summary:
 *   When a sound path reaches the seafloor, part of the sound bounces back up
 *   and the rest goes into the bottom and is lost. How much bounces depends on
 *   what the bottom is made of and how steeply the sound hits it:
 *     - rock is hard and fast: almost everything bounces at shallow angles
 *     - sand keeps most of it at shallow angles, loses a lot when hit steeply
 *     - mud is soft and slow: it soaks up sound at every angle
 *   This is worked out with the standard reflection formula for sound meeting
 *   a second material (the "Rayleigh reflection coefficient"), using measured
 *   properties of real seafloor materials. Rock also carries shear (twisting)
 *   waves, which steal some energy; that is included for rock.
 *
 *   At the sea surface almost all sound bounces, but waves scatter it. The
 *   rougher the sea and the higher the pitch, the more of the mirror-like
 *   bounce is lost. This uses the textbook "Rayleigh roughness" rule.
 *
 *   Sources:
 *     - Sediment properties: Hamilton (1980) values as tabulated in the TU
 *       Delft "Underwater acoustics" reader, ch. 4, Table 1 (clayey silt for
 *       mud, fine sand for sand). Rock: calcarenite limestone from "Acoustic
 *       propagation over limestone seabeds" (Table 1, calcarenite).
 *     - Reflection at a fluid or solid bottom: TU Delft reader ch. 4 eq. 2
 *       and Jensen, Kuperman, Porter & Schmidt, "Computational Ocean
 *       Acoustics" (fluid-solid interface).
 *     - Surface roughness: Rayleigh parameter P = 2 k h sin(grazing), coherent
 *       reflection multiplied by exp(-P^2 / 2), valid while P < pi/2
 *       (TU Delft reader ch. 4 eq. 23-24). Beyond that we hold the loss at
 *       its value at P = pi/2, because the scattered sound still travels on.
 *     - Wave height: significant wave height is about 4 x the rms height
 *       (standard oceanography definition).
 */

/** Water next to the seafloor, used as the "first material" in the formula. */
const WATER_DENSITY = 1027; // kg/m^3
const WATER_SOUND_SPEED = 1500; // m/s

/**
 * Measured properties of one bottom material. Speeds in m/s, density in
 * kg/m^3, attenuation in dB per wavelength. shearSpeed 0 = behaves as a fluid.
 */
export interface SeabedMaterial {
  name: "mud" | "sand" | "rock";
  soundSpeed: number;
  density: number;
  attenuationDbPerWavelength: number;
  shearSpeed: number;
  shearAttenuationDbPerWavelength: number;
}

/** In BOTTOM_TYPES order (mud, sand, rock). */
export const SEABED_MATERIALS: readonly SeabedMaterial[] = [
  // Clayey silt (Hamilton 1980, TU Delft Table 1). Shear in soft mud is tiny: ignored.
  {
    name: "mud",
    soundSpeed: 1515,
    density: 1500,
    attenuationDbPerWavelength: 0.15,
    shearSpeed: 0,
    shearAttenuationDbPerWavelength: 0,
  },
  // Fine sand (Hamilton 1980, TU Delft Table 1). Shear (430 m/s) is small for sand: ignored.
  {
    name: "sand",
    soundSpeed: 1725,
    density: 1950,
    attenuationDbPerWavelength: 0.8,
    shearSpeed: 0,
    shearAttenuationDbPerWavelength: 0,
  },
  // Calcarenite limestone ("Acoustic propagation over limestone seabeds", Table 1), with its shear waves.
  {
    name: "rock",
    soundSpeed: 2800,
    density: 2400,
    attenuationDbPerWavelength: 0.1,
    shearSpeed: 1400,
    shearAttenuationDbPerWavelength: 0.2,
  },
];

// ---- tiny complex-number helpers (the reflection formula needs them) ----------
/**
 * A "complex number": a pair [a, b] meaning a + b x i, where i x i = -1. In wave formulas one pair carries
 * both the size of a wave and how far it is shifted, which is why the reflection formula uses them.
 */
type Complex = [number, number];
/** Add two complex numbers. */
const cAdd = (a: Complex, b: Complex): Complex => [a[0] + b[0], a[1] + b[1]];
/** Subtract one complex number from another. */
const cSub = (a: Complex, b: Complex): Complex => [a[0] - b[0], a[1] - b[1]];
/** Multiply two complex numbers. */
const cMul = (a: Complex, b: Complex): Complex => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
/** Divide one complex number by another. */
const cDiv = (a: Complex, b: Complex): Complex => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
/** Square root with a non-negative imaginary part (the wave dies away into the bottom). */
const cSqrt = (a: Complex): Complex => {
  const r = Math.hypot(a[0], a[1]);
  let re = Math.sqrt(Math.max(0, (r + a[0]) / 2));
  let im = Math.sqrt(Math.max(0, (r - a[0]) / 2));
  if (a[1] < 0) im = -im;
  if (im < 0) {
    re = -re;
    im = -im;
  }
  return [re, im];
};
/** Size of a complex number, ignoring its shift: the length of the arrow from [0, 0] to it. */
const cAbs = (a: Complex): number => Math.hypot(a[0], a[1]);

/**
 * A lossy material's sound speed as a complex number. Attenuation in dB per
 * wavelength becomes a small imaginary part (standard conversion:
 * delta = alpha / (40 pi log10 e)).
 */
function complexSpeed(speed: number, dbPerWavelength: number): Complex {
  const delta = dbPerWavelength / (40 * Math.PI * Math.LOG10E);
  return cDiv([speed, 0], [1, delta]);
}

/**
 * Size (0..1) of the reflected wave when sound in water meets a bottom
 * material at a grazing angle (radians above the seafloor).
 * Fluid-over-solid formula: the bottom's "impedance" combines its
 * compression and shear waves; a fluid bottom just has no shear part.
 */
export function bottomReflectionCoefficient(material: SeabedMaterial, grazingRad: number): number {
  // Hold the angle between just above flat and straight down, to avoid dividing by zero.
  const g = Math.max(1e-4, Math.min(Math.PI / 2, grazingRad));
  const cosInc = Math.cos(g); // = sine of the angle from the vertical
  const sinInc = Math.sin(g);
  // "Impedance" measures how hard a material is to push. Sound bounces where the impedance changes suddenly.
  const zWater: Complex = [(WATER_DENSITY * WATER_SOUND_SPEED) / sinInc, 0];

  const cp = complexSpeed(material.soundSpeed, material.attenuationDbPerWavelength);
  // Snell's law: sine of the transmitted angle (from vertical) = (c_bottom / c_water) * cos(grazing).
  const sinP = cMul(cp, [cosInc / WATER_SOUND_SPEED, 0]);
  const cosP = cSqrt(cSub([1, 0], cMul(sinP, sinP)));
  const zP = cDiv(cMul([material.density, 0], cp), cosP);

  // Rock also carries shear waves, so its impedance is a mix of both kinds, depending on the angle.
  let zBottom = zP;
  if (material.shearSpeed > 0) {
    const cs = complexSpeed(material.shearSpeed, material.shearAttenuationDbPerWavelength);
    const sinS = cMul(cs, [cosInc / WATER_SOUND_SPEED, 0]);
    const cosS = cSqrt(cSub([1, 0], cMul(sinS, sinS)));
    const zS = cDiv(cMul([material.density, 0], cs), cosS);
    // cos(2 theta_s) = 1 - 2 sin^2, sin(2 theta_s) = 2 sin cos
    const cos2 = cSub([1, 0], cMul([2, 0], cMul(sinS, sinS)));
    const sin2 = cMul([2, 0], cMul(sinS, cosS));
    zBottom = cAdd(cMul(zP, cMul(cos2, cos2)), cMul(zS, cMul(sin2, sin2)));
  }
  // The more the two impedances differ, the more bounces. 1 = everything, 0 = nothing.
  return Math.min(1, cAbs(cDiv(cSub(zBottom, zWater), cAdd(zBottom, zWater))));
}

/** Bottom loss in dB for one bounce (bigger = more sound lost into the seafloor). */
export function bottomLossDb(material: SeabedMaterial, grazingRad: number): number {
  return -20 * Math.log10(Math.max(1e-6, bottomReflectionCoefficient(material, grazingRad)));
}

/**
 * Sound lost at one surface bounce (dB) because waves scatter the
 * mirror-like reflection, for a given significant wave height (m), pitch (Hz)
 * and grazing angle. Calm water loses nothing.
 */
export function surfaceLossDb(waveHeightM: number, frequencyHz: number, grazingRad: number): number {
  const rmsHeight = waveHeightM / 4;
  const k = (2 * Math.PI * frequencyHz) / WATER_SOUND_SPEED;
  const p = Math.min(Math.PI / 2, 2 * k * rmsHeight * Math.abs(Math.sin(grazingRad)));
  // -20 log10(exp(-P^2/2)) = 4.343 P^2
  return 10 * Math.LOG10E * p * p;
}

/**
 * Backscattering strength of the sea surface (dB per square metre), the
 * Chapman-Harris (1962) fit to measurements: how much a patch of rough
 * surface echoes a ping straight back. Rises with wind, pitch and angle.
 * @param windKnots wind speed, frequencyHz ping pitch, grazingDeg angle in degrees.
 */
export function surfaceBackscatterDb(windKnots: number, frequencyHz: number, grazingDeg: number): number {
  const w = Math.max(1, windKnots);
  const beta = 158 * (w * Math.cbrt(frequencyHz)) ** -0.58;
  const g = Math.max(0.5, Math.min(90, grazingDeg));
  return 3.3 * beta * Math.log10(g / 30) - 42.4 * Math.log10(beta) + 2.6;
}
