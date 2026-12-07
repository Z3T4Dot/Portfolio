// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'Who can do what is decided on the server, on every request and from data the server itself issues. The frontend can use those permissions to hide a button that is not going to work. That makes for a better interface, but it protects nothing: anyone can call the API without going through it.',
    'The rule has a second half. The decision goes through the same point no matter where the operation comes from: a call from the interface and a workflow step ask for permission in the same way.',
  ],
  context: [
    "I learned this on the operations platform I designed at Brandex. In its first version, the frontend decided each user's access level from a value the backend never issued. Department scope was never evaluated, and one of the views could only be reached through a selector meant for development.",
    'In the second version, the identity service is the source of truth and decides every permission. It is the decision point (PDP): it combines the user, the permission and the department scope, and if anything fails, it denies. The runtime enforces that decision (PEP) on every request, before it dispatches the operation to the right engine. The PDP stayed inside the identity service, with written criteria for extracting it when needed, instead of a dedicated authorization service from the start.',
    'A spike on the workflow engine found that its steps did not go through that check. It was a way around authorization. I closed it before building anything on top, and today every workflow step goes through the same PEP as a call from the frontend.',
    'The cost is availability. If the PDP does not respond, the operation is denied, so everything that needs permissions depends on it. A short-lived decision cache takes load off it; if the cache fails, the runtime asks the PDP and never allows or denies on its own. In exchange, a permission change can take a while to apply, until the cache expires.',
  ],
  wrong: [
    'It would be wrong for an application that has to work offline. There the client needs to decide, provisionally, what it lets the user do, because the server is not there. The rule only half holds: the server validates each operation again when it syncs and may reject it, and the interface has to be ready to undo something the user already saw accepted.',
    'Also when the server cannot read the data, as in a system with end-to-end encryption. Access to the content is decided by whoever holds the key, and that happens on the client. The server only controls who receives the encrypted data.',
    'And centralizing every decision has a cost that is not always justified. For data that any authenticated user can see, asking the PDP on every read adds a dependency without protecting anything more.',
  ],
  evidence: [
    'The platform case study describes the decision to authorize on the server, with its options and its cost. Its security section shows the path of a request to the PEP and the PDP, and explains how the gap left open by workflow steps was closed. The failure modes table records what happens when the PDP does not respond.',
    'The decision was also recorded in an ADR for the project. The repository is private, so the case summarizes it without exposing it.',
  ],
} satisfies EssayProse
