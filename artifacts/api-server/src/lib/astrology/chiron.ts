import { HelioVector, Body as AstroBody } from "astronomy-engine";

const J2000_JD = 2451545.0;
const CHIRON_ELEMENTS = {
  a: 13.7008,
  e: 0.3801,
  iDeg: 6.929,
  omegaDeg: 339.587,
  nodeDeg: 209.341,
  M0Deg: 117.6997,
  nDegPerDay: 0.01956,
};

const OBLIQUITY_J2000_DEG = 23.4392911;

const DEG = Math.PI / 180;

function dateToJD(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

function solveKepler(M: number, e: number): number {
  let E = M;
  for (let i = 0; i < 12; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E = E - dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

function chironHelioEclipticCartesian(date: Date): {
  x: number;
  y: number;
  z: number;
} {
  const jd = dateToJD(date);
  const dt = jd - J2000_JD;

  const M =
    ((((CHIRON_ELEMENTS.M0Deg + CHIRON_ELEMENTS.nDegPerDay * dt) % 360) + 360) %
      360) *
    DEG;
  const e = CHIRON_ELEMENTS.e;
  const a = CHIRON_ELEMENTS.a;
  const i = CHIRON_ELEMENTS.iDeg * DEG;
  const omega = CHIRON_ELEMENTS.omegaDeg * DEG;
  const node = CHIRON_ELEMENTS.nodeDeg * DEG;

  const E = solveKepler(M, e);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);

  const xPrime = a * (cosE - e);
  const yPrime = a * Math.sqrt(1 - e * e) * sinE;

  const cosOmega = Math.cos(omega);
  const sinOmega = Math.sin(omega);
  const xPP = xPrime * cosOmega - yPrime * sinOmega;
  const yPP = xPrime * sinOmega + yPrime * cosOmega;

  const cosI = Math.cos(i);
  const sinI = Math.sin(i);
  const yPPP = yPP * cosI;
  const zPPP = yPP * sinI;

  const cosNode = Math.cos(node);
  const sinNode = Math.sin(node);
  const X = xPP * cosNode - yPPP * sinNode;
  const Y = xPP * sinNode + yPPP * cosNode;
  const Z = zPPP;

  return { x: X, y: Y, z: Z };
}

function earthHelioEclipticCartesian(date: Date): {
  x: number;
  y: number;
  z: number;
} {
  const v = HelioVector(AstroBody.Earth, date);
  const eps = OBLIQUITY_J2000_DEG * DEG;
  const cosEps = Math.cos(eps);
  const sinEps = Math.sin(eps);
  return {
    x: v.x,
    y: v.y * cosEps + v.z * sinEps,
    z: -v.y * sinEps + v.z * cosEps,
  };
}

export function chironGeocentricEclipticLongitude(date: Date): number {
  const c = chironHelioEclipticCartesian(date);
  const e = earthHelioEclipticCartesian(date);
  const dx = c.x - e.x;
  const dy = c.y - e.y;
  let lon = Math.atan2(dy, dx) / DEG;
  lon = ((lon % 360) + 360) % 360;
  return lon;
}
