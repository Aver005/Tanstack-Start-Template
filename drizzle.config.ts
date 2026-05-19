import { config } from 'dotenv'
import { defineConfig } from 'drizzle-kit'

config({ path: ['.env.local', '.env'] })

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl)
{
    throw new Error(
        'DATABASE_URL не задан. Запустите `bun run dev` чтобы заклеймить Neon-БД, либо задайте переменную вручную.',
    )
}

export default defineConfig({
    out: './drizzle',
    schema: './src/shared/db/schema/index.ts',
    dialect: 'postgresql',
    dbCredentials: { url: databaseUrl },
})
