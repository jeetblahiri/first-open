# First Open Seminar — interactive presentation

**Towards deployable EEG tools for diagnosing epilepsy from its mimickers**
Jeet Bandhu Lahiri (D23146) · Ph.D. Scholar, School of Computing and Electrical Engineering, IIT Mandi · Supervisor: Dr. Siddharth Panwar

A 23-scene, step-by-step web presentation in which every figure is live: a WebGL cortical surface, a synchronous-dipole simulation, a layered head model, an artifact mixer with live spectra and SNR, all 143 femtomodels, an oracle Wiener-filter explorer, the capacity bound, the Bonn audit, subject-leakage results, and the 13 Interictal Clinical Signature features computed in the browser from a synthetic 19-channel epoch.

---

## Run it (no installation)

Open **`dist/index.html`** — double-click it. The whole seminar is one self-contained file (≈1.7 MB): fonts, figures, data and code are inlined, so it runs offline from a laptop or USB stick. Chrome or Edge in full screen is recommended for presenting; Firefox and Safari also work.

## Presenting

| Key | Action |
|---|---|
| `→` `↓` `Space` `PageDown` | next step (presentation clickers work) |
| `←` `↑` `PageUp` | previous step |
| scroll / swipe | one step per gesture |
| `N` | presenter window: notes, timer, clock, next step, jump list (drives the main window) |
| `O` | overview of all scenes |
| `1`–`5` | jump to a chapter |
| `F` | full screen |
| `T` | light “projector” theme for bright rooms |
| `L` | laser pointer |
| `B` or `.` | black screen |
| `Home` / `End` | first / last scene |
| `?` | shortcuts |

* The stage is laid out at 1600 × 900 and scaled to any screen, so it looks the same on every projector. On phones it switches to a scrolling reading layout.
* Each scene has steps. Moving to a step re-applies that step’s preset, so you can play with any control and the next click restores the planned view.
* Sliders give keyboard focus back after a mouse drag, and `PageUp`/`PageDown` always move the deck, so a clicker never gets “stuck” in a control.
* Every slide has a deep link, e.g. `index.html#/confound/2`. Refreshing keeps your place.
* Open the presenter window with `N` (allow pop-ups if the browser asks), drag it to your laptop screen and keep the main window on the projector.

## Develop

Requires Node.js 18+.

```bash
npm install
npm run dev        # live-reloading dev server at http://localhost:5173
npm run build      # type-check, then write the single-file build to dist/index.html
npm run preview    # serve the built file at http://localhost:4173
```

### Where things live

```
src/
  deck/scenes.tsx     ← all on-screen text and presenter notes, scene by scene (edit here)
  deck/sources.ts     ← citations, DOIs and provenance shown in the “Source” dialogs
  deck/Presenter.tsx  ← presenter window
  App.tsx             ← navigation engine (keys, wheel, touch, hash links, overview, themes)
  scenes/             ← the interactive figures, one file per chapter
    origins.tsx         cover, roadmap, cortex, synchrony, volume conduction
    denoise.tsx         artifact mixer
    capacity.tsx        143-model sweep, Wiener-filter explorer, capacity bound, cost of cleaning
    validity.tsx        mimickers, Bonn, Bonn → new cohort, subject leakage
    clinical.tsx        cohort, preprocessing, ICS features, two-stage model
    evidence.tsx        recording-length confound, AUC/ROC, sampling-rate robustness
    outlook.tsx         discussion checklist, thank-you
  lib/dsp.ts          FFT, Welch PSD (scipy-equivalent), filters, permutation entropy, statistics
  lib/eeg.ts          synthetic EEG / artifact generators, 10–20 montage
  lib/ics.ts          the 13 ICS features, implemented from the JNE 2026 equations
  components/         Brain (WebGL + software fallback), canvas/SVG chart helpers, controls
  data/               fsaverage5 mesh; FINAL_COMBINED_METRICS_143.csv as JSON
  assets/             fonts and published figure images
```

## What is data and what is a teaching model

Every figure carries a tag saying which it is.

| Shown as | Source |
|---|---|
| **Published values** (tables, AUCs, accuracies, CIs, cohort counts) | Typed from the papers: ICASSP 2026 Table 1; JNE 2025 Tables 2–4; JNE 2026 Tables 1–4 and Fig. 1 |
| **143-model sweep** | All rows of `FINAL_COMBINED_METRICS_143.csv` (CC, T-RRMSE, SDR for both datasets) |
| **Effect sizes** (ICS scene) and **AUC vs sampling rate** | Read off the published figures (≈ ±0.01); their means reproduce the published mean \|d\| (0.162 / 0.143) |
| **ICS feature values** | Computed live with the paper’s equations, on a *synthetic* 19-channel epoch |
| Cortex | FreeSurfer fsaverage5 pial surface + sulcal depth (Nilearn distribution) |
| Synchrony, head model, artifact mixer, Wiener-filter explorer, cost of cleaning, epoch probabilities, length-only AUC, binormal ROC | Teaching simulations, labelled as such on screen |

Corrections made relative to the earlier draft: the Bonn → external test is described as 400 segments from 5 + 5 people of the 30-person cohort.

Scope: the artifact-removal chapter presents the ICASSP 2026 femtomodel study only. The Wiener-filter scene is a single-channel oracle teaching model of the operator analysed in that paper (Woodbury form, L = O(1/Δf)); its spectra come from the simulated signals, not from the paper's data.

## Live version and GitHub Pages

The seminar is published at **https://jeetblahiri.github.io/first-open/**.

Every push to `main` runs `.github/workflows/deploy.yml`, which installs dependencies, runs `npm run build` and deploys `dist/` to GitHub Pages (repository Settings → Pages → Source: *GitHub Actions*). `dist/` is also committed so the offline file can be downloaded straight from the repository.

## Credits and licences

* Fonts: DM Sans and Instrument Serif, SIL Open Font License (`public/licenses/`).
* Cortical surface: FreeSurfer fsaverage5 via Nilearn (`public/licenses/nilearn-license.txt`).
* Published figures and results © their respective publishers; see the in-app Source dialogs for DOIs.
* Co-authors: Arvasu Kulkarni, Puneet Agarwal (Max Super Speciality Hospital, Saket), Suman Kushwaha and Mridula Singh (IHBAS, Delhi), Siddharth Panwar (IIT Mandi).
