// Gera lib/pages/seeds.generated.ts a partir dos .md de lib/pages/seeds/.
// Os textos vão embutidos no código porque a publicação não leva arquivos soltos.
// Rode depois de mudar algum .md:  node scripts/build-page-seeds.mjs
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
const dir = 'lib/pages/seeds';
const files = readdirSync(dir).filter(f => f.endsWith('.md')).sort();
const out = ['// Gerado por scripts/build-page-seeds.mjs — não edite à mão.', 'export const SEED_TEXT: Record<string, string> = {'];
for (const f of files) out.push(`  ${JSON.stringify(f.replace(/\.md$/, ''))}: ${JSON.stringify(readFileSync(join(dir, f), 'utf8'))},`);
out.push('};', '');
writeFileSync('lib/pages/seeds.generated.ts', out.join('\n'));
console.log(`${files.length} modelos → lib/pages/seeds.generated.ts`);
