import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chakraArtBody, chakraArtSvg } from '../chakra-art';

describe('chakra artwork', () => {
  const body = chakraArtBody(readFileSync(resolve(__dirname, '../../../public/chakra.svg'), 'utf8'));

  it('strips the root element, backdrop and frame', () => {
    expect(body).not.toMatch(/<svg|<\/svg>|<rect|class="C1"/);
    expect(body).toContain('<path');
  });

  it('puts North up when the top of the plan faces North', () => {
    expect(chakraArtSvg(body, { x: 10, y: 20 }, 385, 0)).toContain('translate(10 20) rotate(180) scale(0.001)');
  });
});
