# Perlora UI

Perlora is a task-focused personal finance app. Its vermilion dragon and gold identity
anchors the UI; financial data, controls and navigation remain easy to scan.

The dragon's eye stays opaque gold. Preserve the pearl and gold highlights;
never treat bright details as background cutouts when preparing logo assets.

- Light mode: warm ivory canvas, off-white surfaces, deep oxblood-brown text.
- Dark mode: deep oxblood-brown canvas and surfaces, warm ivory text.
- Gold marks primary actions and selected states. Use its dark foreground
  token on filled controls; small text uses warm-brown or oxblood foregrounds.
- Vermilion from the dragon anchors the identity; use pale son accents for
  supporting surfaces, with jade reserved for the supplied logo and income.
- Income and expenses retain distinct green/red semantics in both themes.
  Error states keep their own destructive tokens and explicit labels or icons.
- Lexend carries headings, labels and financial data. Serif lettering is
  reserved for the Perlora wordmark; avoid all-caps UI labels.
- Controls use 1px boundaries, 6–10px corners and visible keyboard focus.
  Cards and overlays use 14–16px corners. Shadows are restrained and soft.
- Keep the existing responsive navigation, mobile actions, form behavior,
  validation, translations and financial logic. Avoid decorative motion.
- Auth screens center the form and enlarged identity on an uncluttered canvas.
- Use the Dong Son drum motif in muted gold on the login background and protected
  header. The dashboard uses a complete Lac bird frieze beside the greeting
  (below it on mobile), separated from the header. Keep data cards opaque and
  decoration non-interactive; avoid cropped drum watermarks behind dashboard data.

Tokens live in `src/app/globals.css`. Existing `shadow-brutal-*` and
`scrollbar-brutal` names are compatibility hooks with Perlora styling;
do not reintroduce hard offset shadows or dotted backgrounds.
