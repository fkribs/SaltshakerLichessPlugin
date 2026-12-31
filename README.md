# Saltshaker Lichess

Run npm ci, npm test and npm pack. The catalog grants bridge:browser.window, lichess:game.read, lichess:history.read,
lichess:voice, stats.report and stats.import on Saltshaker 3.19.0+. To try a local build, keep the catalog,
server (Development) and desktop client in sibling repositories. Install Lichess
from the portal, sign into Lichess before sharing, and open a live game from
the lobby or a player profile. The portal should show Game in progress, then
Game ended. Use Broadcast and Preview to check the board as titles change.
Closing the Lichess window stops the plugin. Broadcast shares the entire window,
including account pages, and Windows system audio.

The plugin observes one board URL at a time, including spectator and player views.
It reads public status every four seconds. Historical games do not start sessions.
With recording on, a single desktop
queue checks the public result of each detected personal game after 15, 30 and
60 seconds, then every five minutes. It stops 24 hours after first detection.
A desktop restart resumes pending checks for the same Saltshaker recording owner
without opening the plugin. Only the public game ID, a player fingerprint and
timing information are checkpointed. The plugin's readGame export converts
finished games without starting the browser. Disabling recording clears pending
checks. Use Import to recover games missed during a longer absence.

## Match voice

Both players must sign in through the Lichess window and open their live game.
Voice works with stats off. Watching another game, reviewing a replay or
playing a guest does not request a call. Leaving a live board, signing out during play,
or closing Lichess leaves match voice. By default you can keep talking after
the result until you hang up, stop the plugin or join another match. Enable
**Hang up on game end** in plugin settings to disconnect at the result.
The server checks
the claimed name against the public game roster. A modified client could
claim someone else's name until account verification is available.

## Personal stats

Sign in on the Lichess window. In the Saltshaker stats window choose Lichess,
enable recording and save. Play a game or choose Import Lichess games to load
history from the signed-in account, newest first. Pause and resume are available.
After a restart, reopen Lichess with the same account. Cancel drops only pending work.
Run the import again to fill gaps after offline play or games missed between checks.

Live and imported reports share a Lichess game ID. The desktop seals player IDs,
keeps the opponent handle when supported, and sends the full move list in standard algebraic notation, the starting FEN
when supplied, and available clock readings in centiseconds. Credentials and
private player URL suffixes are excluded. Re-import to add moves to older summaries. Uploaded PGNs, aborted games, games
without moves, and games outside the stats protocol's 24-hour limit are skipped.
Imported games are private. Rated games recorded live count toward the leaderboard when you enable leaderboard sharing. Your opponent does not need Saltshaker.
The visible Lichess account is a local attribution check, not proof of ownership.

In personal history, expand Move list for the moves and remaining clock times.
Move frequency counts only games with a recorded move for the chosen color
and fullmove number. The server stores SAN moves in order. For example,
1. e4 d5 2. Nf3 has three plies. The second is Black's 1... d5.
Custom positions keep the FEN's starting color and fullmove number.
The same SAN can occur in different positions. Frequencies include all variants.

## Compatibility

This plugin continues SaltshakerChessPlugin at commit 45b5970. The existing
`chess` catalog ID preserves installation updates, browser sessions and recorded
games. Keep it when publishing Lichess. Other platforms use separate IDs.

## Offline game review

Version 0.6.0 ships Stockfish 19 Lite (single-threaded WebAssembly) and chess.js
as separate assets of the gameAnalysis worker. The catalog grants stats.backgroundAnalysis.
Saltshaker 3.20.0+ runs dist/review.js on demand for completed
standard games. It can review imported games without opening a Lichess window.
The engine receives ucinewgame between games. The desktop reuses it for a batch
and releases it after 30 seconds idle. A job ends on cancellation, timeout,
detected play, account change, update or uninstall.
Uninstalling removes the worker and engine. Saved games and previously calculated
evaluations remain in your private stats.

The build uses npm ci and needs no network after dependencies are installed.
The engine license and corresponding source information are in dist/Stockfish.txt.
The chess.js license is in dist/chess.js-LICENSE.txt.
