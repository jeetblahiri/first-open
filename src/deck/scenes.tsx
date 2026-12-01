import type { SceneDef } from './types';
import { Cover, Question, Cortex, Dipole, Volume } from '../scenes/origins';
import { Artifacts, MicroWaveNet, MwnResults } from '../scenes/denoise';
import { FemtoSweep, Capacity, Fidelity } from '../scenes/capacity';
import { Mimics, Bonn, Transfer, Leakage } from '../scenes/validity';
import { Cohort, Pipeline, IcsScene, TwoStage } from '../scenes/clinical';
import { Confound, Discrimination, Robustness } from '../scenes/evidence';
import { Discussion, Thanks } from '../scenes/outlook';

// The talk, scene by scene. `say` is projected; `note` appears only in the presenter window.
export const SCENES: SceneDef[] = [
  /* ------------------------------------------------------------ 1 · origins */
  {
    id: 'cover', chapter: 0, name: 'Title', layout: 'full', Figure: Cover,
    beats: [{ say: 'First Open Seminar · Towards deployable EEG tools for diagnosing epilepsy from its mimickers', note: 'Welcome the committee and audience. One sentence of motivation: a person with seizure-like events needs the right diagnosis, and routine EEG is the most widely available test. Everything on screen is live — invite questions at any figure. Press → to begin.' }],
  },
  {
    id: 'question', chapter: 0, name: 'The question', kicker: 'The question', layout: 'wide', Figure: Question,
    title: <>Which parts of a recording can we <em>trust</em>?</>,
    beats: [
      { say: <>A routine scalp EEG is recorded <b>between</b> events. Can it add evidence about <b>a new patient</b> — epilepsy, or one of its mimickers?</>, note: 'Frame the whole seminar around this one question. Stress “new patient”: the unit of decision is a person the model has never seen.' },
      { say: <>Four accepted studies follow one recording through the pipeline: what <b>contaminates</b> it, how we <b>validate</b> models on it, and what <b>survives</b> across hospitals.</>, note: 'Walk left to right. Two denoising papers (MLSP 2025, ICASSP 2026), the benchmark audit (JNE 2025) and the two-centre biomarker (JNE 2026). Cards are clickable if someone asks to jump.' },
      { say: <>The common thread is <b>deployability</b>: models small enough to run where EEG is recorded, evaluated the way they would be used.</>, note: 'Define deployable in two senses — compute and evaluation. These two senses return in every chapter.' },
    ],
  },
  {
    id: 'cortex', chapter: 0, name: 'Cortical surface', kicker: 'Signal origins', layout: 'wide', Figure: Cortex,
    title: <>A folded sheet of <em>cortex</em></>,
    beats: [
      { say: <>Start at the source: the cortical surface of one hemisphere — a folded sheet only a few millimetres thick.</>, note: 'This is the real fsaverage5 template surface, not a drawing. Drag to rotate if asked. Point out frontal, temporal and occipital lobes with the landmark buttons.' },
      { say: <>Gyral crowns face the skull; sulcal walls fold away from it. A source’s <b>orientation</b> relative to the scalp shapes how strongly it is seen.</>, note: 'Gyri/sulci colouring is the FreeSurfer sulcal-depth map. Radially oriented sources on gyral crowns dominate scalp EEG; tangential sources in sulcal walls contribute less and partly cancel.' },
      { say: <>Magnify the marked patch. Its pyramidal cells are aligned perpendicular to the surface — the arrangement that lets their currents <b>add</b>.</>, note: 'Transition: what makes a patch visible at the scalp is not activity per se but synchronous activity of aligned cells. Next scene makes that quantitative.' },
    ],
    sources: ['anatomy'],
  },
  {
    id: 'dipole', chapter: 0, name: 'Synchrony', kicker: 'Signal origins', layout: 'wide', Figure: Dipole,
    title: <>Synchrony makes a <em>signal</em></>,
    beats: [
      { say: <>Each pyramidal cell’s synaptic current forms a tiny dipole along its apical dendrite. One cell is invisible at the scalp.</>, note: 'Preset shows N = 1. Amber/teal colouring shows the sign of the dendritic current over time (slowed ×10).' },
      { say: <>Add cells with <b>random</b> timing: the summed dipole grows only as <b>√N</b>. Currents largely cancel.</>, note: 'For random phases, E|Σe^{iθ}|² = N, so RMS ∝ √N. Point at the dot sitting near the √N line.' },
      { say: <>Synchronise them and it grows as <b>N</b>. Scalp EEG is dominated by synchronous activity, not by how many cells are active.</>, note: 'Slide synchrony live. Talking point: scalp-visible interictal spikes are thought to need roughly ≥10 cm² of synchronously active cortex (Tao et al., Epilepsia 2005) — say “of the order of”, not a precise threshold.' },
    ],
    sources: ['anatomy'],
  },
  {
    id: 'volume', chapter: 0, name: 'Volume conduction', kicker: 'Signal origins', layout: 'wide', Figure: Volume,
    title: <>From cortex to <em>scalp</em></>,
    beats: [
      { say: <>One source sets up a potential throughout the head. Between cortex and electrode lie CSF, skull and scalp — and the skull conducts roughly <b>80× less</b> than scalp.</>, note: 'Conductivities shown are the classical textbook values (Rush & Driscoll three-shell ratio). The model is qualitative: homogeneous dipole field plus angular smoothing for the skull.' },
      { say: <>Drag the source or rotate it. The scalp sees a <b>blurred, attenuated</b> version of the cortical field.</>, note: 'Drag the dipole toward a sulcal-wall-like tangential orientation and show the bars flip sign across the midline.' },
      { say: <>A channel is a <b>voltage difference</b>. Change the reference and the same source produces a different trace.</>, note: 'Toggle Cz / linked ears / average. Same brain, different numbers — this is why the clinical study harmonised to one montage and the average reference.' },
      { say: <>An <b>intracranial</b> contact sits inside the skull: far larger amplitudes and sharper, more focal activity. Keep this in mind for the Bonn benchmark.</>, note: 'The violet trace is a cortical contact: an order of magnitude larger, with fast components the scalp smooths away. Plant the seed: comparing scalp healthy EEG with intracranial epileptic EEG compares acquisition as much as disease.' },
    ],
    sources: ['anatomy'],
  },
  /* --------------------------------------------------------- 2 · denoising */
  {
    id: 'artifacts', chapter: 1, name: 'Artifact mixer', kicker: 'Artifact removal', layout: 'wide', Figure: Artifacts,
    title: <>What else reaches the <em>electrodes</em>?</>,
    beats: [
      { say: <>Start from a known neural trace. Everything else the electrode picks up is contamination.</>, note: 'Teal is the clean neural reference, known because this is a simulation (1/f background with a 10 Hz alpha peak, ~20 µV RMS).' },
      { say: <>A <b>blink</b> adds a large, slow frontal deflection that overlaps delta and theta in frequency.</>, note: 'Ask the audience to predict the blink’s spectrum first. Point to the low-frequency rise in the spectrum.' },
      { say: <>Jaw tension adds broadband <b>muscle</b> activity; add the heartbeat, an electrode pop and <b>50 Hz</b> mains — in real recordings they co-occur.</>, note: 'EMG spreads from ~20 to 100 Hz, mains is a single line at 50 Hz (India), ECG has a 1.25 Hz rate here. Most published denoisers handle one or two of these; MicroWaveNet targets all five together.' },
      { say: <>Benchmarks mix at a controlled <b>SNR</b>. MicroWaveNet trained across −3 to +3 dB; at 0 dB the artifact carries as much power as the brain.</>, note: 'Slide the SNR: −3 dB means twice the artifact power of the brain signal. This is how the 1.2 M training pairs were generated from EEGDenoiseNet.' },
    ],
    sources: ['mlsp'],
  },
  {
    id: 'microwavenet', chapter: 1, name: 'MicroWaveNet', kicker: 'Artifact removal', venue: 'IEEE MLSP 2025', layout: 'wide', Figure: MicroWaveNet,
    title: <>MicroWaveNet: separate the <em>scales</em></>,
    beats: [
      { say: <>One channel, five artifact types that can co-occur, and a budget of about <b>60,000 parameters</b>.</>, note: 'Constraints first: single channel (wearables, real time), multiple simultaneous artifacts, and an edge-sized parameter budget. 1.1 M of 1.2 M generated pairs used for training; 50,000 held out.' },
      { say: <>A learnable <b>three-band front-end</b> splits the input into low, mid and high regimes — supervised against a complex-Morlet wavelet transform.</>, note: 'The live panel uses fixed Morlet-shaped filters to show the idea; in the network the depth-wise kernels and centre frequencies are learned. The wavelet tensor is also matched to CWT coefficients with Soft-DTW.' },
      { say: <>Two encoder–decoder paths with <b>CBAM</b> attention estimate the clean EEG and the artifact separately; skip connections carry detail.</>, note: 'Hover blocks for tensor shapes. The artifact output is a design choice for interpretability: you can inspect what was removed.' },
      { say: <>Training balances Soft-DTW, MSE and MAE with <b>learned uncertainty weights</b>, plus a wavelet-domain alignment loss.</>, note: 'Soft-DTW tolerates small temporal misalignment; MSE enforces amplitude; MAE is robust to outliers. Kendall & Cipolla log-variance weighting avoids hand-tuning the mix.' },
    ],
    sources: ['mlsp'],
  },
  {
    id: 'mwn-results', chapter: 1, name: 'MicroWaveNet results', kicker: 'Artifact removal', venue: 'IEEE MLSP 2025', layout: 'wide', Figure: MwnResults,
    title: <>Does it <em>generalise</em>?</>,
    beats: [
      { say: <>On held-out mixtures, the reconstruction follows the clean target through muscle bursts and slow transients.</>, note: 'Published Fig. 3. Grey = clean target, green = contaminated input, blue = reconstruction. Switch between the two holdout examples.' },
      { say: <>On ocular-contaminated <b>BCI-IV 2a</b> recordings — a different dataset — correlation falls from <b>0.932</b> to <b>0.656</b>.</>, note: 'Table 2. Every metric degrades under dataset shift (SDR 11.1 → 2.5 dB). Be candid: this gap is the motivation for the next paper.' },
      { say: <>Against published denoisers on EEGDenoiseNet, accuracy is comparable at a fraction of the size: <b>60k</b> versus 0.8–38 M parameters.</>, note: 'Table 1. Compare only within each SNR protocol. CT-DCENet and FLANet are more accurate but 150–600× larger; DeepSeparator is smaller but much worse.' },
    ],
    sources: ['mlsp'],
  },
  {
    id: 'femto-sweep', chapter: 1, name: 'Capacity sweep', kicker: 'Artifact removal', venue: 'IEEE ICASSP 2026', layout: 'wide', Figure: FemtoSweep,
    title: <>How many parameters are <em>enough</em>?</>,
    beats: [
      { say: <>Narrow the task to <b>ocular</b> artifacts and train <b>143</b> convolutional denoisers, from 41 to 66,721 parameters. Start with the smallest.</>, note: 'Each dot is one trained model (all 143 rows of the results CSV). x is logarithmic. Ask: where would you stop adding capacity?' },
      { say: <>Accuracy rises quickly, then flattens: beyond roughly <b>2,000 parameters</b> the gains are marginal.</>, note: 'The green step line is the best model within each budget — computed from the data. Hover any dot for depth, width, groups and scale.' },
      { say: <>Under dataset shift, size does not help: on BCI-IV, the 2,561-parameter <b>FemtoEOGClean</b> (CC 0.730) beats the 66,721-parameter model (0.670).</>, note: 'Switch metric to T-RRMSE or SDR if asked; the conclusion holds. FEOGC was chosen for best aggregate rank across both datasets.' },
      { say: <>In-domain it matches the 36k model (CC <b>0.9191</b> vs 0.9192) at one-fourteenth the size — at least 100× smaller than typical published denoisers.</>, note: 'Paper Table 1: differences < 10⁻³ in-domain. Three seeds per model; average run-to-run deviation 0.0007 in CC.' },
    ],
    sources: ['icassp'],
  },
  {
    id: 'capacity', chapter: 1, name: 'Capacity theory', kicker: 'Artifact removal', venue: 'IEEE ICASSP 2026', layout: 'wide', Figure: Capacity,
    title: <>Why a small model <em>suffices</em></>,
    beats: [
      { say: <>Model the recording as clean EEG plus a few ocular sources: <b>x = s + Bu</b>, with u of rank r.</>, note: 'Assumptions: second-order stationary, uncorrelated s and u, invertible S_ss. EOG is spatially low-rank (r ∈ {1, 2}) and band-limited.' },
      { say: <>The optimal linear denoiser is the identity minus a <b>rank-r correction</b> on the ocular band — a spatial projector plus a short temporal filter.</>, note: 'Woodbury identity on the Wiener filter. Proposition 2: an FIR of L = O(1/Δf) taps approximates it uniformly.' },
      { say: <>That operator needs at most <b>rC + r²L</b> degrees of freedom; with CNN overhead κ, <b>P<sub>sat</sub> = κ(rC + r²L)</b> lands in the low thousands.</>, note: 'Use the sliders. The defaults (r = 1, C = 1, L = 128, κ = 16) are illustrative choices, not fitted values; the paper only claims “low thousands”.' },
      { say: <>Past P<sub>sat</sub>, approximation error is gone and estimation error, growing like √(P/n), dominates — the <b>plateau</b>.</>, note: 'Schematic curves, not fitted. The bound is specific to ocular artifacts; muscle and other artifacts need their own assumptions and measurements.' },
    ],
    sources: ['icassp'],
  },
  {
    id: 'fidelity', chapter: 1, name: 'Cost of cleaning', kicker: 'Artifact removal', layout: 'split', Figure: Fidelity,
    title: <>What does cleaning <em>cost</em>?</>,
    beats: [
      { say: <>A blink and a slow neural rhythm share the same low frequencies. Because this signal is synthetic, the true neural part is known.</>, note: 'Preset: almost no filtering. The removed component (amber, bottom row) is near zero.' },
      { say: <>Raise the high-pass cutoff: the blink shrinks — but so does the slow brain rhythm. Every point on the curve trades one error for the other.</>, note: 'Both percentages are exact energy ratios against ground truth. The curve is traced by sweeping the cutoff.' },
      { say: <>The clinical study chose <b>minimal, reproducible</b> preprocessing — 0.5–40 Hz, no ICA, no manual rejection — and reports residual artifacts as a limitation.</>, note: 'Bridge to chapter 3. Rationale: identical, auditable processing at both hospitals matters more for cross-centre validity than aggressive cleaning tuned to one site.' },
    ],
    sources: ['ics'],
  },
  /* ------------------------------------------------------------ 3 · validity */
  {
    id: 'mimics', chapter: 2, name: 'Epilepsy and its mimickers', kicker: 'Diagnostic validity', layout: 'split', Figure: Mimics,
    title: <>A patient arrives <em>between events</em></>,
    beats: [
      { say: <>A witness describes a collapse with shaking. By the time of the appointment, the event is over.</>, note: 'Illustrative vignette. Drag the EEG marker: even placed anywhere, 30 minutes is ~0.01 % of a six-month history.' },
      { say: <>Epilepsy, functional seizures, syncope and other paroxysmal disorders can all present this way — and call for <b>different treatment</b>.</>, note: 'Click cards for management implications. Harms: unnecessary antiseizure drugs, driving restrictions, teratogenic risk; or a missed cardiac cause.' },
      { say: <>Errors are common: <b>5–30 %</b> misdiagnosis even in tertiary centres; <b>20–40 %</b> of monitoring-unit admissions turn out non-epileptic.</>, note: 'Figures as cited in the JNE 2026 introduction (Benbadis 2007; LaFrance et al. 2013). Video-EEG is the gold standard but scarce, especially in low- and middle-income settings.' },
      { say: <>Epileptiform discharges are absent in up to <b>half</b> of first routine EEGs. Can the <b>background</b> itself carry evidence about the person?</>, note: 'This defines the target: classify the person from interictal background, not detect seizures.' },
    ],
    sources: ['ics'],
  },
  {
    id: 'bonn', chapter: 2, name: 'The Bonn benchmark', kicker: 'Diagnostic validity', venue: 'J. Neural Eng. 2025', layout: 'wide', Figure: Bonn,
    title: <>What did the benchmark <em>measure</em>?</>,
    beats: [
      { say: <>The Bonn dataset: <b>500</b> single-channel segments in five sets of 100 — the de facto benchmark, with over <b>3,000</b> studies in six years.</>, note: 'Released 2001 to study nonlinear deterministic structure — not designed for diagnosis. Near-perfect accuracies have been reported on it for two decades.' },
      { say: <>Sets A and B: five <b>healthy volunteers</b>, scalp electrodes. Sets C, D and E: five <b>people with epilepsy</b>, intracranial electrodes.</>, note: 'Hover the sets. C: hippocampal formation of the opposite hemisphere; D: within the epileptogenic zone; E: seizures.' },
      { say: <>The usual healthy-vs-interictal task (<b>AB vs CD</b>) is perfectly confounded with recording site. A classifier can win without learning anything about epilepsy.</>, note: 'Recall the intracranial contact from chapter 1. Also: no subject identifiers, so segment-level splits leak people across folds.' },
    ],
    sources: ['bonn'],
  },
  {
    id: 'transfer', chapter: 2, name: 'Bonn → new cohort', kicker: 'Diagnostic validity', venue: 'J. Neural Eng. 2025', layout: 'wide', Figure: Transfer,
    title: <>Change the test, keep the <em>model</em></>,
    beats: [
      { say: <>Five published models, faithfully reproduced: on Bonn they reach <b>94–100 %</b> accuracy.</>, note: 'Three eras: LBP statistics, time–frequency ANN, and three deep networks. Authors were contacted where code was not public.' },
      { say: <>Frozen, and tested on scalp EEG from five people with epilepsy and five healthy controls at Max hospital, accuracy falls to <b>42–53 %</b>.</>, note: 'Ask for predictions before revealing. 400 segments, same 0.5–40 Hz preprocessing as Bonn. Roughly chance.' },
      { say: <>Look inside: several models <b>collapse to one class</b>. The deep CNN detects 0.97 % of epilepsy segments; the time–frequency model calls almost everything epilepsy.</>, note: 'Switch models: CNN-LSTM 4 % sensitivity; TF 4 % specificity. Accuracy alone hides this.' },
    ],
    sources: ['bonn'],
  },
  {
    id: 'leakage', chapter: 2, name: 'Subject leakage', kicker: 'Diagnostic validity', venue: 'J. Neural Eng. 2025', layout: 'wide', Figure: Leakage,
    title: <>Keep each person on <em>one side</em></>,
    beats: [
      { say: <>Retrain on the scalp cohort itself. If segments from the <b>same people</b> appear in training and test, accuracy looks excellent — up to <b>96.5 %</b>.</>, note: '13,000 training segments per class from 10 people each; holdout of 1,000 per class drawn from the same people. Red outlines mark people who appear on both sides.' },
      { say: <>Hold out <b>whole people</b> — five new patients and five new controls — and the same models fall to <b>41–53 %</b>.</>, note: 'Same models, same data volume, only the split changes. Deep models drop most: they memorise individuals.' },
      { say: <>AUC tells the same story: SeizureNet falls from <b>0.993</b> to <b>0.364</b> — below chance. The models had learned the people, not the disease.</>, note: 'Bootstrap 95 % CIs shown. Takeaway for the next chapter: hold out people, use comparable acquisition, and test externally.' },
    ],
    sources: ['bonn'],
  },
  /* ------------------------------------------------------------ 4 · clinical */
  {
    id: 'cohort', chapter: 3, name: 'Two-centre cohort', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'split', Figure: Cohort,
    title: <>Two hospitals, <em>448 people</em></>,
    beats: [
      { say: <><b>IHBAS</b> contributed 230 people and <b>MAX</b> 218, each balanced between epilepsy and mimickers, with diagnoses from full clinical evaluation.</>, note: 'Two tertiary centres in Delhi with different populations and protocols — deliberately, to test transfer. Labels from history, examination, home video and selective video-EEG.' },
      { say: <>Both groups are deliberately <b>heterogeneous</b> — the full spectrum of epilepsies and mimickers seen in tertiary practice.</>, note: 'Subtype labels describe breadth; subtype counts are too small for subtype-specific models. The target is the upstream binary decision.' },
      { say: <>Routine recordings yield <b>138,581</b> ten-second epochs — but every prediction, and every validation split, belongs to a <b>person</b>.</>, note: 'Note the epochs-per-person spread at MAX (682 ± 1035). Foreshadow: recording length will matter.' },
    ],
    sources: ['ics'],
  },
  {
    id: 'pipeline', chapter: 3, name: 'Preprocessing', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'wide', Figure: Pipeline,
    title: <>One pipeline for <em>both</em> centres</>,
    beats: [
      { say: <>Harmonise to the <b>19</b> scalp channels common to both centres and re-reference to their <b>average</b>.</>, note: 'Legacy labels T3/T4/T5/T6 renamed T7/T8/P7/P8. Mastoids and polygraphy dropped. EDF headers did not encode the physical reference — another reason to re-reference.' },
      { say: <>Band-pass <b>0.5–40 Hz</b> and resample to <b>125 Hz</b>. No ICA, no automated or manual epoch rejection.</>, note: 'IHBAS was exported at 256 Hz, MAX mostly at 125 Hz. Feature z-scoring happens later, inside cross-validation.' },
      { say: <>Cut non-overlapping <b>10-s epochs</b>: 19 channels × 1,250 samples each.</>, note: 'Drag the epoch slider. Ten seconds matches how clinicians page through background EEG and gives stable spectra (two 4-s Welch windows with overlap fit comfortably).' },
    ],
    sources: ['ics'],
  },
  {
    id: 'ics', chapter: 3, name: 'Interictal Clinical Signature', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'wide', Figure: IcsScene,
    title: <>Thirteen numbers per <em>epoch</em></>,
    beats: [
      { say: <><b>Spectral slowing</b>: relative δ, θ, α, β power and slowing ratios — globally and over frontal, temporal and occipital channels.</>, note: 'Everything here is computed live in the browser from a synthetic 19-channel epoch using the paper’s equations. Raise “Slowing” and watch the slowing indices and relative θ rise.' },
      { say: <><b>Posterior rhythm</b>: the occipital peak between 7 and 14 Hz — a PDR proxy, since eye state was not annotated — and left–right alpha asymmetry.</>, note: 'Move “Alpha peak” and the PDR estimate follows on the 0.25 Hz Welch grid. Asymmetry is (P_O1 − P_O2)/(P_O1 + P_O2).' },
      { say: <><b>Complexity</b>: permutation entropy of ordinal patterns. <b>Synchrony</b>: mean absolute inter-channel correlation and the spread of node strengths.</>, note: '“Irregularity” raises permutation entropy; “Coupling” raises mean |R|. The heatmap is the 19×19 correlation matrix.' },
      { say: <>In the cohort the most separable single features were the <b>occipital peak</b>, <b>permutation entropy</b> and <b>relative θ</b> — |d| ≈ 0.3–0.5. No single number decides.</>, note: 'Effect sizes read from Fig. 6: PDR 0.43/0.42, PE 0.33/0.48, θ 0.46/0.29 (IHBAS/MAX). Small effects individually; the combination and aggregation over many epochs carry the signal.' },
    ],
    sources: ['ics'],
  },
  {
    id: 'two-stage', chapter: 3, name: 'Two-stage model', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'wide', Figure: TwoStage,
    title: <>From epochs back to the <em>person</em></>,
    beats: [
      { say: <><b>Stage 1</b>: a logistic regression turns each epoch’s 13 standardised features into an epoch-level probability.</>, note: 'The strip shows one illustrative person’s epoch probabilities (synthetic). Slide the fraction of abnormal-looking epochs.' },
      { say: <><b>Stage 2</b>: summarise the person — mean and SD of each feature (26) plus five summaries of the epoch probabilities — into <b>31 inputs</b> for a second logistic regression.</>, note: 'Tail summaries: mean, SD, 90th and 95th percentiles, mean of the top 20 %. Motivation: occasional abnormal epochs might carry signal.' },
      { say: <>Everything is fitted inside <b>five-fold subject-wise</b> cross-validation: scaling and both models only ever see training people.</>, note: 'Hyperparameters fixed a priori (C = 1.0, lbfgs), so no nested CV was needed. CIs from 1,000 subject-level bootstrap resamples.' },
      { say: <>Ablation: removing the five probability summaries changes AUC by <b>+0.002</b> (IHBAS) and <b>−0.007</b> (MAX); both CIs include zero.</>, note: 'Honest result: the 26 feature summaries carry the signal; Stage-1 posteriors are linear in the same features, so they are largely redundant.' },
    ],
    sources: ['ics'],
  },
  {
    id: 'confound', chapter: 3, name: 'Recording-length confound', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'wide', Figure: Confound,
    title: <>The hidden predictor: recording <em>length</em></>,
    beats: [
      { say: <>At IHBAS both groups were recorded for about 23–24 minutes. At MAX, epilepsy recordings averaged <b>114</b> minutes and mimickers <b>49</b>.</>, note: 'A 2.3-fold difference at MAX reflecting clinical workflow, not physiology. Ask: what will a model learn if length is available?' },
      { say: <>With length as a predictor, a model trained at IHBAS and tested at MAX ranked people in <b>reverse</b>: AUC <b>0.360</b>.</>, note: 'Toggle “Length excluded”. The side panel is a teaching calculation from Table 1 means/SDs under a log-normal assumption — clearly not a study result.' },
      { say: <>Exclude length and transfer becomes <b>symmetric</b>: 0.725 in both directions. Truncating every recording to 10, 20 or 30 minutes gives <b>0.70–0.73</b>.</>, note: 'Hover a series. Within-centre AUCs barely change with truncation: the first 10–20 minutes contain the information. Methodological template: test candidate confounds by exclusion and by standardisation.' },
    ],
    sources: ['ics'],
  },
  {
    id: 'discrimination', chapter: 3, name: 'Discrimination', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'wide', Figure: Discrimination,
    title: <>How well does it <em>separate</em>?</>,
    beats: [
      { say: <><b>AUC</b> is the probability that a random person with epilepsy scores higher than a random person with a mimicker. 0.5 is chance; below 0.5 the ranking is reversed.</>, note: 'Binormal explainer (equal variance). Click presets: 0.723, 0.790, and the inverted 0.360. Move the threshold to trade sensitivity for specificity.' },
      { say: <>Within each centre, without recording length: AUC <b>0.723</b> (0.655–0.783) at IHBAS and <b>0.790</b> (0.722–0.845) at MAX.</>, note: 'Published ROC curves from out-of-fold predictions. Mean |d| was higher at IHBAS, so MAX’s advantage arises at subject-level aggregation, not feature separability.' },
      { say: <>At a 0.5 threshold that is 66 % and 72 % accuracy — <b>decision support</b> across a broad range of thresholds, not a stand-alone diagnosis.</>, note: 'Decision curves: positive net benefit for thresholds ≈ 0.15–0.75. Calibration reasonable, slight under-confidence mid-range.' },
    ],
    sources: ['ics'],
  },
  {
    id: 'robustness', chapter: 3, name: 'Sampling-rate robustness', kicker: 'Clinical evidence', venue: 'J. Neural Eng. 2026', layout: 'wide', Figure: Robustness,
    title: <>Does it survive a cheaper <em>recording</em>?</>,
    beats: [
      { say: <>Clinical systems differ in sampling rate. The whole pipeline was rerun after resampling every epoch from 125 Hz down to 1 Hz.</>, note: 'Polyphase resampling with anti-aliasing; features recomputed with adjusted spectral parameters; fixed fold assignments.' },
      { say: <>Down to <b>20 Hz</b>, AUC stays within about 0.03 of baseline at both centres; it degrades below 10 Hz as faster rhythms disappear.</>, note: 'Slide the rate. At 20 Hz β is already gone and α is clipped, yet discrimination holds — relevant for low-cost or legacy systems.' },
    ],
    sources: ['ics'],
  },
  /* ------------------------------------------------------------- 5 · outlook */
  {
    id: 'discussion', chapter: 4, name: 'Discussion', layout: 'full', Figure: Discussion,
    beats: [
      { say: 'What can we trust in a new patient? A checklist built by the four studies.', note: 'Read the checklist briefly; click an item to jump back if a question needs it.' },
      { say: 'What it does not show yet.', note: 'State limitations plainly before anyone asks: retrospective, two centres, heterogeneous acquisition, no state labels, residual artifacts.' },
      { say: 'Next: prospective, multi-centre evaluation.', note: 'Close on the forward plan, then move to questions.' },
    ],
  },
  {
    id: 'thanks', chapter: 4, name: 'Thank you', layout: 'full', Figure: Thanks,
    beats: [{ say: 'Thank you · questions and discussion', note: 'Thank the supervisor, co-authors, clinical teams and patients. Keep the overview (O) handy to jump to any scene during questions.' }],
  },
];
