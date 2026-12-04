// Clear-sky equinox approximation for Seoul, in local solar time.
const latitude = 37.5 * Math.PI / 180;
export const hours = { morning: 7.5, day: 13, afternoon: 15.75, sunset: 17.55, night: 22 } as const;
export type DayPeriod = keyof typeof hours | "cycle";

export function sunAt(hour: number) {
  const angle = (hour - 12) * Math.PI / 12;
  const y = Math.cos(latitude) * Math.cos(angle);
  const daylight = Math.max(0, Math.min(1, (y + .11) / .55));
  const warmth = daylight * Math.exp(-Math.max(y, 0) * 4.5);
  return { x: -Math.sin(angle), y, z: -Math.sin(latitude) * Math.cos(angle),
    daylight, warmth, irradiance: y > 0 ? 3.1 * Math.exp(-.12 / Math.max(.015, y)) : 0 };
}
