import { Vector3, Quaternion } from 'three';

// Compass names for model directions, from the project's site north (Site & Sun).
// Model +y is north and +x east unless the site rotates north; site.north is that rotation in degrees.
const NAMES = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];

// is there a north to go by? (a site location, or a north rotation, has been set)
export const hasNorth = (settings) => !!(settings?.site && (settings.site.lat != null || settings.site.north));

// compass name of a horizontal model direction (x, y), e.g. the side a camera looks from
export function compassOf(settings, x, y) {
  if (!hasNorth(settings) || Math.hypot(x, y) < 1e-9) return null;
  const az = ((Math.atan2(x, y) * 180) / Math.PI + (settings.site.north || 0) + 720) % 360;
  return NAMES[Math.round(az / 45) % 8];
}

// the standard views that look at a side of the model, and where their camera sits
export const SIDE_VIEWS = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] };
export const sideName = (settings, view) => (SIDE_VIEWS[view] ? compassOf(settings, ...SIDE_VIEWS[view]) : null);

// an elevation caption for a camera pose, when it looks level at one side: "SOUTH ELEVATION"
export function elevationCaption(settings, pose) {
  if (!pose?.q) return null;
  const f = new Vector3(0, 0, -1).applyQuaternion(new Quaternion().fromArray(pose.q));
  if (Math.abs(f.z) > 0.26) return null; // looking up or down more than ~15°: not an elevation
  const name = compassOf(settings, -f.x, -f.y); return name ? `${name} elevation` : null;
}
