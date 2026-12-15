type Movement = 'ground' | 'climb' | 'fly' | 'swim'

// Capabilities only. Habitat selection and population budgets belong to placement.
export const species = {
  deer: ['ground'],
  rabbit: ['ground'],
  fox: ['ground'],
  squirrel: ['ground','climb'],
  robin: ['ground','fly'],
  gull: ['ground','fly'],
  duck: ['ground','swim','fly'],
  trout: ['swim'],
  butterfly: ['fly'],
  dragonfly: ['fly'],
  firefly: ['fly'],
} as const satisfies Record<string, readonly Movement[]>

export type Species = keyof typeof species
