# Optical Quantum Photonics Research Workbench — OIX

## Scope and evidence boundary

This document defines a research-to-engineering workflow for the OIX roundtable. It does not reproduce Gregory Alexandre Ferreira's thesis, claim access to the YouTube recording, or claim experimental validation. The supplied YouTube URL could not be fetched by the available web retrieval path in this run. No transcript or audio file was available to inspect. The user should provide an exported caption file (SRT/VTT/TXT) or the recording/audio file for accurate, timestamped extraction and speaker analysis.

## Media pipeline: transcription versus voice synthesis

"Melo" is treated as MeloTTS unless the user meant another model. MeloTTS is a text-to-speech (TTS) synthesizer, not an automatic speech recognition (ASR) transcription engine. Use Whisper/faster-whisper (or another ASR adapter) to transcribe the recording; use diarization (e.g. pyannote-compatible adapter) to identify speaker turns; then use MeloTTS to synthesize approved agent voices from generated text. Never label synthesized speech as the original speaker's voice. Preserve the original recording separately and keep provenance for every transcript segment.

Pipeline:
1. Obtain an authorized recording or YouTube-provided caption track.
2. Extract audio without bypassing access controls; record source URL, retrieval time, media hash, duration, and rights/permission status.
3. ASR with timestamps and language detection; retain raw transcript.
4. Speaker diarization and manual review of names, equations, units, and technical terms.
5. Align transcript segments with slide/video timestamps; extract figures only from frames/slides that can be lawfully used and retain source timestamps.
6. Build a claim/evidence ledger. Separate what the presenter states, what a paper reports, and what OIX independently calculates.
7. Generate agent voice tracks using MeloTTS only from the approved transcript/debate script, clearly marked as synthetic.

## Moderator: required

Use a moderator/coordinator, not unconstrained agent-to-agent free chat. The moderator:
- owns agenda, turn order, time budget, and speaking queue;
- asks agents to critique a specific claim and cite evidence;
- detects duplicate arguments and requests direct rebuttal;
- enforces uncertainty labels (PASS / FAIL / UNVERIFIED);
- pauses debate when sources disagree or an equation lacks assumptions;
- publishes a synthesis only after a final evidence audit.

Agents can propose spontaneous follow-up turns, but the coordinator schedules them. This prevents circular conversation, runaway token use, and untraceable consensus. No majority vote can replace proof or experimental evidence.

## Debate roles

- Paper analyst: extracts equations, assumptions, device stack, fabrication steps, and measured results.
- Independent reviewer: checks claims against cited sources and looks for missing controls.
- Photonics designer: proposes waveguides, resonators, MZIs, electrodes, couplers, and packaging.
- Quantum systems analyst: checks heralding, temporal modes, purity, multi-photon contamination, loss budgets, and feed-forward.
- CAD/CAE/CAM engineer: converts approved design requirements into parametric models, simulation plans, and manufacturable outputs.
- Verification agent: runs VUC evidence checks, Lean4 formalization, and Z3 constraint checks.
- Moderator: controls the process and resolves scope conflicts.

## HVM/Bend graph representation

Represent the debate and engineering trace as a typed provenance graph, not merely a chat transcript:
- Source nodes: paper, thesis, video, slide, transcript segment, figure, dataset.
- Claim nodes: statement, equation, parameter, assumption, measured result.
- Derivation nodes: transformation, calculation, simulation, formal proof, review.
- Design nodes: requirement, component, geometry, material, process, test.
- Evidence edges: supports, contradicts, derived_from, parameterizes, validates, fabricated_by.

Bend/HVM can be explored for graph-reduction workloads and symbolic/provenance transformations. Do not assume HVM2 automatically accelerates CAD/CAE or that it is a validated solver for photonics. Benchmark graph workloads against ordinary TypeScript/Python and a symbolic graph implementation. Keep the authoritative graph schema deterministic and serializable; use HVM/Bend as an optional execution backend after equivalence tests.

## VUC + Lean4 + Z3 validation

VUC is the evidence orchestrator. Each claim and artifact carries source URI, retrieval timestamp, content hash, tool/version, assumptions, and status. Ed25519 signs the evidence manifest after validation.

