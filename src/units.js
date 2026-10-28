// Length units. Internal unit is the inch (like SketchUp).
export const UNIT_FORMATS = {
  arch: { label: 'Architectural (ft′ in″)' },
  ftdec: { label: 'Decimal feet' },
  inch: { label: 'Inches' },
  mm: { label: 'Millimeters' },
  cm: { label: 'Centimeters' },
  m: { label: 'Meters' },
};

export const units = { format: 'arch', precision: 16 }; // precision: 1/16" for arch

function gcd(a, b) { return b ? gcd(b, a % b) : a; }

export function formatLength(inches, fmt = units.format) {
  if (!isFinite(inches)) return '';
  const neg = inches < 0; let v = Math.abs(inches);
  let s;
  switch (fmt) {
    case 'arch': {
      const den = units.precision;
      let total = Math.round(v * den); // in 1/den inch
      let ft = Math.floor(total / (12 * den));
      let rem = total - ft * 12 * den;
      let inch = Math.floor(rem / den);
      let frac = rem - inch * den;
      let fs = '';
      if (frac) { const g = gcd(frac, den); fs = ` ${frac / g}/${den / g}`; }
      if (ft) s = `${ft}′ ${inch}${fs}″`;
      else s = inch || !fs ? `${inch}${fs}″` : `${fs.trim()}″`;
      break;
    }
    case 'ftdec': s = (v / 12).toFixed(2) + '′'; break;
    case 'inch': s = trimNum(v, 3) + '″'; break;
    case 'mm': s = trimNum(v * 25.4, 1) + ' mm'; break;
    case 'cm': s = trimNum(v * 2.54, 2) + ' cm'; break;
    case 'm': s = trimNum(v * 0.0254, 3) + ' m'; break;
  }
  return (neg ? '-' : '') + s;
}

export function formatArea(sqin, fmt = units.format) {
  if (fmt === 'arch' || fmt === 'ftdec') return trimNum(sqin / 144, 2) + ' ft²';
  if (fmt === 'inch') return trimNum(sqin, 2) + ' in²';
  if (fmt === 'mm') return trimNum(sqin * 645.16, 0) + ' mm²';
  if (fmt === 'cm') return trimNum(sqin * 6.4516, 1) + ' cm²';
  return trimNum(sqin * 0.00064516, 3) + ' m²';
}

function trimNum(v, d) { return (+v.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d }); }

// Parse a typed length. Accepts 10'  10'6  10' 6"  6"  6 1/2"  3/4  2.5m  300mm  12cm  1.5
// A bare number uses the current display unit (feet-inch formats treat bare numbers as inches).
export function parseLength(str, fmt = units.format) {
  if (str == null) return null;
  let s = String(str).trim().toLowerCase().replace(/′/g, "'").replace(/″/g, '"').replace(/''/g, '"');
  if (!s) return null;
  let neg = false;
  if (s[0] === '-') { neg = true; s = s.slice(1).trim(); }
  const num = (t) => {
    t = t.trim(); if (!t) return 0;
    // mixed fraction "6 1/2" or "1/2" or decimal
    let m = t.match(/^(\d+(?:\.\d+)?)\s+(\d+)\/(\d+)$/);
    if (m) return +m[1] + (+m[2]) / (+m[3]);
    m = t.match(/^(\d+)\/(\d+)$/);
    if (m) return (+m[1]) / (+m[2]);
    m = t.match(/^\d*\.?\d+$/);
    if (m) return parseFloat(t);
    return NaN;
  };
  let v;
  let m = s.match(/^(.*?)\s*(mm|cm|m|km|in|ft)$/);
  if (m && !/['"]/.test(s)) {
    const n = num(m[1]);
    v = { mm: n / 25.4, cm: n / 2.54, m: n / 0.0254, km: n / 0.0000254, in: n, ft: n * 12 }[m[2]];
  } else if (s.includes("'")) {
    const [a, b] = s.split("'");
    const ft = num(a);
    const inch = num((b || '').replace(/["\-]/g, ' ').trim());
    v = ft * 12 + inch;
  } else if (s.endsWith('"')) {
    v = num(s.slice(0, -1));
  } else {
    const n = num(s);
    v = { arch: n, ftdec: n * 12, inch: n, mm: n / 25.4, cm: n / 2.54, m: n / 0.0254 }[fmt];
  }
  if (v == null || !isFinite(v)) return null;
  return neg ? -v : v;
}
