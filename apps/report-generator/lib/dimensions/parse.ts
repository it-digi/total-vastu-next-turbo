/**
 * Dimension string parser (TP §6.3, §8).
 * Parses architectural dimension annotations into decimal feet.
 * Examples:
 *   "37'-6\"" -> 37.5
 *   "13'-5\"X15'-0\"" -> [13.4167, 15]
 *   "17'" -> 17
 */

export function parseSingleDimensionFeet(str: string): number | null {
  const trimmed = str.trim();
  if (!trimmed) return null;

  // Case 1: feet and inches with ' or ft: 13'-5", 13' 5", 13'6", 13ft 5in, 13'-5 1/2"
  const ftInMatch = trimmed.match(
    /^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*-?\s*(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?)\s*(?:"|in|inch|inches)?$/i
  );
  if (ftInMatch) {
    const feet = parseFloat(ftInMatch[1]);
    let inches = 0;
    const inPart = ftInMatch[2].trim();
    if (inPart.includes('/')) {
      const parts = inPart.split(/\s+/);
      if (parts.length === 2) {
        const whole = parseFloat(parts[0]);
        const [num, den] = parts[1].split('/').map(Number);
        inches = whole + num / den;
      } else {
        const [num, den] = inPart.split('/').map(Number);
        inches = num / den;
      }
    } else {
      inches = parseFloat(inPart);
    }
    return feet + inches / 12;
  }

  // Case 2: hyphenated feet-inches without quote: e.g. 13-5" or 13-5
  const hyphenMatch = trimmed.match(
    /^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?$/i
  );
  if (hyphenMatch) {
    const feet = parseFloat(hyphenMatch[1]);
    const inches = parseFloat(hyphenMatch[2]);
    return feet + inches / 12;
  }

  // Case 3: feet only: 17', 17ft, 17 feet
  const ftOnlyMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)$/i);
  if (ftOnlyMatch) {
    return parseFloat(ftOnlyMatch[1]);
  }

  // Case 4: inches only: 6", 6in, 6 inch
  const inOnlyMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)$/i);
  if (inOnlyMatch) {
    return parseFloat(inOnlyMatch[1]) / 12;
  }

  // Case 5: plain number: 37.5
  const plainNum = parseFloat(trimmed);
  if (!isNaN(plainNum)) {
    return plainNum;
  }

  return null;
}

/**
 * Parses a single or compound dimension string (e.g. "13'-5\"X15'-0\"").
 * Returns a number for single dimensions, or [width, length] for compound dimensions.
 */
export function parseDimensionString(input: string): number | [number, number] | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(/\s*(?:[xX*]|\bby\b)\s*/);
  if (parts.length === 2) {
    const d1 = parseSingleDimensionFeet(parts[0]);
    const d2 = parseSingleDimensionFeet(parts[1]);
    if (d1 !== null && d2 !== null) {
      return [d1, d2];
    }
  }

  return parseSingleDimensionFeet(trimmed);
}
