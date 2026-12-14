# OIX — Optical / Photonics Ecosystem

OIX is the domain-specialized optical and photonics computing ecosystem in the ParametrIX family. It owns photonics-specific tools, workflows, integration capabilities and research curation.

## Current delivery boundary

PR #1 merged the first multi-agent roundtable protocol foundation:
- room/session, turn, transcript, interruption, caption and broadcast event contracts;
- deterministic round-robin scheduling over existing agent identities;
- unit tests and a dedicated contract CI workflow.

This foundation does **not** claim a production LLM adapter, microphone/ASR/TTS pipeline, YouTube OAuth/Live publisher or end-to-end live broadcast. Those remain separate delivery phases and require runtime evidence.

## Photonic ecosystem inventory

- [PIC device inventory, optical-gate taxonomy, external optical modules, chargers, docks, instrumentation and manufacturing boundaries](./docs/photonic-ecosystem/DEVICE-AND-EXTERNAL-COMPONENT-INVENTORY.md)
- The inventory is a requirements/research catalog. UNKNOWN does not mean implemented; a paper result is not a product measurement.

## Domain ownership

- **OIX:** optical/photonics domain tools, workflows and research references.
- **ParametrIX:** generic engineering platform, HMI and CAD/CAE/CAM.
- **HIX:** Harness runtime integrated into ParametrIX; MCP client and LLM adapters.
- **VUC:** independent verification engines, evidence and verification CI.

## Research and references

- [Mobile + optical computer roadmap to TOP500 / Green500](./docs/roadmap/OPTICAL-COMPUTER-MOBILE-TO-TOP500-GREEN500.md)

- [TFLN / LNOI reference paper catalog](./docs/research/TFLN-REFERENCE-CATALOG.md)
- [BibTeX reference records](./docs/research/tfln-photonics.bib)
- [Multi-agent roundtable delivery boundary](./docs/multiagent-roundtable-live.md)
- [Optical quantum research workbench](./docs/optical-quantum-research-workbench.md)

## Engineering policy

A paper citation is not a process recipe, PDK, DRC rule, foundry qualification or experimental validation of an OIX implementation. Keep source measurements, simulations, analytical estimates and synthetic fixtures explicitly distinguished. Mirror a paper PDF only when the exact version has an explicit redistribution license; otherwise link to the DOI or authorized repository.
