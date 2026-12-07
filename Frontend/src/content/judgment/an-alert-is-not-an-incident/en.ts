// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'An alert says an event matched a rule. Calling it an incident takes more: investigating it and confirming that what happened was unauthorized or malicious. Until then, I treat every alert as unconfirmed.',
    'Severity works in a similar way. The level that comes with the rule is an input to start from, and I set the final severity with the context the investigation gathers.',
  ],
  context: [
    'I practised this in the Wazuh SOC Lab, a personal lab I built in August 2026. The stack is the official Wazuh 4.14.7, deployed with the single-node compose from the `wazuh/wazuh-docker` repository, with one agent on a Windows 11 endpoint. My part is the endpoint configuration, the tests, the investigation and the documentation.',
    'I set up real-time File Integrity Monitoring on a test directory and made controlled changes with PowerShell. Overwriting and deleting the file showed up in the dashboard; the initial creation did not. Then I wrote down the method: validate the event, identify the endpoint, rebuild the timeline, gather context, assign the severity and decide.',
    "The lab's response document keeps the terms apart. An event is telemetry. An alert is an event that matched a rule. An incident is an alert that, after investigation, is confirmed as unauthorized or malicious. With that distinction I investigated the change from the test: it matched the window in which I made it, and I classified it as low and benign, a validation exercise.",
    'The lab also received alerts that I did not generate, from the modules Wazuh ships by default. One was rule 60104, “Windows audit failure event”. I did not investigate it, so by this same standard it is still an unclassified alert.',
  ],
  wrong: [
    'It would be wrong for high-fidelity signals. If someone opens a decoy file that nobody has a reason to touch, or uses a honeytoken, the alert already is the incident. Waiting for a full investigation before containing is the mistake, because that signal was designed not to produce false positives.',
    'It also turns into an excuse when alerts pile up unreviewed. Telling alerts apart from incidents helps only if every alert is investigated or dismissed with a written reason. If nobody looks at them, the distinction only serves to avoid acting.',
  ],
  evidence: [
    'The investigation chapter of the Wazuh SOC Lab shows the distinction between event, alert and incident, the questions I answer for each alert and the four-level severity model. The controlled test chapter shows the changes I made and what was observed.',
    'The evidence has limits worth stating. I investigated an event whose answer I already knew; applying the method to an alert I did not generate is a different test, and I have not done it yet. In the response chapter, containment and eradication appear as methodology, not executed.',
  ],
} satisfies EssayProse
