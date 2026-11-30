# Optical Quantum Photonics Research Workbench — OIX

## Scope and evidence boundary

This document defines the research-to-engineering workflow for the OIX roundtable. It does not reproduce Gregory Alexandre Ferreira's thesis, claim access to the supplied YouTube recording, or claim experimental validation. The YouTube URL did not yield retrievable audio or captions in this session. No transcript, speaker-separated audio, or presentation slides were available to inspect. Therefore transcript extraction and slide/figure extraction remain **UNVERIFIED**. Import an authorized audio/video file or exported SRT/VTT captions to complete that work.

## Media pipeline: transcription versus voice synthesis

"Melo" is interpreted as MeloTTS. MeloTTS is text-to-speech (TTS), not speech recognition (ASR). Use Whisper/faster-whisper or another ASR adapter for transcription; use speaker diarization to identify turns; use MeloTTS only to synthesize approved agent voices. Never label synthetic agent speech as Gregory's original voice. Preserve original media separately and record provenance for each transcript segment.

1. Obtain an authorized recording or YouTube caption track.
2. Record source URL, retrieval timestamp, media hash, duration, and permission status.
3. Run Portuguese ASR with word/segment timestamps; retain the raw transcript.
4. Diarize speakers and manually review names, equations, units, and technical terms.
5. Align transcript segments with slide/video timestamps. Extract only figures that may lawfully be reused, retaining source timestamps and attribution.
6. Build a claim/evidence ledger distinguishing presenter statements, published-paper results, OIX calculations, simulations, and measurements.
7. Generate synthetic agent audio from approved debate text using MeloTTS, clearly labeled as generated voice.

## Moderator and debate protocol

A moderator/coordinator is required; unconstrained agent-to-agent free chat is not reliable. The moderator owns agenda, turn order, time budget, speaking queue, claim IDs, evidence requests, and final synthesis. It requests direct rebuttals, detects duplicate arguments, enforces PASS/FAIL/UNVERIFIED, and pauses discussion when assumptions or sources are missing. Agents may propose follow-up turns, but the coordinator schedules them. Majority vote never replaces mathematical proof or experimental evidence.

Roles: paper analyst; independent reviewer; photonics designer; quantum-systems analyst; CAD/CAE/CAM engineer; VUC/formal-verification agent; moderator.

## HVM/Bend graph representation

Represent the debate and engineering trace as a typed provenance graph:
- Source: paper, thesis, video, slide, transcript segment, figure, dataset.
- Claim: statement, equation, parameter, assumption, reported measurement.
- Derivation: symbolic transformation, calculation, simulation, formal proof, peer review.
- Design: requirement, component, geometry, material, process, test.
- Edges: supports, contradicts, derived_from, parameterizes, validates, fabricated_by.

Explore Bend/HVM for graph-reduction and symbolic/provenance workloads. Do not assume HVM2 accelerates CAD/CAE or is a validated photonics solver. Benchmark against TypeScript/Python and a conventional symbolic graph implementation; run equivalence tests before treating it as an execution backend. The canonical graph remains deterministic and serializable.

## VUC + Lean4 + Z3

VUC is the evidence orchestrator. Each claim/artifact stores source URI, retrieval timestamp, content hash, tool/version, assumptions, and status. Sign the evidence manifest with Ed25519 only after configured checks.

- Lean4: prove algebraic identities, unit conversions, bounds, invariants, and symbolic relationships when the formal model is explicit.
- Z3: check satisfiability of design constraints, intervals, discrete topology choices, and conflicting requirements.
- Numerical CAE: use suitable eigenmode/FDTD/FEM/RF solvers for optical modes, electrodes, thermal stress, and process tolerances. Lean/Z3 do not replace Maxwell solvers or experiments.
- VUC: PASS only when required evidence and checks pass; FAIL for a demonstrated contradiction; UNVERIFIED when sources, models, or logs are missing.

Separate source-reported, independently recomputed, simulated, formally proved, and experimentally measured results.

## Literature comparison: initial evidence set

**Gregory Alexandre Ferreira — target thesis.** IFGW/Unicamp lists the 30 November 2026 doctoral defense titled *Modeling and design of electro-optical switches for multiplexing heralded single-photon sources in integrated lithium niobate*, supervised by Felippe Alexandre Silva Barbosa. The public event listing establishes title/date only; it is not the thesis text, data, or presentation. Obtain the thesis PDF and/or authorized defense recording before extracting Gregory's actual device parameters or conclusions.

