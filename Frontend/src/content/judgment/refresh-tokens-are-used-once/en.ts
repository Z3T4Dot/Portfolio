// Blueprint 05 (prosa por idioma; inglés natural, no literal) y 02 §Engineering Judgment. Traducción de
// es.ts: dice lo mismo con la misma estructura. Borrador cuidado hasta la revisión de F9.
import type { EssayProse } from '../../schema'

export const en = {
  claim: [
    'A signed access token can be verified without asking anyone, and for that very reason it is hard to take back before it expires. The real session lives in the refresh token, which lasts longer and is used to get new tokens. Whoever steals it can keep getting tokens for as long as it stays valid.',
    "That is why each refresh token works only once. When it is used, the server replaces it with a new one. If someone presents one that has already been used, there are two copies of the same token and one of them is not in the user's hands. Since there is no way to tell which, every session on that account is revoked and an audit event is recorded.",
  ],
  context: [
    'I applied this when I implemented identity for the operations platform I designed at Brandex. Access tokens are short-lived JWTs signed with RS256, and the public key is published at a JWKS endpoint. Refresh tokens are stored as hashes, so reading the database does not hand over tokens anyone can use.',
    'Rotation is atomic. No second request carrying the same value can slip in between reading the token and replacing it, because that gap is exactly the one detection needs closed.',
    'The access token carries a session version that the gateway checks on every request. That way, when the sessions are revoked, access tokens already in circulation stop working even though their signature is still valid.',
    'That check depends on Redis, and there is an explicit decision for when it goes down: the gateway keeps validating the signature, skips the revocation check and logs it. A revoked token then works until it expires. The risk is bounded by the short life of the token. The alternative, failing closed, would mean a Redis outage locks every user out.',
  ],
  wrong: [
    'The rule assumes a legitimate client uses each refresh token only once. On unreliable networks that does not hold: the client asks for a new token, the server rotates, the response is lost and the client retries with the old token. The same happens with several tabs refreshing at once. The strict rule treats that user as if their session had been stolen and logs them out everywhere.',
    'If those false logouts become frequent, the known ways out are a short window in which the previous token is still accepted, or a client that coordinates refreshing across tabs. Both weaken detection, and you have to decide by how much.',
    "It is also worth less for a confidential client, such as a backend that authenticates to the identity server in order to refresh. There a stolen refresh token is not enough without the client's credentials, and rotating adds state and failure modes for little in return.",
  ],
  evidence: [
    'The security section of the platform case study describes atomic rotation, reuse detection with revocation of every session, and the session version that the gateway validates.',
    'The failure modes table in the same case records what happens when Redis does not respond at the edge: the gateway skips the revocation check, logs it and keeps validating the signature, and a revoked token stays valid until it expires.',
  ],
} satisfies EssayProse
