export type Source = { title: string; cite: string; short: string; detail: string; links: [string, string][] };

export const SOURCES: Record<string, Source> = {
  anatomy: {
    short: 'Teaching model · fsaverage5',
    title: 'Cortical sources and volume conduction',
    cite: 'Teaching model',
    detail:
      'The cortical surface is the FreeSurfer fsaverage5 left pial surface with sulcal depth, as distributed by Nilearn (licence in /licenses). ' +
      'The population, field and electrode animations are qualitative teaching models: the scalp potential uses a current dipole in a homogeneous medium with angular smoothing to mimic skull blurring, not a solved boundary-element head model. ' +
      'Shell radii (0.87 / 0.92 / 1.0) and the ~80:1 scalp-to-skull conductivity ratio follow the classical three-shell model of Rush & Driscoll (1968).',
    links: [
      ['Nilearn · fsaverage surfaces', 'https://nilearn.github.io/stable/modules/generated/nilearn.datasets.fetch_surf_fsaverage.html'],
      ['Murakami & Okada (2006) · Contributions of principal neocortical neurons to MEG and EEG signals', 'https://doi.org/10.1113/jphysiol.2006.105379'],
    ],
  },
  mlsp: {
    short: 'Lahiri et al. · IEEE MLSP 2025',
    title: 'MicroWaveNet: lightweight CBAM-augmented wavelet-attentive networks for robust EEG denoising',
    cite: 'J. B. Lahiri, A. Kulkarni, S. Panwar · IEEE MLSP 2025',
    detail:
      'About 60k trainable parameters; learnable three-band wavelet front-end supervised against a complex-Morlet CWT; CBAM attention; separate clean-EEG and artifact decoders; uncertainty-weighted Soft-DTW + MSE + MAE loss. ' +
      'Training: 1.1 M of 1.2 M generated EEGDenoiseNet-derived 2 s pairs at 256 Hz with ocular, muscular, synthetic cardiac, line and electrode noise, SNR uniformly in −3 to +3 dB. ' +
      'Evaluation: 50,000 held-out pairs and ocular-contaminated BCI Competition IV 2a segments. Table 1 compares against published models; Table 2 reports the holdout and BCI-IV metrics; Fig. 3 shows holdout inference.',
    links: [
      ['IEEE MLSP 2025 · doi:10.1109/MLSP62443.2025.11204235', 'https://doi.org/10.1109/MLSP62443.2025.11204235'],
      ['Code and data · github.com/jeetblahiri/MicroWaveNet', 'https://github.com/jeetblahiri/MicroWaveNet'],
    ],
  },
  icassp: {
    short: 'Lahiri et al. · IEEE ICASSP 2026',
    title: 'Femtomodels for EEG artifact removal: a parameter lower-bound for generalisable EOG denoising',
    cite: 'J. B. Lahiri, A. Kulkarni, S. Panwar · IEEE ICASSP 2026',
    detail:
      '143 convolutional autoencoders (conv3–conv6; 120 from the sweep ch ∈ {1,2,4,8}, s ∈ {1,2,4}, g ∈ {1,2,4,8}, g ≤ ch, plus 23 higher-capacity variants), 41 to 66,721 parameters, trained with MSE for 50 epochs. ' +
      'In-domain: EEGDenoiseNet EOG, 30k training and 4k test pairs, SNR −7 to +2 dB. External: ~5k pairs built from BCI Competition IV 2a (EOG > ±2σ events mixed at −3 to +3 dB). ' +
      'The scatterplot plots all 143 rows of FINAL_COMBINED_METRICS_143.csv. The plateau and the bound P_sat = κ(rC + r²L) are specific to ocular artifacts.',
    links: [
      ['IEEE ICASSP 2026 · doi:10.1109/ICASSP55912.2026.11462844', 'https://doi.org/10.1109/ICASSP55912.2026.11462844'],
      ['Code · github.com/jeetblahiri/femtoeogclean', 'https://github.com/jeetblahiri/femtoeogclean'],
    ],
  },
  bonn: {
    short: 'Lahiri et al. · J. Neural Eng. 2025',
    title: 'Evaluating the clinical readiness of artificial intelligence in EEG-based epilepsy diagnosis',
    cite: 'J. B. Lahiri, P. Agarwal, S. Kushwaha, M. Singh, S. Panwar · J. Neural Eng. 22, 066026 (2025)',
    detail:
      'Five reproduced models (LBP, time–frequency ANN, 11-layer CNN, SeizureNet, CNN–LSTM) trained on Bonn AB vs CD with ten-fold CV. ' +
      'Experiment 1 tested the frozen models on 400 segments (200 interictal from five people with epilepsy, 200 from five healthy controls) of a curated 30-person, 19-channel scalp cohort from Max Super Speciality Hospital (Table 2). ' +
      'Experiment 2 retrained on single-channel segments of that cohort with and without subject overlap (Tables 3–4, bootstrap 95 % CIs). All values are segment-level.',
    links: [
      ['J. Neural Eng. 2025 · doi:10.1088/1741-2552/ae2714', 'https://doi.org/10.1088/1741-2552/ae2714'],
      ['Andrzejak et al. (2001) · Phys. Rev. E 64, 061907 (the Bonn dataset)', 'https://doi.org/10.1103/PhysRevE.64.061907'],
    ],
  },
  ics: {
    short: 'Lahiri et al. · J. Neural Eng. 2026',
    title: 'Robust multi-centre interictal EEG biomarker for distinguishing epilepsy from mimickers',
    cite: 'J. B. Lahiri, P. Agarwal, S. Kushwaha, M. Singh, S. Panwar · J. Neural Eng. (2026)',
    detail:
      'Retrospective routine interictal EEG from 448 people at two tertiary centres (IHBAS 230, MAX 218; balanced epilepsy/mimicker). 19 common channels, average reference, 0.5–40 Hz, 125 Hz, non-overlapping 10 s epochs (138,581 total). ' +
      '13 ICS features per epoch; Stage 1 ℓ2 logistic regression per epoch; Stage 2 logistic regression on 31 subject-level inputs; five-fold subject-wise CV with all scaling fitted on training subjects. ' +
      'Tables 1–4 supply cohort, within-centre, recording-length and ablation results. Effect sizes and sampling-rate curves shown here are read from the published figures (≈ ±0.01).',
    links: [['J. Neural Eng. 2026 · doi:10.1088/1741-2552/ae7906', 'https://doi.org/10.1088/1741-2552/ae7906']],
  },
};
