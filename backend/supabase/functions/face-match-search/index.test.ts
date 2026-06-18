import { assertEquals, assertAlmostEquals } from "https://deno.land/std@0.208.0/assert/mod.ts";
import {
  shouldExcludeByFilters,
  computeMatchScore,
  compareGeometry,
  compareAngles,
  compareFilters,
} from "./index.ts";

Deno.test("shouldExcludeByFilters - basic matching and mismatching", () => {
  // Test case 1: Explicit mismatch in hair
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Dark" },
      { hair: "Bald/Covered" }
    ),
    true
  );

  // Test case 2: Explicit mismatch in gender
  assertEquals(
    shouldExcludeByFilters(
      { gender: "Female" },
      { gender: "Male" }
    ),
    true
  );

  // Test case 3: Matching hair and gender
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Dark", gender: "Male" },
      { hair: "Dark", gender: "Male" }
    ),
    false
  );

  // Test case 4: Mismatch in case insensitivity but matching content
  assertEquals(
    shouldExcludeByFilters(
      { hair: "dark" },
      { hair: "Dark Hair" }
    ),
    false
  );
});

Deno.test("shouldExcludeByFilters - benefit of the doubt cases", () => {
  // Test case 1: No AI tags
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Dark", gender: "Male" },
      null
    ),
    false
  );

  // Test case 2: Empty filter value
  assertEquals(
    shouldExcludeByFilters(
      { hair: "" },
      { hair: "Light" }
    ),
    false
  );

  // Test case 3: Filter value is "Any"
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Any" },
      { hair: "Light" }
    ),
    false
  );

  // Test case 4: Filter contains default
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Any hair (Default)" },
      { hair: "Light" }
    ),
    false
  );

  // Test case 5: Candidate tag is "Not sure"
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Dark" },
      { hair: "Not sure" }
    ),
    false
  );

  // Test case 6: Candidate tag is "(Default)"
  assertEquals(
    shouldExcludeByFilters(
      { hair: "Dark" },
      { hair: "(Default)" }
    ),
    false
  );
});

Deno.test("computeMatchScore - weight rebalancing verification", () => {
  const leftEye = { x: 10, y: 10 };
  const rightEye = { x: 20, y: 10 };
  const noseTip = { x: 15, y: 15 };

  const faceA = {
    bbox: { x: 0, y: 0, w: 100, h: 100 },
    landmarks: { left_eye: leftEye, right_eye: rightEye, nose_tip: noseTip },
    angles: { roll: 0, pan: 0, tilt: 0 },
    detection_confidence: 1.0,
    landmarking_confidence: 1.0,
    joy_likelihood: "UNKNOWN",
    sorrow_likelihood: "UNKNOWN",
  };

  const faceB = {
    bbox: { x: 0, y: 0, w: 100, h: 100 },
    landmarks: { left_eye: leftEye, right_eye: rightEye, nose_tip: noseTip },
    angles: { roll: 0, pan: 0, tilt: 0 },
    detection_confidence: 1.0,
    landmarking_confidence: 1.0,
    joy_likelihood: "UNKNOWN",
    sorrow_likelihood: "UNKNOWN",
  };

  // 100% Geometry Match -> score = 1.0
  // 100% Angle Match -> score = 1.0
  // Filters: hair = Dark. Candidate tags: hair = Dark -> 100% Match -> score = 1.0
  // Confidence = 1.0
  // Expected match score = (1.0 * 0.50) + (1.0 * 0.10) + (1.0 * 0.30) + (1.0 * 0.10) = 1.0
  const scoreFullMatch = computeMatchScore(
    faceA,
    faceB,
    { hair: "Dark" },
    { hair: "Dark" }
  );
  assertAlmostEquals(scoreFullMatch, 1.0, 1e-6);

  // Filters: hair = Dark. Candidate tags: hair = Light -> 0% Match -> score = 0
  // Expected match score = (1.0 * 0.50) + (1.0 * 0.10) + (0.0 * 0.30) + (1.0 * 0.10) = 0.70
  // Note: shouldExcludeByFilters is executed outside computeMatchScore, so it is just 0.70 here.
  const scoreFilterMismatch = computeMatchScore(
    faceA,
    faceB,
    { hair: "Dark" },
    { hair: "Light" }
  );
  assertAlmostEquals(scoreFilterMismatch, 0.70, 1e-6);
});
