// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'If I did not record a value at the time, I mark it as not captured. I do not fill it in later with what it probably was. A rebuilt value reads exactly like an observed one, and the reader has no way to tell them apart.',
    'The rule applies equally to the evidence from a lab and to the figures in a case study. What is missing is stated as missing, and what can be measured again is measured again.',
  ],
  context: [
    'I learned this while documenting a test in the Wazuh SOC Lab, my personal detection lab. I set up real-time File Integrity Monitoring on `C:\\SentinelTest`, wrote and overwrote a file with PowerShell and then deleted it. At the time I did not note the `rule.id` or the `rule.level` of the alerts the test produced.',
    'In the default Wazuh ruleset, those changes usually map to rules such as 550, checksum changed, and 553, file deleted. But I did not see them in this test. The lab documentation says “Not captured in this lab run”, and this site does not publish those numbers as observed.',
    'The test table compares what was expected with what was observed. The overwrite and the deletion showed up. The initial creation of the file, which I expected to see, did not, and that row stays in the table, marked as not reported.',
    'Reviewing the lab for this portfolio turned up a mistake of mine in the opposite direction. A screenshot in the repository is called `file-integrity-event` and shows no file integrity event at all: it shows the Threat Hunting events view, with events from the agent, from Windows and from other modules. The name claimed something the image does not contain.',
  ],
  wrong: [
    'It would be wrong when the rebuild is deterministic and can be checked. If a file is unchanged, recomputing its hash gives the same result as having written it down. A count made today against a fixed commit of the repository is worth the same as one made that day. In those cases I rebuild the value and label it: what I recomputed, when and from which source.',
    'Rules 550 and 553 do not fall into that category. Which rule fires depends on the version and the configuration, and assuming it would mean writing the likely as the observed.',
    'And marking a gap does not replace closing it. If the test can be repeated, the right move is to repeat it and capture the full alert. In the lab, that is the pending task that would add the most evidence.',
  ],
  evidence: [
    'The controlled test chapter of the Wazuh SOC Lab records what was expected against what was observed, including the row that was not observed. The detection chapter records the File Integrity Monitoring configuration and the evidence that is still missing.',
    'This site applies the same principle to its own content. Every project declares whether it exists and how confidential it is, and every number declares its source: measured, from the repository or simulated. A number without a source is not published. A value I do not have yet stays marked as pending, and in production nothing is shown in its place. ADR-0004 records that decision and how it is checked.',
  ],
} satisfies EssayProse
