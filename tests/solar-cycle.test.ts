import { describe, expect, it } from "vitest";
import { hours, sunAt } from "../src/rendering/SolarCycle";

describe("Gangnam solar lighting", () => {
  it("rises in the east and sets in the west with a warmer horizon", () => {
    const morning = sunAt(hours.morning), noon = sunAt(12), sunset = sunAt(hours.sunset);
    expect(morning.x).toBeGreaterThan(0);
    expect(sunset.x).toBeLessThan(0);
    expect(noon.irradiance).toBeGreaterThan(sunset.irradiance);
    expect(sunset.warmth).toBeGreaterThan(noon.warmth);
    expect(noon.z).toBeLessThan(0);
  });
  it("wraps continuously at midnight without direct sun below the horizon", () => {
    expect(sunAt(0).irradiance).toBe(0);
    expect(sunAt(hours.night).daylight).toBe(0);
    expect(sunAt(24).y).toBeCloseTo(sunAt(0).y,9);
  });
});
