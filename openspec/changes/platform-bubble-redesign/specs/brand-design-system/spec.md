## MODIFIED Requirements

### Requirement: Brand colour tokens

The system SHALL define the following colour tokens as CSS variables in `:root`, and all UI chrome SHALL consume colours through them. They implement the direction Jesse confirmed on 2026-12-26 from the Solar Shock palette and supersede the Soft UI tokens.

- Palette: `--orange` `#FF6624`, `--amber` `#FF9B29`, `--cream` `#F2E7E1`, `--blue` `#355CF5`, `--indigo` `#2329A8`
- Neutrals: `--ink` `#17130F`, `--ink-2` `#675C55`, `--white` `#FFFFFF`, `--cream-2` `#E9DAD2`, `--line` `#E3D5CD`
- Tints: `--orange-soft` `#FFD3BF`, `--blue-soft` `#C9D4FF`, `--blue-line` `#5B7BFF`, `--blue-fill` `#7B95FF`
- Secondary text on colour: `--on-warm-2` `#3E2414` on orange and amber, `--on-cool-2` `#EEF1FF` on blue and indigo

No other colour literal SHALL appear in platform styles or components, apart from content supplied by users. Text on orange and amber SHALL be `--ink`; text on blue and indigo SHALL be `--white`. Translucent overlays SHALL be derived from these tokens. The overlay behind a dialog SHALL be a neutral tint of `--ink` that also desaturates the page behind it. Every `var(--*)` reference in styles and components SHALL resolve to a token defined in `:root`. Text SHALL reach a contrast ratio of at least 4.5 against its background; the only exemption is a date figure of 40px or larger set in orange on white. Orange SHALL NOT be used for any other text.

#### Scenario: Unlisted colour is rejected

- **WHEN** a stylesheet or component contains a colour literal outside the token list
- **THEN** the automated style check fails and names the file

#### Scenario: Dangling token is rejected

- **WHEN** a component still references a removed token such as `--brand`
- **THEN** the automated style check fails and names the file and the token

#### Scenario: Text contrast

- **WHEN** text is rendered on a palette colour
- **THEN** its contrast ratio is at least 4.5

##### Example: measured contrast

| Text | Background | Ratio |
| ---- | ---------- | ----- |
| `#17130F` | `#FF6624` | 6.32 |
| `#17130F` | `#FF9B29` | 8.77 |
| `#FFFFFF` | `#355CF5` | 5.25 |
| `#FFFFFF` | `#2329A8` | 10.75 |
| `#675C55` | `#F2E7E1` | 5.34 |
| `#675C55` | `#E9DAD2` | 4.76 |
| `#3E2414` | `#FF6624` | 4.89 |
| `#EEF1FF` | `#355CF5` | 4.66 |

### Requirement: Semantic colour tokens for financial state

Income SHALL be marked with orange and expense with blue. Every amount that represents a direction SHALL carry an explicit plus or minus sign, so that meaning never depends on colour alone. Orange SHALL be applied as a background behind ink text, not as small text. Unpaid and needs-attention states SHALL use amber with a text label; settled states SHALL use blue with a text label. Error messages SHALL state the problem in words.

#### Scenario: Read direction without colour

- **WHEN** a member views the transaction list in greyscale
- **THEN** income and expense rows are distinguishable by their signs

#### Scenario: Unpaid member

- **WHEN** a member has unpaid earnings
- **THEN** the amount is accompanied by the words 還沒付 or 年底領

### Requirement: Typography with loaded webfont

All platform pages SHALL load Inter Tight (600, 800) and Noto Sans TC (400, 500, 700, 900) with `display=swap`, and the font stack SHALL end with system Chinese fonts and `sans-serif`.

#### Scenario: Fallback when webfont unavailable

- **WHEN** the webfonts fail to load
- **THEN** text renders with the system font fallback and all functionality remains usable

### Requirement: Corner radius and surface styling

Surfaces SHALL be flat colour blocks without shadows and without outlines. Cards SHALL use a 26px radius on phones and 30px at 1000px and above. Buttons, single-line inputs, selects, chips, badges and segmented switches SHALL be pill shaped. Rows inside a card SHALL be separated by a divider and SHALL NOT have their own box. Cards SHALL NOT carry a coloured bar on one side. Keyboard focus SHALL show a visible ring in `--ink`, or `--white` on dark surfaces.

#### Scenario: Shared surface contract

- **WHEN** any card or button component is rendered on any page
- **THEN** its computed `box-shadow` is `none` and its border width is 0

#### Scenario: Keyboard focus

- **WHEN** a member moves focus with the Tab key
- **THEN** the focused control shows a visible ring

### Requirement: Chart colour palette

Charts SHALL use only design tokens. Income SHALL be orange and expense blue, matching amounts elsewhere. Income and expense in the monthly chart SHALL share one scale. Categorical series SHALL use orange, amber, blue, indigo and `--cream-2` in a fixed order per series name, and every series SHALL have a text label.

#### Scenario: Shared scale

