# Vendored Hardwood fight rules

Byte-for-byte copies of BballTactics `client/game/{fightSetup,tactics,roundRef,roundClock}.js`
and `schemes.json`. The server re-runs a reported Autochess round with these files and
`public/hardwood/engine.wasm` (src/lib/bball/hardwood/replay.ts). They live outside `src/` because
they are another repo's source: not edited, linted or ts-checked here.

**Do not edit them here.** Re-copy them from BballTactics in the same change that re-vendors
`public/hardwood/`, from the same BballTactics commit (recorded in
`public/hardwood/SOURCE_COMMIT.txt`). The rules version (`rulesVersion.ts`) hashes these files
plus `engine.wasm`, and `src/lib/bball/hardwood/__tests__/verification.test.ts` fails if it no longer matches the version
baked into the vendored client bundle. A mismatch means the server can't verify any round.
