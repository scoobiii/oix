# TFLN / LNOI — reference paper catalog

**Owner:** OIX photonics domain  
**Status:** curated bibliography; not a PDK, process recipe, or proof of manufacturability  
**Last checked:** 2026-12-01

This catalog supports research on thin-film lithium niobate (TFLN/LNOI), integrated waveguides, microring/racetrack resonators, lithography, etch processes and heterogeneous photonic integration.

## Core reference — organic resist

1. **Felipe Boechat Mazzi and Felippe Alexandre Silva Barbosa (2023).** “Organic resist based fabrication of integrated waveguides and ring resonators in thin-film lithium niobate.” OMN/SBFoton International Optics and Photonics Conference.
   - [DOI / IEEE record](https://doi.org/10.1109/OMN/SBFotonIOPC58971)
   - [FAPESP bibliographic record](https://bv.fapesp.br/pt/bolsas/199157/microfabricacao-e-otimizacao-de-cavidades-oticas-integradas-de-niobato-de-litio/)
   - Access: publisher record identified; full paper PDF not verified as openly redistributable.
   - Scope note: no process parameters or measured results are inferred from the title alone.

## Nine related papers

2. **Mohammadreza Younesi et al. (2025).** “Fabrication of low-loss lithium niobate on insulator waveguides on the wafer scale.” *Optical Materials Express*, 15(2), 299–306.
   - [DOI](https://doi.org/10.1364/OME.540146) · [arXiv full text](https://arxiv.org/abs/2407.09208) · [publisher PDF](https://www.db-thueringen.de/servlets/MCRFileNodeServlet/dbt_derivate_00070614/ome-15-2-299.pdf)
   - Uses chemically amplified resist with an intermediate Cr hard mask and optimized dry etching; reports straight-waveguide loss around 0.02 dB/cm. This is a related process, not the Mazzi–Barbosa paper.

3. **Jianhao Zhang et al. (2021).** “An Ultra-High-Q Lithium Niobate Microresonator Integrated with a Silicon Nitride Waveguide in the Vertical Configuration for Evanescent Light Coupling.” *Micromachines*, 12(3), 235.
   - [DOI](https://doi.org/10.3390/mi12030235) · [Open-access full text](https://www.mdpi.com/2072-666X/12/3/235) · [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7996522/)
   - Vertical LN/SiN evanescent coupling; reports Q up to 1.4 × 10⁷.

4. **Jinming Chen et al. (2022).** “Integrated Lithium Niobate Microring Resonators Fabricated With 515 nm Femtosecond Laser Ablation.” *IEEE Photonics Technology Letters*, 34(11), 599–602.
   - [DOI](https://doi.org/10.1109/LPT.2022.3176972)
   - Laser-ablation-assisted patterning and ion-beam etching; publisher access applies.

5. **Zhibo Li et al. (2022).** “Photonic integration of lithium niobate micro-ring resonators onto silicon nitride waveguide chips by transfer-printing.” *Optical Materials Express*, 12(11), 4375–4383.
   - [DOI](https://doi.org/10.1364/OME.474200) · [Strathclyde repository PDF](https://strathprints.strath.ac.uk/82833/7/Li_etal_OME_2022_Photonic_integration_of_lithium_niobate_micro_ring_resonators.pdf)
   - Repository metadata identifies the deposited version as CC BY 4.0; check attribution and license notice if redistributing.

6. **Chuangchuang Wei et al. (2023).** “Ultrahigh-Q lithium niobate microring resonator with multimode waveguide.” *Optics Letters*, 48(9), 2465–2467.
   - [DOI](https://doi.org/10.1364/OL.489387)
   - Reports intrinsic Q of 6 × 10⁶ and FSR of 56 GHz; publisher record.

7. **Jiakang Shi et al. (2024).** “Reduced material loss caused by Electron Beam Lithography in thin-film lithium niobate through post-process annealing.” *Optical Materials*, 149, 115049.
   - [DOI](https://doi.org/10.1016/j.optmat.2024.115049)
   - Compares EBL/DUV process effects and post-process annealing; reports intrinsic Q up to 3.93 × 10⁶ in X-cut microrings.

8. **Rongjin Zhuang et al. (2023).** “High-Q Thin-Film Lithium Niobate Microrings Fabricated with Wet Etching.” *Advanced Materials*, 35(3), 2208113.
   - [DOI](https://doi.org/10.1002/adma.202208113)
   - Wet-etch route; reports intrinsic Q above 9.27 × 10⁶.

9. **Hong-Seok Kim et al. (2024).** “Fabrication of low-loss symmetrical rib waveguides based on x-cut lithium niobate on insulator for integrated quantum photonics.” *ETRI Journal*, 46(5), 783–792.
   - [DOI](https://doi.org/10.4218/etrij.2024-0137) · [ETRI record](https://ksp.etri.re.kr/ksp/article/read?id=70162)
   - Reports propagation loss of 0.16 dB/cm. The repository lists Korea Open Government License Type 4; do not modify/repackage the work.

10. **Authors listed in publisher record (2025).** “Large free spectral range, high Q-factor microring resonator in thin-film lithium niobate photonics.” *Optics Letters*.
    - [DOI](https://doi.org/10.1364/OL.559207)
    - FSR/Q design trade-off in TFLN microrings; consult publisher record for final citation metadata.

## Access and copyright policy

- The catalog stores citations, DOI links and links to author/publisher repositories.
- It does not copy publisher PDFs into Git history.
- Only versions with an explicit redistribution license may be mirrored. Open access does not automatically mean unrestricted redistribution.
- For the central 2023 IEEE conference paper, no freely redistributable PDF was verified during this update. Keep the DOI and institutional bibliographic record until the authors or publisher provide an authorized copy.

## Engineering interpretation boundaries

- Literature values are reported by the cited works under their own substrates, wavelengths, geometries, process stacks and measurement methods.
- Values must not be transferred directly into ParametrIX presets or VUC acceptance thresholds without a matched test structure and uncertainty analysis.
- Distinguish measured device data, simulation, analytical estimates and literature benchmarks.
- OIX owns photonics-domain research; ParametrIX owns generic CAD/CAE/CAM integration; VUC owns independent verification.
