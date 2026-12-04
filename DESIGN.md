# Perlora UI

Perlora is a task-focused personal finance app. Its vermilion dragon and gold identity
anchors the UI; financial data, controls and navigation remain easy to scan.

The dragon's eye stays opaque gold. Preserve the pearl and gold highlights;
never treat bright details as background cutouts when preparing logo assets.

- Light mode: warm ivory canvas, off-white surfaces, deep oxblood-brown text.
- Dark mode: deep oxblood-brown canvas and surfaces, warm ivory text.
- Vermilion marks primary actions and selected navigation. Gold is reserved for
  heritage details and the balance card's ornament.
- Vermilion from the dragon anchors the identity; use pale son accents for
  supporting surfaces, with jade reserved for the supplied logo and income.
- Income and expenses retain distinct green/red semantics in both themes.
  Error states keep their own destructive tokens and explicit labels or icons.
- Lexend carries labels and financial data. Page headings use Georgia; auth titles
  retain Lexend. Use the supplied emblem, wordmark and full auth lockup artwork.
- Controls use 1px boundaries, 6–10px corners and visible keyboard focus.
  Cards and overlays use 14–16px corners. Shadows are restrained and soft.
- Navigation stays in one desktop header and moves to its second row on mobile.
  Keep mobile quick entry, form behavior, validation, translations and financial logic.
- Auth screens center the full brand lockup above the form, with a fine gold top edge.
- Use the Dong Son drum motif in muted gold on the login background and protected
  header. The dashboard greeting sits in an ivory welcome panel with a Lac bird
  frieze and a desktop quick-entry action. The balance card is vermilion, followed by
  the chart grid and then month comparison. Keep decoration non-interactive.

Tokens live in `src/app/globals.css`. Existing `shadow-brutal-*` and
`scrollbar-brutal` names are compatibility hooks with Perlora styling;
do not reintroduce hard offset shadows or dotted backgrounds.
