# Phase 1A.2 prototype

Isolated local prototype. Fictional data only. Concept C is the default chauffeur experience. Concepts A and B remain available for comparison. Phase 1B has not started.

```bash
python3 -m http.server 4173 --directory prototypes/vantage-academy/phase-1a
node --test prototypes/vantage-academy/phase-1a/tests/prototype.test.mjs
```

Open `http://127.0.0.1:4173/`. Gallery: `http://127.0.0.1:4173/gallery/`. My Academy: `http://127.0.0.1:4173/driver/?theme=concept-c&review=academy-home&fresh=1`.
