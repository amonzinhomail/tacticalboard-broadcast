// Shared coordinate geometry between the 1920x1080 logical broadcast frame
// and the inner pitch grass markings. Players and drawings live in normalized
// stage coordinates (0..1) so they can move freely anywhere — including corners,
// touchlines, goal areas, and outside the pitch lines.

export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

export const PITCH_RECT = {
  x: 112,
  y: 66,
  w: 1696,
  h: 948,
};

// Convert pitch-relative coordinates (0..1 inside the white lines)
// into normalized stage coordinates (0..1 over the 1920x1080 canvas).
export function pitchToStage(px, py) {
  return {
    x: (PITCH_RECT.x + px * PITCH_RECT.w) / STAGE_WIDTH,
    y: (PITCH_RECT.y + py * PITCH_RECT.h) / STAGE_HEIGHT,
  };
}

// Clamp normalized stage coordinate allowing generous out-of-bounds area
// while keeping tokens visible inside the 16:9 frame.
export function clampStage(x, y, marginX = 0.02, marginY = 0.03) {
  return {
    x: Math.max(marginX, Math.min(1 - marginX, x)),
    y: Math.max(marginY, Math.min(1 - marginY, y)),
  };
}
