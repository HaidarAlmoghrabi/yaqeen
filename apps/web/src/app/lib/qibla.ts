export const KAABA_COORDINATES = {
  latitude: 21.422487,
  longitude: 39.826206,
};

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number) {
  return (radians * 180) / Math.PI;
}

/**
 * Calculates the great-circle Qibla bearing in degrees clockwise from true North (0–360).
 */
export function calculateQiblaDirection(latitude: number, longitude: number): number {
  const phi1 = toRadians(latitude);
  const phi2 = toRadians(KAABA_COORDINATES.latitude);
  const deltaLambda = toRadians(KAABA_COORDINATES.longitude - longitude);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const bearing = (toDegrees(Math.atan2(y, x)) + 360) % 360;
  return Math.round(bearing * 10) / 10;
}

/**
 * Calculates distance to the Kaaba in kilometers using the Haversine formula.
 */
export function calculateDistanceToKaabaKm(latitude: number, longitude: number): number {
  const earthRadiusKm = 6371;
  const dLat = toRadians(KAABA_COORDINATES.latitude - latitude);
  const dLon = toRadians(KAABA_COORDINATES.longitude - longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(latitude)) *
      Math.cos(toRadians(KAABA_COORDINATES.latitude)) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c);
}

/**
 * Returns the shortest signed angle (-180..180) from current heading to Qibla.
 */
export function angleDifference(targetDeg: number, currentDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}
