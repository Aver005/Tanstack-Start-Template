import { drizzle } from 'drizzle-orm/node-postgres'

import * as enums from './schema/_enums.ts'
import * as oidcProviders from './schema/oidc-providers.ts'
import * as sessions from './schema/sessions.ts'
import * as users from './schema/users.ts'

const schema =
{
    ...enums,
    ...users,
    ...sessions,
    ...oidcProviders,
}

export const db = drizzle(process.env.DATABASE_URL!, { schema })
