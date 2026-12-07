// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'A boundary between modules has to be enforced. Putting each module in its own process is one way to do that, and it is the most expensive one to run. Today I would start with a modular monolith or a few processes, and hold the boundaries with architecture tests that run in CI.',
    'I would move a module into its own process when a concrete operational reason shows up: isolating its failures, scaling or deploying it on its own, or handling a load very different from the rest. Without that reason, distributing adds operational work and no extra decoupling.',
  ],
  context: [
    'I learned this on the operations platform I designed at Brandex. In its first version, one central service held almost everything and the gateway sent it almost every route. That version had stability, maintainability and performance problems, and it taught me what coupling costs.',
    'For the second version I designed an in-house SDK and runtime, so that the business engines would not know about each other. The runtime resolves each request, applies authorization and orchestrates execution. Architecture tests guard that boundary in CI; for example, they stop the runtime from importing domain classes.',
    'Then I took the boundary all the way to 15 independent processes. I did not want it to rest on a code convention alone. I was after real execution isolation, the option to deploy and scale each capability on its own, and an architecture ready to grow with more services and more people. I also wanted to validate the model in conditions close to those of a distributed system.',
    'The cost showed up in operations. We were three people with a single server. The 15 processes added complexity that logical decoupling did not need, and independent deployment and scaling stayed an option rather than a practice: the pipeline deploys all 15 images together, to the same server. What kept the engines apart was the SDK, the runtime and the architecture tests, and I would keep all of that as it was.',
  ],
  wrong: [
    'This rule assumes the boundary can be checked inside a single process. If the language or the tooling cannot express architecture tests, or nobody maintains them, a modular monolith drifts back toward the central service of the first version. Then a separate process is the boundary that is easiest to hold, and that was part of my reasoning when I split things up.',
    'It would also be wrong if the operational reason exists from day one. When you know from the start that a component will carry a very different load or follow its own release cycle, splitting it later costs more: the rest of the code has already assumed local calls, which share a transaction and never fail over the network.',
    'And it does not apply when what you need to learn is distributed behaviour. A single process will not show you what happens with a timeout between services or a message that arrives twice. If that is what needs validating, distribution is the experiment, and you accept its cost knowing what it is for.',
  ],
  evidence: [
    'The platform case study records both decisions with their context, options and cost: the SDK and runtime with the boundary enforced in CI, and the split into independent processes. For the second one I answer whether I would do it again, with the nuances I explain here, and the lessons in the case say what I would do today.',
    'The architecture tests run in the same CI that builds and tests the whole backend on every push and pull request. The number of deployable services is a repository count from 5 October 2026.',
    'This site follows the same rule at a smaller scale. It is a single frontend split into layers and features, and an ESLint rule stops, for example, one feature from importing another. The site has no CI yet, so today that rule is checked by running `npm run lint`. ADR-0007 records the decision and when to revisit it: if the site grows to the point of needing separate packages.',
  ],
} satisfies EssayProse
