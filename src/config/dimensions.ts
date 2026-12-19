/**
 * Real-world architectural dimensions. 1 world unit = 1 metre.
 * Every piece of geometry and every collider is derived from these numbers.
 */

export const STREET = {
  /** Road runs along X. Carriageway spans z ∈ [-ROAD_HALF, ROAD_HALF]. */
  ROAD_HALF_WIDTH: 5.0, // two 3.5 m lanes + 1.5 m parking/gutter strips
  LENGTH: 120,
  CURB_HEIGHT: 0.15,
  SIDEWALK_WIDTH: 5.0, // curb face → building line
  LANE_LINE_WIDTH: 0.12,
  CROSSWALK_STRIPE_WIDTH: 0.5,
  CROSSWALK_STRIPE_GAP: 0.5,
  CROSSWALK_DEPTH: 3.0,
  CROSSWALK_X: [-16, 16] as const,
  STREETLIGHT_SPACING: 16,
  STREETLIGHT_HEIGHT: 6.5,
  TREE_SPACING: 16,
} as const;

/** Distance from the street centre-line to each building's front facade. */
export const BUILDING_LINE_Z = STREET.ROAD_HALF_WIDTH + STREET.SIDEWALK_WIDTH; // 10 m

export const BUILDING = {
  WIDTH: 20, // along the street
  DEPTH: 16, // into the block
  WALL_THICKNESS: 0.25,
  FACADE_THICKNESS: 0.12,
  SLAB_THICKNESS: 0.3,
  GROUND_CEILING: 3.6, // floor finish → ceiling, ground floor
  UPPER_CEILING: 3.2, // floor finish → ceiling, upper floor
  PARAPET_HEIGHT: 1.0,
  DOOR_WIDTH: 2.0, // automatic bi-parting sliding door, 2 × 1.0 m leaves
  DOOR_HEIGHT: 2.3,
  DOOR_AUTO_OPEN_RADIUS: 2.4,
  RAILING_HEIGHT: 1.05, // building-code guard height
  // Atrium void in the upper slab (local building coordinates, metres).
  ATRIUM: { x0: -5, x1: 3, z0: -6.4, z1: -1.4 },
  // Straight-run stair along the +x side wall.
  STAIR: {
    X0: 7.45,
    X1: 9.75, // inner face of the side wall
    START_Z: -3.9, // first riser, ground floor
    TARGET_RISER: 0.17,
    TREAD: 0.28,
  },
} as const;

/** Upper floor finished level = ground ceiling + slab. */
export const UPPER_FLOOR_Y = BUILDING.GROUND_CEILING + BUILDING.SLAB_THICKNESS; // 3.9 m
export const ROOF_Y = UPPER_FLOOR_Y + BUILDING.UPPER_CEILING; // 7.1 m (underside of roof slab)

/** Stair is solved so every riser is identical and as close to 0.17 m as possible. */
export const STAIR_RISER_COUNT = Math.round(UPPER_FLOOR_Y / BUILDING.STAIR.TARGET_RISER); // 23
export const STAIR_RISER = UPPER_FLOOR_Y / STAIR_RISER_COUNT; // 0.1696 m
export const STAIR_TREAD_COUNT = STAIR_RISER_COUNT - 1; // the last riser lands on the slab
export const STAIR_RUN = STAIR_TREAD_COUNT * BUILDING.STAIR.TREAD; // 6.16 m
export const STAIR_END_Z = BUILDING.STAIR.START_Z - STAIR_RUN; // -10.06 m

export const AVATAR = {
  HEIGHT: 1.75,
  RADIUS: 0.35,
  EYE_HEIGHT: 1.68,
  WALK_SPEED: 1.4,
  SPRINT_SPEED: 3.2,
  ACCELERATION: 7.5, // 1/s exponential approach to target velocity
  DECELERATION: 9.0,
  AIR_CONTROL: 0.15,
  GRAVITY: -9.81,
  STEP_HEIGHT: 0.22, // auto-step (curbs are 0.15 m)
  STEP_MIN_WIDTH: 0.12,
  MAX_SLOPE_DEG: 40, // stairs ramp = atan(0.1696/0.28) ≈ 31.2°
  STRIDE_LENGTH_WALK: 0.72,
  STRIDE_LENGTH_SPRINT: 1.1,
  PITCH_LIMIT_DEG: 80,
} as const;

export const PHYSICS = {
  FIXED_DT: 1 / 60,
  MAX_SUBSTEPS: 5,
} as const;
