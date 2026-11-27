/** Retro collections. Privacy is enforced by these permissions, not by the UI. */
import type { CollectionSchema } from 'deepspace/schema'

const participantsOnly = {
  member: { read: 'collaborator', create: false, update: false, delete: false },
  admin: { read: true, create: true, update: true, delete: true },
} as const

/** Visible to the facilitator and participants; created and changed only through server actions. */
export const boardsSchema: CollectionSchema = {
  name: 'boards',
  columns: [
    { name: 'title', storage: 'text', interpretation: 'plain', required: true },
    {
      name: 'phase',
      storage: 'text',
      interpretation: { kind: 'select', options: ['write', 'vote', 'discuss'] },
      default: 'write',
    },
    { name: 'facilitatorId', storage: 'text', interpretation: 'plain', userBound: true, immutable: true },
    { name: 'participants', storage: 'text', interpretation: { kind: 'json' } },
    { name: 'votesPerPerson', storage: 'number', interpretation: 'plain', default: 3 },
    { name: 'summary', storage: 'text', interpretation: { kind: 'json' } },
    { name: 'synthCount', storage: 'number', interpretation: 'plain', default: 0 },
    { name: 'lastSynthAt', storage: 'number', interpretation: 'plain', default: 0 },
    { name: 'sprint', storage: 'text', interpretation: { kind: 'json' } },
    { name: 'recap', storage: 'text', interpretation: { kind: 'json' } },
  ],
  ownerField: 'facilitatorId',
  collaboratorsField: 'participants',
  permissions: {
    member: { read: 'collaborator', create: false, update: false, delete: false },
    admin: { read: true, create: true, update: true, delete: true },
  },
}

/** Visible to the author and `viewers`; `viewers` stays empty until the reveal. */
export const cardsSchema: CollectionSchema = {
  name: 'cards',
  columns: [
    { name: 'boardId', storage: 'text', interpretation: 'plain', required: true, immutable: true },
    {
      name: 'column',
      storage: 'text',
      interpretation: { kind: 'select', options: ['well', 'improve', 'try'] },
      required: true,
    },
    { name: 'text', storage: 'text', interpretation: 'plain', required: true },
    {
      name: 'status',
      storage: 'text',
      interpretation: { kind: 'select', options: ['hidden', 'revealed'] },
      default: 'hidden',
    },
    { name: 'viewers', storage: 'text', interpretation: { kind: 'json' } },
  ],
  collaboratorsField: 'viewers',
  permissions: {
    member: { read: 'collaborator', create: true, update: 'own', delete: 'own' },
    admin: { read: true, create: true, update: true, delete: true },
  },
}

/** Private to the voter; only the castVote action can create one. */
export const votesSchema: CollectionSchema = {
  name: 'votes',
  columns: [
    { name: 'boardId', storage: 'text', interpretation: 'plain', required: true, immutable: true },
    { name: 'cardId', storage: 'text', interpretation: 'plain', required: true, immutable: true },
    { name: 'voterId', storage: 'text', interpretation: 'plain', userBound: true, immutable: true },
  ],
  uniqueOn: ['cardId', 'voterId'],
  ownerField: 'voterId',
  permissions: {
    member: { read: 'own', create: false, update: false, delete: false },
    admin: { read: true, create: true, update: true, delete: true },
  },
}

/** Public vote totals per card, written only by actions (keeps votes anonymous). */
export const talliesSchema: CollectionSchema = {
  name: 'tallies',
  columns: [
    { name: 'boardId', storage: 'text', interpretation: 'plain', required: true },
    { name: 'cardId', storage: 'text', interpretation: 'plain', required: true },
    { name: 'count', storage: 'number', interpretation: 'plain', default: 0 },
    { name: 'viewers', storage: 'text', interpretation: { kind: 'json' } },
  ],
  collaboratorsField: 'viewers',
  permissions: participantsOnly,
}

/** Team checklist; AI suggestions arrive as 'suggested' until someone accepts them. */
export const actionItemsSchema: CollectionSchema = {
  name: 'actionItems',
  columns: [
    { name: 'boardId', storage: 'text', interpretation: 'plain', required: true, immutable: true },
    { name: 'text', storage: 'text', interpretation: 'plain', required: true },
    { name: 'why', storage: 'text', interpretation: 'plain' },
    {
      name: 'status',
      storage: 'text',
      interpretation: { kind: 'select', options: ['suggested', 'accepted', 'done'] },
      default: 'accepted',
    },
    { name: 'source', storage: 'text', interpretation: { kind: 'select', options: ['ai', 'human'] }, default: 'human' },
    { name: 'viewers', storage: 'text', interpretation: { kind: 'json' } },
  ],
  collaboratorsField: 'viewers',
  permissions: {
    member: { read: 'collaborator', create: false, update: 'collaborator', delete: 'collaborator' },
    admin: { read: true, create: true, update: true, delete: true },
  },
}

export const retroSchemas: CollectionSchema[] = [
  boardsSchema,
  cardsSchema,
  votesSchema,
  talliesSchema,
  actionItemsSchema,
]
