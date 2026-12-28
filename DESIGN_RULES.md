# Zawira UI & Multi-Screen Design Rules

Every screen in the Zawira demo must satisfy these 25 design guidelines across **Desktop (`1440x900`)**, **Tablet (`768x1024`)**, and **Mobile (`390x844`)** viewports.

---

## 1. Corner Radius and Shapes
1. **Use different corner radii for components of different sizes:**
   - Outer page cards / modals: `rounded-2xl` (`16px`)
   - Nested panels / input controls / standard buttons: `rounded-lg` (`8px`)
   - Compact metadata chips / table tags / small inline controls: `rounded-md` (`6px`)
2. **Adjust inner corner radii based on the outer corner radius and spacing:**
   - Follow concentric radii (`innerRadius <= outerRadius - padding`, e.g., `rounded-2xl` 16px outer with `p-4`/`p-6` -> `rounded-lg` 8px inner; never `rounded-2xl` inside `rounded-2xl`).
3. **Don't make all buttons and tags pill-shaped:**
   - Reserve `rounded-full` strictly for live status badges or single-dot indicators.
   - Use `rounded-lg` (`8px`) for buttons and `rounded-md` (`6px`) for partner IDs, KRA refs, and metadata tags.
4. **Keep the corner radius consistent for components of the same type:**
   - All standard buttons use `rounded-lg` (`8px`); all inputs use `rounded-lg` (`8px`); all top-level cards use `rounded-2xl` (`16px`).

## 2. Spacing and White Space
5. **Prioritize the strict pixel spacing scale:** `4, 8, 12, 16, 24, 32, 48` (`gap-1`, `gap-2`, `gap-3`, `gap-4`, `gap-6`, `gap-8`, `gap-12`; `p-4`, `p-6`, `p-8`). Avoid off-scale values (`10px`, `14px`, `20px`, `28px`) unless constrained by a fixed bar height.
6. **Spacing within a group must be smaller than spacing between groups:**
   - Inside a group: `4px`–`12px` (`gap-1` / `gap-2` / `gap-3`).
   - Between sections/groups: `24px`–`32px` (`space-y-6` / `space-y-8`).
7. **Text must not sit flush against card edges:** Minimum `16px` (`p-4`) inside compact cards and `24px` (`p-6`) inside primary cards.
8. **Avoid large areas of pointless white space:** Never stretch short side-by-side cards with `justify-between` when it creates an empty hollow gap in the middle.

## 3. Alignment and Layout
9. **Strictly align headings, body text, icons, and buttons** on shared vertical/horizontal axes (`items-center`, consistent left edges).
10. **Standardize icon size, stroke weight, and text spacing:**
    - Nav & button icons: `16px` (`h-4 w-4`), `gap-2` (`8px`)
    - Compact badge icons: `14px` (`h-3.5 w-3.5`), `gap-1.5` (`6px`)
    - Primary empty-state / gate icons: `20px` (`h-5 w-5`)
11. **Use indentation to distinguish menu levels** whenever nested menu items exist.
12. **Don't make all content into cards of the same size:** Mix primary wide panels, compact inline metric strips, and tables instead of uniform equal-height card walls.

## 4. Typography and Information Hierarchy
13. **Every section needs a clear visual focal point** (one primary headline, key KPI figure, or single primary CTA per viewport).
14. **Avoid bolding all text at once:** Reserve `font-bold` (`700`) for headings and primary KPI numbers; use `font-medium` (`500`) for labels/buttons and `font-normal` (`400`) for body copy.
15. **Secondary text should be de-emphasized but still clearly readable:** Minimum `12px` (`text-xs`) for body/table metadata (`11px` floor only for compact monospace codes) in `#52525B` / `#64615B` (WCAG AA on `#FFFFFF` and `#F7F5F0`).
16. **Highlight key numbers and align numbers consistently:** All monetary values, FX rates, basis points, and timers use `DM Sans` with `tabular-nums` (`font-mono-num`) and right-alignment in tables.

## 5. Color and Decoration
17. **Don't default to blue-purple gradients and glow effects:** Use strictly Zawira's institutional palette—Warm Alabaster (`#F7F5F0`), Pure White (`#FFFFFF`), Warm Linen (`#EFECE6`), Deep Charcoal (`#18181B`), Forest Emerald (`#0F5132`).
18. **Don't give every icon a colored background:** Use bare icons on secondary headers and inline lists; reserve tinted icon boxes only for a single hero/gate focal point.
19. **Reduce nested cards and redundant borders:** Avoid bordered cards inside bordered cards; use flat tonal fill (`bg-[#F7F5F0]`) or hairline dividers (`divide-y divide-[#EFECE6]`) for inner groupings.
20. **Keep shadows soft and natural; avoid heavy shadows:** Rely on `1px` warm borders (`#E5E1D8`) and subtle `shadow-sm` only on elevated modals/dropdowns.
21. **Don't rely on color alone to distinguish different states:** Pair color with clear text labels and/or icons (`CheckCircle2`, `Clock`, `Ban`, `Lock`).

## 6. Product Identity & Multi-Screen Verification
22. **Avoid cookie-cutter homepage design templates:** Tailor the landing page to Kenya-China/UAE B2B trade settlement & escrow.
23. **Choose a design style based on the product's purpose:** Calm, high-trust institutional treasury & trade finance UX (zero crypto jargon on buyer/partner/customs surfaces).
24. **Use real content; don't make up data and features:** Clearly distinguish Phase 1 live capabilities (`$0.00` Client Float Yield, 1st-Name Bank Trust, Mode 1/2) from Phase 2/3 roadmap previews; frame demo figures transparently as Arc Testnet / Nairobi-Guangzhou-Dubai reference scenarios.
25. **Keep brand, typography, and interaction style consistent across all viewports:**
    - **Desktop (`1440x900`)**: Persistent sidebar, crisp single-row top bar, multi-column workspace.
    - **Tablet (`768x1024`)**: Collapsible sidebar drawer, clean 2-column grids, zero horizontal page overflow.
    - **Mobile (`390x844`)**: Collapsible hamburger drawer, stacked forms/CTAs, horizontally scrollable data tables (`overflow-x-auto`) with zero clipped buttons or overlapping HUDs.

## Mandatory Visual Verification Gate
Before any UI milestone is considered complete:
1. Capture actual browser screenshots of the live site at **Desktop (`1440x900`)**, **Tablet (`768x1024`)**, and **Phone (`390x844`)**.
2. Inspect every screenshot against Rules 1-25.
3. Fix all observed visual/responsive defects and re-capture screenshots to confirm.