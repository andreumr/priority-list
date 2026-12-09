## ADDED Requirements

### Requirement: Red Today highlight
Today's row SHALL be highlighted in red: a stripe on its left edge, red weekday and date text, and a faint red tint behind the row, in both themes. No other row state SHALL use this colour.

#### Scenario: Today row
- **WHEN** the timeline shows the current date
- **THEN** that row has the red stripe, red weekday and date text and a faint red tint, and remains distinguishable from weekend rows in both themes

### Requirement: Hover effects only where hovering exists
Hover styling of day rows and buttons SHALL apply only on devices that can hover. On touch devices a row or button SHALL show a brief pressed effect that ends when the finger lifts or scrolls away, and SHALL never keep a tint that resembles the weekend colour.

#### Scenario: Long-press then scroll on a phone
- **WHEN** a person presses a day row on a touch device and scrolls without lifting the finger, then lifts it
- **THEN** the row returns to its normal colour and does not stay tinted

#### Scenario: Mouse hover
- **WHEN** a person moves a mouse over a day row
- **THEN** the row shows a hover tint that differs from the weekend colour
