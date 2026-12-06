/** Registry of all procedural 3D models baked into StarCraft 1 spritesheets. */
import {
  BARRACKS_MODEL,
  EXTRACTOR_MODEL,
  FACTORY_MODEL,
  HQ_MODEL,
  TOWER_MODEL,
  TOWER_TURRET_MODEL,
} from './buildings';
import { CORE_MODEL, FLAG_MODEL, ORE_MODEL, STRIKE_MODEL } from './props';
import { RUNNER_MODEL, SPITTER_MODEL } from './swarm';
import { TROOPER_MODEL } from './trooper';
import type { SpriteModelSpec } from './types';
import { WALKER_MODEL } from './walker';
import { WORKER_MODEL } from './worker';

export const ALL_MODELS: readonly SpriteModelSpec[] = [
  TROOPER_MODEL,
  WALKER_MODEL,
  WORKER_MODEL,
  RUNNER_MODEL,
  SPITTER_MODEL,
  HQ_MODEL,
  BARRACKS_MODEL,
  FACTORY_MODEL,
  TOWER_MODEL,
  TOWER_TURRET_MODEL,
  EXTRACTOR_MODEL,
  ORE_MODEL,
  CORE_MODEL,
  FLAG_MODEL,
  STRIKE_MODEL,
];