- Lean4: prove algebraic identities, unit conversions, bounds, invariants, and symbolic relationships where a formal model is available.
- Z3: check satisfiability of design constraints, interval bounds, discrete topology choices, and conflicting requirements.
- Numerical CAE: use domain-appropriate solvers for optical modes, RF electrodes, thermal stress, and process tolerances. Lean/Z3 do not replace Maxwell/FDTD/FEM or experimental measurement.
- VUC gate: PASS only if required evidence and all configured checks pass; FAIL for a demonstrated contradiction; UNVERIFIED when source, model, or tool evidence is missing.

Every generated result must distinguish:
1. source-reported result;
2. independently recomputed result;
3. simulation result;
4. formal proof result;
5. measured experimental result.

## Initial literature comparison set

The exact Gregory thesis/paper and its underlying datasets must be ingested before a direct numerical comparison can be made. Initial related sources identified:

1. Gregory Alexandre Ferreira, thesis announced by IFGW/Unicamp: electro-optic switches for multiplexing heralded single-photon sources in integrated lithium niobate. Treat the event listing and public profile as metadata only, not as the thesis text.
2. "Scalable temporal multiplexing of telecom photons via thin-film lithium niobate photonics" (Nature Communications / npj Quantum Information, 2024): reports a TFLN temporal multiplexing system at 62.2 MHz, 12 time bins, enhancement 3.37 ± 0.05, loop round-trip loss about 1.47 dB, switch bandwidth above 40 GHz, and fiber-to-fiber insertion loss below 6.8 dB. These are paper-reported values, not OIX replications.
3. "Spectral control of nonclassical light pulses using an integrated thin-film lithium niobate modulator" (Light: Science & Applications, 2022): reports frequency shearing up to ±641 GHz and bandwidth compression from 6.55 nm to 0.35 nm using an integrated TFLN phase modulator.
4. "Integrated Sources on Thin-Film Lithium Niobate" (Rebecca Cheng, Harvard thesis, 2024): broader platform context for EO combs, optical isolation, and hybrid laser integration.
5. "On-chip generation and manipulation of quantum states of light in thin-film lithium niobate" (CJ Xin, Harvard thesis, 2025): broader source/QPM/frequency-conversion integration context.

Comparison must use a normalized matrix: material/platform, device topology, switching mechanism, wavelength, bandwidth, Vpi, insertion loss, extinction ratio, switching speed, time-bin count, loop loss, repetition rate, heralding efficiency, single-photon probability enhancement, purity/g2, fabrication tolerances, and measurement uncertainty. Missing values remain null/UNVERIFIED; do not infer them from plots without digitization and uncertainty tracking.

## Parametric optical CAD/CAE/CAM

Build reusable parametric families, with explicit units and coordinate conventions:
- TFLN straight/rib waveguide cross-section and bends;
- Mach–Zehnder interferometer (MZI) 2x2 electro-optic switch;
- traveling-wave electrodes and RF launches;
- ring/resonator and delay/storage loop;
- directional coupler, splitter/combiner, grating coupler;
- fiber array, chip/package, RF pads, thermal/control interfaces.

Each CAD model exposes parameters such as film thickness, etch depth, waveguide width, sidewall angle, bend radius, gap, electrode spacing/width/thickness, dielectric stack, interaction length, crystal cut/orientation, and target wavelength. Parameters are design inputs, not claims of foundry capability.

CAE gates:
- eigenmode and effective-index analysis;
- propagation/bend/coupling loss;
- electro-optic overlap and Vpi·L;
- RF impedance, velocity matching, and bandwidth;
- MZI transfer function, extinction ratio, and switching transient;
- thermal drift and stress;
- tolerance/Monte Carlo sensitivity;
- quantum system loss budget, temporal-bin fidelity, heralding and multi-photon metrics.

CAM/fabrication outputs:
- GDSII/OASIS mask layout through a verified photonic PDK;
- process layer map and design-rule checks;
- STEP for package/mechanical interfaces;
- BOM, process traveler, inspection points, and test coupon layouts.
Do not generate foundry-ready claims until a target PDK, design rules, and process stack are supplied.

## Acceptance criteria

- Transcript has timestamped segments, provenance, and human-reviewed technical terms.
- Every comparison number is linked to a source passage/table/figure.
- Every plotted value includes digitization method and uncertainty, if extracted from a graph.
- Lean4 and Z3 checks have reproducible source and logs.
- CAD models have parameter schema, units, and independent geometry checks.
- CAE results identify solver, mesh/convergence, boundary conditions, material model, and version.
- CAM export passes the target PDK DRC and is not labeled fabrication-ready before foundry review.
- VUC evidence manifest is complete and signed; otherwise status remains UNVERIFIED.
