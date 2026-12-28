# LibreToybox 
**Simple HTML5 games for kids aged 6–8. No tracking, registration or addictive feedback loops - just joy.**

Play now: https://toybox.khalid.se/ or https://khaal.github.io/LibreToybox/

> Authors note: these games solves an issue I have with the majority of the games for kids: they either exploit the players deopamine feedback, filled with ads and / or trackers, or require an internet connection. Inspired by GCompris, I build these no-pressure, educational games for my kids and other children to experience joy through the FOSS spirit with the help of AI. Stack is minimal on purpose.
> Enjoy!



## Games

| Game | Where | What it is |
|---|---|---|
| **Mini-Sudoku** | [`sudoku-for-minis/`](sudoku-for-minis/index.html) | A Sudoku for beginners (4×4, 6×6 or 8×8): number pad + chunky cells, playful sounds, a Reject/Keep toggle for wrong numbers, and a confetti party on winning. |
| **Fold & Draw** | [`exquisite-corpse/`](exquisite-corpse/index.html) | An [Exquisite Corpse](https://en.wikipedia.org/wiki/Exquisite_corpse) drawing game: players take turns drawing head, body, and legs without seeing each other's sections, then reveal the combined creature — and can save it as a PNG. |
| **Memory** | [`memory/`](memory/index.html) | A pairs-matching game: face-down emoji cards, tap two to flip — matches chime and fly off the board, mismatches gently flip back. 4×4, 5×4 or 6×4 board, no timer, confetti on winning. |
| **Fit It!** | [`shape-fit/`](shape-fit/index.html) | Tetris shapes without the time pressure: the board is cut into colorful puzzle pieces that the child drags back to fill the whole grid. Every deal is solvable, wrong drops bounce gently back, and dragging a piece off the board puts it back. On the 6×6 board pieces arrive turned and a tap turns them. 4×4 to 6×6 board, no timer, confetti on winning. |
| **Emoji Art** | [`emoji-paint/`](emoji-paint/index.html) | A free-play painting canvas: pick from hundreds of emoji stamps (with a searchable picker and a Recent row), tap to place them, drag or long-press to move and delete, and save the picture as a PNG. No win state — just play. |
| **Spot It!** | [`odd-one-out/`](odd-one-out/index.html) | Spot the item that doesn't belong: a grid of emoji where one breaks the hidden rule the others share. 4/6/9 tiles, a subtle sibling-category mode at the hardest level, and a confetti party after a set of rounds. |
| **Math fun** | [`grocery-cashier/`](grocery-cashier/index.html) | Mental arithmetic on a big keypad: adding, then subtracting, then multiplying as the level goes up. Dots to count when the numbers are small, a 💡 that shows the answer, a ⏭️ to skip, and a confetti party after five problems. |
| **What's Next?** | [`guess-next-sequence/`](guess-next-sequence/index.html) | See a pattern and tap what comes next: repeating emoji, things in order such as moon phases, and on the hardest level shapes that grow and shrink. |
| **Path Home** | [`through-the-woods/`](through-the-woods/index.html) | A forest path puzzle: drag road tiles onto a 4×4 woodland board and tap them to turn, until the road leads Red to a door of the house. On the hardest level a rabbit needs its own road home too. 198 solver-checked puzzles, a 💡 that shows where one tile goes, the same drag-and-tap controls as Fit It!, and a lit-up path before the confetti. |
| **Number Pyramid** | [`number-pyramid/`](number-pyramid/index.html) | A number puzzle: every block is the sum of the two below it, and the child fills in the blanks by adding and subtracting. 4 to 6 rows, every puzzle solvable without guessing, a ✓ that gently marks numbers to look at again, a two-step 💡, and a wordless tutorial that ends in a small practice pyramid. |
| **Pair Up!** | [`pair-up/`](pair-up/index.html) | A line puzzle: pull a line from each figure to its twin, without crossing another line. 4×4, 5×5 and 6×6 boards, each with exactly one solution, and a 💡 that marks where one line goes. |

## Playing & hosting

- **Locally:** open any game's `index.html` directly in a browser — everything works at `file://` with no server.
- **Hosted:** live at [toybox.khalid.se](https://toybox.khalid.se/), auto-deployed to GitHub Pages by [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) on every push to `main`.
- **Install:** the whole toybox installs as one app, **LibreToybox**, from any page ("Add to Home Screen" or the browser's install button). It always includes the hub and every game, and all of them work offline afterwards. On iPhone and iPad, open the installed app once while online, because it downloads its own copy.
- **Updates:** the installed app checks for a new version when it opens, when it comes back to the front, when the network returns, and every hour in use. It downloads all games in the background and switches only when every one has arrived. A game that is open keeps running; it shows the new version the next time it opens.

## Philosophy

Humane-first software for kids: interaction is visual and transcends written language — no reading required. Chunky touch targets, direct manipulation, mistakes that are playful rather than punitive, a wordless animated tutorial behind every ❓, procedural Web Audio sounds, offline-first, and zero tracking.

The games share one color system: a single pastel palette (flat fills with a darker same-hue edge), with each game's identity coming from its background hue family — warm cream for Mini-Sudoku, mint for Fit It!, ice blue for Memory, lavender for Fold & Draw, pink for Emoji Art, sunny gold for Spot It!, leafy green for Math fun, periwinkle blue for What's Next?, sandy tan for Path Home, orchid for Number Pyramid, and slate blue-grey for Pair Up!.

The full rules live in [`design_principles.txt`](design_principles.txt) — they are authoritative for every change.

## Contributing

- [`design_principles.txt`](design_principles.txt) — the non-negotiable design rules
- [`CLAUDE.md`](CLAUDE.md) — developer guide and per-game architecture notes
- [`plan.md`](plan.md) — open bugs and planned features (single source of truth)

## License

[GNU GPL v3.0](LICENSE)
