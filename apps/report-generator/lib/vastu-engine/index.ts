import seedMethodology from './seed/methodology_v1.json';
import seedKnowledgeBase from './seed/knowledge_base_v1.json';
import seedRulesV2 from './seed/rules_v2_seed.json';
import { parseMethodology } from './methodology.schema';
import { parseKnowledgeBase, type KnowledgeBase } from './knowledge-base.schema';
import { parseRulesConfigV2, type RulesConfigV2 } from './rules-v2.schema';
import { getDefaultRoomZoneCorpus, mergePlacementRules } from './room-zone-corpus';
import type { MethodologyConfig } from './types';

let cachedMethodology: MethodologyConfig | null = null;
let cachedKnowledgeBase: KnowledgeBase | null = null;
let cachedRulesConfigV2: RulesConfigV2 | null = null;

export function getDefaultMethodology(): MethodologyConfig {
  if (!cachedMethodology) {
    cachedMethodology = parseMethodology(seedMethodology);
  }
  return cachedMethodology;
}

export function getDefaultKnowledgeBase(): KnowledgeBase {
  if (!cachedKnowledgeBase) {
    const seed = parseKnowledgeBase(seedKnowledgeBase);
    // Consultant-authored seed rules win; the manual covers every other room type x zone.
    cachedKnowledgeBase = {
      ...seed,
      placementRules: mergePlacementRules(getDefaultRoomZoneCorpus(), seed.placementRules),
    };
  }
  return cachedKnowledgeBase;
}

export function getDefaultRulesConfigV2(): RulesConfigV2 {
  if (!cachedRulesConfigV2) {
    cachedRulesConfigV2 = parseRulesConfigV2(seedRulesV2);
  }
  return cachedRulesConfigV2;
}

export * from './types';
export * from './bearing';
export * from './geometry';
export * from './zones';
export * from './padas';
export * from './rooms';
export * from './analysis';
export * from './chakra-model';
export * from './chakra-art';
export * from './methodology.schema';
export * from './knowledge-base.schema';
export * from './csv-tools';
export * from './room-placement';
export * from './zone-remedies';
export * from './review.types';
export * from './standard-remedies';
export * from './report-v2.types';
export * from './thresholds';
export * from './padas-devtas';
export * from './item-mapping';
export * from './rules-engine';
export * from './report-v2';
export * from './rules-v2.schema';
export * from './csv-rules-v2';
export * from './room-zone-corpus';

