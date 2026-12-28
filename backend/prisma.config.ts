import 'dotenv/config'
import { definePrismaConfig } from 'prisma/config'
import {
  defineConfig as ormConfig,
  postgres18,
  postgresDriver,
} from '@prisma/orm-postgres/config'

// `prisma contract emit` turns prisma/contract.prisma into src/prisma/contract.json
// (loaded by the runtime client) and contract.d.ts.
export default definePrismaConfig({
  orm: ormConfig({
    contract: {
      path: 'prisma/contract.prisma',
      requiredCapabilities: [...postgres18, ...postgresDriver],
    },
    output: 'src/prisma',
    migrations: { dir: 'prisma/migrations' },
    db: { connection: process.env['DATABASE_URL']! },
  }),
})
