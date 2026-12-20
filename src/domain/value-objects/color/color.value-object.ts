import { ValueObject } from '../value-object.js';
import { InvalidColorException } from './invalid-color.exception.js';

type RgbChannels = readonly [number, number, number];

/** Color: hex, rgb, hsl or named colors; trimmed and lowercased before validation. Ported from nestjs-kit. */
export class ColorValueObject extends ValueObject<string> {
  private static readonly HEX_PATTERN = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
  private static readonly RGB_PATTERN = /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/;
  private static readonly HSL_PATTERN = /^hsl\(\s*\d+\s*,\s*\d+%\s*,\s*\d+%\s*\)$/;
  private static readonly RGB_CAPTURE_PATTERN = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/;
  private static readonly HSL_CAPTURE_PATTERN = /^hsl\(\s*(\d+)\s*,\s*(\d+)%\s*,\s*(\d+)%\s*\)$/;
  private static readonly NAMED_COLORS: readonly string[] = [
    'red',
    'green',
    'blue',
    'yellow',
    'orange',
    'purple',
    'pink',
    'black',
    'white',
    'gray',
    'grey',
    'brown',
    'cyan',
    'magenta',
  ];

  constructor(value: string) {
    // Nullish input coerces to '' so validation fails with the empty-color error instead of a TypeError.
    super((value ?? '').trim().toLowerCase());
  }

  get value(): string {
    return this._value;
  }

  protected validate(): void {
    if (!this._value) throw new InvalidColorException('Color cannot be empty');

    const isKnownFormat =
      ColorValueObject.HEX_PATTERN.test(this._value) ||
      ColorValueObject.RGB_PATTERN.test(this._value) ||
      ColorValueObject.HSL_PATTERN.test(this._value) ||
      ColorValueObject.NAMED_COLORS.includes(this._value);

    if (!isKnownFormat) {
      throw new InvalidColorException(
        'Invalid color format. Supported formats: hex (#fff, #ffffff), rgb(r,g,b), hsl(h,s%,l%), or named colors',
      );
    }
  }

  isHex(): boolean {
    return ColorValueObject.HEX_PATTERN.test(this._value);
  }

  isRgb(): boolean {
    return ColorValueObject.RGB_PATTERN.test(this._value);
  }

  isHsl(): boolean {
    return ColorValueObject.HSL_PATTERN.test(this._value);
  }

  /** The value as hex; named colors pass through unchanged. */
  toHex(): string {
    if (this.isHex() || ColorValueObject.NAMED_COLORS.includes(this._value)) return this._value;

    const [r, g, b] = this.toRgbChannels();
    return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
  }

  /** The value as rgb(r, g, b); named colors pass through unchanged. */
  toRgb(): string {
    if (this.isRgb() || ColorValueObject.NAMED_COLORS.includes(this._value)) return this._value;

    const [r, g, b] = this.toRgbChannels();
    return `rgb(${r}, ${g}, ${b})`;
  }

  /** The value as hsl(H, S%, L%) with integer components; named colors pass through unchanged. */
  toHsl(): string {
    if (this.isHsl() || ColorValueObject.NAMED_COLORS.includes(this._value)) return this._value;

    return ColorValueObject.formatHsl(this.toRgbChannels());
  }

  toPrimitives(): string {
    return this._value;
  }

  /** RGB channels of the value, converting from hsl when needed. Throws only for rejected values. */
  private toRgbChannels(): RgbChannels {
    if (this.isHex()) return ColorValueObject.parseHexChannels(this._value);
    if (this.isRgb()) return ColorValueObject.parseRgbChannels(this._value);
    if (this.isHsl()) return ColorValueObject.parseHslChannels(this._value);

    // Unreachable: named colors are handled by the converters before this point.
    throw new InvalidColorException('Color cannot be converted');
  }

  /**
   * Parses a hex color into RGB channels, expanding 3-digit hex (#abc → #aabbcc) first.
   * nestjs-kit's upstream hexToRgb did not expand 3-digit input and produced NaN channels.
   */
  private static parseHexChannels(hex: string): RgbChannels {
    let body = hex.slice(1);
    if (body.length === 3) body = [...body].map((char) => char + char).join('');

    return [
      Number.parseInt(body.slice(0, 2), 16),
      Number.parseInt(body.slice(2, 4), 16),
      Number.parseInt(body.slice(4, 6), 16),
    ];
  }

  private static parseRgbChannels(rgb: string): RgbChannels {
    const match = ColorValueObject.RGB_CAPTURE_PATTERN.exec(rgb);
    if (!match) throw new InvalidColorException('Invalid color format');

    return [Number(match[1]), Number(match[2]), Number(match[3])];
  }

  /** Standard HSL → RGB conversion. */
  private static parseHslChannels(hsl: string): RgbChannels {
    const match = ColorValueObject.HSL_CAPTURE_PATTERN.exec(hsl);
    if (!match) throw new InvalidColorException('Invalid color format');

    const h = Number(match[1]) / 360;
    const s = Number(match[2]) / 100;
    const l = Number(match[3]) / 100;

    if (s === 0) {
      const gray = Math.round(l * 255);
      return [gray, gray, gray];
    }

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hueToChannel = (t: number): number => {
      let hue = t;
      if (hue < 0) hue += 1;
      if (hue > 1) hue -= 1;
      if (hue < 1 / 6) return p + (q - p) * 6 * hue;
      if (hue < 1 / 2) return q;
      if (hue < 2 / 3) return p + (q - p) * (2 / 3 - hue) * 6;
      return p;
    };

    return [
      Math.round(hueToChannel(h + 1 / 3) * 255),
      Math.round(hueToChannel(h) * 255),
      Math.round(hueToChannel(h - 1 / 3) * 255),
    ];
  }

  /** Standard RGB → HSL conversion, rounded to integer h (0–360), s and l (0–100). */
  private static formatHsl([r, g, b]: RgbChannels): string {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h *= 60;
    }

    return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  }
}