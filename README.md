<p align="center"><picture>
<source media="(max-width: 640px)" srcset="docs/pictures/hero-phone.svg">
<img src="docs/pictures/hero.svg" width="100%" alt="Photo in. Seven probabilities out. A drawn mole under a round lens. The ring around it is a real answer from the model: ordinary mole 75%, actinic keratosis 24%, five others share 1%. 17 ms a photo, 58 photos a second, 2 CPU cores, no GPU. Research demo, not a medical device.">
</picture></p>

<p align="center">
<a href="https://github.com/Janat-Yasser/lesion-classifier-service/actions/workflows/ci.yml"><img src="https://github.com/Janat-Yasser/lesion-classifier-service/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
</p>

<p align="center">
<a href="#run-it">Run it</a> &nbsp;
<a href="#how-it-works">How it works</a> &nbsp;
<a href="#the-melanoma-alarm">The alarm</a> &nbsp;
<a href="#how-sure-is-sure">How sure</a> &nbsp;
<a href="#watching-itself">Drift</a> &nbsp;
<a href="#where-it-fails">Where it fails</a> &nbsp;
<a href="#under-the-hood">Under the hood</a>
</p>

# Lesion classifier service

In my [HAM10000 study](https://github.com/Janat-Yasser/ham10000) I trained a model that tells seven kinds of skin
lesion apart. This repo takes it out of the notebook: **an API that reads one dermatoscope photo and answers with seven
calibrated probabilities**, in a small container that is tested, load-tested on every push, and watched while it runs.

> [!WARNING]
> **Not a medical device.** A research demo trained on HAM10000 (CC BY-NC 4.0). Not for diagnosis.

## Run it

```bash
docker build -t lesion-service .
docker run -p 8000:8000 lesion-service
curl -F "file=@lesion.jpg" localhost:8000/v1/predict
```

This is the answer drawn at the top of the page:

```json
{
  "model_version": "ham10000-effnetb0-lesion-20261108",
  "label": "NV",
  "name": "Melanocytic nevus",
  "probability": 0.7527,
  "probabilities": {
    "MEL": 0.0027, "NV": 0.7527, "BCC": 0.0003, "AKIEC": 0.2383,
    "BKL": 0.0037, "DF": 0.0018, "VASC": 0.0004
  },
  "melanoma": {"probability": 0.0027, "threshold": 0.2646, "flag": false},
  "inference_ms": 20.4,
  "disclaimer": "Research demo trained on HAM10000. Not a medical device; not for diagnosis."
}
```

For the dashboard too, run `docker compose up --build` and open Grafana at http://localhost:3000. Without Docker:
`pip install -r requirements.txt && uvicorn app.main:app`.

## How it works

<p align="center"><picture>
<source media="(max-width: 640px)" srcset="docs/pictures/journey-phone.svg">
<img src="docs/pictures/journey.svg" width="100%" alt="What happens to one photo, in five steps. Check: JPEG or PNG up to 5 MB, anything else gets a clear no. Fit: resized to 224 by 224 exactly like the training photos. Look: EfficientNet-B0 on ONNX Runtime, no PyTorch and no GPU. Calibrate: the raw model says 90% sure, corrected it says 75%. Answer: seven probabilities plus a separate melanoma alarm.">
</picture></p>

Two quiet ways for a deployed model to go wrong are closed off. Photos are prepared exactly as they were in training,
and a test holds that to within 1e-5. And the service refuses to start if the model file isn't the one its card
describes, down to the SHA-256.

## The melanoma alarm

<p align="center"><picture>
<source media="(max-width: 640px)" srcset="docs/pictures/alarm-phone.svg">
<img src="docs/pictures/alarm.svg" width="100%" alt="The alarm catches 19 melanomas that the label gets wrong. All 171 melanomas in the official test set, drawn as one mole each: 117 were labelled melanoma, 19 were labelled something else but the alarm went off, 35 were missed by both. The price: it also went off for 147 of the 1,341 photos that were not melanoma.">
</picture></p>

The label is whichever of the seven scores highest. For melanoma that is the wrong question, so the service asks a second
one: is the melanoma probability above 26%? If so, `melanoma.flag` turns on, whatever the label says.

The threshold was chosen on validation photos to stay quiet for 90% of those without melanoma. On the test photos it
stayed quiet for 89% of them, and caught 80% of the melanomas.

## How sure is sure

<p align="center"><picture>
<source media="(max-width: 640px)" srcset="docs/pictures/sure-phone.svg">
<img src="docs/pictures/sure.svg" width="100%" alt="When it says 85%, it is right 84% of the time. A chart of how sure the model says it is against how often it is right. Raw model: 86% sure, right 66% of the time. Calibrated: 85% sure, right 84% of the time, close to the line where the two are equal.">
</picture></p>

The raw scores are divided by one number, 1.87, chosen on the validation photos, before they become probabilities. The
label never changes, only how loudly it is said. The average gap between how sure it is and how often it is right (the
expected calibration error) falls from 0.084 to 0.014.

## Watching itself

<p align="center"><picture>
<source media="(max-width: 640px)" srcset="docs/pictures/drift-phone.svg">
<img src="docs/pictures/drift.svg" width="100%" alt="Nobody tells it when it is wrong, so it watches its own answers. Two bars compare the mix of answers on the test photos, 62% ordinary mole, with a made-up example of its last 500 answers after the photos change, 38% ordinary mole. A dial shows the drift score, 0.32, in the zone called shifted. Under 0.1 is stable, up to 0.25 is worth a look.">
</picture></p>

`GET /v1/drift` compares the last 500 answers with the ones the model gave on the official test photos. A high score
doesn't prove the model is wrong. It means the photos no longer look like the ones it was tested on, so label a sample
and check it again before trusting the numbers. Below 50 answers it says `not enough data` instead of guessing.

## Where it fails

- **It misses melanomas.** Of the 171 in the test set, it labelled 41 an ordinary mole, and 35 got past both the label
  and the alarm.
- **It has only ever seen dermatoscope photos.** Send it a phone photo of skin and it will still answer, but nothing
  here says how far to trust that answer.
- **HAM10000 is mostly light skin.** How it does on darker skin is unknown.
- **It is right about three times in four.** Balanced accuracy, the average over the seven diagnoses, is 0.744 on the
  test set, with a 95% interval from 0.704 to 0.780.

## Under the hood

<details>
<summary><b>The API</b></summary>
<br>

| | |
|---|---|
| `POST /v1/predict` | One image, multipart field `file`. JPEG or PNG, at most 5 MB (`MAX_UPLOAD_MB`), at least 32 × 32 pixels. |
| `GET /version` | The model card: version, classes, test metrics, data licence, limitations. |
| `GET /v1/drift` | The recent answers compared with the test set. |
| `GET /health` | Liveness, and whether the model loaded. |
| `GET /metrics` | Prometheus metrics. |

Errors are explicit: `415` for files that aren't JPEG or PNG, `413` for files that are too large, `422` for empty,
undecodable or tiny images. Every response carries an `X-Request-ID`, and every request is logged as one JSON line.

</details>

<details>
<summary><b>Metrics, the dashboard and the drift score</b></summary>
<br>

Prometheus scrapes all of these, and the Grafana dashboard draws them:

| Metric | What to watch for |
|---|---|
| `lesion_requests_total{endpoint,status}` | a rise in `4xx` means clients send bad files; any `5xx` is a bug |
| `lesion_request_seconds` | p95 creeping up under steady traffic means the CPU is saturated |
| `lesion_predictions_total{label}` | the class mix; a sudden change is the first sign of new kinds of input |
| `lesion_confidence` | a slide toward low confidence means the inputs look unfamiliar |
| `lesion_input_brightness` | a shift usually means a different camera or lighting, not different patients |
| `lesion_prediction_psi` | the drift score |

The drift score is the population stability index (PSI) of the last 500 answers against the test set:

| PSI | Status | What to do |
|---|---|---|
| below 0.1 | `stable` | nothing |
| 0.1 to 0.25 | `worth a look` | check the brightness and confidence panels; sample a few inputs |
| above 0.25 | `shifted` | label a sample and re-evaluate before trusting the scores |

</details>

<details>
<summary><b>Speed</b></summary>
<br>

The real model on a 2-core machine, ONNX Runtime on CPU, one image per request (`scripts/loadtest.py`):

| concurrency | p50 ms | p95 ms | p99 ms | requests/s | errors |
|---|---|---|---|---|---|
| 1 | 17 | 21 | 23 | 57.5 | 0 / 300 |
| 4 | 68 | 83 | 86 | 57.8 | 0 / 400 |

Throughput stays at about 58 requests a second while latency grows with concurrency, so the 2 cores are the bottleneck:
requests queue rather than fail. More throughput means more replicas, not more concurrency.

</details>

<details>
<summary><b>Decisions, and why</b></summary>
<br>

- **ONNX Runtime, not PyTorch, in the container.** It keeps the image small and starts fast. `export/export_onnx.py`
  refuses to write the model unless ONNX Runtime and PyTorch agree to within 1e-3 on the logits and 1e-4 on the
  probabilities, on image-like inputs. (On pure Gaussian noise this network's logits pass ±100, where float32 rounding
  alone reaches 1e-2, so noise is a misleading test input.) For the shipped model the largest difference is 9e-6.
- **The card holds the numbers.** The temperature, the alarm threshold and the reference mix for drift all come from
  `model/model_card.json`, not from code. The same file stores the SHA-256 of `model.onnx`.
- **A small, hardened container.** A non-root user, a healthcheck, and a configurable `PORT`, so the same image runs on
  hosts that choose the port.

</details>

<details>
<summary><b>The model</b></summary>
<br>

EfficientNet-B0, 15.3 MB as ONNX, from my [HAM10000 study](https://github.com/Janat-Yasser/ham10000), trained with a
**lesion-level** split, seed 42. On the official ISIC 2018 test set, 1,512 images:

| | |
|---|---|
| Balanced accuracy | 0.744 (95% CI 0.704–0.780) |
| Macro AUC | 0.960 |
| Melanoma AUC | 0.922 |
| Melanoma alarm | sensitivity 0.795, specificity 0.890 |
| Calibration error (ECE) | 0.014, from 0.084 before temperature scaling |

Why the lesion split: HAM10000 has several photos of many moles. With the usual image-level split those repeats leak into
validation, and across three seeds validation overstated test balanced accuracy by 13.7 points, against 4.8 with the
lesion split.

The counts in the pictures come from the same test predictions as the study,
[`results/lesion_predictions.npz`](https://github.com/Janat-Yasser/ham10000/blob/main/results/lesion_predictions.npz).

</details>

<details>
<summary><b>Tests and CI</b></summary>
<br>

`pytest` runs 21 tests:

- the API contract and every rejection path
- that a single image and a batch give the same answer
- the temperature behaviour
- refusing a tampered model
- the PSI maths and the drift windows
- preprocessing parity with training (needs `torchvision`, and is skipped without it, as in CI)

They use a tiny stand-in model built by `scripts/make_test_model.py`, so they need no trained weights.

CI then builds the Docker image, starts it with 2 CPUs and 1 GB, waits for the healthcheck, and runs
`scripts/loadtest.py`. The latency table lands in the job summary of every run.

</details>

<sub>The pictures are drawn by [`docs/draw/draw.mjs`](docs/draw/draw.mjs).</sub>

© 2026 Janat Yasser. All rights reserved.
