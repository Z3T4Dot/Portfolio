// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'If no test applies the migrations to a clean database, production is the first environment that does. A test suite can pass in full without running a single line of SQL. Tests that never touch the database cannot fail because of a broken migration, however good they are.',
    'That is why I only consider a deployment validated when the system comes up from scratch in CI, with an empty database, every migration applied in order and the real startup process.',
  ],
  context: [
    'I learned this from a deploy of the operations platform I designed at Brandex. The deploy stopped coming up. The 352 tests passed because none of them touched real SQL, and two migrations did not apply to an empty database. It did not affect users.',
    'On that platform, each service has its own logical database and runs its own migrations. I diagnosed the failure and added a CI gate that applies every migration to a clean Postgres. I also added another one that checks that every service is in the CI matrix and in the Compose files.',
    'Those gates now sit with the rest of the deployment gates. The pipeline applies the migrations to an empty PostgreSQL 16, runs the full suite, builds the images, deploys and waits until every service is healthy. If the system cannot come up from scratch in CI, I do not consider the deployment validated. The gate adds time to every deployment, and I have not measured how much.',
  ],
  wrong: [
    'A clean database tests the chain of migrations from zero. It does not test a migration against data that already exists. Adding a required column to a table that already has rows, or creating a unique index where there are duplicates, passes the gate and fails in production. Those changes need a rehearsal on data shaped like the real thing, and the rule as I wrote it would give confidence it has not earned.',
    'Nor is it enough when the history gets squashed. If old migrations are replaced by a baseline, CI walks a path that production never took, and production keeps its own. The gate passes on a schema that production reached by another route.',
    'And on a prototype with a disposable database, rebuilt from scratch on every deploy, the gate repeats what the deploy already does. There every deploy already is the test from scratch, and a separate gate only adds time.',
  ],
  evidence: [
    'The platform case study tells the story of the incident in its implementation section, together with the pipeline gates, and comes back to it in the lessons. The platform has 120 migrations across all its services, according to a repository count from 5 October 2026.',
  ],
} satisfies EssayProse
