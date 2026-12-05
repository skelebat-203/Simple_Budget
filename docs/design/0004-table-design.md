# Table design

Companion to `0003-roadmap.md`. Source of truth for the budget table structure,
category hierarchy, colors, and computed rows.

## Structure

```
{Category}
    |_{item}
    |_{subcategory}
        |_{item}
```

Categories sit at indent 0, their subcategories at indent 1, and subcategory
items at indent 2. Category and subcategory rows are expand/collapseable when
they contain at least one item; the last state is persisted across range
changes and app restarts.

### Day

- Row 1 — Cell 2: Estimate (Est.); Cell 3: Actual (Act.)
- Row {nn} — only items added that day

### Week

- Row 1 — Cell 1 blank; Cells 2 & 3: date spanning 2 columns
- Row 2 — Cell 2: Estimate (Est.); Cell 3: Actual (Act.)
- Row {nn} — Cell 1: category / item; Cell 2: estimated value; Cell 3: actual value

### Month

- Same as week, but display Est./Act. columns for each week
- Last 2 columns: Est. cells added together, Act. cells added together

### Annual

- Same as month, but display Est./Act. columns for each month

## Style

- Order (human, 2026-11-26; replaces manual reordering, `0007` §5.3): top-level rows in the fixed order of the hierarchy below; subcategories alphabetical inside each category; items alphabetical inside each subcategory. The Day table lists purchases by time. A better manual order is a Post v1.0 item.
- Only add a category if an item inside it has an amount
- Only add an item if it has an amount

### No indent

- Pay
- Incidental Income
- Taxes
- Net Income
- Savings
- Expenses

### 1 indent

- All savings items
- Subexpense categories

### 2 indents

- Expense subcategories

## Colors

| Color | Applies to |
|-------|-----------|
| Blue | Pay, Incidental Income |
| Red | Taxes |
| Highlight blue | Net Income |
| Green | Savings |
| Lighter green | All savings items |
| Orange | Expenses |
| Lighter orange | Subexpense categories |
| Even lighter orange | Expense category items |

## Category hierarchy (seed data)

Top-level categories, with computed rows marked `*` (calculated, not user-addable).

- Pay
- Incidental Income
- Taxes
- Net Income `*` (Pay + Incidental Income − Taxes)
- Savings `*` (sum of savings items; with Track balances on, a purchase paid from a savings account and the automatic draw for a shortfall are negative records on that savings item, so a month's Savings can be negative; `0022` §4)
  - Deferred exploration: whether Savings should be computed as (income −
    spending) rather than summed from savings items. Difficult because the user
    can add custom items and categories. Revisit once basic functionality is
    built.
- Expenses `*` (sum of expense subcategories)
- Left Over `*` (Month and Annual tables only, the bottom row, shown only while Track balances is on: Net Income − Savings − Expenses, using the rows as shown; Savings is after draw records, `0022` §4; 0.00 when savings cover a shortfall; empty for future months and months with no records; `0022` §6)

### Savings items

- General Maintenance
- Emergency
- Brokerage (added 2026-12-05, `0022` §2)
- Roth 401k
- Traditional 401k
- Roth IRA
- IRA
- 403b
- HSA
- FSA

### Expenses

#### Subcategories (used to calculate "Expenses")

Groceries, Gas and Gifts have no items; amounts are entered on the subcategory
itself. The same applies to Pay, Incidental Income and Taxes.

- Groceries
- Gas
- Gifts
- Charity  `*` (sum of Charity items)
  - purchases: see `0009` §6 (Charity itself until it has an item, then Miscellaneous)
- Incidentals `*` (sum of incidentals items)
  - Misc `*` (Annual table only; the Incidentals › Miscellaneous item shown under this name: the sum of the Misc. Breakdown rows, that is the Incidentals items bought in 6 or fewer of the 12 months shown, plus Miscellaneous; `0014`, `0019` §8)
- Medical  `*` (sum of Medical items)
  - user amounts route to the Medical subcategory "Miscellaneous"
- Insurance  `*` (sum of Insurance items)
- Maintenance  `*` (sum of Maintenance items)
- Debt  `*` (sum of Debt items)
- Utilities  `*` (sum of Utilities items)
- Subscriptions  `*` (sum of Subscriptions items)

#### Charity items

- Miscellaneous
- United Way
- Wikipedia
- Library

#### Incidentals items

- Coffee Shops
- Treats
- Snacks
- Pet Stuff
- Eat Food Out
- Dates
- Family Time
- Clothing
- Shoes
- General Self Care
- Books
- Alcohol
- Hair Cuts
- Decorations
- Crafting
- Miscellaneous

#### Medical items

- Miscellaneous

#### Insurance items

- Car
- Life
- Medical
- Dental
- Vision

#### Maintenance items

- Car
- House
- Lawn Mowing
- Miscellaneous

#### Debt items

- Mortgage
- Credit Card

#### Utilities items

- Power
- Water
- Internet
- Phone
- Trash

#### Subscriptions items

- Netflix
- YouTube Premium
- Prime
- Dropout
- Duolingo
- LastPass
- 1Password
- Proton Suite
- Nebula
- Gym
- Audible
- Librio.fm

## Other

Design decisions for flows built elsewhere (versions in `0003-roadmap.md`):

- Toggle estimates on/off (default off since 2026-12-01, `0019` §2).
- When adding a new item or category, ask for an estimated spend plus a
  recurrence dropdown: day / week / month / bimonthly / every 2 weeks.
- Onboarding questionnaire (first-time setup):
  - How often do you get paid? (day / week / month / bimonthly / every 2 weeks)
  - Add spending and savings categories? Yes / No
    - Yes → multi-select dropdown of all pre-loaded categories plus "add your
      own"; populate the weekly, monthly, and annual tables with selections;
      include autocomplete.