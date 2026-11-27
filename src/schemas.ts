import type { CollectionSchema } from 'deepspace/schema'
import { usersSchema } from './schemas/users-schema'
import { settingsSchema } from './schemas/admin-schema'
import { retroSchemas } from './schemas/retro-schema'

export const schemas: CollectionSchema[] = [
  usersSchema,
  settingsSchema,
  ...retroSchemas,
]