- **WHEN** a month has income 100,000 and expense 50,000
- **THEN** the income bar is twice as long as the expense bar

#### Scenario: Fixed series colours

- **WHEN** the selected year changes and one income category is empty
- **THEN** the remaining categories keep their colours

### Requirement: Four-step type scale

Platform text SHALL use the tokens: 14px for secondary text, 16px for body text, buttons and inputs, 20px for card headings, 34px for page titles on phones and 44px at 1000px and above. Show names and figures inside a bubble or a key-figure card SHALL use display tokens defined once in `:root`, with values taken from the confirmed demo. Navigation labels on phones SHALL use 13px. Components SHALL NOT hard-code other sizes. Monetary amounts SHALL NOT wrap inside a number and SHALL NOT overflow their card.

#### Scenario: Large amount on a phone

- **WHEN** the yearly income is $1,234,567 and the money page is viewed at 375px
- **THEN** the amount renders on one line inside its card

#### Scenario: No stray sizes

- **WHEN** the automated style check reads the platform stylesheet
- **THEN** every font size resolves to a type token

### Requirement: Consistent padding and alignment

Cards SHALL use 20px inner padding on phones and 26px at 1000px and above. Headings and rows inside a card SHALL start at the same content edge. Chips in one wrapped row SHALL center their content vertically.

#### Scenario: Show picker sheet

- **WHEN** the show picker sheet is open with multi-line chips, single-line chips, and the expanded list
- **THEN** single-line chips have their text vertically centred, and the expanded list's row text starts at the same x position as the chip text

### Requirement: Styled select controls

Every select control SHALL share the input styling, including a minimum height of 44px, the pill shape and the background, with a custom chevron and no native arrow.

#### Scenario: Finance show selector

- **WHEN** a member opens a form with a show selector
- **THEN** the selector uses the same class contract as text inputs and shows one chevron

## ADDED Requirements

### Requirement: Character and face components

The system SHALL provide one face component and one character component drawn as inline SVG. Each of the eight members SHALL have a fixed character; an account without a member name SHALL use the default character. A face SHALL reflect a defined state: laughing when complete, worried when something is overdue or missing, sleeping when nothing is open, smiling otherwise. Faces SHALL be decorative: the same state SHALL also be stated in text, and assistive technology SHALL ignore them. Motion SHALL stop when the device requests reduced motion.

#### Scenario: Overdue member

- **WHEN** a member has at least one overdue todo
- **THEN** their character is worried and the text states the number of open items

#### Scenario: Reduced motion

- **WHEN** the device requests reduced motion
- **THEN** characters and faces do not animate

### Requirement: Speech bubble usage

Speech bubbles SHALL be reserved for the next show, the my-turn list, a show's header, the selected calendar day, notes, and one page-level message that needs action. A page SHALL NOT show more than two bubble tails outside a list of notes. A bubble SHALL be drawn as one unbroken shape with vertical left and right sides; it SHALL NOT be skewed or assembled from overlapping blocks, and its content SHALL use the full width between equal side paddings. The tail SHALL attach to the straight part of the bottom edge, outside the corner curve, with no visible seam, and SHALL NOT be covered by the next element. The tail SHALL be no taller than 34px, and the space below a bubble SHALL NOT exceed 36px.

#### Scenario: Bubble geometry check

- **WHEN** the geometry check runs on every page at 360, 375, 390, 640, 780, 1000, 1100, 1280, 1440 and 1800px
- **THEN** no tail starts inside a corner curve, separates from its bubble or is covered by another element, and no page scrolls sideways

#### Scenario: Geometry check detects a broken bubble

- **WHEN** a tail is deliberately moved into the corner curve
- **THEN** the geometry check fails

### Requirement: Browser and home-screen icon

The platform SHALL use its own icon: an orange speech bubble with a laughing face from the character set, and no text or logo. It SHALL be provided as SVG, as ICO at 16, 32 and 48px, and as a 180px home-screen icon on the cream ground. The browser theme colour SHALL be `#F2E7E1`. The eyes and mouth SHALL be distinguishable at 16px on light and dark browser tabs.

#### Scenario: Browser tab

- **WHEN** a member opens any platform page
- **THEN** the browser tab shows the orange bubble icon instead of the default framework icon

#### Scenario: Add to home screen

- **WHEN** a member adds the platform to an iPhone home screen
- **THEN** the 180px icon is used

## REMOVED Requirements

### Requirement: Brand orange usage restriction

**Reason**: The confirmed direction uses orange and blue as a pair, so orange is no longer the single accent.
**Migration**: Use the surface and text pairings in "Brand colour tokens".

#### Scenario: Superseded

- **WHEN** a component needs an accent
- **THEN** it follows "Brand colour tokens"

### Requirement: Soft surface styling

**Reason**: Raised and recessed shadows are replaced by flat colour blocks.
**Migration**: Use "Corner radius and surface styling".

#### Scenario: Superseded

- **WHEN** a component needs a surface
- **THEN** it follows "Corner radius and surface styling"
