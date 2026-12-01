# TFLN / LNOI and photonic-computing research catalog

**Owner:** OIX photonics domain. **Status:** curated bibliography and engineering evidence map; not a PDK, process recipe or proof of manufacturability. **Checked:** 2026-12-01.

## A. Fabrication and passive photonic components

1. Mazzi & Barbosa (2023), “Organic resist based fabrication of integrated waveguides and ring resonators in thin-film lithium niobate,” OMN/SBFoton. [DOI](https://doi.org/10.1109/OMN/SBFotonIOPC58971) · [FAPESP record](https://bv.fapesp.br/pt/bolsas/199157/microfabricacao-e-otimizacao-de-cavidades-oticas-integradas-de-niobato-de-litio/). Full IEEE PDF not verified as openly redistributable; no process values inferred from title.
2. Younesi et al. (2025), wafer-scale low-loss LNOI waveguides, Optical Materials Express 15(2), 299–306. [DOI](https://doi.org/10.1364/OME.540146) · [arXiv](https://arxiv.org/abs/2407.09208).
3. Zhang et al. (2021), vertical LN/SiN evanescently coupled microring, Micromachines 12(3), 235. [DOI](https://doi.org/10.3390/mi12030235) · [Open access](https://www.mdpi.com/2072-666X/12/3/235).
4. Chen et al. (2022), 515 nm femtosecond-laser-fabricated LN microrings, IEEE Photonics Technology Letters 34(11), 599–602. [DOI](https://doi.org/10.1109/LPT.2022.3176972).
5. Li et al. (2022), transfer-printed LN microrings on SiN, Optical Materials Express 12(11), 4375–4383. [DOI](https://doi.org/10.1364/OME.474200) · [Repository PDF](https://strathprints.strath.ac.uk/82833/7/Li_etal_OME_2022_Photonic_integration_of_lithium_niobate_micro_ring_resonators.pdf). Repository metadata identifies CC BY 4.0; retain attribution.
6. Wei et al. (2023), ultrahigh-Q multimode LN microring, Optics Letters 48(9), 2465–2467. [DOI](https://doi.org/10.1364/OL.489387).
7. Shi et al. (2024), EBL-induced loss and post-process annealing in TFLN, Optical Materials 149, 115049. [DOI](https://doi.org/10.1016/j.optmat.2024.115049).
8. Zhuang et al. (2023), wet-etched high-Q TFLN microrings, Advanced Materials 35(3), 2208113. [DOI](https://doi.org/10.1002/adma.202208113).
9. Kim et al. (2024), low-loss x-cut LNOI rib waveguides, ETRI Journal 46(5), 783–792. [DOI](https://doi.org/10.4218/etrij.2024-0137).
10. Wang et al. (2025), large-FSR high-Q TFLN microring, Optics Letters 50(9), 3094–3097. [DOI](https://doi.org/10.1364/OL.559207).

## B. Photonic computing and optical accelerators

11. “120 GOPS Photonic tensor core in thin-film lithium niobate for inference and in situ training” (2024), Nature Communications 15, 9081. [DOI/open access](https://doi.org/10.1038/s41467-024-53261-x). Integrated TFLN tensor core; 120 GOPS is not a TOP500 result.
12. “Integrated lithium niobate photonic computing circuit based on efficient and high-speed electro-optic conversion” (2025), Nature Communications 16, 8178. [DOI/open access](https://doi.org/10.1038/s41467-025-62635-8). Relevant to electro-optic conversion and full-system energy accounting.
13. “Unlocking High-Speed and Energy-Efficiency: Integrated Convolution Processing on Thin-Film Lithium Niobate” (2025), Laser & Photonics Reviews. [DOI](https://doi.org/10.1002/lpor.202401583). Reports 128 Gbaud, 16 parallel 2×2 convolution operations, 8.190 TMAC/s and 4.55 TOPS/W for its demonstrated architecture; comparisons must state MAC convention, precision, I/O and power boundary.
14. “Thin-film lithium niobate photonic circuit for ray tracing acceleration” (2025), Nature Communications 16, 5938. [DOI/open access](https://doi.org/10.1038/s41467-025-61234-x). Specialized ray-box core; reports 326 fJ/operation and >100 GHz modulator bandwidth, not general-purpose performance.
15. “Integrated Photonic Convolution Accelerator Empowered by Thin-Film Lithium Niobate Modulators” (2025), IEEE Photonics Technology Letters 37(7), 385–388. [DOI](https://doi.org/10.1109/LPT.2025.3541048). Reports 52.9 mW for the described convolution implementation; not automatically complete system power.
16. “Heterogeneously Integrated Photonics Based on Thin Film Lithium Niobate Platform” (2024), Laser & Photonics Reviews. [DOI](https://doi.org/10.1002/lpor.202400649). TFLN integration with silicon, SiN, III-V and 2D materials.
17. “Integrated lithium niobate photonic devices for photonic quantum information science” (2025), Nano Convergence 12, 65. [DOI/open access](https://doi.org/10.1186/s40580-025-00530-0). Sources, resonators, interferometers, modulators, coupling and detection.
18. “Advances in Micro-Transfer Printing of Lithium Niobate Thin-Films for Silicon Photonic Devices” (2026), Advanced Photonics Research. [DOI](https://doi.org/10.1002/nap2.70042). Heterogeneous integration and transfer printing.

## C. Portable optical-computer engineering interpretation

A portable optical computer is a heterogeneous system, not a photonic chip alone. CAD/CAE/CAM must cover the PIC; laser, drivers, DAC/ADC, detectors, memory and control electronics; optical/electrical packaging; power conversion, battery and thermal rejection; software, calibration and data movement; manufacturability, assembly tolerances, yield and test.

### TOP500 is a target, not an inference

TOP500 rankings use measured HPL/LINPACK performance. Photonic MAC/s, baud rate, bandwidth, one specialized kernel, simulated FLOPS or optical-core energy cannot be compared directly with a TOP500 entry. A credible comparison publishes benchmark/version/workload, precision/problem size/correctness, complete system boundary (laser wall-plug, drivers, converters, detectors, memory, host, cooling), sustained wall power, energy/run, latency, throughput, utilization, physical dimensions, mass, battery runtime, thermal steady state, calibration, raw measurements, uncertainty and independent review. Add HPCG and application benchmarks for broader HPC relevance. A kernel win is not a general-purpose win.

## D. Funding landscape supplied for research context

The following Dimensions records map investment, not technical proof, feasibility or endorsement:
- Directorate for Engineering, Alireza Marandi: “Semiconductor-Gain-Integrated Nonlinear Nanophotonic Circuits in Lithium Niobate”, USD 437,500, 2026–2029 (grant.15545807).
- National Science Center, Michał Gabriel Karpiński: “Multidimensional quantum entanglement on an integrated optics platform”, USD 1,265,918, 2024–2029 (grant.15514805 / grant.15163140; apparent duplicate).
- Flemish Government, Bart Kuyken: “Lithium Niobate integration on SiN for nonlinear functionalities”, 2024 onward (grant.14963577).
- European Commission: “European Photonic Quantum Computer”, USD 11,647,962, 2024–2026 (grant.13733839).
- NASA, Poolad Imany: semiconductor quantum emitter and lithium-niobate frequency converter, USD 150,000, 2023–2024 (grant.13978598).
- FAPESP, Felippe Alexandre Silva Barbosa and Gustavo Correa: plasma etch optimization of lithium niobate and silicon nitride, 2023–2025 (grant.13301353).
- FAPESP, Felippe Alexandre Silva Barbosa and Felipe Boechat Mazzi: integrated lithium-niobate optical cavities, 2021–2023 (grant.13637629).
- FAPESP: electron-beam lithography optimization for waveguides/cavities, 2020 (grant.9303141).
- FAPESP: silicon-nitride optical cavities, 2020–2021 (grant.13653851).
- Other listed awards cover hybrid photonics, quantum sources, squeezing, entanglement, frequency conversion and quantum networking.
Verify award amounts, dates and duplicate records against funder pages before treating as authoritative.

## E. Access, copyright and evidence policy

Store citations, DOI and verified repository links; do not mirror publisher PDFs unless the exact version's license permits redistribution. Open access does not automatically authorize redistribution. Literature values belong to their original stack, wavelength, geometry, process and measurement method. A citation is not a PDK, foundry sign-off, project measurement or VUC PASS.

## F. Ownership

OIX owns photonics literature and domain interpretation; ParametrIX owns CAD/CAE/CAM and package design; VUC owns independent verification; HIX owns agent orchestration and tool routing.
