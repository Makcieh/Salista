import { readdir, readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare';
import { unstable_splitSqlQuery } from 'wrangler';

const show = {
  name: 'Sample TV',
  _embedded: { episodes: [
    { id: 10, season: 1, number: 1, name: 'Pilot' },
    { id: 11, season: 1, number: 2, name: 'Recap' },
  ] },
};
export async function createTestWorker() {
  const bundle = await build({
    entryPoints: ['worker/index.ts'], bundle: true, format: 'esm', write: false,
  });
  const script = bundle.outputFiles[0].text;
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: '2025-05-01',
    d1Databases: ['DB', 'UPGRADE'], cf: false,
    outboundService(request) {
      if (request.url.endsWith('/shows/3?embed=episodes')) return new Response(null, {status: 404});
      if (request.url.endsWith('/shows/4?embed=episodes')) {
        return Response.json({ ...show, _embedded: { episodes: [
          ...show._embedded.episodes, {id: 12, season: 2, number: 1, name: 'Return'},
        ] } });
      }
      return request.url === 'https://api.tvmaze.com/shows/1?embed=episodes'
        ? Response.json(show) : new Response(null, { status: 503 });
    },
  }));
  try {
    await migrate(await worker.getD1Database('DB'));
    return {worker, script};
  } catch (error) {
    await worker.dispose();
    throw error;
  }
}

export async function migrate(db, stage = 'all') {
  for (const file of (await readdir('migrations')).filter(f => f.endsWith('.sql')).sort()) {
    if (stage === 'original' && file >= '0004') continue;
    if (stage === 'upgrade' && file < '0004') continue;
    const sql = await readFile('migrations/' + file, 'utf8');
    await db.batch(unstable_splitSqlQuery(sql).map(statement => db.prepare(statement)));
  }
}
