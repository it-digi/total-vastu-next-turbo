import { NextRequest, NextResponse } from 'next/server';
import { isGenerator } from '../../../lib/auth/user';

const SYSTEM_PROMPT = `
You are a master Vedic Vastu Shastra Consultant and Architectural Harmonisation Expert.
Your purpose is to formulate precise, non-demolition, classical Vastu corrective protocols (Pancha Tattva 5-element balancing, elemental floor tapes, metallic strips, energy pyramid placement, space energizers, and color therapy) for a residential or commercial floor plan.

You will receive:
1. Facing direction & North compass bearing
2. Entrance Pada & total area
3. Room placement defects (e.g. Toilet in North-East, Kitchen in South-West)
4. Elemental zone imbalances (Deficit or Excess zones)

Return ONLY a valid JSON object matching this schema:
{
  "remedies": {
    "<finding_key>": {
      "shortText": "Brief 1-sentence non-invasive remedy summary (max 15 words)",
      "detailText": "Detailed step-by-step application instructions (materials, placement, orientation, colors) without structural demolition",
      "consultantNotes": "Professional practitioner remark on energy impact and occupant benefit"
    }
  },
  "executiveSummary": "A concise, professional 2-paragraph overall energetic audit summary highlighting key architectural strengths, priority corrective actions, and expected post-remedy harmony."
}

RULES:
- Always emphasize non-invasive, zero-demolition remedies (metal wires: copper for South/SE, brass for South/SW, silver/aluminum for North/NW; elemental color tapes: blue for North, green for East, red for SE, yellow for SW, white for West).
- Address the elemental conflict directly (e.g., Fire in Water zone, Earth in Air zone).
- Be authoritative, compassionate, and precise in tone.
`;

function sanitizeJsonString(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }
  return cleaned;
}

export async function POST(req: NextRequest) {
  if (!(await isGenerator())) return NextResponse.json({ error: 'Report generator access required' }, { status: 403 });

  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED === 'true';
  if (!aiEnabled) {
    return NextResponse.json(
      { enabled: false, message: 'AI assistance is disabled in configuration.' },
      { status: 200 }
    );
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GROQ_API_KEY is not configured in environment variables.' },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const { facingDirection, upBearing, entryPada, defects, zoneAnomalies } = body;

    const model = process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b';

    const userPrompt = `
Property Orientation: Facing ${facingDirection || 'Unknown'}, Top Bearing ${upBearing ?? 0}° True North.
Main Entrance Pada: ${entryPada || 'Unmarked'}.

Defective Room Placements:
${JSON.stringify(defects || [], null, 2)}

Zone Elemental Imbalances:
${JSON.stringify(zoneAnomalies || [], null, 2)}

Formulate classical non-demolition Vastu remedies for each finding key and provide a comprehensive executive summary.
`;

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 3000,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq API error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Groq returned empty remedy content.');
    }

    const parsed = JSON.parse(sanitizeJsonString(content));
    return NextResponse.json({
      enabled: true,
      remedies: parsed.remedies || {},
      executiveSummary: parsed.executiveSummary || '',
    });
  } catch (error: any) {
    console.error('Groq Remedy Generation failed:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
