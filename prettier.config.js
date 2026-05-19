//  @ts-check

/**
 * @type {import('prettier').Config}
 *
 * Замечание про Allman style: Prettier намеренно не поддерживает
 * Allman / GNU brace style — это архитектурное решение авторов, опция
 * `bracketStyle` отсутствует и не планируется (см. prettier/prettier#3847).
 * Если когда-нибудь захочется Allman — нужно либо перейти на Biome
 * (поддерживает несколько стилей), либо отказаться от Prettier в пользу
 * только ESLint с правилом `@stylistic/brace-style: ['error', 'allman']`.
 */
const config =
{
    semi: false,
    singleQuote: true,
    trailingComma: 'all',
    tabWidth: 4,
    useTabs: false,
    endOfLine: 'lf',
}

export default config
