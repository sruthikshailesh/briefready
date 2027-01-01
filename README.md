# BriefReady

Turn a messy client message into a brief, a scope checklist, and clarification questions. Every confirmed item links back to the exact words in the source.

## Try the demo

1. Select **Open bakery example** or paste a client message and analyze it.
2. Open a quote to see it highlighted in the original. Press Escape or use **Back to review** to return to the item.
3. Review the confirmed items, resolve unclear details with the client, and copy the brief, checklist, or questions.

## Run locally

Use Node.js 22 or later. No package installation is required.

```sh
npm start
npm test
```

Open http://localhost:4173. The test suite includes 22 synthetic examples covering dates, assets, contradictions, negation, conditions, attribution, and unsupported evidence.

## Extraction and privacy

The default rules run in the browser without sending brief text to a server. Extraction is heuristic and can miss details or misread wording. Check the highlighted context before sending the brief. Manual edits are labeled separately from confirmed quotes.

For optional cloud analysis, copy `.env.example` to `.env` and set `DEEPSEEK_API_KEY` server-side. On Vercel, set the same variable in project settings. Users must explicitly enable cloud mode. It masks common email addresses and phone numbers before sending text to DeepSeek. Other sensitive details may remain. DeepSeek suggestions are checked against the original text, and cloud errors fall back to browser extraction.

## AI disclosure

Codex implemented and tested the prototype. Gemini reviewed the evidence and uncertainty workflow. Claude reviewed conflicting requirements and ambiguous dates and assets. The team's prior AXIOM evidence workflow was consulted in Antigravity.