**Related published work A — temporal multiplexing in TFLN.** Çağın Ekici et al., *Scalable temporal multiplexing of telecom photons via thin-film lithium niobate photonics*, npj Quantum Information 11, 21 (published 6 February 2025), DOI/source: https://www.nature.com/articles/s41534-024-00929-3 . Reports 62.2 MHz operation, 12 temporal modes, single-photon probability enhancement 3.37 ± 0.05, approximately 1.47 dB average round-trip loop loss, and a TFLN switch bandwidth above 40 GHz. The experiment uses a silicon SFWM photon-pair source and a TFLN storage/switching loop; do not misattribute the photon-pair source material to TFLN.

**Related published work B — spectral manipulation.** Lingyan He et al., *Spectral control of nonclassical light pulses using an integrated thin-film lithium niobate modulator*, Light: Science & Applications 11, 327 (2022), DOI/source: https://www.nature.com/articles/s41377-022-01029-7 . Reports ±641 GHz (±5.2 nm) frequency shearing and compression of a 6.55 nm photon bandwidth to 0.35 nm (43.1 GHz), factor 18.7. This is a phase-modulator/time-lens result, not the same experiment or device objective as temporal storage-loop multiplexing.

**Related published work C — silicon multimode switch comparator.** Jiaqi Niu et al., *Topology-optimized silicon-based dual-mode 4 × 4 electro-optic switch*, Nanophotonics 11(21), 4869–4878 (2022), DOI: https://doi.org/10.1515/nanoph-2022-0259 . Reports 4.4 ns switching, insertion loss below 8.8 dB over 1525–1565 nm, and 50 Gbps data transmission. It is a silicon carrier-dispersion multimode interconnect switch, not a TFLN quantum-photon switch; use it as a contrast case, not a direct like-for-like winner.

**Comparison limits.** The three papers address different functions: heralded-photon temporal multiplexing, quantum spectral manipulation, and classical multimode optical interconnect switching. Compare only shared metrics where definitions and measurement conditions match. Normalize at least: material/platform, topology, switching mechanism, wavelength, bandwidth, Vπ or Vπ·L, insertion loss, extinction ratio, switching time, time-bin count, loop loss, repetition rate, heralding efficiency, photon probability enhancement, purity/g²(0), fabrication tolerance, and uncertainty. Missing values remain null/UNVERIFIED. Digitize plots only with traceable method and uncertainty. The exact Gregory-vs-literature numerical comparison remains UNVERIFIED until his thesis/paper and supplementary data are ingested.

## Parametric optical CAD/CAE/CAM

Build reusable parametric families with explicit units, coordinate frames, and material stack:
- TFLN straight/rib waveguide cross-section and bends;
- Mach–Zehnder interferometer 2×2 EO switch;
- traveling-wave electrodes and RF launches;
- resonator and delay/storage loop;
- directional coupler, splitter/combiner, grating coupler;
- fiber array, chip/package, RF pads, thermal/control interfaces.

Expose film thickness, etch depth, waveguide width, sidewall angle, bend radius, coupling gap, electrode spacing/width/thickness, dielectric stack, interaction length, crystal cut/orientation, and target wavelength. Values are inputs or sourced constraints, not assumed foundry capabilities.

CAE gates:
- eigenmode/effective-index and propagation analysis;
- bend/coupling loss and scattering estimates;
- electro-optic overlap and Vπ·L;
- RF impedance, velocity matching, and bandwidth;
- MZI transfer function, extinction ratio, and switching transient;
- thermal drift/stress;
- tolerance and Monte Carlo sensitivity;
- quantum loss budget, temporal-bin fidelity, heralding efficiency, and multiphoton metrics.

CAM outputs:
- GDSII/OASIS layout against a verified photonic PDK;
- layer map and design-rule checks;
- STEP package/mechanical interfaces;
- BOM, process traveler, inspection points, and test coupons.
Do not label output foundry-ready until target PDK, design rules, and process stack are supplied and DRC passes.

## Acceptance criteria

- Transcript has timestamps, provenance, diarization confidence, and human-reviewed technical terms.
- Every comparison number links to a source passage/table/figure.
- Every plot-derived value records digitization method and uncertainty.
- Lean4/Z3 checks include reproducible source and logs.
- CAD models have parameter schemas, units, and independent geometry checks.
- CAE results identify solver/version, mesh/convergence, boundary conditions, and material model.
- CAM passes target PDK DRC and foundry review before fabrication claims.
- VUC evidence manifest is complete and signed; otherwise status remains UNVERIFIED.
