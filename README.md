# War Table (ST-Fight)

A SillyTavern extension that simulates fights, then hands the result to the AI so it narrates the fight in its next reply.

It handles one-on-one duels, skirmishes, army battles of tens of thousands, non-physical conflicts (boardrooms, court intrigue), and Quidditch matches. Settings included: Medieval, High Fantasy, Modern, Corporate & Courtly, Wizarding World, Quidditch, Shinobi (Naruto-style), Demigods (Percy Jackson-style) and Guild Mages (Fairy Tail-style).

## Install

In SillyTavern: **Extensions → Install extension**, paste `https://github.com/leonlienid-afk/ST-Fight`, then reload.

Open the panel from the magic wand menu (**War Table**). It floats, can be dragged by its title bar, collapsed with **–** and hidden with **×**. The **War Table** drawer in the Extensions settings has a "Show panel" switch and a reset for the panel's position.

## Using it

**Setup tab**
- **Set up with AI**: describe the fight ("Orochimaru vs Jiraiya at the river, to the death") and your connected model picks the setting, terrain, stakes and sides. Named characters that are not in your roster get new profiles, saved to the roster. The setup is filled in for you to review; nothing runs until you press **Run fight**.
- Or set it up by hand: setting, terrain, who holds the ground, stakes, and the people on each side (from your roster or the setting's templates, with a count).
- **≈ numbers** are rough strength: how many average Trained soldiers (or Local players, in social conflicts) a profile is worth in a straight fight. **Estimate odds** runs the matchup 40 times.
- **Chaos** sets how much luck matters, **Fate** tilts the odds toward a side, and the **Seed** makes a result repeatable.
- **Saved matchups** stores a whole setup to reload later.

**Result tab**
- Shows the outcome, key beats, injuries and losses, plus the full log.
- **Use in next reply** queues the result. Write your next message as usual ("I engage the enemy") and the AI narrates the fight in its reply. The fight stays in the prompt for swipes and regenerations of that reply, and clears when you send your next message. The scroll icon in the panel's title bar lights up while a fight is queued; click it to clear the fight early.
- The queued fight is saved per chat. The settings drawer sets how deep in the prompt it goes (default 0, right after your latest message).

**Roster tab**
- Your saved characters and units, including your own character. **New** opens an editor with a live strength readout and explanations of every stat.
- **Import** and **Export all** use the same JSON as the War Table web app, so profiles move between the two.
- **AI prompt** copies instructions for making profiles in any AI chat.

## Files

- `engine.js`: the simulation engine, shared with the War Table web app. No SillyTavern code.
- `index.js`: the panel, AI setup and prompt injection.
- `style.css`: panel styles, using your SillyTavern theme colors.
