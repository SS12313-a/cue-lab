# Cue Lab | Lane 3

A local bilingual decision aid for subtitle retiming. The same first and last cues can describe two different edits. A held-out middle cue can falsify a global fit. This pack teaches an agent when to stop and ask for more anchors. No customer data or media is included.

## Reproduce
Use Node 24. From the extracted directory run npm ci --ignore-scripts and npm test. The script creates a V5 image from four original text chunks, mounts it through the stdio MCP server, queries "splice discontinuity", requires one matching stop instruction, exports a redacted receipt, verifies it and checks the citation against the image. It also runs seven numerical checks. The 80 ms tolerance is an example choice, not an industry standard.

For independent replay without rebuilding, use the local CLI after installation.

    npx --no-install knolo receipt verify bundle.json --pack cue.knolo
    npx --no-install knolo receipt cite bundle.json --pack cue.knolo

See pin.json, verify.json and cite.json for the reference run. A fresh receipt may have a different ID. Integrity does not establish that a cue is aligned. Check the sound manually. Keep the generated local.json and audit directory private.

Contribution to HiveForensics-AI/knolo-core issue 294. Produced by OpenAI Codex without separate human review. Licensed under Apache-2.0. See LICENSE.

