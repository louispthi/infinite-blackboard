# Infinite Blackboard

[Explore Louis-Philippe Thibault’s blackboard](https://louispthibault.com/) · [Deployment guide](DEPLOYMENT.md) · [Test results](https://github.com/louispthi/infinite-blackboard/actions/workflows/deploy.yml)

A bilingual personal website drawn on an infinite chalkboard. Pan from a city skyline to a quiver diagram, spin a torus, or count the collisions of two sliding blocks. The board also includes interactive examples of ranking and auctions.

## Explore the board

Open the **map** to jump to an experiment. Drag with the hand tool to move, then scroll or pinch to zoom. Switch between English and French with **EN** and **FR**. The CV link follows the selected language.

| Shortcut | Action |
| --- | --- |
| M | Open the map |
| Arrow keys | Pan |
| + / − | Zoom |
| Home or 0 | Return home from the board |
| H / D / E | Select hand, chalk or eraser |
| Ctrl or ⌘ + Z | Undo a stroke |
| Ctrl or ⌘ + Shift + Z | Redo a stroke |
| Escape | Leave an experiment or return to the hand tool |

Chalk marks and language preferences are saved in this browser’s local storage when available. Marks started on a diagram follow its position and scale as the screen rotates. Freehand marks elsewhere stay at their board coordinates.

## Run locally

For the full board, optional **Memory** feature and private dashboard, follow the [local review and cookie guide](analytics/README.md). With Docker Desktop running, use `docker compose up -d --build --wait` in the checkout. Open [localhost:8090](http://localhost:8090/) and [the demo dashboard](http://localhost:8090/observatory.html) with demo key `chalk`. Run `docker compose down` to discard test data.

For the board alone, no build step is required. This static server cannot run PHP or analytics.

```sh
git clone https://github.com/louispthi/infinite-blackboard.git
cd infinite-blackboard
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [localhost:3000](http://localhost:3000/). The local server serves the whole checkout, so keep it on localhost.

## Where to edit

| File | Purpose |
| --- | --- |
| `index.html`, `style.css` | Page structure, tools and responsive layout |
| `content.js` | Translations, publications, links and profile |
| `board.js`, `drawings.js` | Camera, gesture handling, chalk and diagram layout |
| `experiments.js`, `flow.js`, `puzzles.js`, `play.js` | Interactive exhibits and games |
| `mckay.js`, `wukong.js`, `beyond.js` | Additional explorations |
| `memory.js`, `insights.php`, `observatory.*` | Opt-in, ingestion and owner reports |
| `analytics/` | Database schema, demo, SQL examples, retention and [PlanetHoster setup](analytics/README.md#planethoster-launch-checklist) |
| `assets/` | Fonts, font licenses, textures and model weights |

## Run the checks

Use Python 3.10+, Node.js and Chrome or Chromium. Run these commands from the repository root on macOS or Linux.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install playwright==1.56.0
python -m playwright install chromium
for file in *.js assets/*.js; do node --check "$file" || exit 1; done
python -m unittest discover -s tests -v
python tests/browser.py
```

The browser suite starts a temporary local server and tests desktop and phone layouts, all 12 map destinations, language persistence, PDF links, and chalk alignment across rotation, undo, redo and reload. The release tests use temporary directories and simulate failed verification.

## Publish

Set up the [pre-commit secret check](SECURITY.md) before making local commits.

Open a pull request into `main`. GitHub Actions requires **Blackboard tests**, which combines security, release and analytics checks. The PR artifact includes screenshots and a runnable local copy. A successful push to `main` publishes the website to PlanetHoster. See [DEPLOYMENT.md](DEPLOYMENT.md) for access, file selection and recovery.
