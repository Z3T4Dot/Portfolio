// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'An in-house component that has never run end to end is not tested, even if its unit tests pass. Before anything of value depends on it, I run it in full, along the happy path and through failures, and I do not build on top until the problems that show up are closed.',
    'In practice that means a spike that works as a gate: it ends with a results table and a decision. If the component does not pass, the work that was going to rest on it waits.',
  ],
  context: [
    'I learned this with the workflow engine of the operations platform I designed at Brandex. The engine lives inside the runtime. The first business flow meant to run on it was benefit redemption in the internal portal: reserve stock, freeze balance, wait for an administrator to decide, then capture or release.',
    'Before building that flow, a mandatory spike showed that the engine had never run end to end. It found three bugs: a failed step ended up marked as completed, the event listener never started, and there were duplicate events. It also found five design gaps.',
    'One of the gaps was in authorization: workflow steps did not go through the same check as a call from the frontend, so a workflow could bypass permissions. Another was in correlation: when the event that resumes an execution arrives, it has to wake up only the execution it belongs to.',
    'I fixed the bugs and closed the authorization, correlation and transport gaps before touching balance or stock. Today the filters of a wait are resolved at suspension, and if a filter comes out empty, the step fails. Event consumption acknowledges each message only after processing it, claims pending messages when it subscribes again and discards duplicates by event id. The redemption flow was implemented end to end and verified against the deployed environment.',
  ],
  wrong: [
    'The rule has a cost: the spike delays the first business flow. When little is at stake and it can be undone, as with an internal prototype with no balance or inventory, building the first flow already is the test, and a separate spike only postpones what that flow would have taught you.',
    'Nor does it apply in the same way to a mature third-party component with years of use. There what you need to test is your own integration and configuration, not the engine.',
    'And a spike only tests what you know to ask it. The engine has 40 unit test methods but no integration tests against a real Redis. Some parts of the design are still not implemented: the workflow language accepts retry policies that the executor does not apply, and a timed wait suspends the execution with nothing to resume it. The case presents them as designed and not implemented.',
  ],
  evidence: [
    'The implementation section of the platform case study tells the story of the spike, the bugs and the gaps, and separates what the engine does from what is only designed. The security section explains why every workflow step now goes through the same PEP as a call from the frontend.',
    'The number of engine test methods is a repository count from 5 October 2026.',
  ],
} satisfies EssayProse
