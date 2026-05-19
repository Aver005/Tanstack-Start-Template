import { postgres } from 'vite-plugin-neon-new'

// На свежем чекауте плагин клеймит claimable Neon-БД и записывает DATABASE_URL в .env.
// Схема накатывается отдельно: `bun run db:migrate`, затем `bun run db:seed`.
export default postgres({
    referrer: 'create-tanstack',
    dotEnvKey: 'DATABASE_URL',
})
